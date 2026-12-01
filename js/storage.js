// 3-Tier Hybrid Storage Layer:
// 1. Supabase Cloud (PostgreSQL + Storage Bucket) — works on GitHub Pages / Vercel / Netlify / anywhere!
// 2. Local SQLite Server (database/release_app.db) — works locally via start.bat / server.ps1
// 3. Browser Offline Fallback (IndexedDB + localStorage) — works opening index.html directly

(function () {
  const DB_NAME = 'ReleaseAppManagementDB';
  const DB_VERSION = 1;
  const STORE_FILES = 'files';
  const KEY_RELEASES = 'ram_releases_v1';
  const KEY_MEDIA = 'ram_media_v1';
  const KEY_SB_CFG = 'ram_supabase_config_v1';

  let mode = 'browser'; // 'supabase' | 'sqlite' | 'browser'
  let dbInfo = null;
  let activeSb = null; // { url, anonKey, bucket, fromFile }
  let lastSbError = '';
  let dbPromise = null;
  let memoryReleases = null;
  let memoryMedia = null;

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      localStorage.setItem(key, val);
      return true;
    } catch (_) {
      return false;
    }
  }

  function formatBytes(bytes) {
    if (!bytes || isNaN(bytes)) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function normalizeSbConfig(raw) {
    if (!raw || !raw.url || !raw.anonKey) return null;
    return {
      url: String(raw.url).trim().replace(/\/+$/, ''),
      anonKey: String(raw.anonKey).trim(),
      bucket: String(raw.bucket || 'app-releases').trim() || 'app-releases',
      fromFile: Boolean(raw.fromFile)
    };
  }

  function getConfiguredSupabase() {
    // 1. Browser override saved via Settings modal
    try {
      const saved = JSON.parse(localStorage.getItem(KEY_SB_CFG) || 'null');
      const normSaved = normalizeSbConfig(saved);
      if (normSaved) return normSaved;
    } catch (_) {}

    // 2. Hardcoded deployment config in js/config.js
    const cfg = window.APP_CONFIG || {};
    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
      return normalizeSbConfig({
        url: cfg.SUPABASE_URL,
        anonKey: cfg.SUPABASE_ANON_KEY,
        bucket: cfg.SUPABASE_BUCKET || 'app-releases',
        fromFile: true
      });
    }
    return null;
  }

  function sbHeaders(sb, extra) {
    const base = { apikey: sb.anonKey };
    // Legacy JWT anon keys (eyJ...) also require Authorization: Bearer;
    // new Supabase publishable keys (sb_publishable_...) authenticate via apikey directly.
    if (!sb.anonKey.startsWith('sb_publishable_')) {
      base.Authorization = 'Bearer ' + sb.anonKey;
    }
    return Object.assign(base, extra || {});
  }

  function mapReleaseFromDb(row) {
    return {
      id: row.id || '',
      appName: row.app_name || '',
      platform: row.platform || 'ANDROID',
      versionName: row.version_name || '',
      versionCode: row.version_code || '',
      releaseDate: row.release_date || '',
      minOsVersion: row.min_os_version || '',
      downloadUrl: row.download_url || '',
      fileSize: row.file_size || '',
      fileId: row.media_file_id || '',
      fileName: row.file_name || '',
      notesEn: row.notes_en || '',
      notesKm: row.notes_km || '',
      notesVi: row.notes_vi || '',
      notesZh: row.notes_zh || '',
      notesLo: row.notes_lo || '',
      forceUpdate: Boolean(row.force_update),
      createdAt: row.created_at || '',
      updatedAt: row.updated_at || ''
    };
  }

  function mapReleaseToDb(payload, id) {
    return {
      id: id,
      app_name: payload.appName || '',
      platform: (payload.platform || 'ANDROID').toUpperCase(),
      version_name: payload.versionName || '',
      version_code: payload.versionCode || '',
      release_date: payload.releaseDate || '',
      min_os_version: payload.minOsVersion || '',
      download_url: payload.downloadUrl || '',
      file_size: payload.fileSize || '',
      media_file_id: payload.fileId ? payload.fileId : null,
      file_name: payload.fileName || '',
      notes_en: payload.notesEn || '',
      notes_km: payload.notesKm || '',
      notes_vi: payload.notesVi || '',
      notes_zh: payload.notesZh || '',
      notes_lo: payload.notesLo || '',
      force_update: Boolean(payload.forceUpdate)
    };
  }

  function mapMediaFromDb(row) {
    return {
      id: row.id || '',
      name: row.name || '',
      storedName: row.stored_name || '',
      url: row.url || '',
      mimeType: row.mime_type || 'application/octet-stream',
      sizeBytes: Number(row.size_bytes || 0),
      sizeLabel: row.size_label || '',
      isSeed: Boolean(row.is_seed),
      uploadedAt: row.uploaded_at || ''
    };
  }

  async function sbRequest(sb, path, options) {
    const res = await fetch(sb.url + path, options);
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson.message || errJson.error || errJson.hint || JSON.stringify(errJson);
      } catch (_) {
        detail = await res.text().catch(() => '');
      }
      throw new Error(`Supabase (${res.status}): ${detail || res.statusText}`);
    }
    const text = await res.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch (_) {
      return text;
    }
  }

  async function testSupabaseConnection(rawCfg) {
    const sb = normalizeSbConfig(rawCfg);
    if (!sb) throw new Error('Please enter both Supabase Project URL and Anon Public Key.');
    await sbRequest(sb, '/rest/v1/releases?select=id&limit=1', {
      method: 'GET',
      headers: sbHeaders(sb)
    });
    return true;
  }

  async function saveSupabaseConfig(rawCfg) {
    const sb = normalizeSbConfig(rawCfg);
    await testSupabaseConnection(sb);
    localStorage.setItem(
      KEY_SB_CFG,
      JSON.stringify({ url: sb.url, anonKey: sb.anonKey, bucket: sb.bucket, fromFile: false })
    );
    activeSb = sb;
    mode = 'supabase';
    dbInfo = { mode: 'supabase', url: sb.url, bucket: sb.bucket };
    return mode;
  }

  async function clearSupabaseConfig() {
    localStorage.removeItem(KEY_SB_CFG);
    activeSb = null;
    dbInfo = null;
    mode = 'browser';
    return await init();
  }

  function openIDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          db.createObjectStore(STORE_FILES, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function idbPutFile(id, file) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readwrite');
      tx.objectStore(STORE_FILES).put({ id, blob: file, name: file.name, type: file.type });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbGetFile(id) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readonly');
      const req = tx.objectStore(STORE_FILES).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbDeleteFile(id) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readwrite');
      tx.objectStore(STORE_FILES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function init() {
    // Priority 1: Supabase Cloud Database
    lastSbError = '';
    const sb = getConfiguredSupabase();
    if (sb) {
      try {
        await testSupabaseConnection(sb);
        activeSb = sb;
        mode = 'supabase';
        dbInfo = { mode: 'supabase', url: sb.url, bucket: sb.bucket };
        return mode;
      } catch (err) {
        lastSbError = err && err.message ? err.message : String(err);
        console.warn('Supabase connection check failed, falling back:', lastSbError);
      }
    }

    // Priority 2: Local SQLite Server (server.ps1)
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data && data.mode === 'sqlite') {
            mode = 'sqlite';
            dbInfo = data;
            return mode;
          }
        }
      } catch (_) {}
    }

    // Priority 3: Browser IndexedDB + localStorage
    mode = 'browser';
    dbInfo = { mode: 'browser' };
    return mode;
  }

  async function getReleases() {
    if (mode === 'supabase' && activeSb) {
      const rows = await sbRequest(activeSb, '/rest/v1/releases?select=*&order=created_at.desc', {
        method: 'GET',
        headers: sbHeaders(activeSb)
      });
      return Array.isArray(rows) ? rows.map(mapReleaseFromDb) : [];
    }

    if (mode === 'sqlite') {
      const res = await fetch('/api/releases', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load releases from SQLite');
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    }

    const raw = safeStorageGet(KEY_RELEASES);
    if (raw === null) {
      if (memoryReleases !== null) return JSON.parse(JSON.stringify(memoryReleases));
      const seeded = JSON.parse(JSON.stringify(window.SEED_RELEASES || []));
      memoryReleases = JSON.parse(JSON.stringify(seeded));
      safeStorageSet(KEY_RELEASES, JSON.stringify(seeded));
      return seeded;
    }
    try {
      const parsed = JSON.parse(raw);
      memoryReleases = Array.isArray(parsed) ? parsed : [];
      return JSON.parse(JSON.stringify(memoryReleases));
    } catch (_) {
      return memoryReleases ? JSON.parse(JSON.stringify(memoryReleases)) : [];
    }
  }

  async function createRelease(payload) {
    if (mode === 'supabase' && activeSb) {
      const id = 'rel-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      const body = mapReleaseToDb(payload, id);
      const rows = await sbRequest(activeSb, '/rest/v1/releases', {
        method: 'POST',
        headers: sbHeaders(activeSb, {
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        }),
        body: JSON.stringify(body)
      });
      return Array.isArray(rows) && rows[0] ? mapReleaseFromDb(rows[0]) : mapReleaseFromDb(body);
    }

    if (mode === 'sqlite') {
      const res = await fetch('/api/releases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Failed to create release in SQLite');
      return await res.json();
    }

    const list = await getReleases();
    const record = Object.assign({}, payload, {
      id: payload.id || 'rel-' + Date.now(),
      createdAt: new Date().toISOString()
    });
    list.unshift(record);
    memoryReleases = list;
    safeStorageSet(KEY_RELEASES, JSON.stringify(list));
    return record;
  }

  async function updateRelease(id, payload) {
    if (mode === 'supabase' && activeSb) {
      const body = mapReleaseToDb(payload, id);
      delete body.id;
      const rows = await sbRequest(activeSb, '/rest/v1/releases?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: sbHeaders(activeSb, {
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        }),
        body: JSON.stringify(body)
      });
      if (!Array.isArray(rows) || rows.length === 0) {
        throw new Error('Supabase did not update this row — check RLS UPDATE policy in supabase_schema.sql.');
      }
      return mapReleaseFromDb(rows[0]);
    }

    if (mode === 'sqlite') {
      const res = await fetch('/api/releases/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Failed to update release in SQLite');
      return await res.json();
    }

    const list = await getReleases();
    const idx = list.findIndex((r) => r.id === id);
    if (idx !== -1) {
      list[idx] = Object.assign({}, list[idx], payload, { id });
      memoryReleases = list;
      safeStorageSet(KEY_RELEASES, JSON.stringify(list));
      return list[idx];
    }
    return payload;
  }

  async function deleteRelease(id) {
    if (mode === 'supabase' && activeSb) {
      const rows = await sbRequest(activeSb, '/rest/v1/releases?id=eq.' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: sbHeaders(activeSb, {
          Prefer: 'return=representation'
        })
      });
      if (!Array.isArray(rows) || rows.length === 0) {
        throw new Error('Supabase blocked delete (0 rows deleted) — please run the RLS policy SQL from database/supabase_schema.sql.');
      }
      return true;
    }

    if (mode === 'sqlite') {
      const res = await fetch('/api/releases/' + encodeURIComponent(id), {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Failed to delete release in SQLite');
      return true;
    }

    const list = await getReleases();
    const updated = list.filter((r) => String(r.id) !== String(id));
    memoryReleases = updated;
    safeStorageSet(KEY_RELEASES, JSON.stringify(updated));
    return true;
  }

  async function getMedia() {
    if (mode === 'supabase' && activeSb) {
      const rows = await sbRequest(activeSb, '/rest/v1/media_files?select=*&order=uploaded_at.desc', {
        method: 'GET',
        headers: sbHeaders(activeSb)
      });
      return Array.isArray(rows) ? rows.map(mapMediaFromDb) : [];
    }

    if (mode === 'sqlite') {
      const res = await fetch('/api/media', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load media from SQLite');
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    }

    const raw = safeStorageGet(KEY_MEDIA);
    if (raw === null) {
      if (memoryMedia !== null) return JSON.parse(JSON.stringify(memoryMedia));
      const seeded = JSON.parse(JSON.stringify(window.SEED_MEDIA || []));
      memoryMedia = JSON.parse(JSON.stringify(seeded));
      safeStorageSet(KEY_MEDIA, JSON.stringify(seeded));
      return seeded;
    }
    try {
      const parsed = JSON.parse(raw);
      memoryMedia = Array.isArray(parsed) ? parsed : [];
      return JSON.parse(JSON.stringify(memoryMedia));
    } catch (_) {
      return memoryMedia ? JSON.parse(JSON.stringify(memoryMedia)) : [];
    }
  }

  async function registerExternalMedia(mediaItem) {
    if (mode === 'supabase' && activeSb) {
      const mediaRow = {
        id: mediaItem.id,
        name: mediaItem.name,
        stored_name: mediaItem.storedName || '',
        url: mediaItem.url || '',
        mime_type: mediaItem.mimeType || 'application/octet-stream',
        size_bytes: Number(mediaItem.sizeBytes || 0),
        size_label: mediaItem.sizeLabel || formatBytes(mediaItem.sizeBytes),
        is_seed: false,
        uploaded_at: mediaItem.uploadedAt || new Date().toISOString()
      };
      const rows = await sbRequest(activeSb, '/rest/v1/media_files?on_conflict=id', {
        method: 'POST',
        headers: sbHeaders(activeSb, {
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=representation'
        }),
        body: JSON.stringify(mediaRow)
      });
      return Array.isArray(rows) && rows[0] ? mapMediaFromDb(rows[0]) : mapMediaFromDb(mediaRow);
    }

    if (mode === 'sqlite') {
      const res = await fetch('/api/media/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mediaItem)
      });
      if (!res.ok) throw new Error('Failed to register media in SQLite');
      return await res.json();
    }

    const list = await getMedia();
    const existingIdx = list.findIndex((m) => m.id === mediaItem.id);
    if (existingIdx !== -1) {
      list[existingIdx] = mediaItem;
    } else {
      list.unshift(mediaItem);
    }
    localStorage.setItem(KEY_MEDIA, JSON.stringify(list));
    return mediaItem;
  }

  async function syncGoogleDriveMedia() {
    if (!window.GoogleDriveClient || !window.GoogleDriveClient.isConfigured()) {
      throw new Error('Google Drive is not configured yet.');
    }
    const driveFiles = await window.GoogleDriveClient.listFolderFiles();
    for (const f of driveFiles) {
      await registerExternalMedia({
        id: 'gdrive-' + f.driveFileId,
        name: f.name,
        storedName: 'gdrive:' + f.driveFileId,
        url: f.url,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        sizeLabel: formatBytes(f.sizeBytes),
        isSeed: false,
        uploadedAt: f.uploadedAt
      });
    }
    return { syncedCount: driveFiles.length, media: await getMedia() };
  }

  async function syncGitHubReleasesMedia() {
    if (!window.GitHubReleasesClient || !window.GitHubReleasesClient.hasRepo()) {
      throw new Error('GitHub repository is not configured yet.');
    }
    const assets = await window.GitHubReleasesClient.listAllReleaseAssets();
    for (const a of assets) {
      await registerExternalMedia({
        id: 'ghrel-' + a.assetId,
        name: a.name,
        storedName: 'ghrel:' + a.assetId,
        url: a.url,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
        sizeLabel: formatBytes(a.sizeBytes),
        isSeed: false,
        uploadedAt: a.uploadedAt
      });
    }
    return { syncedCount: assets.length, media: await getMedia() };
  }

  async function uploadFile(file, onProgress) {
    const sizeLabel = formatBytes(file.size);

    // Priority 1: GitHub Releases (Free unlimited storage, up to 2 GB per file!)
    if (window.GitHubReleasesClient && window.GitHubReleasesClient.isUploadReady()) {
      const uploaded = await window.GitHubReleasesClient.uploadAsset(file, onProgress);
      const mediaItem = {
        id: 'ghrel-' + uploaded.assetId,
        name: uploaded.name,
        storedName: 'ghrel:' + uploaded.assetId,
        url: uploaded.url,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        sizeLabel: formatBytes(uploaded.sizeBytes) || sizeLabel,
        isSeed: false,
        uploadedAt: uploaded.uploadedAt
      };
      return await registerExternalMedia(mediaItem);
    }

    // Priority 2: Google Drive (15 GB free)
    if (window.GoogleDriveClient && window.GoogleDriveClient.isConfigured()) {
      const uploaded = await window.GoogleDriveClient.uploadFile(file, onProgress);
      const mediaItem = {
        id: 'gdrive-' + uploaded.driveFileId,
        name: uploaded.name,
        storedName: 'gdrive:' + uploaded.driveFileId,
        url: uploaded.url,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        sizeLabel: formatBytes(uploaded.sizeBytes) || sizeLabel,
        isSeed: false,
        uploadedAt: uploaded.uploadedAt
      };
      return await registerExternalMedia(mediaItem);
    }

    if (mode === 'supabase' && activeSb) {
      const id = 'media-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storedName = `${id}_${safeName}`;
      const encodedObjectPath = encodeURIComponent(storedName);
      const bucket = encodeURIComponent(activeSb.bucket);

      // 1. Upload file binary to Supabase Storage Bucket
      const uploadRes = await fetch(`${activeSb.url}/storage/v1/object/${bucket}/${encodedObjectPath}`, {
        method: 'POST',
        headers: sbHeaders(activeSb, {
          'Content-Type': file.type || 'application/octet-stream',
          'x-upsert': 'true'
        }),
        body: file
      });

      if (!uploadRes.ok) {
        let msg = uploadRes.statusText;
        try {
          const errObj = await uploadRes.json();
          msg = errObj.message || errObj.error || msg;
        } catch (_) {}
        throw new Error(`Storage upload failed: ${msg}`);
      }

      const publicUrl = `${activeSb.url}/storage/v1/object/public/${bucket}/${encodedObjectPath}`;

      // 2. Insert metadata into Supabase media_files table
      const mediaRow = {
        id,
        name: file.name,
        stored_name: storedName,
        url: publicUrl,
        mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size,
        size_label: sizeLabel,
        is_seed: false
      };

      const rows = await sbRequest(activeSb, '/rest/v1/media_files', {
        method: 'POST',
        headers: sbHeaders(activeSb, {
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        }),
        body: JSON.stringify(mediaRow)
      });

      return Array.isArray(rows) && rows[0] ? mapMediaFromDb(rows[0]) : mapMediaFromDb(mediaRow);
    }

    if (mode === 'sqlite') {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
          'X-File-Size': String(file.size),
          'X-File-Type': file.type || 'application/octet-stream'
        },
        body: file
      });
      if (!res.ok) throw new Error('Upload failed');
      return await res.json();
    }

    const id = 'media-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    await idbPutFile(id, file);
    const mediaItem = {
      id,
      name: file.name,
      sizeBytes: file.size,
      sizeLabel,
      uploadedAt: new Date().toISOString(),
      isSeed: false
    };
    const list = await getMedia();
    list.unshift(mediaItem);
    localStorage.setItem(KEY_MEDIA, JSON.stringify(list));
    return mediaItem;
  }

  async function deleteMedia(mediaItem) {
    // If stored in GitHub Releases, remove the release asset when token is configured
    if (
      mediaItem.storedName &&
      mediaItem.storedName.startsWith('ghrel:') &&
      window.GitHubReleasesClient &&
      window.GitHubReleasesClient.isUploadReady()
    ) {
      const assetId = mediaItem.storedName.slice(6);
      try {
        await window.GitHubReleasesClient.deleteAsset(assetId);
      } catch (err) {
        console.warn('Could not delete asset from GitHub Releases:', err.message);
      }
    }

    // If stored in Google Drive, remove from Google Drive too when signed in/configured
    if (
      mediaItem.storedName &&
      mediaItem.storedName.startsWith('gdrive:') &&
      window.GoogleDriveClient &&
      window.GoogleDriveClient.isConfigured()
    ) {
      const driveFileId = mediaItem.storedName.slice(7);
      try {
        await window.GoogleDriveClient.deleteFile(driveFileId);
      } catch (err) {
        console.warn('Could not delete file from Google Drive:', err.message);
      }
    }

    if (mode === 'supabase' && activeSb) {
      // Delete metadata row (FK ON DELETE SET NULL unlinks releases automatically)
      await sbRequest(activeSb, '/rest/v1/media_files?id=eq.' + encodeURIComponent(mediaItem.id), {
        method: 'DELETE',
        headers: sbHeaders(activeSb)
      });

      // Delete binary from Supabase Storage if stored in Supabase bucket
      if (
        mediaItem.storedName &&
        !mediaItem.storedName.startsWith('gdrive:') &&
        !mediaItem.storedName.startsWith('ghrel:')
      ) {
        const bucket = encodeURIComponent(activeSb.bucket);
        try {
          await fetch(`${activeSb.url}/storage/v1/object/${bucket}`, {
            method: 'DELETE',
            headers: sbHeaders(activeSb, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ prefixes: [mediaItem.storedName] })
          });
        } catch (_) {}
      }

      return await getMedia();
    }

    if (mode === 'sqlite') {
      const res = await fetch('/api/media/' + encodeURIComponent(mediaItem.id), {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Failed to delete media from SQLite');
      return await getMedia();
    }

    const list = await getMedia();
    const updated = list.filter((m) => String(m.id) !== String(mediaItem.id));
    memoryMedia = updated;
    safeStorageSet(KEY_MEDIA, JSON.stringify(updated));
    if (!mediaItem.isSeed) {
      try {
        await idbDeleteFile(mediaItem.id);
      } catch (_) {}
    }
    return updated;
  }

  async function downloadRelease(release, mediaList) {
    if (release.fileId) {
      const media = mediaList.find((m) => m.id === release.fileId);
      if (media) {
        // GitHub Releases hosted asset (fast public CDN download!)
        if (media.storedName && media.storedName.startsWith('ghrel:') && media.url) {
          const a = document.createElement('a');
          a.href = media.url;
          a.download = media.name;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          a.remove();
          return { ok: true, message: 'Downloading ' + media.name + ' from GitHub Releases...' };
        }
        // Google Drive hosted file (works in any DB mode!)
        if (media.storedName && media.storedName.startsWith('gdrive:') && media.url) {
          const directUrl = window.GoogleDriveClient
            ? window.GoogleDriveClient.toDirectDownloadUrl(media.url)
            : media.url;
          window.open(directUrl, '_blank', 'noopener,noreferrer');
          return { ok: true, message: 'Downloading ' + media.name + ' from Google Drive...' };
        }
        if (mode === 'supabase' && media.url) {
          const dlUrl = media.url + (media.url.includes('?') ? '&' : '?') + 'download=' + encodeURIComponent(media.name);
          const a = document.createElement('a');
          a.href = dlUrl;
          a.download = media.name;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          a.remove();
          return { ok: true, message: 'Downloading ' + media.name };
        }
        if (mode === 'sqlite' && media.url) {
          const a = document.createElement('a');
          a.href = media.url;
          a.download = media.name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          return { ok: true, message: 'Downloading ' + media.name };
        }
        if (!media.isSeed) {
          const record = await idbGetFile(media.id);
          if (record && record.blob) {
            const url = URL.createObjectURL(record.blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = record.name || media.name;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
            return { ok: true, message: 'Downloading ' + media.name };
          }
        }
      }
    }

    if (release.downloadUrl) {
      const targetUrl = window.GoogleDriveClient
        ? window.GoogleDriveClient.toDirectDownloadUrl(release.downloadUrl)
        : release.downloadUrl;
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      const isDrive = release.downloadUrl.includes('drive.google.com');
      return { ok: true, message: isDrive ? 'Starting Google Drive direct download...' : 'Opening download link...' };
    }

    const sampleName = release.fileName || `${release.appName}-v${release.versionName}`;
    return {
      ok: false,
      isDemoFile: true,
      message: `"${sampleName}" is sample demo data. Upload a real APK/ZIP/IPA file via Edit to enable binary download.`
    };
  }

  window.ReleaseStorage = {
    init,
    getMode: () => mode,
    getDbInfo: () => dbInfo,
    getLastSupabaseError: () => lastSbError,
    getSupabaseConfig: () => getConfiguredSupabase(),
    testSupabaseConnection,
    saveSupabaseConfig,
    clearSupabaseConfig,
    formatBytes,
    getReleases,
    createRelease,
    updateRelease,
    deleteRelease,
    getMedia,
    uploadFile,
    syncGitHubReleasesMedia,
    syncGoogleDriveMedia,
    deleteMedia,
    downloadRelease
  };
})();
