"""Database models for SoundSync."""

import uuid
from pathlib import Path

from django.conf import settings
from django.db import models


COVER_THEMES = (
    ("violet-obsidian", "Violet Obsidian"),
    ("cobalt-midnight", "Cobalt Midnight"),
    ("indigo-slate", "Indigo Slate"),
    ("obsidian-blue", "Obsidian Blue"),
    ("violet", "Violet"),
    ("indigo", "Indigo"),
    ("cobalt", "Cobalt"),
    ("slate", "Slate"),
    ("pearl", "Pearl"),
)


def audio_upload_path(instance, filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext not in (".mp3", ".wav"):
        ext = ".mp3"
    return f"audio/{uuid.uuid4().hex}{ext}"


def cover_upload_path(instance, filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"):
        ext = ".jpg"
    return f"covers/{uuid.uuid4().hex}{ext}"


class Song(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="songs",
    )
    title = models.CharField(max_length=100)
    audio_file = models.FileField(upload_to=audio_upload_path)
    cover_image = models.FileField(upload_to=cover_upload_path, blank=True, null=True)
    cover_theme = models.CharField(max_length=32, choices=COVER_THEMES, default="violet")
    duration = models.PositiveIntegerField(default=0)
    file_type = models.CharField(max_length=8, default="mp3")
    is_featured = models.BooleanField(default=False)
    is_sample = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "songs"
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return self.title


class Playlist(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="playlists",
    )
    name = models.CharField(max_length=80)
    cover_image = models.FileField(upload_to=cover_upload_path, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "playlists"
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return self.name


class PlaylistSong(models.Model):
    playlist = models.ForeignKey(
        Playlist,
        on_delete=models.CASCADE,
        related_name="items",
    )
    song = models.ForeignKey(
        Song,
        on_delete=models.CASCADE,
        related_name="playlist_links",
    )
    position = models.PositiveIntegerField(default=0)
    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "playlist_songs"
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["playlist", "song"],
                name="playlist_songs_unique_idx",
            )
        ]

    def __str__(self) -> str:
        return f"{self.playlist.name} -> {self.song.title}"
