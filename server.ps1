# Zero-dependency PowerShell HTTP Server & SQLite REST API for Release App Management
param(
    [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DbDir = Join-Path $RootDir "database"
$DbPath = Join-Path $DbDir "release_app.db"
$UploadsDir = Join-Path $RootDir "uploads"

if (-not (Test-Path $UploadsDir)) { New-Item -ItemType Directory -Path $UploadsDir | Out-Null }

# Load native SQLite wrapper and ensure database/release_app.db is initialized
. (Join-Path $DbDir "sqlite_helper.ps1")
& (Join-Path $DbDir "init_db.ps1")

function Get-MimeType($path) {
    switch ([System.IO.Path]::GetExtension($path).ToLower()) {
        ".html" { "text/html; charset=utf-8" }
        ".css"  { "text/css; charset=utf-8" }
        ".js"   { "application/javascript; charset=utf-8" }
        ".json" { "application/json; charset=utf-8" }
        ".svg"  { "image/svg+xml" }
        ".png"  { "image/png" }
        ".jpg"  { "image/jpeg" }
        ".ico"  { "image/x-icon" }
        ".apk"  { "application/vnd.android.package-archive" }
        ".zip"  { "application/zip" }
        ".ipa"  { "application/octet-stream" }
        default { "application/octet-stream" }
    }
}

function Format-ByteSize([long]$bytes) {
    if ($bytes -le 0) { return "" }
    if ($bytes -lt 1024) { return "$bytes B" }
    if ($bytes -lt 1048576) { return ("{0:0.#} KB" -f ($bytes / 1024.0)) }
    if ($bytes -lt 1073741824) { return ("{0:0.#} MB" -f ($bytes / 1048576.0)) }
    return ("{0:0.##} GB" -f ($bytes / 1073741824.0))
}

function Write-JsonResponse($response, $jsonString, $statusCode = 200) {
    $response.StatusCode = $statusCode
    $response.ContentType = "application/json; charset=utf-8"
    $response.Headers.Add("Cache-Control", "no-store")
    $bytes = $Utf8NoBom.GetBytes($jsonString)
    $response.ContentLength64 = $bytes.Length
    $response.OutputStream.Write($bytes, 0, $bytes.Length)
    $response.OutputStream.Close()
}

function ConvertTo-JsonArray($items) {
    if ($null -eq $items -or $items.Count -eq 0) { return "[]" }
    return (ConvertTo-Json -InputObject @($items) -Depth 6 -Compress)
}

function Read-RequestBodyString($request) {
    $reader = New-Object System.IO.StreamReader($request.InputStream, $Utf8NoBom)
    $body = $reader.ReadToEnd()
    $reader.Close()
    return $body
}

function Read-RequestBodyBytes($request) {
    $ms = New-Object System.IO.MemoryStream
    $request.InputStream.CopyTo($ms)
    $bytes = $ms.ToArray()
    $ms.Close()
    return $bytes
}

function Map-ReleaseRow($row) {
    return [ordered]@{
        id           = [string]$row["id"]
        appName      = [string]$row["app_name"]
        platform     = [string]$row["platform"]
        versionName  = [string]$row["version_name"]
        versionCode  = if ($null -ne $row["version_code"]) { [string]$row["version_code"] } else { "" }
        releaseDate  = if ($null -ne $row["release_date"]) { [string]$row["release_date"] } else { "" }
        minOsVersion = if ($null -ne $row["min_os_version"]) { [string]$row["min_os_version"] } else { "" }
        downloadUrl  = if ($null -ne $row["download_url"]) { [string]$row["download_url"] } else { "" }
        fileSize     = if ($null -ne $row["file_size"]) { [string]$row["file_size"] } else { "" }
        fileId       = if ($null -ne $row["media_file_id"]) { [string]$row["media_file_id"] } else { "" }
        fileName     = if ($null -ne $row["file_name"]) { [string]$row["file_name"] } else { "" }
        notesEn      = if ($null -ne $row["notes_en"]) { [string]$row["notes_en"] } else { "" }
        notesKm      = if ($null -ne $row["notes_km"]) { [string]$row["notes_km"] } else { "" }
        notesVi      = if ($null -ne $row["notes_vi"]) { [string]$row["notes_vi"] } else { "" }
        notesZh      = if ($null -ne $row["notes_zh"]) { [string]$row["notes_zh"] } else { "" }
        notesLo      = if ($null -ne $row["notes_lo"]) { [string]$row["notes_lo"] } else { "" }
        forceUpdate  = ([long]$row["force_update"] -eq 1)
        createdAt    = [string]$row["created_at"]
        updatedAt    = [string]$row["updated_at"]
    }
}

function Map-MediaRow($row) {
    return [ordered]@{
        id         = [string]$row["id"]
        name       = [string]$row["name"]
        storedName = if ($null -ne $row["stored_name"]) { [string]$row["stored_name"] } else { "" }
        url        = if ($null -ne $row["url"]) { [string]$row["url"] } else { "" }
        mimeType   = if ($null -ne $row["mime_type"]) { [string]$row["mime_type"] } else { "application/octet-stream" }
        sizeBytes  = [long]$row["size_bytes"]
        sizeLabel  = if ($null -ne $row["size_label"]) { [string]$row["size_label"] } else { "" }
        isSeed     = ([long]$row["is_seed"] -eq 1)
        uploadedAt = [string]$row["uploaded_at"]
    }
}

function Resolve-ValidMediaId($candidateId) {
    if ([string]::IsNullOrWhiteSpace($candidateId)) { return $null }
    $rows = [SqliteNative]::Query($DbPath, "SELECT id FROM media_files WHERE id = @id LIMIT 1;", (New-SqlParams @{ id = [string]$candidateId }))
    if ($rows.Count -gt 0) { return [string]$candidateId }
    return $null
}

$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "Release App Management server running at $prefix" -ForegroundColor Green
Write-Host "SQLite Database: $DbPath (SQLite $([SqliteNative]::GetVersion()))" -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop." -ForegroundColor Gray

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        $method = $request.HttpMethod
        $rawPath = $request.Url.AbsolutePath

        try {
            $response.Headers.Add("Access-Control-Allow-Origin", "*")
            $response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
            $response.Headers.Add("Access-Control-Allow-Headers", "Content-Type, X-File-Name, X-File-Size, X-File-Type, X-GitHub-Token, X-Upload-Url")

            if ($method -eq "OPTIONS") {
                $response.StatusCode = 204
                $response.OutputStream.Close()
                continue
            }

            # Health endpoint
            if ($rawPath -eq "/api/health" -and $method -eq "GET") {
                $health = [ordered]@{
                    status            = "ok"
                    mode              = "sqlite"
                    database          = "database/release_app.db"
                    sqliteVersion     = [SqliteNative]::GetVersion()
                    githubUploadProxy = $true
                } | ConvertTo-Json -Compress
                Write-JsonResponse $response $health
                continue
            }

            # Streaming proxy for GitHub Releases asset upload (up to 2 GB, solves uploads.github.com CORS)
            if ($rawPath -eq "/api/github/upload" -and $method -eq "POST") {
                $uploadUrl = $request.Headers["X-Upload-Url"]
                if ([string]::IsNullOrWhiteSpace($uploadUrl)) {
                    $uploadUrl = $request.QueryString["upload_url"]
                }
                $ghToken = $request.Headers["X-GitHub-Token"]

                if ([string]::IsNullOrWhiteSpace($uploadUrl) -or ($uploadUrl -notmatch '^https://uploads\.github\.com/repos/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+/releases/\d+/assets\?name=.+$')) {
                    Write-JsonResponse $response '{"error":"Invalid GitHub Releases upload URL"}' 400
                    continue
                }
                if ([string]::IsNullOrWhiteSpace($ghToken)) {
                    Write-JsonResponse $response '{"error":"Missing X-GitHub-Token header"}' 401
                    continue
                }

                $webReq = [System.Net.HttpWebRequest]::Create($uploadUrl)
                $webReq.Method = "POST"
                $webReq.ContentType = if ([string]::IsNullOrWhiteSpace($request.ContentType)) { "application/octet-stream" } else { $request.ContentType }
                $webReq.UserAgent = "ReleaseAppManagement"
                $webReq.Accept = "application/vnd.github+json"
                $webReq.Headers.Add("Authorization", "Bearer $ghToken")
                $webReq.Headers.Add("X-GitHub-Api-Version", "2022-11-28")
                $webReq.Timeout = 600000
                $webReq.ReadWriteTimeout = 600000
                if ($request.ContentLength64 -ge 0) {
                    $webReq.AllowWriteStreamBuffering = $false
                    $webReq.ContentLength = $request.ContentLength64
                }

                $reqStream = $webReq.GetRequestStream()
                try {
                    $request.InputStream.CopyTo($reqStream)
                } finally {
                    $reqStream.Close()
                }

                try {
                    $webRes = $webReq.GetResponse()
                    $sr = New-Object System.IO.StreamReader($webRes.GetResponseStream(), $Utf8NoBom)
                    $resText = $sr.ReadToEnd()
                    $sr.Close()
                    $statusCode = [int]$webRes.StatusCode
                    $webRes.Close()
                    Write-JsonResponse $response $resText $statusCode
                } catch [System.Net.WebException] {
                    $errRes = $_.Exception.Response
                    if ($null -ne $errRes) {
                        $sr = New-Object System.IO.StreamReader($errRes.GetResponseStream(), $Utf8NoBom)
                        $errText = $sr.ReadToEnd()
                        $sr.Close()
                        $errCode = [int]$errRes.StatusCode
                        $errRes.Close()
                        Write-JsonResponse $response $errText $errCode
                    } else {
                        Write-JsonResponse $response ('{"error":' + ($_.Exception.Message | ConvertTo-Json) + '}') 502
                    }
                }
                continue
            }

            # GET /api/releases
            if ($rawPath -eq "/api/releases" -and $method -eq "GET") {
                $rows = [SqliteNative]::Query($DbPath, "SELECT * FROM releases ORDER BY created_at DESC;", $null)
                $mapped = @()
                foreach ($row in $rows) { $mapped += (Map-ReleaseRow $row) }
                Write-JsonResponse $response (ConvertTo-JsonArray $mapped)
                continue
            }

            # POST /api/releases
            if ($rawPath -eq "/api/releases" -and $method -eq "POST") {
                $body = Read-RequestBodyString $request | ConvertFrom-Json
                if ([string]::IsNullOrWhiteSpace($body.appName) -or [string]::IsNullOrWhiteSpace($body.versionName)) {
                    Write-JsonResponse $response '{"error":"appName and versionName are required"}' 400
                    continue
                }
                $now = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
                $id = if ([string]::IsNullOrWhiteSpace($body.id)) { "rel-" + [Guid]::NewGuid().ToString("N").Substring(0, 12) } else { [string]$body.id }
                $platform = if ([string]::IsNullOrWhiteSpace($body.platform)) { "ANDROID" } else { ([string]$body.platform).ToUpper() }
                $mediaId = Resolve-ValidMediaId $body.fileId

                $p = New-SqlParams @{
                    id             = $id
                    app_name       = [string]$body.appName
                    platform       = $platform
                    version_name   = [string]$body.versionName
                    version_code   = [string]$body.versionCode
                    release_date   = [string]$body.releaseDate
                    min_os_version = [string]$body.minOsVersion
                    download_url   = [string]$body.downloadUrl
                    file_size      = [string]$body.fileSize
                    media_file_id  = $mediaId
                    file_name      = [string]$body.fileName
                    notes_en       = [string]$body.notesEn
                    notes_km       = [string]$body.notesKm
                    notes_vi       = [string]$body.notesVi
                    notes_zh       = [string]$body.notesZh
                    notes_lo       = [string]$body.notesLo
                    force_update   = if ($body.forceUpdate) { 1 } else { 0 }
                    created_at     = $now
                    updated_at     = $now
                }

                [SqliteNative]::ExecuteNonQuery($DbPath, @"
INSERT INTO releases (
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

                $created = ([SqliteNative]::Query($DbPath, "SELECT * FROM releases WHERE id = @id;", (New-SqlParams @{ id = $id })))[0]
                Write-JsonResponse $response ((Map-ReleaseRow $created) | ConvertTo-Json -Depth 5 -Compress) 201
                continue
            }

            # GET / PUT / DELETE /api/releases/{id}
            if ($rawPath -match '^/api/releases/([^/]+)$') {
                $relId = [System.Uri]::UnescapeDataString($Matches[1])

                if ($method -eq "GET") {
                    $rows = [SqliteNative]::Query($DbPath, "SELECT * FROM releases WHERE id = @id;", (New-SqlParams @{ id = $relId }))
                    if ($rows.Count -eq 0) {
                        Write-JsonResponse $response '{"error":"Release not found"}' 404
                    } else {
                        Write-JsonResponse $response ((Map-ReleaseRow $rows[0]) | ConvertTo-Json -Depth 5 -Compress)
                    }
                    continue
                }

                if ($method -eq "PUT") {
                    $body = Read-RequestBodyString $request | ConvertFrom-Json
                    if ([string]::IsNullOrWhiteSpace($body.appName) -or [string]::IsNullOrWhiteSpace($body.versionName)) {
                        Write-JsonResponse $response '{"error":"appName and versionName are required"}' 400
                        continue
                    }
                    $now = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
                    $platform = if ([string]::IsNullOrWhiteSpace($body.platform)) { "ANDROID" } else { ([string]$body.platform).ToUpper() }
                    $mediaId = Resolve-ValidMediaId $body.fileId

                    $p = New-SqlParams @{
                        id             = $relId
                        app_name       = [string]$body.appName
                        platform       = $platform
                        version_name   = [string]$body.versionName
                        version_code   = [string]$body.versionCode
                        release_date   = [string]$body.releaseDate
                        min_os_version = [string]$body.minOsVersion
                        download_url   = [string]$body.downloadUrl
                        file_size      = [string]$body.fileSize
                        media_file_id  = $mediaId
                        file_name      = [string]$body.fileName
                        notes_en       = [string]$body.notesEn
                        notes_km       = [string]$body.notesKm
                        notes_vi       = [string]$body.notesVi
                        notes_zh       = [string]$body.notesZh
                        notes_lo       = [string]$body.notesLo
                        force_update   = if ($body.forceUpdate) { 1 } else { 0 }
                        updated_at     = $now
                    }

                    $changed = [SqliteNative]::ExecuteNonQuery($DbPath, @"
UPDATE releases SET
    app_name       = @app_name,
    platform       = @platform,
    version_name   = @version_name,
    version_code   = @version_code,
    release_date   = @release_date,
    min_os_version = @min_os_version,
    download_url   = @download_url,
    file_size      = @file_size,
    media_file_id  = @media_file_id,
    file_name      = @file_name,
    notes_en       = @notes_en,
    notes_km       = @notes_km,
    notes_vi       = @notes_vi,
    notes_zh       = @notes_zh,
    notes_lo       = @notes_lo,
    force_update   = @force_update,
    updated_at     = @updated_at
WHERE id = @id;
"@, $p)

                    if ($changed -eq 0) {
                        Write-JsonResponse $response '{"error":"Release not found"}' 404
                        continue
                    }

                    $updated = ([SqliteNative]::Query($DbPath, "SELECT * FROM releases WHERE id = @id;", (New-SqlParams @{ id = $relId })))[0]
                    Write-JsonResponse $response ((Map-ReleaseRow $updated) | ConvertTo-Json -Depth 5 -Compress)
                    continue
                }

                if ($method -eq "DELETE") {
                    $changed = [SqliteNative]::ExecuteNonQuery($DbPath, "DELETE FROM releases WHERE id = @id;", (New-SqlParams @{ id = $relId }))
                    if ($changed -eq 0) {
                        Write-JsonResponse $response '{"error":"Release not found"}' 404
                    } else {
                        Write-JsonResponse $response '{"ok":true}'
                    }
                    continue
                }
            }

            # GET /api/media
            if ($rawPath -eq "/api/media" -and $method -eq "GET") {
                $rows = [SqliteNative]::Query($DbPath, "SELECT * FROM media_files ORDER BY uploaded_at DESC;", $null)
                $mapped = @()
                foreach ($row in $rows) { $mapped += (Map-MediaRow $row) }
                Write-JsonResponse $response (ConvertTo-JsonArray $mapped)
                continue
            }

            # POST /api/media/register (register external/Google Drive file metadata in SQLite media_files)
            if ($rawPath -eq "/api/media/register" -and $method -eq "POST") {
                $body = Read-RequestBodyString $request | ConvertFrom-Json
                if ([string]::IsNullOrWhiteSpace($body.id) -or [string]::IsNullOrWhiteSpace($body.name)) {
                    Write-JsonResponse $response '{"error":"id and name are required"}' 400
                    continue
                }
                $now = if ([string]::IsNullOrWhiteSpace($body.uploadedAt)) { (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ") } else { [string]$body.uploadedAt }
                $sizeBytes = if ($null -ne $body.sizeBytes) { [long]$body.sizeBytes } else { 0 }
                $sizeLabel = if (-not [string]::IsNullOrWhiteSpace($body.sizeLabel)) { [string]$body.sizeLabel } else { Format-ByteSize $sizeBytes }
                $p = New-SqlParams @{
                    id          = [string]$body.id
                    name        = [string]$body.name
                    stored_name = [string]$body.storedName
                    url         = [string]$body.url
                    mime_type   = if ([string]::IsNullOrWhiteSpace($body.mimeType)) { "application/octet-stream" } else { [string]$body.mimeType }
                    size_bytes  = $sizeBytes
                    size_label  = $sizeLabel
                    is_seed     = 0
                    uploaded_at = $now
                }
                [SqliteNative]::ExecuteNonQuery($DbPath, @"
INSERT OR REPLACE INTO media_files (id, name, stored_name, url, mime_type, size_bytes, size_label, is_seed, uploaded_at)
VALUES (@id, @name, @stored_name, @url, @mime_type, @size_bytes, @size_label, @is_seed, @uploaded_at);
"@, $p) | Out-Null
                $saved = ([SqliteNative]::Query($DbPath, "SELECT * FROM media_files WHERE id = @id;", (New-SqlParams @{ id = [string]$body.id })))[0]
                Write-JsonResponse $response ((Map-MediaRow $saved) | ConvertTo-Json -Depth 5 -Compress) 201
                continue
            }

            # POST /api/upload (saves binary to uploads/ AND inserts record into SQLite media_files)
            if ($rawPath -eq "/api/upload" -and $method -eq "POST") {
                $origName = [System.Uri]::UnescapeDataString($request.Headers["X-File-Name"])
                if ([string]::IsNullOrWhiteSpace($origName)) { $origName = "upload.bin" }
                $mimeType = $request.Headers["X-File-Type"]
                if ([string]::IsNullOrWhiteSpace($mimeType)) { $mimeType = "application/octet-stream" }

                $safeName = ($origName -replace '[^a-zA-Z0-9._\-\s]', '_')
                $fileId = "media-" + [Guid]::NewGuid().ToString("N").Substring(0, 12)
                $storedName = "${fileId}_${safeName}"
                $destPath = Join-Path $UploadsDir $storedName

                $bytes = Read-RequestBodyBytes $request
                [System.IO.File]::WriteAllBytes($destPath, $bytes)

                $url = "/uploads/" + [System.Uri]::EscapeDataString($storedName)
                $sizeLabel = Format-ByteSize $bytes.Length
                $now = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")

                $p = New-SqlParams @{
                    id          = $fileId
                    name        = $origName
                    stored_name = $storedName
                    url         = $url
                    mime_type   = $mimeType
                    size_bytes  = [long]$bytes.Length
                    size_label  = $sizeLabel
                    is_seed     = 0
                    uploaded_at = $now
                }

                [SqliteNative]::ExecuteNonQuery($DbPath, @"
INSERT INTO media_files (id, name, stored_name, url, mime_type, size_bytes, size_label, is_seed, uploaded_at)
VALUES (@id, @name, @stored_name, @url, @mime_type, @size_bytes, @size_label, @is_seed, @uploaded_at);
"@, $p) | Out-Null

                $created = ([SqliteNative]::Query($DbPath, "SELECT * FROM media_files WHERE id = @id;", (New-SqlParams @{ id = $fileId })))[0]
                Write-JsonResponse $response ((Map-MediaRow $created) | ConvertTo-Json -Depth 5 -Compress) 201
                continue
            }

            # DELETE /api/media/{id}
            if ($rawPath -match '^/api/media/([^/]+)$' -and $method -eq "DELETE") {
                $mediaId = [System.Uri]::UnescapeDataString($Matches[1])
                $rows = [SqliteNative]::Query($DbPath, "SELECT stored_name FROM media_files WHERE id = @id;", (New-SqlParams @{ id = $mediaId }))
                if ($rows.Count -eq 0) {
                    Write-JsonResponse $response '{"error":"Media file not found"}' 404
                    continue
                }
                $storedName = [string]$rows[0]["stored_name"]
                [SqliteNative]::ExecuteNonQuery($DbPath, "DELETE FROM media_files WHERE id = @id;", (New-SqlParams @{ id = $mediaId })) | Out-Null

                if (-not [string]::IsNullOrWhiteSpace($storedName)) {
                    $safeStored = [System.IO.Path]::GetFileName($storedName)
                    $targetPath = Join-Path $UploadsDir $safeStored
                    if (Test-Path $targetPath) { Remove-Item -Path $targetPath -Force }
                }

                Write-JsonResponse $response '{"ok":true}'
                continue
            }

            # GET /uploads/{storedName}
            if ($rawPath.StartsWith("/uploads/") -and $method -eq "GET") {
                $relFile = [System.Uri]::UnescapeDataString($rawPath.Substring(9))
                $safeFile = [System.IO.Path]::GetFileName($relFile)
                $filePath = Join-Path $UploadsDir $safeFile
                if (Test-Path $filePath) {
                    $fileBytes = [System.IO.File]::ReadAllBytes($filePath)
                    $downloadName = $safeFile
                    if ($safeFile -match '^media-[0-9a-f]{12}_(.+)$') { $downloadName = $Matches[1] }
                    $response.StatusCode = 200
                    $response.ContentType = Get-MimeType $filePath
                    $response.Headers.Add("Content-Disposition", "attachment; filename=`"$downloadName`"")
                    $response.ContentLength64 = $fileBytes.Length
                    $response.OutputStream.Write($fileBytes, 0, $fileBytes.Length)
                    $response.OutputStream.Close()
                } else {
                    Write-JsonResponse $response '{"error":"File not found"}' 404
                }
                continue
            }

            # Static files
            $relPath = if ($rawPath -eq "/") { "index.html" } else { $rawPath.TrimStart("/") }
            $relPath = $relPath -replace '/', '\'
            $fullPath = [System.IO.Path]::GetFullPath((Join-Path $RootDir $relPath))

            if (-not $fullPath.StartsWith($RootDir, [System.StringComparison]::OrdinalIgnoreCase)) {
                Write-JsonResponse $response '{"error":"Forbidden"}' 403
                continue
            }

            if (Test-Path $fullPath -PathType Leaf) {
                $bytes = [System.IO.File]::ReadAllBytes($fullPath)
                $response.StatusCode = 200
                $response.ContentType = Get-MimeType $fullPath
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
                $response.OutputStream.Close()
            } else {
                Write-JsonResponse $response '{"error":"Not found"}' 404
            }
        } catch {
            Write-Host "Request error: $_" -ForegroundColor Red
            try {
                Write-JsonResponse $response ('{"error":' + ($_.Exception.Message | ConvertTo-Json) + '}') 500
            } catch {}
        }
    }
} finally {
    $listener.Stop()
    $listener.Close()
}
