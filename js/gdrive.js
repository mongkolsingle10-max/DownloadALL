// Google Drive API v3 Client Module
// Supports:
// - Google Identity Services (OAuth 2.0) browser sign-in
// - Resumable binary uploads for large APK/IPA/ZIP files (67 MB, 500 MB, 5 GB+) with live progress %
// - Automatic "Anyone with the link can view" sharing for direct public downloads
// - Listing/syncing files from a Google Drive folder
// - Deleting files from Google Drive
// - Smart Google Drive share link -> direct download URL converter (works even without OAuth)

(function () {
  const KEY_GD_CFG = 'ram_gdrive_config_v1';
  const DEFAULT_FOLDER_NAME = 'Release App Management';
  const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';

  let accessToken = null;
  let tokenExpiresAt = 0;
  let resolvedFolderId = null;

  function normalizeConfig(raw) {
    if (!raw || !raw.clientId) return null;
    return {
      clientId: String(raw.clientId).trim(),
      folderId: extractFolderId(raw.folderId || ''),
      fromFile: Boolean(raw.fromFile)
    };
  }

  function extractFolderId(input) {
    const val = String(input || '').trim();
    if (!val) return '';
    // Support pasting full Google Drive folder URL: https://drive.google.com/drive/folders/FOLDER_ID
    const m = val.match(/\/folders\/([a-zA-Z0-9_-]+)/);
    if (m) return m[1];
    const m2 = val.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m2) return m2[1];
    return val;
  }

  function extractFileIdFromUrl(url) {
    const val = String(url || '').trim();
    if (!val || !val.includes('drive.google.com')) return null;
    const patterns = [
      /\/file\/d\/([a-zA-Z0-9_-]+)/,
      /[?&]id=([a-zA-Z0-9_-]+)/,
      /\/d\/([a-zA-Z0-9_-]+)/
    ];
    for (const re of patterns) {
      const m = val.match(re);
      if (m && m[1]) return m[1];
    }
    return null;
  }

  function toDirectDownloadUrl(urlOrId) {
    const val = String(urlOrId || '').trim();
    if (!val) return '';
    if (!val.includes('://')) {
      return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(val)}`;
    }
    const id = extractFileIdFromUrl(val);
    if (id) {
      return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
    }
    return val;
  }

  function getConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY_GD_CFG) || 'null');
      const norm = normalizeConfig(saved);
      if (norm) return norm;
    } catch (_) {}

    const cfg = window.APP_CONFIG || {};
    if (cfg.GOOGLE_CLIENT_ID) {
      return normalizeConfig({
        clientId: cfg.GOOGLE_CLIENT_ID,
        folderId: cfg.GOOGLE_DRIVE_FOLDER_ID || '',
        fromFile: true
      });
    }
    return null;
  }

  function saveConfig(rawCfg) {
    const norm = normalizeConfig(rawCfg);
    if (!norm) throw new Error('Please enter your Google OAuth Client ID.');
    localStorage.setItem(
      KEY_GD_CFG,
      JSON.stringify({ clientId: norm.clientId, folderId: norm.folderId, fromFile: false })
    );
    resolvedFolderId = norm.folderId || null;
    return norm;
  }

  function clearConfig() {
    localStorage.removeItem(KEY_GD_CFG);
    signOut();
  }

  function isConfigured() {
    return Boolean(getConfig());
  }

  function isSignedIn() {
    return Boolean(accessToken && Date.now() < tokenExpiresAt - 15000);
  }

  function signOut() {
    if (accessToken && window.google && window.google.accounts && window.google.accounts.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(accessToken, () => {});
      } catch (_) {}
    }
    accessToken = null;
    tokenExpiresAt = 0;
    resolvedFolderId = null;
  }

  function waitForGis(timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      if (window.google && window.google.accounts && window.google.accounts.oauth2) {
        return resolve();
      }
      const start = Date.now();
      const timer = setInterval(() => {
        if (window.google && window.google.accounts && window.google.accounts.oauth2) {
          clearInterval(timer);
          resolve();
        } else if (Date.now() - start > timeoutMs) {
          clearInterval(timer);
          reject(new Error('Google Identity Services failed to load. Check internet connection.'));
        }
      }, 150);
    });
  }

  async function requestAccessToken(forceConsent = false) {
    const cfg = getConfig();
    if (!cfg) {
      throw new Error('Google Drive is not configured yet. Add your Google OAuth Client ID first.');
    }
    if (!forceConsent && isSignedIn()) {
      return accessToken;
    }

    await waitForGis();

    return new Promise((resolve, reject) => {
      try {
        const client = window.google.accounts.oauth2.initTokenClient({
          client_id: cfg.clientId,
          scope: DRIVE_SCOPE,
          callback: (resp) => {
            if (resp && resp.error) {
              reject(new Error('Google Sign-In error: ' + (resp.error_description || resp.error)));
              return;
            }
            if (!resp || !resp.access_token) {
              reject(new Error('No access token returned by Google.'));
              return;
            }
            accessToken = resp.access_token;
            const expiresInSec = Number(resp.expires_in || 3600);
            tokenExpiresAt = Date.now() + expiresInSec * 1000;
            resolve(accessToken);
          },
          error_callback: (err) => {
            reject(new Error('Google Sign-In popup closed or blocked: ' + (err && err.type ? err.type : 'cancelled')));
          }
        });

        client.requestAccessToken({ prompt: forceConsent ? 'consent' : '' });
      } catch (err) {
        reject(err);
      }
    });
  }

  async function driveFetch(url, options) {
    const token = await requestAccessToken(false);
    const headers = Object.assign({ Authorization: 'Bearer ' + token }, (options && options.headers) || {});
    const res = await fetch(url, Object.assign({}, options, { headers }));
    if (!res.ok) {
      let msg = res.statusText;
      try {
        const err = await res.json();
        msg = (err && err.error && err.error.message) || JSON.stringify(err);
      } catch (_) {}
      throw new Error(`Google Drive API (${res.status}): ${msg}`);
    }
    if (res.status === 204) return null;
    return await res.json();
  }

  async function ensureFolderId() {
    const cfg = getConfig();
    if (cfg && cfg.folderId) {
      resolvedFolderId = cfg.folderId;
      return resolvedFolderId;
    }
    if (resolvedFolderId) return resolvedFolderId;

    // Look for existing "Release App Management" folder in Drive root
    const q = encodeURIComponent(
      `name = '${DEFAULT_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
    );
    const found = await driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`
    );
    if (found && found.files && found.files.length > 0) {
      resolvedFolderId = found.files[0].id;
      return resolvedFolderId;
    }

    // Auto-create "Release App Management" folder
    const created = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: DEFAULT_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder'
      })
    });
    resolvedFolderId = created.id;
    return resolvedFolderId;
  }

  async function makeFilePublic(fileId) {
    await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone' })
    });
  }

  async function uploadFile(file, onProgress) {
    const token = await requestAccessToken(false);
    const folderId = await ensureFolderId();
    const mimeType = file.type || 'application/octet-stream';

    // Step 1: Start resumable upload session (supports large 67 MB+ / GB+ APKs & ZIPs)
    const initRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,mimeType,createdTime,webViewLink,webContentLink',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': mimeType,
          'X-Upload-Content-Length': String(file.size)
        },
        body: JSON.stringify({
          name: file.name,
          parents: [folderId]
        })
      }
    );

    if (!initRes.ok) {
      let msg = initRes.statusText;
      try {
        const err = await initRes.json();
        msg = (err && err.error && err.error.message) || msg;
      } catch (_) {}
      throw new Error(`Google Drive upload init failed (${initRes.status}): ${msg}`);
    }

    const uploadUrl = initRes.headers.get('Location');
    if (!uploadUrl) {
      throw new Error('Google Drive did not return a resumable upload session URL.');
    }

    // Step 2: Stream file with XHR so we can report real upload progress %
    const uploadedMeta = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl, true);
      xhr.setRequestHeader('Content-Type', mimeType);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && typeof onProgress === 'function') {
          onProgress(Math.round((ev.loaded / ev.total) * 100), ev.loaded, ev.total);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch (_) {
            reject(new Error('Invalid JSON response from Google Drive upload.'));
          }
        } else {
          reject(new Error(`Google Drive upload failed (${xhr.status}): ${xhr.responseText || xhr.statusText}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading to Google Drive.'));
      xhr.send(file);
    });

    // Step 3: Set "Anyone with the link can view" so hosted visitors can download directly
    try {
      await makeFilePublic(uploadedMeta.id);
    } catch (permErr) {
      console.warn('Could not auto-set public permission on Drive file:', permErr.message);
    }

    return {
      driveFileId: uploadedMeta.id,
      name: uploadedMeta.name || file.name,
      mimeType: uploadedMeta.mimeType || mimeType,
      sizeBytes: Number(uploadedMeta.size || file.size || 0),
      url: toDirectDownloadUrl(uploadedMeta.id),
      webViewLink: uploadedMeta.webViewLink || `https://drive.google.com/file/d/${uploadedMeta.id}/view`,
      uploadedAt: uploadedMeta.createdTime || new Date().toISOString()
    };
  }

  async function listFolderFiles() {
    const folderId = await ensureFolderId();
    const q = encodeURIComponent(
      `'${folderId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`
    );
    const data = await driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,size,mimeType,createdTime,webViewLink,webContentLink)&orderBy=createdTime+desc&pageSize=100`
    );
    const files = (data && data.files) || [];
    return files.map((f) => ({
      driveFileId: f.id,
      name: f.name,
      mimeType: f.mimeType || 'application/octet-stream',
      sizeBytes: Number(f.size || 0),
      url: toDirectDownloadUrl(f.id),
      webViewLink: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
      uploadedAt: f.createdTime || new Date().toISOString()
    }));
  }

  async function deleteFile(driveFileId) {
    if (!driveFileId) return;
    await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}`, {
      method: 'DELETE'
    });
  }

  window.GoogleDriveClient = {
    getConfig,
    saveConfig,
    clearConfig,
    isConfigured,
    isSignedIn,
    signIn: () => requestAccessToken(false),
    signInForceConsent: () => requestAccessToken(true),
    signOut,
    ensureFolderId,
    uploadFile,
    listFolderFiles,
    deleteFile,
    makeFilePublic,
    extractFileIdFromUrl,
    extractFolderId,
    toDirectDownloadUrl
  };
})();
