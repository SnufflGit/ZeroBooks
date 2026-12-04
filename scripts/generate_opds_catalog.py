from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote
from xml.etree import ElementTree
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
BOOKS_DIR = ROOT / "Zero" / "books"
OUTPUT_PATH = ROOT / "opds.xml"
SITE_URL = "https://book.snuffl.ru"
ATOM_NS = "http://www.w3.org/2005/Atom"
DC_NS = "http://purl.org/dc/elements/1.1/"
ACQUISITION_REL = "http://opds-spec.org/acquisition"

ElementTree.register_namespace("", ATOM_NS)
ElementTree.register_namespace("dc", DC_NS)


def local_name(element):
    return element.tag.rsplit("}", 1)[-1]


def read_book_metadata(book_path):
    with ZipFile(book_path) as archive:
        container = ElementTree.fromstring(archive.read("META-INF/container.xml"))
        rootfile = next(
            (
                element.attrib.get("full-path")
                for element in container.iter()
                if local_name(element) == "rootfile"
            ),
            None,
        )
        if not rootfile:
            return book_path.stem, [], None

        package = ElementTree.fromstring(archive.read(rootfile))
        metadata = next(
            (element for element in package.iter() if local_name(element) == "metadata"),
            None,
        )
        if metadata is None:
            return book_path.stem, [], None

        values = {}
        for element in metadata:
            text = (element.text or "").strip()
            if text:
                values.setdefault(local_name(element), []).append(text)

        title = next(iter(values.get("title", [])), book_path.stem)
        return title, values.get("creator", []), next(iter(values.get("language", [])), None)


def append_text(parent, tag, text):
    element = ElementTree.SubElement(parent, f"{{{ATOM_NS}}}{tag}")
    element.text = text
    return element


def main():
    if not BOOKS_DIR.is_dir():
        raise FileNotFoundError(f"EPUB directory not found: {BOOKS_DIR}")

    book_paths = sorted(
        path
        for path in BOOKS_DIR.rglob("*")
        if path.is_file() and path.suffix.lower() == ".epub"
    )
    updated = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    feed = ElementTree.Element(f"{{{ATOM_NS}}}feed")
    append_text(feed, "id", f"{SITE_URL}/opds.xml")
    append_text(feed, "title", "Книги проекта «Нулевой»")
    append_text(feed, "updated", updated)
    ElementTree.SubElement(
        feed,
        f"{{{ATOM_NS}}}link",
        {
            "rel": "self",
            "href": "opds.xml",
            "type": "application/atom+xml;profile=opds-catalog;kind=acquisition",
        },
    )

    for book_path in book_paths:
        relative_path = book_path.relative_to(ROOT).as_posix()
        book_url = "/" + quote(relative_path, safe="/")
        title, authors, language = read_book_metadata(book_path)
        entry = ElementTree.SubElement(feed, f"{{{ATOM_NS}}}entry")
        append_text(entry, "id", f"{SITE_URL}{book_url}")
        append_text(entry, "title", title)
        append_text(entry, "updated", updated)
        for author in authors:
            author_element = ElementTree.SubElement(entry, f"{{{ATOM_NS}}}author")
            append_text(author_element, "name", author)
        if language:
            ElementTree.SubElement(entry, f"{{{DC_NS}}}language").text = language
        ElementTree.SubElement(
            entry,
            f"{{{ATOM_NS}}}link",
            {
                "rel": ACQUISITION_REL,
                "href": book_url,
                "type": "application/epub+zip",
                "title": title,
            },
        )

    ElementTree.indent(feed, space="  ")
    OUTPUT_PATH.write_bytes(
        ElementTree.tostring(feed, encoding="utf-8", xml_declaration=True) + b"\n"
    )
    print(f"Generated OPDS catalogue with {len(book_paths)} EPUB files.")


if __name__ == "__main__":
    main()
