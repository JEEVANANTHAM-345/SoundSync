"""URL routes for the SoundSync music app."""

from django.urls import path

from . import views

urlpatterns = [
    path("", views.landing_view, name="landing"),
    path("login/", views.login_view, name="login"),
    path("register/", views.register_view, name="register"),
    path("logout/", views.logout_view, name="logout"),
    path("dashboard/", views.dashboard_view, name="dashboard"),
    # JSON APIs
    path("api/auth/forgot-password/", views.api_forgot_password, name="api_forgot_password"),
    path("api/songs/", views.api_songs_list, name="api_songs_list"),
    path("api/songs/upload/", views.api_songs_upload, name="api_songs_upload"),
    path("api/songs/<int:song_id>/", views.api_song_delete, name="api_song_delete"),
    path("api/playlists/", views.api_playlists, name="api_playlists"),
    path(
        "api/playlists/<int:playlist_id>/",
        views.api_playlist_detail,
        name="api_playlist_detail",
    ),
    path(
        "api/playlists/<int:playlist_id>/songs/",
        views.api_playlist_add_song,
        name="api_playlist_add_song",
    ),
    path(
        "api/playlists/<int:playlist_id>/songs/<int:song_id>/",
        views.api_playlist_remove_song,
        name="api_playlist_remove_song",
    ),
    path("api/media/<str:folder>/<str:filename>", views.serve_media, name="serve_media"),
]
