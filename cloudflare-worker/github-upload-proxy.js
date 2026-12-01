// Cloudflare Worker — Secure GitHub Releases Upload & Asset Bridge
// Stores GITHUB_TOKEN safely as an encrypted Cloudflare Worker secret (env.GITHUB_TOKEN),
// never exposed in browser code or public GitHub files.

const DEFAULT_REPO = 'mongkolsingle10-max/DownloadALL';
const ALLOWED_UPLOAD_URL =
  /^https:\/\/uploads\.github\.com\/repos\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/releases\/\d+\/assets\?name=.+$/;

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-GitHub-Token, X-Upload-Url, X-File-Name, X-Release-Tag',
    'Access-Control-Max-Age': '86400'
  };
}

function jsonResponse(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function ghHeaders(token, extra = {}) {
  const h = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ReleaseAppManagement-Worker',
    'X-GitHub-Api-Version': '2022-11-28',
    ...extra
  };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function ensureRelease(repo, tag, token) {
  const getRes = await fetch(
    `https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`,
    { headers: ghHeaders(token) }
  );
  if (getRes.ok) return await getRes.json();
  if (getRes.status !== 404) {
    const errText = await getRes.text();
    throw new Error(`GitHub get release failed (${getRes.status}): ${errText}`);
  }

  const createRes = await fetch(`https://api.github.com/repos/${repo}/releases`, {
    method: 'POST',
    headers: ghHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      tag_name: tag,
      name: `App Release Files (${tag})`,
      body: 'Managed by Release App Management.',
      draft: false,
      prerelease: false
    })
  });
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`GitHub create release failed (${createRes.status}): ${errText}`);
  }
  return await createRes.json();
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '*';
    const url = new URL(request.url);
    const repo = (env && env.GITHUB_REPO) || DEFAULT_REPO;
    const token = request.headers.get('X-GitHub-Token') || (env && env.GITHUB_TOKEN) || '';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    // 1. Health endpoint
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return jsonResponse(
        {
          status: 'ok',
          service: 'github-upload-proxy',
          repo,
          hasServerToken: Boolean(env && env.GITHUB_TOKEN)
        },
        200,
        origin
      );
    }

    // 2. List all release assets for repo
    if (request.method === 'GET' && url.pathname === '/releases') {
      const ghRes = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=30`, {
        headers: ghHeaders(token)
      });
      const text = await ghRes.text();
      return new Response(text, {
        status: ghRes.status,
        headers: {
          ...corsHeaders(origin),
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store'
        }
      });
    }

    // 3. Direct upload endpoint: POST /upload?name=...&tag=app-files (uses encrypted env.GITHUB_TOKEN)
    if (request.method === 'POST' && url.pathname === '/upload') {
      if (!token) {
        return jsonResponse({ error: 'Missing GitHub token configuration' }, 401, origin);
      }

      const rawName =
        url.searchParams.get('name') ||
        (request.headers.get('X-File-Name') ? decodeURIComponent(request.headers.get('X-File-Name')) : 'release-file.bin');
      const tag = url.searchParams.get('tag') || request.headers.get('X-Release-Tag') || 'app-files';

      let release;
      try {
        release = await ensureRelease(repo, tag, token);
      } catch (err) {
        console.error(JSON.stringify({ event: 'ensure_release_error', message: err.message }));
        return jsonResponse({ error: err.message }, 502, origin);
      }

      let assetName = rawName.replace(/[^\w.\-\s()]/g, '_');
      const existingAssets = Array.isArray(release.assets) ? release.assets : [];
      if (existingAssets.some((a) => a.name.toLowerCase() === assetName.toLowerCase())) {
        const dot = assetName.lastIndexOf('.');
        const suffix = '-' + Date.now().toString(36).slice(-4);
        assetName = dot > 0 ? assetName.slice(0, dot) + suffix + assetName.slice(dot) : assetName + suffix;
      }

      const uploadUrl = `https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(assetName)}`;
      const contentType = request.headers.get('Content-Type') || 'application/octet-stream';
      const contentLength = request.headers.get('Content-Length');
      const upstreamHeaders = ghHeaders(token, { 'Content-Type': contentType });
      if (contentLength) upstreamHeaders['Content-Length'] = contentLength;

      const ghRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: upstreamHeaders,
        body: request.body
      });

      console.log(
        JSON.stringify({
          event: 'github_asset_upload',
          repo,
          tag,
          assetName,
          status: ghRes.status,
          contentLength: contentLength || null
        })
      );

      const bodyText = await ghRes.text();
      if (ghRes.ok) {
        try {
          const parsed = JSON.parse(bodyText);
          parsed.releaseTag = release.tag_name || tag;
          return jsonResponse(parsed, ghRes.status, origin);
        } catch (_) {}
      }

      return new Response(bodyText, {
        status: ghRes.status,
        headers: {
          ...corsHeaders(origin),
          'Content-Type': ghRes.headers.get('Content-Type') || 'application/json'
        }
      });
    }

    // 4. Delete asset endpoint: DELETE /assets/{assetId}
    const delMatch = url.pathname.match(/^\/assets\/(\d+)$/);
    if (request.method === 'DELETE' && delMatch) {
      if (!token) {
        return jsonResponse({ error: 'Missing GitHub token configuration' }, 401, origin);
      }
      const assetId = delMatch[1];
      const ghRes = await fetch(`https://api.github.com/repos/${repo}/releases/assets/${assetId}`, {
        method: 'DELETE',
        headers: ghHeaders(token)
      });
      console.log(JSON.stringify({ event: 'github_asset_delete', repo, assetId, status: ghRes.status }));
      if (ghRes.status === 204 || ghRes.status === 404) {
        return jsonResponse({ ok: true, assetId }, 200, origin);
      }
      const errText = await ghRes.text();
      return new Response(errText, {
        status: ghRes.status,
        headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' }
      });
    }

    // 5. Legacy direct-proxy route: POST / with explicit X-Upload-Url
    if (request.method === 'POST' && url.pathname === '/') {
      const uploadUrl = request.headers.get('X-Upload-Url') || url.searchParams.get('upload_url') || '';
      if (!ALLOWED_UPLOAD_URL.test(uploadUrl)) {
        return jsonResponse({ error: 'Invalid GitHub Releases upload URL' }, 400, origin);
      }
      if (!token) {
        return jsonResponse({ error: 'Missing X-GitHub-Token header' }, 401, origin);
      }
      const contentType = request.headers.get('Content-Type') || 'application/octet-stream';
      const contentLength = request.headers.get('Content-Length');
      const upstreamHeaders = ghHeaders(token, { 'Content-Type': contentType });
      if (contentLength) upstreamHeaders['Content-Length'] = contentLength;

      const ghRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: upstreamHeaders,
        body: request.body
      });
      const bodyText = await ghRes.text();
      return new Response(bodyText, {
        status: ghRes.status,
        headers: {
          ...corsHeaders(origin),
          'Content-Type': ghRes.headers.get('Content-Type') || 'application/json'
        }
      });
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  }
};
