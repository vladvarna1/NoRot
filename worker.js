// Brainfeed Worker: serves the app from /public and proxies YouTube API reads,
// adding the secret YT_KEY on the server so the key never reaches GitHub or the browser.
// Responses are cached at Cloudflare's edge so repeat loads are instant and save quota.
const TTL = { search: 3600, videos: 1800, channels: 604800, playlistItems: 1800, commentThreads: 600 }; // seconds
const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/suggest') return suggest(request, url, ctx);
    if (!url.pathname.startsWith('/yt/')) return env.ASSETS.fetch(request);

    const endpoint = url.pathname.slice(4);
    if (request.method !== 'GET' || !(endpoint in TTL)) return json({ error: { code: 404, message: 'Not allowed' } }, 404);
    // Only answer requests coming from this app's own pages.
    const ref = request.headers.get('Referer') || '';
    if (!ref.startsWith(url.origin + '/')) return json({ error: { code: 403, message: 'Forbidden' } }, 403);
    if (!env.YT_KEY) return json({ error: { code: 500, message: 'NO_SERVER_KEY' } }, 500);

    // Edge cache, keyed on the endpoint + sorted query (never includes the key).
    const params = [...url.searchParams].filter(([k]) => k !== 'key').sort();
    const cacheKey = new Request(url.origin + '/__ytcache/' + endpoint + '?' + new URLSearchParams(params));
    const cache = caches.default;
    const hit = await cache.match(cacheKey);
    if (hit) return new Response(hit.body, { status: 200, headers: { 'content-type': 'application/json', 'x-cache': 'HIT' } });

    const target = new URL('https://www.googleapis.com/youtube/v3/' + endpoint);
    for (const [k, v] of params) target.searchParams.set(k, v);
    target.searchParams.set('key', env.YT_KEY);
    const r = await fetch(target, { headers: { Referer: url.origin + '/' } });
    const body = await r.text();
    if (r.ok) {
      ctx.waitUntil(cache.put(cacheKey, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + TTL[endpoint] } })));
    }
    return new Response(body, { status: r.status, headers: { 'content-type': 'application/json', 'x-cache': 'MISS' } });
  }
};

// Search-as-you-type suggestions, the same ones YouTube's search box shows. Costs no API quota.
async function suggest(request, url, ctx) {
  const ref = request.headers.get('Referer') || '';
  if (!ref.startsWith(url.origin + '/')) return json({ error: 'Forbidden' }, 403);
  const q = (url.searchParams.get('q') || '').slice(0, 100);
  if (!q.trim()) return json(['', []], 200);
  const cacheKey = new Request(url.origin + '/__suggest?q=' + encodeURIComponent(q.toLowerCase()));
  const hit = await caches.default.match(cacheKey);
  if (hit) return hit;
  const r = await fetch('https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=en&q=' + encodeURIComponent(q));
  const buf = await r.arrayBuffer();
  let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('iso-8859-1').decode(buf); }
  let list = []; try { list = JSON.parse(text)[1] || []; } catch {}
  const res = new Response(JSON.stringify([q, list.slice(0, 10)]), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' } });
  ctx.waitUntil(caches.default.put(cacheKey, res.clone()));
  return res;
}
