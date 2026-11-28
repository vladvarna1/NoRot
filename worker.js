// Brainfeed Worker: serves the app from /public and proxies YouTube API reads,
// adding the secret YT_KEY on the server so the key never reaches GitHub or the browser.
// Responses are cached at Cloudflare's edge so repeat loads are instant and save quota.
const TTL = { search: 3600, videos: 1800, channels: 604800, playlistItems: 1800, commentThreads: 600 }; // seconds
const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/suggest') return suggest(request, url, ctx);
    if (url.pathname.startsWith('/ai/')) return ai(request, env, url).catch(e => json({ error: String(e.message || e) }, 500));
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

// ---------- Course designer (Cloudflare Workers AI, free daily allowance, no extra key) ----------
const MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct'];
async function ai(request, env, url) {
  const ref = request.headers.get('Referer') || '';
  if (!ref.startsWith(url.origin + '/')) return json({ error: 'Forbidden' }, 403);
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!env.AI) return json({ error: 'AI is not enabled on this Worker' }, 500);
  const body = await request.json();
  const task = url.pathname.slice(4);
  let messages;
  if (task === 'plan') messages = planPrompt(body);
  else if (task === 'pick') messages = pickPrompt(body);
  else return json({ error: 'Unknown task' }, 404);
  return json(await runJSON(env, messages), 200);
}
async function runJSON(env, messages) {
  let last = '';
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await env.AI.run(model, { messages, max_tokens: 3500, temperature: 0.25 });
        const out = r.response;
        if (out && typeof out === 'object') return out;
        const t = String(out || '');
        const s = t.indexOf('{'), e = t.lastIndexOf('}');
        if (s > -1 && e > s) return JSON.parse(t.slice(s, e + 1));
        last = 'no JSON in reply';
      } catch (err) { last = String(err.message || err); }
    }
  }
  throw new Error('AI failed: ' + last);
}
const clip = (s, n) => String(s || '').slice(0, n);
function planPrompt({ topic, duration, level }) {
  return [
    { role: 'system', content: 'You are an expert curriculum designer and subject-matter expert. You design short, accurate video-based courses. Reply with ONLY a JSON object, no prose, no markdown.' },
    { role: 'user', content:
`Design a course.
Topic: ${clip(topic, 200)}
Total duration: ${clip(duration, 40)}
Learner level: ${clip(level, 40)}

Rules:
- Number of lessons: "Quick" = 1 or 2; "1 week" = 4-7; "2 weeks" = 6-10; "1 month" = 10-16. If the topic is narrow, use fewer lessons; never pad.
- Order lessons from foundations to advanced, each building on the previous.
- Each lesson needs: "title"; "goal" (one sentence: what the learner can do after); "points" (3-5 short, factually accurate key ideas); "query" (a YouTube search query in English, 3-7 words, that would find one excellent explanatory video for exactly this lesson); "minutes" (ideal video length, 5-45).
- Be factually correct. No speculation presented as fact.

Return JSON exactly like:
{"title":"...","summary":"2-3 sentences on what the course covers and who it is for","lessons":[{"title":"...","goal":"...","points":["..."],"query":"...","minutes":15}]}` }
  ];
}
function pickPrompt({ topic, level, lessons }) {
  const blocks = (lessons || []).slice(0, 8).map(l => `LESSON ${l.lesson}: ${clip(l.title, 120)} — goal: ${clip(l.goal, 200)}\n` +
    (l.candidates || []).slice(0, 6).map(c => `  - id=${clip(c.id, 15)} | "${clip(c.title, 120)}" | channel: ${clip(c.channel, 60)} | ${c.minutes} min | ${c.views} views | ${c.likes} likes | ${c.year} | ${clip(c.desc, 200).replace(/\s+/g, ' ')}`).join('\n')).join('\n\n');
  return [
    { role: 'system', content: 'You vet educational YouTube videos for accuracy and teaching quality. Reply with ONLY a JSON object, no prose, no markdown.' },
    { role: 'user', content:
`Course topic: ${clip(topic, 200)} (learner level: ${clip(level, 40)})

For each lesson pick the single best video from its candidates.
The video MUST be in English and MUST match the lesson's goal at the learner's level.
Strongly prefer established educators and institutions: TED-Ed, Khan Academy, CrashCourse, Kurzgesagt, Veritasium, 3Blue1Brown, universities (MIT, Stanford, Harvard, Yale...), major publishers and institutions (The Economist, BBC, Vox, Investopedia, Schwab, Vanguard, government agencies), and recognised domain experts.
Prefer clear explanatory teaching, a good like-to-view ratio and a sensible length.
Reject: non-English or bilingual videos, clickbait, reactions, hype, get-rich-quick or trading-strategy content for beginner investing lessons, personal-brand influencers when an institution covers it, conspiracy, misleading or outdated content, off-topic videos.
Confidence: "high" ONLY for an established educator/institution whose video clearly matches the lesson; "medium" for a solid but less established source; "low" if it is merely the best of weak options.
If one outstanding video thoroughly covers several lessons, you may pick that same video id for each of those lessons.
If no candidate is good enough, use null.

${blocks}

Return JSON exactly like:
{"picks":[{"lesson":0,"videoId":"abc123xyz00","why":"one short sentence on why this video is accurate and good for this lesson","confidence":"high"}]}
confidence is "high", "medium" or "low".` }
  ];
}
