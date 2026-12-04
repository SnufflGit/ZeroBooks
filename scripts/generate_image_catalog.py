import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
IMAGE_DIRS = (
    ROOT / "assets" / "images",
    ROOT / "Zero" / "images",
)
SUPPORTED_EXTENSIONS = {
    ".avif",
    ".bmp",
    ".gif",
    ".jpeg",
    ".jpg",
    ".png",
    ".svg",
    ".webp",
}


def main():
    for image_dir in IMAGE_DIRS:
        if not image_dir.is_dir():
            raise FileNotFoundError(f"Image directory not found: {image_dir}")

        images = sorted(
            path.relative_to(ROOT).as_posix()
            for path in image_dir.rglob("*")
            if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS
        )
        catalog_path = image_dir / "catalog.json"
        catalog_path.write_text(
            json.dumps({"files": images}, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"{image_dir.relative_to(ROOT)}: generated catalogue with {len(images)} files.")


if __name__ == "__main__":
    main()
