from django.contrib import admin

from .models import Playlist, PlaylistSong, Song


@admin.register(Song)
class SongAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "user", "file_type", "duration", "is_featured", "created_at")
    search_fields = ("title",)
    list_filter = ("file_type", "is_featured", "is_sample")


@admin.register(Playlist)
class PlaylistAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "user", "created_at")
    search_fields = ("name",)


@admin.register(PlaylistSong)
class PlaylistSongAdmin(admin.ModelAdmin):
    list_display = ("id", "playlist", "song", "position", "added_at")
