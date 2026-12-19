"""Views and JSON API endpoints for SoundSync."""

import json
import mimetypes
import re
from pathlib import Path

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.db.models import Max, Q
from django.http import FileResponse, HttpResponse, JsonResponse, StreamingHttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from .forms import LoginForm, RegisterForm
from .models import Playlist, PlaylistSong, Song
from .utils import (
    parse_wav_duration_seconds,
    pick_cover_theme,
    resolve_safe_media_path,
    safe_delete_field_file,
    serialize_playlist,
    serialize_song,
    validate_uploaded_audio,
    validate_uploaded_cover,
)

User = get_user_model()
RANGE_HEADER_RE = re.compile(r"bytes=(\d*)-(\d*)")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _json_body(request) -> dict:
    try:
        payload = json.loads(request.body.decode("utf-8"))
        return payload if isinstance(payload, dict) else {}
    except (UnicodeDecodeError, json.JSONDecodeError):
        return {}


def _visible_songs_qs(user):
    if user.is_authenticated:
        return Song.objects.filter(Q(user=user) | Q(is_sample=True)).order_by("-created_at", "-id")
    return Song.objects.filter(is_sample=True).order_by("-created_at", "-id")


@ensure_csrf_cookie
def landing_view(request):
    songs = list(_visible_songs_qs(request.user))
    showcase = sorted(
        songs,
        key=lambda s: ((2 if s.is_featured else 0) + (1 if s.cover_image else 0)),
        reverse=True,
    )[:4]
    return render(
        request,
        "landing.html",
        {
            "showcase_songs": [serialize_song(s) for s in showcase],
            "page_title": "SoundSync — Your Music. Your World.",
        },
    )


@ensure_csrf_cookie
@require_http_methods(["GET", "POST"])
def login_view(request):
    if request.user.is_authenticated:
        return redirect("dashboard")

    field_errors = {}
    form_error = ""
    email_val = ""

    if request.method == "POST":
        email_val = request.POST.get("email", "").strip()
        form = LoginForm(request.POST)
        if not form.is_valid():
            for field, msgs in form.errors.items():
                field_errors[field] = msgs[0]
        else:
            email = form.cleaned_data["email"]
            password = form.cleaned_data["password"]
            account = User.objects.filter(email__iexact=email).first()
            user = authenticate(
                request,
                username=account.username if account else "",
                password=password,
            )
            if user is None:
                form_error = "Invalid email or password."
            else:
                login(request, user)
                return redirect("dashboard")

    return render(
        request,
        "auth/login.html",
        {
            "page_title": "Login — SoundSync",
            "field_errors": field_errors,
            "form_error": form_error,
            "email_value": email_val,
        },
    )


@ensure_csrf_cookie
@require_http_methods(["GET", "POST"])
def register_view(request):
    if request.user.is_authenticated:
        return redirect("dashboard")

    field_errors = {}
    form_error = ""
    username_val = ""
    email_val = ""

    if request.method == "POST":
        username_val = request.POST.get("username", "").strip()
        email_val = request.POST.get("email", "").strip()
        form = RegisterForm(request.POST)
        if not form.is_valid():
            for field, msgs in form.errors.items():
                field_errors[field] = msgs[0]
        else:
            user = User.objects.create_user(
                username=form.cleaned_data["username"],
                email=form.cleaned_data["email"],
                password=form.cleaned_data["password"],
            )
            login(request, user)
            return redirect("dashboard")

    return render(
        request,
        "auth/register.html",
        {
            "page_title": "Register — SoundSync",
            "field_errors": field_errors,
            "form_error": form_error,
            "username_value": username_val,
            "email_value": email_val,
        },
    )


@require_POST
def logout_view(request):
    logout(request)
    if request.headers.get("X-Requested-With") == "XMLHttpRequest" or (
        request.content_type and "application/json" in request.content_type
    ):
        return JsonResponse({"ok": True, "message": "You have been logged out."})
    return redirect("landing")


@ensure_csrf_cookie
def dashboard_view(request):
    songs_data = [serialize_song(s) for s in _visible_songs_qs(request.user)]
    playlists_data = []
    user_data = None
    if request.user.is_authenticated:
        user_data = {
            "id": request.user.id,
            "username": request.user.username,
            "email": request.user.email,
        }
        playlists_qs = Playlist.objects.filter(user=request.user).order_by("-created_at", "-id")
        playlists_data = [serialize_playlist(p) for p in playlists_qs]

    initial_section = request.GET.get("section", "home")
    if initial_section not in ("home", "library", "playlists", "recent"):
        initial_section = "home"

    initial_song_id = request.GET.get("play", "")
    initial_state = {
        "user": user_data,
        "songs": songs_data,
        "playlists": playlists_data,
        "initialSection": initial_section,
        "initialPlayId": int(initial_song_id) if initial_song_id.isdigit() else None,
    }
    return render(
        request,
        "dashboard.html",
        {
            "page_title": "Dashboard — SoundSync",
            "user_data": user_data,
            "initial_state": initial_state,
        },
    )


@require_POST
def api_forgot_password(request):
    payload = _json_body(request)
    email = str(payload.get("email", "")).strip().lower()
    if not email or not EMAIL_RE.match(email):
        return JsonResponse({"error": "Enter a valid email address."}, status=400)
    return JsonResponse(
        {
            "message": (
                "If an account exists for that email address, password reset "
                "instructions have been queued."
            )
        }
    )


@require_GET
def api_songs_list(request):
    query = request.GET.get("q", "").strip()
    qs = _visible_songs_qs(request.user)
    if query:
        qs = qs.filter(title__icontains=query)
    return JsonResponse({"songs": [serialize_song(s) for s in qs]})


@require_POST
def api_songs_upload(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Please sign in to upload music."}, status=401)

    title = request.POST.get("title", "").strip()
    if not title:
        return JsonResponse({"error": "Song title is required."}, status=400)
    if len(title) > 100:
        return JsonResponse({"error": "Song title must be 100 characters or fewer."}, status=400)

    audio_file = request.FILES.get("audio")
    if not audio_file:
        return JsonResponse({"error": "Please choose an MP3 or WAV audio file."}, status=400)
    audio_ok, audio_info = validate_uploaded_audio(audio_file)
    if not audio_ok:
        return JsonResponse({"error": audio_info}, status=400)
    file_type = audio_info

    cover_file = request.FILES.get("cover")
    if cover_file:
        cover_ok, cover_err = validate_uploaded_cover(cover_file)
        if not cover_ok:
            return JsonResponse({"error": cover_err}, status=400)

    duration = 0
    raw_duration = request.POST.get("duration", "").strip()
    if raw_duration.isdigit():
        duration = max(0, min(86400, int(raw_duration)))
    if duration == 0 and file_type == "wav":
        header_bytes = audio_file.read(256 * 1024)
        audio_file.seek(0)
        duration = parse_wav_duration_seconds(header_bytes)

    song = Song.objects.create(
        user=request.user,
        title=title,
        audio_file=audio_file,
        cover_image=cover_file if cover_file else None,
        cover_theme=pick_cover_theme(title),
        duration=duration,
        file_type=file_type,
        is_featured=False,
        is_sample=False,
    )
    return JsonResponse({"song": serialize_song(song)}, status=201)


@require_http_methods(["DELETE"])
def api_song_delete(request, song_id: int):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)
    song = get_object_or_404(Song, id=song_id)
    if song.user_id != request.user.id:
        return JsonResponse({"error": "You can only delete your own songs."}, status=403)
    safe_delete_field_file(song.audio_file)
    safe_delete_field_file(song.cover_image)
    song.delete()
    return JsonResponse({"ok": True})


@require_http_methods(["GET", "POST"])
def api_playlists(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)

    if request.method == "GET":
        playlists = Playlist.objects.filter(user=request.user).order_by("-created_at", "-id")
        return JsonResponse({"playlists": [serialize_playlist(p) for p in playlists]})

    name = request.POST.get("name", "").strip()
    cover_file = request.FILES.get("cover")
    if not name and request.content_type and "application/json" in request.content_type:
        name = str(_json_body(request).get("name", "")).strip()

    if not name:
        return JsonResponse({"error": "Playlist name is required."}, status=400)
    if len(name) > 80:
        return JsonResponse({"error": "Playlist name must be 80 characters or fewer."}, status=400)

    if cover_file:
        cover_ok, cover_err = validate_uploaded_cover(cover_file)
        if not cover_ok:
            return JsonResponse({"error": cover_err}, status=400)

    playlist = Playlist.objects.create(
        user=request.user,
        name=name,
        cover_image=cover_file if cover_file else None,
    )
    return JsonResponse({"playlist": serialize_playlist(playlist)}, status=201)


@require_http_methods(["GET", "DELETE"])
def api_playlist_detail(request, playlist_id: int):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)
    playlist = get_object_or_404(Playlist, id=playlist_id, user=request.user)

    if request.method == "DELETE":
        safe_delete_field_file(playlist.cover_image)
        playlist.delete()
        return JsonResponse({"ok": True})

    return JsonResponse({"playlist": serialize_playlist(playlist, include_songs=True)})


@require_POST
def api_playlist_add_song(request, playlist_id: int):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)
    playlist = get_object_or_404(Playlist, id=playlist_id, user=request.user)
    payload = _json_body(request)
    raw_song_id = payload.get("songId")
    if isinstance(raw_song_id, bool) or not isinstance(raw_song_id, int):
        return JsonResponse({"error": "A valid song ID is required."}, status=400)

    song = get_object_or_404(
        Song.objects.filter(Q(user=request.user) | Q(is_sample=True)),
        id=raw_song_id,
    )
    if not PlaylistSong.objects.filter(playlist=playlist, song=song).exists():
        max_pos = (
            PlaylistSong.objects.filter(playlist=playlist).aggregate(Max("position"))[
                "position__max"
            ]
            or 0
        )
        PlaylistSong.objects.create(playlist=playlist, song=song, position=max_pos + 1)

    return JsonResponse({"playlist": serialize_playlist(playlist, include_songs=True)})


@require_http_methods(["DELETE"])
def api_playlist_remove_song(request, playlist_id: int, song_id: int):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)
    playlist = get_object_or_404(Playlist, id=playlist_id, user=request.user)
    PlaylistSong.objects.filter(playlist=playlist, song_id=song_id).delete()
    return JsonResponse({"playlist": serialize_playlist(playlist, include_songs=True)})


def _iter_file_range(file_path: Path, start: int, length: int, chunk_size: int = 64 * 1024):
    with file_path.open("rb") as fh:
        fh.seek(start)
        remaining = length
        while remaining > 0:
            chunk = fh.read(min(chunk_size, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


@require_GET
def serve_media(request, folder: str, filename: str):
    target = resolve_safe_media_path(folder, filename)
    if target is None or not target.is_file():
        return HttpResponse(status=404)

    rel_name = f"{folder}/{filename}"
    song_match = Song.objects.filter(
        Q(audio_file=rel_name) | Q(cover_image=rel_name)
    ).first()
    if song_match is not None:
        if not song_match.is_sample and (
            not request.user.is_authenticated or song_match.user_id != request.user.id
        ):
            return HttpResponse(status=403)
    else:
        playlist_match = Playlist.objects.filter(cover_image=rel_name).first()
        if playlist_match is not None and (
            not request.user.is_authenticated or playlist_match.user_id != request.user.id
        ):
            return HttpResponse(status=403)

    content_type, _ = mimetypes.guess_type(str(target))
    if not content_type:
        content_type = "application/octet-stream"

    file_size = target.stat().st_size
    range_header = request.headers.get("Range")

    if folder == "audio" and range_header:
        match = RANGE_HEADER_RE.match(range_header.strip())
        if match:
            start_str, end_str = match.groups()
            start = int(start_str) if start_str else 0
            end = int(end_str) if end_str else file_size - 1
            if start >= file_size or end < start:
                response = HttpResponse(status=416)
                response["Content-Range"] = f"bytes */{file_size}"
                return response
            end = min(end, file_size - 1)
            length = end - start + 1
            response = StreamingHttpResponse(
                _iter_file_range(target, start, length),
                status=206,
                content_type=content_type,
            )
            response["Content-Length"] = str(length)
            response["Content-Range"] = f"bytes {start}-{end}/{file_size}"
            response["Accept-Ranges"] = "bytes"
            return response

    response = FileResponse(target.open("rb"), content_type=content_type)
    response["Content-Length"] = str(file_size)
    if folder == "audio":
        response["Accept-Ranges"] = "bytes"
    return response
