import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MUSIC_DIR = ROOT / "Zero" / "Music"
SUPPORTED_EXTENSIONS = {
    ".aac",
    ".flac",
    ".m4a",
    ".mp3",
    ".oga",
    ".ogg",
    ".opus",
    ".wav",
}


def main():
    if not MUSIC_DIR.is_dir():
        raise FileNotFoundError(f"Music directory not found: {MUSIC_DIR}")

    tracks = sorted(
        path.relative_to(ROOT).as_posix()
        for path in MUSIC_DIR.rglob("*")
        if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS
    )
    catalog_path = MUSIC_DIR / "catalog.json"
    catalog_path.write_text(
        json.dumps({"files": tracks}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"{MUSIC_DIR.relative_to(ROOT)}: generated catalogue with {len(tracks)} tracks.")


if __name__ == "__main__":
    main()
