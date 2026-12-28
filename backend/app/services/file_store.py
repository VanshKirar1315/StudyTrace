"""Uploaded files on disk. Names are random, types are checked from the content."""

import uuid
import zipfile
from io import BytesIO
from pathlib import Path

from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError

from app.core.config import get_settings

MAX_BYTES = 10 * 1024 * 1024
IMAGES = {".png": "PNG", ".jpg": "JPEG", ".jpeg": "JPEG", ".webp": "WEBP", ".gif": "GIF"}
OFFICE = {".docx": "word/", ".pptx": "ppt/", ".xlsx": "xl/"}
TEXT = {".txt", ".md", ".csv"}
DOCUMENTS = {".pdf", *OFFICE, *TEXT}
VIDEOS = {".mp4", ".webm", ".mov"}
AUDIO = {".webm", ".ogg", ".m4a", ".mp4"}
MAX_VIDEO_BYTES = 25 * 1024 * 1024
ALLOWED = "PDF, PNG, JPG, WebP, GIF, Word, PowerPoint, Excel, TXT, MD or CSV"


def folder() -> Path:
    path = Path(get_settings().upload_dir).resolve()
    path.mkdir(parents=True, exist_ok=True)
    return path


def clean_name(name: str) -> str:
    name = name.replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(c for c in name if c.isprintable()).strip()
    stem, suffix = Path(name).stem[:150], Path(name).suffix.lower()
    return f"{stem}{suffix}"


def _matches(suffix: str, data: bytes) -> bool:
    try:
        if suffix == ".pdf":
            return data.startswith(b"%PDF-")
        if suffix in IMAGES:
            Image.open(BytesIO(data), formats=[IMAGES[suffix]]).verify()
            return True
        if suffix in OFFICE:
            names = zipfile.ZipFile(BytesIO(data)).namelist()
            return any(n.startswith(OFFICE[suffix]) for n in names)
        if suffix in {".mp4", ".mov", ".m4a"}:
            return data[4:8] == b"ftyp"
        if suffix == ".webm":
            return data.startswith(b"\x1a\x45\xdf\xa3")
        if suffix == ".ogg":
            return data.startswith(b"OggS")
        if suffix in TEXT:
            data.decode("utf-8")
            return b"\x00" not in data
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, zipfile.BadZipFile,
            Image.DecompressionBombError):
        return False
    return False


def check(name: str, data: bytes, suffixes: set[str] | None = None, limit: int = MAX_BYTES,
          label: str = ALLOWED) -> None:
    if not data:
        raise HTTPException(422, "That file is empty.")
    if len(data) > limit:
        raise HTTPException(413, f"Choose a file under {limit // (1024 * 1024)} MB.")
    suffix = Path(name).suffix.lower()
    if suffix not in (suffixes or DOCUMENTS | set(IMAGES)) or not _matches(suffix, data):
        raise HTTPException(415, f"Use a {label} file that matches its extension.")


def save(data: bytes) -> str:
    stored = uuid.uuid4().hex
    (folder() / stored).write_bytes(data)
    return stored


def path_of(stored: str) -> Path:
    return folder() / stored


def remove(stored: str) -> None:
    if stored:
        path_of(stored).unlink(missing_ok=True)