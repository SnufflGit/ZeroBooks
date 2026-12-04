import subprocess
from pathlib import Path

import imageio_ffmpeg


ROOT = Path(__file__).resolve().parents[1]
VIDEO_DIR = ROOT / "Zero" / "Video"
POSTER_DIR = VIDEO_DIR / "posters"
SUPPORTED_EXTENSIONS = {".mp4", ".m4v", ".ogv", ".ogg", ".webm"}


def main():
    if not VIDEO_DIR.is_dir():
        raise FileNotFoundError(f"Video directory not found: {VIDEO_DIR}")

    videos = sorted(
        path
        for path in VIDEO_DIR.rglob("*")
        if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS
    )
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()

    for video in videos:
        relative_path = video.relative_to(VIDEO_DIR)
        poster = POSTER_DIR / f"{relative_path.as_posix()}.jpg"
        poster.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                ffmpeg,
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(video),
                "-frames:v",
                "1",
                "-vf",
                "scale=640:-2",
                "-q:v",
                "3",
                str(poster),
            ],
            check=True,
        )
        print(f"Generated poster: {poster.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
