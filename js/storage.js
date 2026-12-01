// Hybrid Storage Layer:
// Uses SQLite REST API (database/release_app.db) when hosted via start.bat / server.ps1,
// and seamlessly falls back to IndexedDB + localStorage when opened directly via index.html.

(function () {
  const DB_NAME = 'ReleaseAppManagementDB';
  const DB_VERSION = 1;
  const STORE_FILES = 'files';
  const KEY_RELEASES = 'ram_releases_v1';
  const KEY_MEDIA = 'ram_media_v1';

  let mode = 'browser'; // 'sqlite' | 'browser'
  let dbInfo = null;
  let dbPromise = null;

  function formatBytes(bytes) {
    if (!bytes || isNaN(bytes)) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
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
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data && data.mode === 'sqlite') {
            mode = 'sqlite';
            dbInfo = data;
          }
        }
      } catch (_) {
        mode = 'browser';
      }
    }
    return mode;
  }

  async function getReleases() {
    if (mode === 'sqlite') {
      const res = await fetch('/api/releases', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load releases from SQLite');
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    }

    const raw = localStorage.getItem(KEY_RELEASES);
    if (!raw) {
      const seeded = JSON.parse(JSON.stringify(window.SEED_RELEASES || []));
      localStorage.setItem(KEY_RELEASES, JSON.stringify(seeded));
      return seeded;
    }
    try {
      return JSON.parse(raw);
    } catch (_) {
      return [];
    }
  }

  async function createRelease(payload) {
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
    localStorage.setItem(KEY_RELEASES, JSON.stringify(list));
    return record;
  }

  async function updateRelease(id, payload) {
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
      localStorage.setItem(KEY_RELEASES, JSON.stringify(list));
      return list[idx];
    }
    return payload;
  }

  async function deleteRelease(id) {
    if (mode === 'sqlite') {
      const res = await fetch('/api/releases/' + encodeURIComponent(id), {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Failed to delete release in SQLite');
      return true;
    }

    const list = await getReleases();
    const updated = list.filter((r) => r.id !== id);
    localStorage.setItem(KEY_RELEASES, JSON.stringify(updated));
    return true;
  }

  async function getMedia() {
    if (mode === 'sqlite') {
      const res = await fetch('/api/media', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load media from SQLite');
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    }

    const raw = localStorage.getItem(KEY_MEDIA);
    if (!raw) {
      const seeded = JSON.parse(JSON.stringify(window.SEED_MEDIA || []));
      localStorage.setItem(KEY_MEDIA, JSON.stringify(seeded));
      return seeded;
    }
    try {
      return JSON.parse(raw);
    } catch (_) {
      return [];
    }
  }

  async function uploadFile(file) {
    const sizeLabel = formatBytes(file.size);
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
    if (mode === 'sqlite') {
      const res = await fetch('/api/media/' + encodeURIComponent(mediaItem.id), {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Failed to delete media from SQLite');
      return await getMedia();
    }

    const list = await getMedia();
    const updated = list.filter((m) => m.id !== mediaItem.id);
    localStorage.setItem(KEY_MEDIA, JSON.stringify(updated));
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
      window.open(release.downloadUrl, '_blank', 'noopener,noreferrer');
      return { ok: true, message: 'Opening download link...' };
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
    formatBytes,
    getReleases,
    createRelease,
    updateRelease,
    deleteRelease,
    getMedia,
    uploadFile,
    deleteMedia,
    downloadRelease
  };
})();
