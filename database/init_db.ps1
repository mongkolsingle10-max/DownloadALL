# Initializes database/release_app.db from database/schema.sql and seeds sample SOPPOS POS data
param(
    [switch]$Reset
)

$ErrorActionPreference = "Stop"
$DbDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$SchemaPath = Join-Path $DbDir "schema.sql"
$SeedPath = Join-Path $DbDir "seed_data.json"
$DbPath = Join-Path $DbDir "release_app.db"
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

. (Join-Path $DbDir "sqlite_helper.ps1")

if ($Reset -and (Test-Path $DbPath)) {
    Remove-Item $DbPath -Force
    foreach ($ext in @("-wal", "-shm")) {
        if (Test-Path ($DbPath + $ext)) { Remove-Item ($DbPath + $ext) -Force }
    }
    Write-Host "Removed existing database for clean reset." -ForegroundColor Yellow
}

$schemaSql = [System.IO.File]::ReadAllText($SchemaPath, $Utf8NoBom)
[SqliteNative]::ExecScript($DbPath, $schemaSql)

$seededRows = [SqliteNative]::Query($DbPath, "SELECT value FROM app_meta WHERE key = 'initial_seeded' LIMIT 1;", $null)
$alreadySeeded = ($seededRows.Count -gt 0 -and $seededRows[0]["value"] -eq "1")
$existingCount = ([SqliteNative]::Query($DbPath, "SELECT COUNT(*) AS cnt FROM releases;", $null))[0]["cnt"]

if (-not $alreadySeeded -and $existingCount -eq 0 -and (Test-Path $SeedPath)) {
    $seedJson = [System.IO.File]::ReadAllText($SeedPath, $Utf8NoBom)
    $seed = $seedJson | ConvertFrom-Json

    foreach ($m in $seed.media_files) {
        $p = New-SqlParams @{
            id          = [string]$m.id
            name        = [string]$m.name
            size_bytes  = [long]$m.size_bytes
            size_label  = [string]$m.size_label
            uploaded_at = [string]$m.uploaded_at
        }
        [SqliteNative]::ExecuteNonQuery($DbPath, @"
INSERT OR IGNORE INTO media_files (id, name, stored_name, url, mime_type, size_bytes, size_label, is_seed, uploaded_at)
VALUES (@id, @name, '', '', 'application/octet-stream', @size_bytes, @size_label, 1, @uploaded_at);
"@, $p) | Out-Null
    }

    foreach ($r in $seed.releases) {
        $mediaId = if ([string]::IsNullOrEmpty($r.media_file_id)) { $null } else { [string]$r.media_file_id }
        $p = New-SqlParams @{
            id             = [string]$r.id
            app_name       = [string]$r.app_name
            platform       = [string]$r.platform
            version_name   = [string]$r.version_name
            version_code   = [string]$r.version_code
            release_date   = [string]$r.release_date
            min_os_version = [string]$r.min_os_version
            download_url   = [string]$r.download_url
            file_size      = [string]$r.file_size
            media_file_id  = $mediaId
            file_name      = [string]$r.file_name
            notes_en       = [string]$r.notes_en
            notes_km       = [string]$r.notes_km
            notes_vi       = [string]$r.notes_vi
            notes_zh       = [string]$r.notes_zh
            notes_lo       = [string]$r.notes_lo
            force_update   = [long]$r.force_update
            created_at     = [string]$r.created_at
            updated_at     = [string]$r.updated_at
        }
        [SqliteNative]::ExecuteNonQuery($DbPath, @"
INSERT OR IGNORE INTO releases (
    id, app_name, platform, version_name, version_code, release_date,
    min_os_version, download_url, file_size, media_file_id, file_name,
    notes_en, notes_km, notes_vi, notes_zh, notes_lo,
    force_update, created_at, updated_at
) VALUES (
    @id, @app_name, @platform, @version_name, @version_code, @release_date,
    @min_os_version, @download_url, @file_size, @media_file_id, @file_name,
    @notes_en, @notes_km, @notes_vi, @notes_zh, @notes_lo,
    @force_update, @created_at, @updated_at
);
"@, $p) | Out-Null
    }

    [SqliteNative]::ExecuteNonQuery($DbPath, "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('initial_seeded', '1');", $null) | Out-Null
    Write-Host "Created SQLite database and seeded $($seed.releases.Count) releases + $($seed.media_files.Count) media_files at $DbPath" -ForegroundColor Green
} else {
    if (-not $alreadySeeded) {
        [SqliteNative]::ExecuteNonQuery($DbPath, "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('initial_seeded', '1');", $null) | Out-Null
    }
    Write-Host "SQLite database ready ($existingCount releases) at $DbPath" -ForegroundColor Cyan
}
