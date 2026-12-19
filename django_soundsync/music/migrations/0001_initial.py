"""Initial database migration for SoundSync music models."""

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

import music.models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="Playlist",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("name", models.CharField(max_length=80)),
                (
                    "cover_image",
                    models.FileField(
                        blank=True,
                        null=True,
                        upload_to=music.models.cover_upload_path,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="playlists",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "db_table": "playlists",
                "ordering": ["-created_at", "-id"],
            },
        ),
        migrations.CreateModel(
            name="Song",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("title", models.CharField(max_length=100)),
                ("audio_file", models.FileField(upload_to=music.models.audio_upload_path)),
                (
                    "cover_image",
                    models.FileField(
                        blank=True,
                        null=True,
                        upload_to=music.models.cover_upload_path,
                    ),
                ),
                (
                    "cover_theme",
                    models.CharField(
                        choices=[
                            ("violet-obsidian", "Violet Obsidian"),
                            ("cobalt-midnight", "Cobalt Midnight"),
                            ("indigo-slate", "Indigo Slate"),
                            ("obsidian-blue", "Obsidian Blue"),
                            ("violet", "Violet"),
                            ("indigo", "Indigo"),
                            ("cobalt", "Cobalt"),
                            ("slate", "Slate"),
                            ("pearl", "Pearl"),
                        ],
                        default="violet",
                        max_length=32,
                    ),
                ),
                ("duration", models.PositiveIntegerField(default=0)),
                ("file_type", models.CharField(default="mp3", max_length=8)),
                ("is_featured", models.BooleanField(default=False)),
                ("is_sample", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="songs",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "db_table": "songs",
                "ordering": ["-created_at", "-id"],
            },
        ),
        migrations.CreateModel(
            name="PlaylistSong",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("position", models.PositiveIntegerField(default=0)),
                ("added_at", models.DateTimeField(auto_now_add=True)),
                (
                    "playlist",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="items",
                        to="music.playlist",
                    ),
                ),
                (
                    "song",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="playlist_links",
                        to="music.song",
                    ),
                ),
            ],
            options={
                "db_table": "playlist_songs",
                "ordering": ["position", "id"],
            },
        ),
        migrations.AddConstraint(
            model_name="playlistsong",
            constraint=models.UniqueConstraint(
                fields=("playlist", "song"),
                name="playlist_songs_unique_idx",
            ),
        ),
    ]
