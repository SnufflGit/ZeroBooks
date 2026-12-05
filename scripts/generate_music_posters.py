import subprocess
from pathlib import Path

import imageio_ffmpeg


ROOT = Path(__file__).resolve().parents[1]
MUSIC_DIR = ROOT / "Zero" / "Music"
POSTER_DIR = MUSIC_DIR / "posters"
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
        raise FileNotFoundError("Music directory not found")

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    tracks = sorted(
        path
        for path in MUSIC_DIR.rglob("*")
        if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS
    )

    for track in tracks:
        relative_path = track.relative_to(MUSIC_DIR)
        poster = POSTER_DIR / f"{relative_path.as_posix()}.jpg"
        poster.parent.mkdir(parents=True, exist_ok=True)
        result = subprocess.run(
            [
                ffmpeg,
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(track),
                "-map",
                "0:v:0",
                "-frames:v",
                "1",
                "-q:v",
                "3",
                str(poster),
            ],
            capture_output=True,
        )
        if result.returncode == 0 and poster.exists():
            print(f"Generated cover: {poster.relative_to(ROOT)}")
        elif poster.exists():
            poster.unlink()


if __name__ == "__main__":
    main()
