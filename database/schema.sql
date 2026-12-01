-- Release App Management - SQLite Database Schema
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS app_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_files (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    stored_name TEXT DEFAULT '',
    url         TEXT DEFAULT '',
    mime_type   TEXT DEFAULT 'application/octet-stream',
    size_bytes  INTEGER NOT NULL DEFAULT 0,
    size_label  TEXT DEFAULT '',
    is_seed     INTEGER NOT NULL DEFAULT 0 CHECK (is_seed IN (0, 1)),
    uploaded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS releases (
    id             TEXT PRIMARY KEY,
    app_name       TEXT NOT NULL,
    platform       TEXT NOT NULL CHECK (platform IN ('ANDROID', 'WINDOWS', 'IOS', 'MACOS', 'LINUX', 'WEB')),
    version_name   TEXT NOT NULL,
    version_code   TEXT DEFAULT '',
    release_date   TEXT DEFAULT '',
    min_os_version TEXT DEFAULT '',
    download_url   TEXT DEFAULT '',
    file_size      TEXT DEFAULT '',
    media_file_id  TEXT NULL,
    file_name      TEXT DEFAULT '',
    notes_en       TEXT DEFAULT '',
    notes_km       TEXT DEFAULT '',
    notes_vi       TEXT DEFAULT '',
    notes_zh       TEXT DEFAULT '',
    notes_lo       TEXT DEFAULT '',
    force_update   INTEGER NOT NULL DEFAULT 0 CHECK (force_update IN (0, 1)),
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL,
    FOREIGN KEY (media_file_id) REFERENCES media_files(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_releases_platform ON releases(platform);
CREATE INDEX IF NOT EXISTS idx_releases_created_at ON releases(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_releases_app_version ON releases(app_name, version_name);
CREATE INDEX IF NOT EXISTS idx_media_uploaded_at ON media_files(uploaded_at DESC);
