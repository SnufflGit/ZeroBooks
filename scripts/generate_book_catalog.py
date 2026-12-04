import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BOOKS_DIR = ROOT / "Zero" / "books"
CATALOG_PATH = BOOKS_DIR / "catalog.json"


def main():
    if not BOOKS_DIR.is_dir():
        raise FileNotFoundError(f"EPUB directory not found: {BOOKS_DIR}")

    books = sorted(
        path.relative_to(ROOT).as_posix()
        for path in BOOKS_DIR.rglob("*")
        if path.is_file() and path.suffix.lower() == ".epub"
    )
    CATALOG_PATH.write_text(
        json.dumps({"files": books}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Generated book catalogue with {len(books)} EPUB files.")


if __name__ == "__main__":
    main()
