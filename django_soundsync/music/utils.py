"""Helper utilities for SoundSync media validation, duration parsing, and serialization."""

import re
import struct
from pathlib import Path
from typing import Any

from django.conf import settings

from .models import Playlist, Song

ALLOWED_AUDIO_EXTENSIONS = {".mp3", ".wav"}
ALLOWED_COVER_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_MEDIA_FOLDERS = {"audio", "covers"}
SAFE_FILENAME_RE = re.compile(r"^[a-fA-F0-9]{32}\.(mp3|wav|jpg|jpeg|png|webp)$")

COVER_THEME_CYCLE = [
    "violet-obsidian",
    "cobalt-midnight",
    "indigo-slate",
    "obsidian-blue",
    "violet",
    "indigo",
    "cobalt",
    "slate",
    "pearl",
]


def parse_wav_duration_seconds(data: bytes) -> int:
    """Parse duration in seconds from a RIFF/WAVE header without external deps."""
    if len(data) < 44:
        return 0
    if data[0:4] != b"RIFF" or data[8:12] != b"WAVE":
        return 0

    offset = 12
    byte_rate = 0
    data_size = 0
    total_len = len(data)

    while offset + 8 <= total_len:
        chunk_id = data[offset : offset + 4]
        chunk_size = struct.unpack_from("<I", data, offset + 4)[0]
        if chunk_id == b"fmt " and offset + 20 <= total_len:
            byte_rate = struct.unpack_from("<I", data, offset + 16)[0]
        elif chunk_id == b"data":
            data_size = chunk_size
            break
        offset += 8 + chunk_size + (chunk_size % 2)

    if byte_rate <= 0 or data_size <= 0:
        return 0
    return max(1, round(data_size / byte_rate))


def pick_cover_theme(title: str) -> str:
    seed = sum(ord(ch) for ch in title) if title else 0
    return COVER_THEME_CYCLE[seed % len(COVER_THEME_CYCLE)]


def validate_uploaded_audio(uploaded_file) -> tuple[bool, str]:
    ext = Path(uploaded_file.name).suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        return False, "Only MP3 and WAV audio files are supported."
    if uploaded_file.size > settings.MAX_AUDIO_UPLOAD_BYTES:
        return False, "Audio file exceeds the 25 MB limit."
    return True, ext.lstrip(".")


def validate_uploaded_cover(uploaded_file) -> tuple[bool, str]:
    ext = Path(uploaded_file.name).suffix.lower()
    if ext not in ALLOWED_COVER_EXTENSIONS:
        return False, "Cover image must be JPG, PNG, or WebP."
    if uploaded_file.size > settings.MAX_COVER_UPLOAD_BYTES:
        return False, "Cover image exceeds the 5 MB limit."
    return True, ""


def resolve_safe_media_path(folder: str, filename: str) -> Path | None:
    """Resolve a media path strictly confined inside MEDIA_ROOT."""
    if folder not in ALLOWED_MEDIA_FOLDERS or not SAFE_FILENAME_RE.match(filename):
        return None
    base_dir = Path(settings.MEDIA_ROOT).resolve()
    target = (base_dir / folder / filename).resolve()
    if not target.is_relative_to(base_dir):
        return None
    return target


def safe_delete_field_file(field_file) -> None:
    """Delete an uploaded file safely only if it resides inside MEDIA_ROOT."""
    if not field_file or not getattr(field_file, "name", ""):
        return
    base_dir = Path(settings.MEDIA_ROOT).resolve()
    target = (base_dir / field_file.name).resolve()
    if target.is_relative_to(base_dir) and target.is_file():
        target.unlink(missing_ok=True)


def build_media_url(field_file) -> str | None:
    if not field_file or not getattr(field_file, "name", ""):
        return None
    parts = field_file.name.replace("\\", "/").split("/")
    if len(parts) != 2:
        return None
    folder, filename = parts
    if folder not in ALLOWED_MEDIA_FOLDERS or not SAFE_FILENAME_RE.match(filename):
        return None
    return f"/api/media/{folder}/{filename}"


def serialize_song(song: Song) -> dict[str, Any]:
    return {
        "id": song.id,
        "userId": song.user_id,
        "title": song.title,
        "audioUrl": build_media_url(song.audio_file) or "",
        "coverUrl": build_media_url(song.cover_image),
        "coverTheme": song.cover_theme,
        "duration": int(song.duration or 0),
        "fileType": song.file_type,
        "isFeatured": bool(song.is_featured),
        "isSample": bool(song.is_sample),
        "createdAt": song.created_at.isoformat(),
    }


def serialize_playlist(playlist: Playlist, include_songs: bool = False) -> dict[str, Any]:
    items = list(playlist.items.select_related("song").order_by("position", "id"))
    preview_covers: list[str] = []
    for item in items:
        url = build_media_url(item.song.cover_image)
        if url and url not in preview_covers:
            preview_covers.append(url)
        if len(preview_covers) >= 4:
            break

    data: dict[str, Any] = {
        "id": playlist.id,
        "userId": playlist.user_id,
        "name": playlist.name,
        "coverUrl": build_media_url(playlist.cover_image),
        "createdAt": playlist.created_at.isoformat(),
        "songCount": len(items),
        "previewCovers": preview_covers,
    }
    if include_songs:
        data["songs"] = [serialize_song(item.song) for item in items]
    return data
