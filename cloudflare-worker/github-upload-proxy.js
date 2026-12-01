// Free Cloudflare Worker — Streaming CORS Proxy for GitHub Releases Asset Uploads
// Deploy in 1 minute at https://dash.cloudflare.com -> Workers & Pages -> Create Worker -> Paste this code -> Deploy.
// Then paste your Worker URL (e.g. https://github-upload-proxy.yourname.workers.dev) into js/config.js -> GITHUB_UPLOAD_PROXY_URL.

const ALLOWED_UPLOAD_URL =
  /^https:\/\/uploads\.github\.com\/repos\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/releases\/\d+\/assets\?name=.+$/;

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-GitHub-Token, X-Upload-Url',
    'Access-Control-Max-Age': '86400'
  };
}

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '*';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' }
      });
    }

    const reqUrl = new URL(request.url);
    const uploadUrl = request.headers.get('X-Upload-Url') || reqUrl.searchParams.get('upload_url') || '';
    const token = request.headers.get('X-GitHub-Token') || '';

    if (!ALLOWED_UPLOAD_URL.test(uploadUrl)) {
      return new Response(JSON.stringify({ error: 'Invalid GitHub Releases upload URL' }), {
        status: 400,
        headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' }
      });
    }

    if (!token) {
      return new Response(JSON.stringify({ error: 'Missing X-GitHub-Token header' }), {
        status: 401,
        headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' }
      });
    }

    const contentType = request.headers.get('Content-Type') || 'application/octet-stream';
    const contentLength = request.headers.get('Content-Length');
    const upstreamHeaders = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': contentType,
      'User-Agent': 'ReleaseAppManagement-Worker',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (contentLength) {
      upstreamHeaders['Content-Length'] = contentLength;
    }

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
};
