# SoundSync (Django Edition)

A complete Python/Django + HTML + CSS + JavaScript port of **SoundSync**, mirroring the exact dark-themed layout, player bar, press-and-hold **Let's Go** 10% volume-duck button, account isolation on logout, playlists, search, and MP3/WAV uploads.

## Quick Start (Local)

```bash
cd django_soundsync
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py runserver
```

Then open `http://127.0.0.1:8000/`.

## Database Configuration

- **SQLite (default)**: When `SQL_HOST` in `.env` is empty, Django automatically uses local `db.sqlite3`.
- **PostgreSQL**: Fill in `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME` in `.env`.

## Included Features

- Landing page (`Your Music. Your World.`), Registration, Login, Forgot Password modal, and Logout
- Account-isolated libraries and playback reset on logout/login
- Persistent HTML5 bottom audio player with Play/Pause, Next/Previous, Seek, Volume, Mute, Repeat (`off`/`all`/`one`), Shuffle
- Press-and-hold **Let's Go** button next to volume controls that temporarily lowers volume to `10%` while held and restores the actual volume on release
- MP3 and WAV uploads with optional cover images and HTTP Range audio streaming
- Playlist creation, song add/remove, delete with confirmation, and Play All
