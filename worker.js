// Brainfeed Worker: serves the app from /public and proxies YouTube API calls,
// adding the secret YT_KEY on the server so the key never reaches GitHub or the browser.
const ALLOWED = new Set(['search', 'videos', 'channels', 'playlistItems']);
const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/yt/')) return env.ASSETS.fetch(request);

    const endpoint = url.pathname.slice(4);
    if (request.method !== 'GET' || !ALLOWED.has(endpoint)) return json({ error: { code: 404, message: 'Not allowed' } }, 404);
    // Only answer requests coming from this app's own pages.
    const ref = request.headers.get('Referer') || '';
    if (!ref.startsWith(url.origin + '/')) return json({ error: { code: 403, message: 'Forbidden' } }, 403);
    if (!env.YT_KEY) return json({ error: { code: 500, message: 'NO_SERVER_KEY' } }, 500);

    const target = new URL('https://www.googleapis.com/youtube/v3/' + endpoint);
    url.searchParams.forEach((v, k) => { if (k !== 'key') target.searchParams.set(k, v); });
    target.searchParams.set('key', env.YT_KEY);
    const r = await fetch(target, { headers: { Referer: url.origin + '/' } });
    return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'private, max-age=300' } });
  }
};
