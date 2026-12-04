from pathlib import Path

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parents[1]
IMAGE_ROOTS = (
    (ROOT / "assets" / "images", ROOT / "assets" / "thumbnails"),
    (ROOT / "Zero" / "images", ROOT / "Zero" / "thumbnails"),
)
SUPPORTED_EXTENSIONS = {".bmp", ".gif", ".jpeg", ".jpg", ".png", ".webp"}
THUMBNAIL_SIZE = (480, 360)


def output_path_for(source_path, source_dir, output_dir):
    relative_path = source_path.relative_to(source_dir)
    return output_dir / relative_path.parent / f"{relative_path.name}.webp"


def generate_thumbnail(source_path, target_path):
    target_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(source_path) as source:
        source.seek(0)
        image = ImageOps.exif_transpose(source)
        has_alpha = "A" in image.getbands() or "transparency" in image.info
        image = image.convert("RGBA" if has_alpha else "RGB")
        image.thumbnail(THUMBNAIL_SIZE, Image.Resampling.LANCZOS)
        image.save(target_path, "WEBP", quality=82, method=6)


def remove_stale_thumbnails(output_dir, expected_paths):
    if not output_dir.exists():
        return 0

    removed = 0
    for path in output_dir.rglob("*.webp"):
        if path not in expected_paths:
            path.unlink()
            removed += 1

    directories = sorted(
        (path for path in output_dir.rglob("*") if path.is_dir()),
        key=lambda path: len(path.parts),
        reverse=True,
    )
    for directory in directories:
        if not any(directory.iterdir()):
            directory.rmdir()

    return removed


def main():
    for source_dir, output_dir in IMAGE_ROOTS:
        if not source_dir.is_dir():
            raise FileNotFoundError(f"Image source directory not found: {source_dir}")

        source_paths = sorted(
            path
            for path in source_dir.rglob("*")
            if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS
        )
        expected_paths = set()

        for source_path in source_paths:
            target_path = output_path_for(source_path, source_dir, output_dir)
            generate_thumbnail(source_path, target_path)
            expected_paths.add(target_path)

        removed = remove_stale_thumbnails(output_dir, expected_paths)
        print(
            f"{source_dir.relative_to(ROOT)}: generated {len(expected_paths)} thumbnails; "
            f"removed {removed} stale thumbnails."
        )


if __name__ == "__main__":
    main()
