import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
VIDEO_DIR = ROOT / "Zero" / "Video"
SUPPORTED_EXTENSIONS = {".mp4", ".m4v", ".ogv", ".ogg", ".webm"}


def main():
    if not VIDEO_DIR.is_dir():
        raise FileNotFoundError(f"Video directory not found: {VIDEO_DIR}")

    videos = sorted(
        path.relative_to(ROOT).as_posix()
        for path in VIDEO_DIR.rglob("*")
        if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS
    )
    catalog_path = VIDEO_DIR / "catalog.json"
    catalog_path.write_text(
        json.dumps({"files": videos}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"{VIDEO_DIR.relative_to(ROOT)}: generated catalogue with {len(videos)} files.")


if __name__ == "__main__":
    main()
