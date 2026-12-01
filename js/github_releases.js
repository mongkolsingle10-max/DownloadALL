// GitHub Releases File Storage Client
// - Free unlimited storage, up to 2 GB per file (APK / IPA / ZIP / EXE / DMG)
// - Public direct CDN downloads (no login needed for users downloading apps)
// - Sync/list assets works directly in any browser (api.github.com supports CORS)
// - Delete assets works directly in any browser with a GitHub Personal Access Token
// - Upload streams via local server proxy (/api/github/upload) OR a free Cloudflare Worker proxy
//   (because GitHub's uploads.github.com does not return browser CORS headers)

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
    if (!norm) throw new Error('Please enter a valid GitHub repo in format owner/repo (e.g. mongkolsingle10-max/DownloadALL).');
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
    return Boolean(cfg && cfg.enabled && cfg.repo && cfg.token);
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
    if (token) {
      h.Authorization = 'Bearer ' + token;
    }
    return Object.assign(h, extra || {});
  }

  async function ghApi(path, options, token) {
    const res = await fetch('https://api.github.com' + path, Object.assign({}, options, {
      headers: ghHeaders(token, options && options.headers)
    }));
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

  async function ensureRelease(cfg) {
    const tag = cfg.tag || 'app-files';
    try {
      return await ghApi(`/repos/${cfg.repo}/releases/tags/${encodeURIComponent(tag)}`, { method: 'GET' }, cfg.token);
    } catch (err) {
      if (err.status !== 404) throw err;
    }

    // Create the release tag automatically if it doesn't exist yet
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

  async function resolveUploadEndpoint(cfg) {
    // Prefer local streaming proxy on localhost:8080 (supports up to 2 GB/file),
    // otherwise use the deployed Cloudflare Worker proxy (supports hosted GitHub Pages / Vercel / Netlify).
    const localProxy = await detectLocalUploadProxy();
    if (localProxy) return localProxy;
    if (cfg.proxyUrl) return cfg.proxyUrl;
    return '';
  }

  async function uploadAsset(file, onProgress) {
    const cfg = getConfig();
    if (!cfg || !cfg.repo) {
      throw new Error('GitHub repository is not configured.');
    }
    if (!cfg.token) {
      throw new Error('Please add your GitHub Personal Access Token in Cloud Settings -> GitHub Releases.');
    }

    const proxyEndpoint = await resolveUploadEndpoint(cfg);
    if (!proxyEndpoint) {
      throw new Error(
        'GitHub blocks direct browser uploads (CORS) to uploads.github.com. Run via start.bat (localhost:8080) OR add a free Cloudflare Worker Upload Proxy URL in GitHub Releases settings (see GITHUB_RELEASES_SETUP.md).'
      );
    }

    const release = await ensureRelease(cfg);

    // GitHub asset names must be unique within a release; append short suffix if duplicate exists
    let assetName = file.name.replace(/[^\w.\-\s()]/g, '_');
    const existingAssets = Array.isArray(release.assets) ? release.assets : [];
    const duplicate = existingAssets.find((a) => a.name.toLowerCase() === assetName.toLowerCase());
    if (duplicate) {
      const dot = assetName.lastIndexOf('.');
      const suffix = '-' + Date.now().toString(36).slice(-4);
      assetName = dot > 0 ? assetName.slice(0, dot) + suffix + assetName.slice(dot) : assetName + suffix;
    }

    const uploadTargetUrl = `https://uploads.github.com/repos/${cfg.repo}/releases/${release.id}/assets?name=${encodeURIComponent(assetName)}`;
    const contentType = file.type || 'application/octet-stream';

    const uploadedAsset = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const target =
        proxyEndpoint +
        (proxyEndpoint.includes('?') ? '&' : '?') +
        'upload_url=' +
        encodeURIComponent(uploadTargetUrl);

      xhr.open('POST', target, true);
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
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch (_) {
            reject(new Error('Invalid JSON response from GitHub upload proxy.'));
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

      xhr.onerror = () => reject(new Error('Network/CORS error connecting to GitHub upload proxy.'));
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

  async function listAllReleaseAssets() {
    const cfg = getConfig();
    if (!cfg || !cfg.repo) {
      throw new Error('Please configure your GitHub repo (owner/repo) first.');
    }
    const releases = await ghApi(`/repos/${cfg.repo}/releases?per_page=30`, { method: 'GET' }, cfg.token);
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
    if (!cfg || !cfg.repo || !cfg.token || !assetId) return;
    await ghApi(`/repos/${cfg.repo}/releases/assets/${encodeURIComponent(assetId)}`, { method: 'DELETE' }, cfg.token);
  }

  async function testConnection(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    if (!cfg) throw new Error('Enter a valid GitHub repo (e.g. mongkolsingle10-max/DownloadALL).');
    const repoInfo = await ghApi(`/repos/${cfg.repo}`, { method: 'GET' }, cfg.token);
    return {
      fullName: repoInfo.full_name,
      isPrivate: Boolean(repoInfo.private),
      canPush: Boolean(repoInfo.permissions && repoInfo.permissions.push)
    };
  }

  window.GitHubReleasesClient = {
    getConfig,
    saveConfig,
    clearTokenAndDisable,
    isUploadReady,
    hasRepo,
    resolveUploadEndpoint,
    uploadAsset,
    listAllReleaseAssets,
    deleteAsset,
    testConnection
  };
})();
