import json
import posixpath
import sys
from io import BytesIO
from pathlib import Path
from urllib.parse import unquote, urlsplit
from zipfile import BadZipFile, ZipFile
from xml.etree import ElementTree

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parents[1]
BOOKS_DIR = ROOT / "Zero" / "books"
OUTPUT_DIR = ROOT / "assets" / "book-covers"
MANIFEST_PATH = OUTPUT_DIR / "catalog.json"
COVER_SIZE = (360, 520)


def local_name(element):
    return element.tag.rsplit("}", 1)[-1]


def archive_path(base, href):
    path = unquote(urlsplit(href).path)
    if path.startswith("/") or "\\" in path:
        raise ValueError(f"Invalid EPUB path: {href}")

    normalized = posixpath.normpath(posixpath.join(base, path))
    if normalized in ("", ".", "..") or normalized.startswith("../"):
        raise ValueError(f"EPUB path escapes archive: {href}")
    return normalized


def find_cover_bytes(archive):
    container = ElementTree.fromstring(archive.read("META-INF/container.xml"))
    rootfile = next(
        (element.attrib.get("full-path") for element in container.iter()
         if local_name(element) == "rootfile"),
        None,
    )
    if not rootfile:
        return None

    opf_path = archive_path("", rootfile)
    package = ElementTree.fromstring(archive.read(opf_path))
    items = {
        element.attrib.get("id"): element.attrib
        for element in package.iter()
        if local_name(element) == "item" and element.attrib.get("id")
    }

    cover_item = next(
        (
            item for item in items.values()
            if "cover-image" in item.get("properties", "").split()
            and item.get("media-type", "").startswith("image/")
        ),
        None,
    )
    if cover_item is None:
        cover_id = next(
            (
                element.attrib.get("content")
                for element in package.iter()
                if local_name(element) == "meta"
                and element.attrib.get("name") == "cover"
            ),
            None,
        )
        cover_item = items.get(cover_id)

    if not cover_item or not cover_item.get("href"):
        return None
    if not cover_item.get("media-type", "").startswith("image/"):
        return None

    image_path = archive_path(posixpath.dirname(opf_path), cover_item["href"])
    return archive.read(image_path)


def write_cover_preview(image_bytes, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(BytesIO(image_bytes)) as source:
        source.seek(0)
        image = ImageOps.exif_transpose(source)
        has_alpha = "A" in image.getbands() or "transparency" in image.info
        image = image.convert("RGBA" if has_alpha else "RGB")
        image.thumbnail(COVER_SIZE, Image.Resampling.LANCZOS)
        image.save(destination, "WEBP", quality=84, method=6)


def remove_stale_previews(expected_paths):
    if not OUTPUT_DIR.exists():
        return 0

    removed = 0
    for path in OUTPUT_DIR.rglob("*.webp"):
        if path not in expected_paths:
            path.unlink()
            removed += 1

    directories = sorted(
        (path for path in OUTPUT_DIR.rglob("*") if path.is_dir()),
        key=lambda path: len(path.parts),
        reverse=True,
    )
    for directory in directories:
        if not any(directory.iterdir()):
            directory.rmdir()
    return removed


def main():
    if not BOOKS_DIR.is_dir():
        raise FileNotFoundError(f"EPUB directory not found: {BOOKS_DIR}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    covers = {}
    expected_paths = set()

    book_paths = sorted(
        path for path in BOOKS_DIR.rglob("*")
        if path.is_file() and path.suffix.lower() == ".epub"
    )
    for book_path in book_paths:
        try:
            with ZipFile(book_path) as archive:
                cover_bytes = find_cover_bytes(archive)
            if cover_bytes is None:
                continue

            relative_book_path = book_path.relative_to(ROOT).as_posix()
            relative_output_path = f"{relative_book_path}.webp"
            output_path = OUTPUT_DIR / relative_output_path
            write_cover_preview(cover_bytes, output_path)
            expected_paths.add(output_path)
            covers[relative_book_path] = output_path.relative_to(ROOT).as_posix()
        except (BadZipFile, ElementTree.ParseError, KeyError, OSError, ValueError) as error:
            print(f"Could not extract cover from {book_path.name}: {error}", file=sys.stderr)

    removed = remove_stale_previews(expected_paths)
    MANIFEST_PATH.write_text(
        json.dumps(covers, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Generated {len(covers)} cover previews; removed {removed} stale previews.")


if __name__ == "__main__":
    main()
