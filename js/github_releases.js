// GitHub Releases File Storage Client
// - Free unlimited total storage, fast GitHub CDN public downloads (no login needed to download)
// - Uses your Cloudflare Worker bridge (with encrypted server-side GITHUB_TOKEN secret) automatically
//   so uploading & deleting APKs/ZIPs works straight from the hosted website with zero browser token needed!
// - Also supports optional local server.ps1 proxy (/api/github/upload) for files up to 2 GB when a local PAT is provided.

(function () {
  const KEY_GH_CFG = 'ram_github_releases_config_v1';

  function normalizeConfig(raw) {
    if (!raw || !raw.repo) return null;
    const repo = String(raw.repo)
      .trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    if (!repo.includes('/')) return null;

    return {
      repo,
      tag: String(raw.tag || 'app-files').trim() || 'app-files',
      token: String(raw.token || '').trim(),
      proxyUrl: String(raw.proxyUrl || '').trim().replace(/\/+$/, ''),
      enabled: raw.enabled !== false
    };
  }

  function getConfig() {
    const fileCfg = window.APP_CONFIG || {};
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY_GH_CFG) || 'null');
    } catch (_) {}

    const merged = {
      repo: (saved && saved.repo) || fileCfg.GITHUB_REPO || '',
      tag: (saved && saved.tag) || fileCfg.GITHUB_RELEASE_TAG || 'app-files',
      token: (saved && saved.token) || '',
      proxyUrl: (saved && saved.proxyUrl) || fileCfg.GITHUB_UPLOAD_PROXY_URL || '',
      enabled: saved ? saved.enabled !== false : Boolean(fileCfg.GITHUB_REPO)
    };
    return normalizeConfig(merged);
  }

  function saveConfig(rawCfg) {
    const norm = normalizeConfig(rawCfg);
    if (!norm) {
      throw new Error('Please enter a valid GitHub repo in format owner/repo (e.g. mongkolsingle10-max/DownloadALL).');
    }
    localStorage.setItem(KEY_GH_CFG, JSON.stringify(norm));
    return norm;
  }

  function clearTokenAndDisable() {
    const cfg = getConfig();
    if (cfg) {
      localStorage.setItem(KEY_GH_CFG, JSON.stringify(Object.assign({}, cfg, { token: '', enabled: false })));
    } else {
      localStorage.removeItem(KEY_GH_CFG);
    }
  }

  function isUploadReady() {
    const cfg = getConfig();
    return Boolean(cfg && cfg.enabled && cfg.repo && (cfg.proxyUrl || cfg.token));
  }

  function hasRepo() {
    const cfg = getConfig();
    return Boolean(cfg && cfg.repo);
  }

  function ghHeaders(token, extra) {
    const h = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (token) h.Authorization = 'Bearer ' + token;
    return Object.assign(h, extra || {});
  }

  async function ghApi(path, options, token) {
    const res = await fetch(
      'https://api.github.com' + path,
      Object.assign({}, options, {
        headers: ghHeaders(token, options && options.headers)
      })
    );
    if (!res.ok) {
      let msg = res.statusText;
      try {
        const err = await res.json();
        msg = err.message || JSON.stringify(err);
      } catch (_) {}
      const error = new Error(`GitHub API (${res.status}): ${msg}`);
      error.status = res.status;
      throw error;
    }
    if (res.status === 204) return null;
    return await res.json();
  }

  async function ensureReleaseDirect(cfg) {
    const tag = cfg.tag || 'app-files';
    try {
      return await ghApi(`/repos/${cfg.repo}/releases/tags/${encodeURIComponent(tag)}`, { method: 'GET' }, cfg.token);
    } catch (err) {
      if (err.status !== 404) throw err;
    }

    return await ghApi(
      `/repos/${cfg.repo}/releases`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tag_name: tag,
          name: 'App Release Files (' + tag + ')',
          body: 'Managed by Release App Management.',
          draft: false,
          prerelease: false
        })
      },
      cfg.token
    );
  }

  async function detectLocalUploadProxy() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return '';
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.githubUploadProxy) {
          return '/api/github/upload';
        }
      }
    } catch (_) {}
    return '';
  }

  async function uploadViaWorker(cfg, file, onProgress) {
    const contentType = file.type || 'application/octet-stream';
    const target =
      `${cfg.proxyUrl}/upload?name=${encodeURIComponent(file.name)}&tag=${encodeURIComponent(cfg.tag || 'app-files')}`;

    const uploadedAsset = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', target, true);
      xhr.setRequestHeader('Content-Type', contentType);
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
      xhr.setRequestHeader('X-Release-Tag', cfg.tag || 'app-files');
      if (cfg.token) {
        xhr.setRequestHeader('X-GitHub-Token', cfg.token);
      }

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
            reject(new Error('Invalid JSON response from GitHub upload Worker.'));
          }
        } else {
          let detail = xhr.responseText || xhr.statusText;
          try {
            const parsed = JSON.parse(xhr.responseText);
            detail = parsed.error || parsed.message || detail;
          } catch (_) {}
          reject(new Error(`GitHub Release upload failed (${xhr.status}): ${detail}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading to GitHub Releases Worker.'));
      xhr.send(file);
    });

    return {
      assetId: String(uploadedAsset.id),
      name: uploadedAsset.name || file.name,
      sizeBytes: Number(uploadedAsset.size || file.size || 0),
      mimeType: uploadedAsset.content_type || contentType,
      url: uploadedAsset.browser_download_url,
      releaseTag: uploadedAsset.releaseTag || cfg.tag || 'app-files',
      uploadedAt: uploadedAsset.created_at || new Date().toISOString()
    };
  }

  async function uploadAsset(file, onProgress) {
    const cfg = getConfig();
    if (!cfg || !cfg.repo) {
      throw new Error('GitHub repository is not configured.');
    }

    // For files > 95 MB on localhost:8080 with a local PAT, use local server.ps1 proxy (supports up to 2 GB!)
    const isLargeFile = file.size > 95 * 1024 * 1024;
    if (cfg.token && (isLargeFile || !cfg.proxyUrl)) {
      const localProxy = await detectLocalUploadProxy();
      if (localProxy) {
        const release = await ensureReleaseDirect(cfg);
        let assetName = file.name.replace(/[^\w.\-\s()]/g, '_');
        const existingAssets = Array.isArray(release.assets) ? release.assets : [];
        if (existingAssets.some((a) => a.name.toLowerCase() === assetName.toLowerCase())) {
          const dot = assetName.lastIndexOf('.');
          const suffix = '-' + Date.now().toString(36).slice(-4);
          assetName = dot > 0 ? assetName.slice(0, dot) + suffix + assetName.slice(dot) : assetName + suffix;
        }
        const uploadTargetUrl = `https://uploads.github.com/repos/${cfg.repo}/releases/${release.id}/assets?name=${encodeURIComponent(assetName)}`;
        const contentType = file.type || 'application/octet-stream';

        const uploadedAsset = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', localProxy + '?upload_url=' + encodeURIComponent(uploadTargetUrl), true);
          xhr.setRequestHeader('Content-Type', contentType);
          xhr.setRequestHeader('X-GitHub-Token', cfg.token);
          xhr.setRequestHeader('X-Upload-Url', uploadTargetUrl);
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && typeof onProgress === 'function') {
              onProgress(Math.round((ev.loaded / ev.total) * 100), ev.loaded, ev.total);
            }
          };
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(JSON.parse(xhr.responseText));
            } else {
              reject(new Error(`GitHub Release upload failed (${xhr.status}): ${xhr.responseText || xhr.statusText}`));
            }
          };
          xhr.onerror = () => reject(new Error('Network error on local GitHub upload proxy.'));
          xhr.send(file);
        });

        return {
          assetId: String(uploadedAsset.id),
          name: uploadedAsset.name || assetName,
          sizeBytes: Number(uploadedAsset.size || file.size || 0),
          mimeType: uploadedAsset.content_type || contentType,
          url: uploadedAsset.browser_download_url,
          releaseTag: release.tag_name || cfg.tag,
          uploadedAt: uploadedAsset.created_at || new Date().toISOString()
        };
      }
    }

    // Default: Stream through your Cloudflare Worker (uses encrypted server-side GITHUB_TOKEN automatically!)
    if (cfg.proxyUrl) {
      return await uploadViaWorker(cfg, file, onProgress);
    }

    throw new Error('Configure a Cloudflare Worker Upload Proxy URL or local GitHub Token in Cloud Settings -> GitHub Releases.');
  }

  async function listAllReleaseAssets() {
    const cfg = getConfig();
    if (!cfg || !cfg.repo) {
      throw new Error('Please configure your GitHub repo (owner/repo) first.');
    }

    let releases;
    if (cfg.proxyUrl) {
      const headers = cfg.token ? { 'X-GitHub-Token': cfg.token } : {};
      const res = await fetch(cfg.proxyUrl + '/releases', { headers, cache: 'no-store' });
      if (!res.ok) throw new Error(`GitHub Releases sync failed (${res.status})`);
      releases = await res.json();
    } else {
      releases = await ghApi(`/repos/${cfg.repo}/releases?per_page=30`, { method: 'GET' }, cfg.token);
    }

    const results = [];
    if (Array.isArray(releases)) {
      for (const rel of releases) {
        const assets = Array.isArray(rel.assets) ? rel.assets : [];
        for (const a of assets) {
          results.push({
            assetId: String(a.id),
            name: a.name,
            sizeBytes: Number(a.size || 0),
            mimeType: a.content_type || 'application/octet-stream',
            url: a.browser_download_url,
            releaseTag: rel.tag_name || '',
            uploadedAt: a.updated_at || a.created_at || new Date().toISOString()
          });
        }
      }
    }
    return results;
  }

  async function deleteAsset(assetId) {
    const cfg = getConfig();
    if (!cfg || !assetId) return;

    if (cfg.proxyUrl) {
      const headers = cfg.token ? { 'X-GitHub-Token': cfg.token } : {};
      const res = await fetch(`${cfg.proxyUrl}/assets/${encodeURIComponent(assetId)}`, {
        method: 'DELETE',
        headers
      });
      if (!res.ok) throw new Error(`GitHub asset delete failed (${res.status})`);
      return;
    }

    if (cfg.repo && cfg.token) {
      await ghApi(`/repos/${cfg.repo}/releases/assets/${encodeURIComponent(assetId)}`, { method: 'DELETE' }, cfg.token);
    }
  }

  async function testConnection(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    if (!cfg) throw new Error('Enter a valid GitHub repo (e.g. mongkolsingle10-max/DownloadALL).');

    if (cfg.proxyUrl) {
      const res = await fetch(cfg.proxyUrl + '/health', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Cloudflare Worker returned HTTP ${res.status}`);
      const health = await res.json();
      return {
        fullName: health.repo || cfg.repo,
        isPrivate: false,
        canPush: Boolean(health.hasServerToken || cfg.token),
        viaWorker: true
      };
    }

    const repoInfo = await ghApi(`/repos/${cfg.repo}`, { method: 'GET' }, cfg.token);
    return {
      fullName: repoInfo.full_name,
      isPrivate: Boolean(repoInfo.private),
      canPush: Boolean(repoInfo.permissions && repoInfo.permissions.push),
      viaWorker: false
    };
  }

  window.GitHubReleasesClient = {
    getConfig,
    saveConfig,
    clearTokenAndDisable,
    isUploadReady,
    hasRepo,
    uploadAsset,
    listAllReleaseAssets,
    deleteAsset,
    testConnection
  };
})();
