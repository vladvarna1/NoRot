{
/* ================= basics ================= */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem('bf:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bf:' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('bf:' + k); } catch {} },
  delPrefix(p) { try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('bf:' + p)) localStorage.removeItem(k); } } catch {} }
};
const CAT = window.CATALOG || [];
const TOPIC = Object.fromEntries(CAT.map(t => [t.id, t]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
const ICON = {
  science: '<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(120 12 12)"/>',
  math: '<path d="M8 6l-5 6 5 6M16 6l5 6-5 6M14 4l-4 16"/>',
  ai: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  tech: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  money: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  mind: '<path d="M12 21v-4M8 17h8M12 3a6 6 0 0 0-4 10.5V17h8v-3.5A6 6 0 0 0 12 3z"/>',
  gym: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  design: '<path d="M12 19l7-7 3 3-7 7zM18 13l-1.5-7.5L2 2l3.5 14.5L13 18zM2 2l7.6 7.6"/><circle cx="11" cy="11" r="2"/>',
  gaming: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v3M5.5 12.5h3M15 12h.01M18 11h.01"/>',
  funny: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2.5 4 2.5 4-2.5 4-2.5M9 9h.01M15 9h.01"/>'
};

let key = LS.get('key', '');
let clientId = LS.get('cid', '') || '548477676853-c2d0kh0r7ngdoc07i1or67u24leidcoi.apps.googleusercontent.com';
let on = LS.get('on', CAT.filter(t => t.kind === 'smart').map(t => t.id));
let favs = LS.get('favs', {});
let sound = LS.get('sound', false);
let mode = LS.get('mode', 'smart');
let limit = LS.get('limit', 40);
let token = null, tokenExp = 0;
try { const t = JSON.parse(sessionStorage.getItem('bf:tok') || 'null'); if (t && t.exp > Date.now()) { token = t.v; tokenExp = t.exp; } } catch {}
const AV = LS.get('av', {});
const NAMES = LS.get('names', {});
let avDirty = 0;
function noteChannel(id, title, av) {
  if (!id) return;
  if (av && AV[id] !== av) { AV[id] = av; avDirty = 1; }
  if (title && NAMES[id] !== title) { NAMES[id] = title; avDirty = 1; }
}
setInterval(() => { if (avDirty) { avDirty = 0; LS.set('av', AV); LS.set('names', NAMES); } }, 2000);
const VID = new Map();

let tt;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3500); }

/* ================= YouTube API ================= */
const API = 'https://www.googleapis.com/youtube/v3/';
async function yt(path, params, auth) {
  // No personal key → go through this site's own /yt/ proxy, which adds the secret key on the server.
  const viaProxy = !key && !auth;
  const u = new URL(viaProxy ? location.origin + '/yt/' + path : API + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (key && !viaProxy) u.searchParams.set('key', key);
  let j;
  try {
    const r = await fetch(u, auth && token ? { headers: { Authorization: 'Bearer ' + token } } : undefined);
    j = await r.json();
  } catch { const e = new Error('Network problem. Check your connection.'); e.fatal = 1; throw e; }
  if (j.error) {
    const reason = j.error.errors?.[0]?.reason || '';
    const raw = j.error.message || '';
    let msg = raw || 'YouTube API error';
    if (raw === 'NO_SERVER_KEY') { const e = new Error('The server key isn\'t set up yet.'); e.fatal = 1; e.nokey = 1; throw e; }
    if (reason === 'quotaExceeded') msg = 'Today\'s free YouTube quota is used up. It resets around 10:00 Bulgarian time.';
    else if (/referer/i.test(raw)) msg = 'Your API key is locked to another website. Add this site\'s address to the key in Google Cloud.';
    else if (reason === 'keyInvalid' || /API key not valid/i.test(raw)) msg = 'That API key doesn\'t work. Check it in the You tab.';
    else if (reason === 'accessNotConfigured' || /has not been used|is disabled/i.test(raw)) msg = 'YouTube Data API v3 isn\'t enabled on your Google Cloud project yet.';
    else if (j.error.code === 401) { token = null; msg = 'Google login expired. Reconnect in the You tab.'; }
    const e = new Error(msg); e.reason = reason; e.code = j.error.code;
    e.fatal = ['quotaExceeded', 'keyInvalid', 'accessNotConfigured', 'forbidden', 'dailyLimitExceeded'].includes(reason) || /referer|API key/i.test(raw);
    throw e;
  }
  return j;
}
async function cached(name, ttlMin, fn) {
  const c = LS.get('c:' + name);
  if (c && Date.now() - c.t < ttlMin * 6e4) return c.v;
  const v = await fn();
  LS.set('c:' + name, { t: Date.now(), v });
  return v;
}
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0, fatal = null;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length && !fatal) {
      const k = i++;
      try { out[k] = await fn(items[k]); } catch (e) { if (e.fatal) fatal = e; out[k] = null; }
    }
  }));
  if (fatal) throw fatal;
  return out;
}
const secs = d => { const m = String(d).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };
const fmtDur = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const ago = iso => { const d = (Date.now() - new Date(iso)) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : d < 30 ? Math.floor(d) + ' days ago' : d < 365 ? Math.floor(d / 30) + ' months ago' : Math.floor(d / 365) + ' years ago'; };
const views = n => { n = +n || 0; return n >= 1e9 ? (n / 1e9).toFixed(1).replace('.0', '') + 'B views' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + 'M views' : n >= 1e3 ? Math.round(n / 1e3) + 'K views' : n + ' views'; };

async function resolve(h) {
  const m = LS.get('ch', {});
  if (h in m) return m[h];
  const j = await yt('channels', { part: 'snippet', forHandle: h });
  const it = j.items?.[0];
  const v = it ? { id: it.id, title: it.snippet.title, av: it.snippet.thumbnails?.default?.url || '' } : null;
  if (v) noteChannel(v.id, v.title, v.av);
  const m2 = LS.get('ch', {}); m2[h] = v; LS.set('ch', m2);
  return v;
}
async function toId(x) { if (/^UC[\w-]{22}$/.test(x)) return x; const c = await resolve(x); return c?.id || null; }
async function fillAvatars(ids) {
  const miss = [...new Set(ids)].filter(id => id && !AV[id]).slice(0, 150);
  for (let i = 0; i < miss.length; i += 50) {
    const j = await yt('channels', { part: 'snippet', id: miss.slice(i, i + 50).join(','), maxResults: 50 });
    for (const c of j.items || []) noteChannel(c.id, c.snippet.title, c.snippet.thumbnails?.default?.url);
  }
}
async function plist(pid, n) {
  const j = await yt('playlistItems', { part: 'contentDetails', playlistId: pid, maxResults: n });
  return (j.items || []).map(i => i.contentDetails.videoId);
}
// kind: 'short' uses the channel's Shorts-only playlist, 'long' the long-form-only playlist; falls back to all uploads.
function chVideos(id, kind, n) {
  return cached('cv:' + kind + ':' + id, 180, async () => {
    const base = id.slice(2);
    try { const v = await plist((kind === 'short' ? 'UUSH' : 'UULF') + base, n); if (v.length) return v; } catch (e) { if (e.fatal) throw e; }
    try { return await plist('UU' + base, n); } catch (e) { if (e.fatal) throw e; return []; }
  });
}
async function details(ids) {
  ids = [...new Set(ids.filter(Boolean))];
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const j = await yt('videos', { part: 'snippet,contentDetails,statistics', id: ids.slice(i, i + 50).join(',') });
    for (const v of j.items || []) {
      const o = {
        id: v.id, t: v.snippet.title, ch: v.snippet.channelTitle, cid: v.snippet.channelId, pub: v.snippet.publishedAt,
        s: secs(v.contentDetails.duration), vw: v.statistics?.viewCount || 0,
        th: v.snippet.thumbnails?.maxres?.url || v.snippet.thumbnails?.high?.url || v.snippet.thumbnails?.medium?.url || '',
        d: (v.snippet.description || '').slice(0, 900), live: v.snippet.liveBroadcastContent !== 'none'
      };
      noteChannel(o.cid, o.ch);
      out.push(o);
    }
  }
  return out;
}
const remember = list => { for (const v of list) VID.set(v.id, v); return list; };

/* ================= shared rendering ================= */
function avHTML(id, title) {
  const u = AV[id];
  return u ? `<span class="av"><img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>` : `<span class="av">${esc((title || '?').trim().charAt(0).toUpperCase())}</span>`;
}
function cardHTML(v) {
  return `<button class="card" data-v="${esc(v.id)}">
    <div class="thumb"><img src="${esc(v.th)}" alt="" loading="lazy"><span class="dur">${v.live ? 'LIVE' : fmtDur(v.s)}</span></div>
    <div class="vrow">${avHTML(v.cid, v.ch)}<div><b>${esc(v.t)}</b><span>${esc(v.ch)} · ${views(v.vw)} · ${ago(v.pub)}</span></div></div>
  </button>`;
}
const gridHTML = list => '<div class="grid">' + list.map(cardHTML).join('') + '</div>';
const skel = n => '<div class="skel">' + '<div></div>'.repeat(n) + '</div>';
const emptyHTML = (h, p, btn) => `<div class="empty"><h2>${esc(h)}</h2><p>${esc(p)}</p>${btn ? `<div class="row">${btn}</div>` : ''}</div>`;
const errHTML = e => e.nokey
  ? emptyHTML('YouTube key not connected', 'Add the YT_KEY secret in Cloudflare (Worker → Settings → Variables and Secrets), or paste a personal key in the You tab.', '<button class="btn pri" data-go="you">Open You tab</button>')
  : `<div class="empty"><p class="bad">${esc(e.message)}</p></div>`;

/* ================= favourites ================= */
function isFav(id) { return !!favs[id]; }
function toggleFav(id) {
  if (!id) return;
  if (favs[id]) { delete favs[id]; toast('Removed from favourites'); }
  else { favs[id] = { id, title: NAMES[id] || '' }; toast('Added to favourites'); }
  LS.set('favs', favs);
  LS.del('c:sh:fav'); LS.del('c:home');
  $$(`[data-star="${CSS.escape(id)}"]`).forEach(b => b.classList.toggle('on', isFav(id)));
  syncShortStar();
}
const starBtn = id => `<button class="star ${isFav(id) ? 'on' : ''}" data-star="${esc(id)}" aria-label="Favourite">${STAR}</button>`;

/* ================= HOME ================= */
let hchip = LS.get('hchip', 'foryou');
let homeTok = 0;
function homeChips() {
  const t = CAT.filter(x => x.kind !== 'smart' || on.includes(x.id));
  const chips = [['foryou', 'For you'], ['subs', 'Subscriptions'], ['favs', 'Favourites'], ...t.map(x => [x.id, x.name])];
  if (!chips.some(c => c[0] === hchip) && !hchip.startsWith('q:')) hchip = 'foryou';
  $('#hchips').innerHTML = (hchip.startsWith('q:') ? `<button class="chip on" data-h="${esc(hchip)}">“${esc(hchip.slice(2))}”</button>` : '') +
    chips.map(([id, n]) => `<button class="chip ${id === hchip ? 'on' : ''}" data-h="${esc(id)}">${esc(n)}</button>`).join('');
}
async function homeFeed(which) {
  if (which.startsWith('q:')) {
    return cached('q:' + which.slice(2).toLowerCase(), 60, async () => {
      const j = await yt('search', { part: 'id', type: 'video', q: which.slice(2), maxResults: 30, relevanceLanguage: 'en' });
      return (await details((j.items || []).map(i => i.id.videoId))).filter(v => v.s > 60 || v.live);
    });
  }
  if (TOPIC[which]) {
    return cached('tf:' + which, 180, async () => {
      const pick = shuffle(TOPIC[which].ch).slice(0, 14);
      const ids = (await pool(pick, 6, async h => { const id = await toId(h); return id ? (await chVideos(id, 'long', 6)).slice(0, 4) : []; })).flat();
      return (await details(ids)).filter(v => v.s > 180).sort((a, b) => new Date(b.pub) - new Date(a.pub));
    });
  }
  // for you / subs / favs: weighted channel mix
  return cached(which === 'foryou' ? 'home' : 'home:' + which, 120, async () => {
    const w = new Map(); const add = (id, x) => { if (id) w.set(id, (w.get(id) || 0) + x); };
    const subs = LS.get('subs', []), hist = LS.get('hist', null);
    if (which !== 'subs') shuffle(Object.keys(favs)).slice(0, which === 'favs' ? 30 : 12).forEach(id => add(id, 3));
    if (which === 'foryou') (hist?.top || []).slice(0, 14).forEach((c, i) => add(c.id, 2.6 - i * 0.08));
    if (which !== 'favs') shuffle(subs).slice(0, which === 'subs' ? 30 : 12).forEach(s => add(s.id, 1.6));
    let chans = [...w.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
    if (!chans.length) {
      if (which !== 'foryou') return [];
      const hs = shuffle(CAT.filter(t => on.includes(t.id)).flatMap(t => t.ch)).slice(0, 18);
      chans = (await pool(hs, 6, toId)).filter(Boolean).map(id => [id, 1]);
    }
    const weight = Object.fromEntries(chans);
    const ids = (await pool(chans, 6, async ([id]) => (await chVideos(id, 'long', 8)).slice(0, 5))).flat();
    const vids = (await details(ids)).filter(v => v.s > 180 || v.live);
    const seen = new Set(LS.get('seen', []));
    const score = v => (weight[v.cid] || 1) * 2 - (Date.now() - new Date(v.pub)) / (7 * 864e5) - (seen.has(v.id) ? 4 : 0) + Math.random() * 1.5;
    return vids.map(v => [score(v), v]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  });
}
async function renderHome() {
  homeChips();
  const tok = ++homeTok, L = $('#hlist');
  L.innerHTML = skel(6);
  try {
    const list = remember(await homeFeed(hchip));
    if (tok !== homeTok) return;
    if (!list.length) {
      L.innerHTML = hchip === 'subs' ? emptyHTML('No subscriptions yet', 'Connect your Google account in the You tab to bring in your subscriptions.', '<button class="btn pri" data-go="you">Connect Google</button>')
        : hchip === 'favs' ? emptyHTML('No favourites yet', 'Star creators in Explore, on Shorts or under any video.', '<button class="btn pri" data-go="explore">Explore creators</button>')
        : emptyHTML('Nothing here yet', 'Try another chip or refresh in the You tab.');
      return;
    }
    L.innerHTML = gridHTML(list);
    fillAvatars(list.map(v => v.cid)).then(() => { if (tok === homeTok) $$('#hlist .card').forEach(c => { const v = VID.get(c.dataset.v); if (v && AV[v.cid]) c.querySelector('.av').outerHTML = avHTML(v.cid, v.ch); }); }).catch(() => {});
  } catch (e) { if (tok === homeTok) L.innerHTML = errHTML(e); }
}

/* ================= SHORTS ================= */
const feedEl = $('#feed');
let feed = [], rendered = 0, cur = -1, player = null, shortTok = 0, shortsLoaded = false;
const ytReady = new Promise(r => { window.onYouTubeIframeAPIReady = r; });
{ const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.append(s); }
const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) activate(+e.target.dataset.i); }, { root: feedEl, threshold: 0.6 });

function shortPool(m) {
  if (m === 'fav') return Object.keys(favs);
  const topics = m === 'funny' ? CAT.filter(t => t.kind === 'funny') : CAT.filter(t => t.kind === 'smart' && on.includes(t.id));
  return [...new Set(topics.flatMap(t => t.ch))];
}
async function loadShorts(m) {
  return cached('sh:' + m, m === 'default' ? 240 : 150, async () => {
    let ids;
    if (m === 'default') {
      const after = new Date(Date.now() - 7 * 864e5).toISOString();
      const j = await yt('search', { part: 'id', type: 'video', videoDuration: 'short', q: '#shorts', order: 'viewCount', publishedAfter: after, regionCode: 'GB', relevanceLanguage: 'en', maxResults: 50 });
      ids = (j.items || []).map(i => i.id.videoId);
    } else {
      const pick = shuffle(shortPool(m)).slice(0, 26);
      ids = (await pool(pick, 6, async x => { const id = await toId(x); return id ? chVideos(id, 'short', 15) : []; })).flat();
    }
    return (await details(ids)).filter(v => v.s > 0 && v.s <= 180);
  });
}
function orderShorts(list) {
  const seen = new Set(LS.get('seen', []));
  const sc = v => (seen.has(v.id) ? 0 : 10) + Math.max(0, 3 - (Date.now() - new Date(v.pub)) / (30 * 864e5)) + Math.random() * 4;
  return list.map(v => [sc(v), v]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
function markSeen(id) { const s = LS.get('seen', []); if (!s.includes(id)) { s.push(id); LS.set('seen', s.slice(-5000)); } }
function today() { const d = new Date().toDateString(); const c = LS.get('day', null); return c && c.d === d ? c : { d, n: 0 }; }
function slideHTML(v, i) {
  return `<div class="slide" data-i="${i}">
    <div class="ph" style="background-image:url('${esc(v.th)}')"></div>
    <div class="pl"><img src="${esc(v.th)}" alt="" loading="lazy"></div>
    <div class="info">${avHTML(v.cid, v.ch)}<div><b>${esc(v.t)}</b><span>${esc(v.ch)} · ${views(v.vw)}</span><a href="https://youtube.com/shorts/${esc(v.id)}" target="_blank" rel="noopener">Open ↗</a></div></div>
  </div>`;
}
function renderMore() {
  const next = feed.slice(rendered, rendered + 12);
  if (!next.length) return;
  feedEl.insertAdjacentHTML('beforeend', next.map((v, k) => slideHTML(v, rendered + k)).join(''));
  $$('#feed .slide').slice(rendered).forEach(el => io.observe(el));
  rendered += next.length;
}
const smsg = h => { feedEl.innerHTML = `<div class="smsg"><div>${h}</div></div>`; };
async function showMode(m) {
  mode = m; LS.set('mode', m); shortsLoaded = true;
  $$('.modes button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  stopPlayer(); cur = -1; rendered = 0; feed = []; syncShortStar();
  const tok = ++shortTok;
  if (m === 'fav' && !Object.keys(favs).length) return smsg(emptyHTML('No favourite creators yet', 'Tap the star on any Short, video or creator in Explore. This feed then plays only their Shorts.', '<button class="btn pri" data-go="explore">Pick creators</button>'));
  smsg('<div class="spin"></div>Loading ' + ({ default: 'Default', funny: 'Funny', smart: 'Smart', fav: 'favourite' }[m]) + ' Shorts…');
  try {
    const list = await loadShorts(m);
    if (tok !== shortTok) return;
    feed = orderShorts(remember(list));
    if (!feed.length) return smsg(emptyHTML('No Shorts found', m === 'smart' ? 'Turn on more topics in Explore.' : 'Try another mode or refresh in the You tab.'));
    feedEl.innerHTML = ''; feedEl.scrollTop = 0;
    renderMore();
    fillAvatars(feed.slice(0, 80).map(v => v.cid)).then(() => { if (tok === shortTok) $$('#feed .slide').forEach(s => { const v = feed[+s.dataset.i]; if (v && AV[v.cid]) s.querySelector('.info .av').outerHTML = avHTML(v.cid, v.ch); }); }).catch(() => {});
  } catch (e) { if (tok === shortTok) smsg(errHTML(e)); }
}
function stopPlayer() { if (player) { try { player.destroy(); } catch {} player = null; } }
function syncShortStar() { const v = feed[cur]; $('#sstar').classList.toggle('on', !!(v && isFav(v.cid))); }
async function activate(i) {
  if (i === cur) return;
  cur = i;
  const v = feed[i]; if (!v) return;
  syncShortStar();
  if (i >= rendered - 3) renderMore();
  markSeen(v.id);
  const c = today(); c.n++; LS.set('day', c);
  if (limit > 0 && c.n >= limit && (c.n - limit) % 20 === 0) showBreak(c.n);
  await ytReady;
  if (cur !== i || view !== 'shorts') return;
  stopPlayer();
  $$('#feed .pl').forEach(pl => { if (!pl.querySelector('img')) { const s = feed[+pl.parentElement.dataset.i]; pl.innerHTML = s ? `<img src="${esc(s.th)}" alt="">` : ''; } });
  const slot = feedEl.querySelector(`.slide[data-i="${i}"] .pl`);
  if (!slot) return;
  slot.innerHTML = '<div></div>';
  player = new YT.Player(slot.firstChild, {
    videoId: v.id, width: '100%', height: '100%',
    playerVars: { autoplay: 1, mute: sound ? 0 : 1, playsinline: 1, loop: 1, playlist: v.id, rel: 0, modestbranding: 1 },
    events: { onReady: e => { try { sound ? e.target.unMute() : e.target.mute(); e.target.playVideo(); } catch {} } }
  });
}
function go(d) { const n = Math.max(0, Math.min(feed.length - 1, (cur < 0 ? 0 : cur) + d)); feedEl.querySelector(`.slide[data-i="${n}"]`)?.scrollIntoView({ behavior: 'smooth' }); }
function drawSound() {
  $('#snd').innerHTML = sound
    ? '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>';
}
function showBreak(n) {
  $('#brkP').textContent = `That's ${n} Shorts today. ` + (mode === 'smart' ? 'Fancy one proper video instead?' : 'Want the ones that actually teach you something?');
  $('#brkSmart').textContent = mode === 'smart' ? 'Go to Home' : 'Switch to Smart';
  $('#brk').classList.add('on');
  try { player?.pauseVideo(); } catch {}
}

/* ================= EXPLORE ================= */
let exTopic = null;
const kindLabel = t => t.kind === 'smart' ? 'Smart Shorts' : t.kind === 'funny' ? 'Funny Shorts' : 'Home only';
function tileHTML(t) {
  const sw = t.kind === 'smart' ? `<button class="sw ${on.includes(t.id) ? 'on' : ''}" data-tog="${t.id}" role="switch" aria-checked="${on.includes(t.id)}" aria-label="Use ${esc(t.name)} in Smart Shorts"></button>` : '';
  return `<div class="tile" style="--c:${t.color}"><button class="tmain" data-open="${t.id}"><span class="tdot"><svg viewBox="0 0 24 24">${ICON[t.id] || ''}</svg></span><b>${esc(t.name)}</b><span>${t.ch.length} creators · ${kindLabel(t)}</span></button>${sw}</div>`;
}
function renderExplore() {
  exTopic = null;
  const nOn = on.length, nFav = Object.keys(favs).length;
  $('#explore').innerHTML = `<div class="pad"><h1>Explore</h1><p class="lead">Switch on the topics that feed your Smart Shorts (${nOn} on). Tap a topic to see its creators and star favourites (${nFav} starred).</p></div><div class="tiles">${CAT.map(tileHTML).join('')}</div>`;
}
async function openTopic(id) {
  const t = TOPIC[id]; if (!t) return;
  exTopic = id;
  const ex = $('#explore');
  const sw = t.kind === 'smart' ? `<div class="row"><button class="sw ${on.includes(id) ? 'on' : ''}" style="--c:${t.color}" data-tog="${id}" role="switch" aria-checked="${on.includes(id)}" aria-label="In Smart Shorts"></button><span>In my Smart Shorts</span></div>` : '';
  ex.innerHTML = `<div class="pad"><button class="back" data-back>‹ All topics</button><h1>${esc(t.name)}</h1><p class="lead">${esc(t.desc)}</p>${sw}<div class="row"><button class="btn" data-hgo="${id}">Watch this topic on Home</button></div></div>
    <div class="crs" id="crs">${t.ch.map(h => `<div class="cr"><span class="av"></span><div class="crm"><div><b>${esc(h)}</b><span>Loading…</span></div></div></div>`).join('')}</div>`;
  ex.scrollTop = 0;
  try {
    const res = await pool(t.ch, 6, resolve);
    if (exTopic !== id) return;
    $('#crs').innerHTML = t.ch.map((h, i) => {
      const c = res[i];
      if (!c) return `<div class="cr dim"><span class="av">?</span><div class="crm"><div><b>${esc(h)}</b><span>Not found on YouTube</span></div></div></div>`;
      return `<div class="cr"><button class="crm" data-ch="${esc(c.id)}">${avHTML(c.id, c.title)}<div><b>${esc(c.title)}</b><span>${esc(h)}</span></div></button>${starBtn(c.id)}</div>`;
    }).join('');
  } catch (e) { if (exTopic === id) $('#crs').innerHTML = errHTML(e); }
}
function toggleTopic(id) {
  on = on.includes(id) ? on.filter(x => x !== id) : [...on, id];
  LS.set('on', on); LS.del('c:sh:smart'); LS.del('c:home');
  $$(`[data-tog="${id}"]`).forEach(b => { b.classList.toggle('on', on.includes(id)); b.setAttribute('aria-checked', on.includes(id)); });
  if (mode === 'smart') shortsLoaded = false;
}

/* ================= SHEET: video + channel ================= */
function openSheet(html) {
  $('#sbody').innerHTML = html; $('#sbody').scrollTop = 0;
  if (!$('#sheet').classList.contains('on')) { $('#sheet').classList.add('on'); history.pushState({ sheet: 1 }, ''); }
  try { player?.pauseVideo(); } catch {}
}
function hideSheet() { $('#sheet').classList.remove('on'); $('#sbody').innerHTML = ''; if (view === 'shorts') try { player?.playVideo(); } catch {} }
function openVideo(v) {
  markSeen(v.id);
  openSheet(`<div class="vp"><iframe src="https://www.youtube.com/embed/${encodeURIComponent(v.id)}?autoplay=1&playsinline=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="${esc(v.t)}"></iframe></div>
    <div class="meta"><h2>${esc(v.t)}</h2><p class="sub">${views(v.vw)} · ${ago(v.pub)}</p>
      <div class="cr" style="border:0;margin-top:8px"><button class="crm" data-ch="${esc(v.cid)}">${avHTML(v.cid, v.ch)}<div><b>${esc(v.ch)}</b><span>More from this creator ›</span></div></button>${starBtn(v.cid)}</div>
      <div class="row"><a class="btn" href="https://youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener">Open in YouTube ↗</a></div>
      ${v.d ? `<p class="desc">${esc(v.d)}</p>` : ''}</div>`);
}
async function openChannel(id) {
  const title = NAMES[id] || 'Creator';
  openSheet(`<div class="chead">${avHTML(id, title)}<div style="flex:1"><h2>${esc(title)}</h2><a href="https://youtube.com/channel/${esc(id)}" target="_blank" rel="noopener">Open channel ↗</a></div>${starBtn(id)}</div><div id="chv">${skel(4)}</div>`);
  try {
    const vids = remember((await details(await chVideos(id, 'long', 15))).sort((a, b) => new Date(b.pub) - new Date(a.pub)));
    if ($('#chv')) $('#chv').innerHTML = vids.length ? gridHTML(vids) : emptyHTML('No videos found', '');
  } catch (e) { if ($('#chv')) $('#chv').innerHTML = errHTML(e); }
}

/* ================= YOU: account, history, settings ================= */
function loadGis() {
  if (!clientId || window.google?.accounts?.oauth2 || $('#gis')) return;
  const s = document.createElement('script'); s.id = 'gis'; s.src = 'https://accounts.google.com/gsi/client'; s.async = true; document.head.append(s);
}
function connectGoogle() {
  if (!clientId) return toast('Paste your OAuth Client ID first');
  if (!window.google?.accounts?.oauth2) { loadGis(); return toast('Google sign-in is loading. Tap again in a second.'); }
  const tc = google.accounts.oauth2.initTokenClient({
    client_id: clientId, scope: 'https://www.googleapis.com/auth/youtube.readonly',
    callback: async r => {
      if (r.error || !r.access_token) return toast('Google sign-in was cancelled');
      token = r.access_token; tokenExp = Date.now() + ((+r.expires_in || 3600) - 60) * 1000;
      try { sessionStorage.setItem('bf:tok', JSON.stringify({ v: token, exp: tokenExp })); } catch {}
      await importSubs();
    },
    error_callback: () => toast('Google sign-in window was closed or blocked')
  });
  tc.requestAccessToken();
}
async function importSubs() {
  toast('Importing your subscriptions…');
  try {
    const out = []; let pt = '';
    do {
      const p = { part: 'snippet', mine: 'true', maxResults: 50, order: 'relevance' }; if (pt) p.pageToken = pt;
      const j = await yt('subscriptions', p, true);
      for (const s of j.items || []) { const id = s.snippet.resourceId.channelId; out.push({ id, title: s.snippet.title }); noteChannel(id, s.snippet.title, s.snippet.thumbnails?.default?.url); }
      pt = j.nextPageToken || '';
    } while (pt && out.length < 2000);
    LS.set('subs', out); LS.set('subsAt', Date.now()); LS.delPrefix('c:home');
    toast(`Imported ${out.length} subscriptions`); renderYou();
  } catch (e) { toast(e.message); }
}
async function importHistory(file) {
  toast('Reading your watch history…');
  try {
    const text = file.text ? await file.text() : await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsText(file); });
    const entries = [];
    if (/^\s*\[/.test(text)) {
      for (const e of JSON.parse(text)) {
        const v = (e.titleUrl || '').match(/v=([\w-]{11})/)?.[1];
        const c = (e.subtitles?.[0]?.url || '').match(/channel\/(UC[\w-]{22})/)?.[1];
        if (c) entries.push({ v, c, n: e.subtitles[0].name || '' });
      }
    } else {
      // Takeout's default HTML format: each entry is "Watched <video link> <channel link>"
      const re = /watch\?v=([\w-]{11})[^>]*>[\s\S]{0,600}?channel\/(UC[\w-]{22})[^>]*>([^<]*)</g;
      let m; while ((m = re.exec(text))) entries.push({ v: m[1], c: m[2], n: m[3].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim() });
    }
    if (!entries.length) return toast('No watch history found in that file. Pick watch-history.json or watch-history.html.');
    const cnt = new Map();
    for (const e of entries) { const x = cnt.get(e.c) || { id: e.c, title: e.n, n: 0 }; x.n++; cnt.set(e.c, x); noteChannel(e.c, e.n); }
    const top = [...cnt.values()].sort((a, b) => b.n - a.n).slice(0, 200);
    LS.set('hist', { top, total: entries.length, channels: cnt.size, at: Date.now() });
    const seen = new Set(LS.get('seen', [])); entries.slice(0, 5000).forEach(e => e.v && seen.add(e.v)); LS.set('seen', [...seen].slice(-5000));
    LS.delPrefix('c:home');
    toast(`Imported ${entries.length.toLocaleString()} watched videos from ${cnt.size.toLocaleString()} channels`);
    renderYou();
    fillAvatars(top.slice(0, 60).map(c => c.id)).then(() => view === 'you' && renderYou()).catch(() => {});
  } catch (e) { toast('Could not read that file: ' + e.message); }
}
function renderYou() {
  const subs = LS.get('subs', []), hist = LS.get('hist', null), fl = Object.values(favs);
  $('#yo').innerHTML = `
  <h1>You</h1>
  <div class="box">
    <h2>1. YouTube API key <span class="pill ok">${key ? 'Personal key' : 'Using server key'}</span></h2>
    <p>The app uses the key stored securely on the server. Only paste a key here to override it on this device.</p>
    <label for="kIn">API key</label><input id="kIn" type="password" value="${esc(key)}" placeholder="AIza…" autocomplete="off" spellcheck="false">
    <div class="row"><button class="btn pri" id="kSave">Save key</button></div>
  </div>
  <div class="box">
    <h2>2. Your subscriptions <span class="pill ${subs.length ? 'ok' : ''}">${subs.length ? subs.length + ' imported' : 'Not connected'}</span></h2>
    <p>Sign in with Google so your subscriptions shape Home. Needs an OAuth Client ID from the same Google Cloud project.</p>
    <label for="cIn">OAuth Client ID</label><input id="cIn" type="text" value="${esc(clientId)}" placeholder="1234…apps.googleusercontent.com" autocomplete="off" spellcheck="false">
    <div class="row"><button class="btn" id="cSave">Save ID</button><button class="btn pri" id="gCon">${subs.length ? 'Re-sync subscriptions' : 'Connect Google'}</button></div>
  </div>
  <div class="box">
    <h2>3. Your watch history <span class="pill ${hist ? 'ok' : ''}">${hist ? hist.total.toLocaleString() + ' videos' : 'Not imported'}</span></h2>
    <p>YouTube doesn't share recommendations with apps, so Brainfeed learns from your real history instead. Your most-watched channels drive "For you".</p>
    <ol><li>Go to <a href="https://takeout.google.com" target="_blank" rel="noopener">takeout.google.com</a> → "Deselect all" → tick only <b>YouTube and YouTube Music</b>.</li>
    <li>"All YouTube data included" → keep only <b>history</b>. "Multiple formats" → history: <b>JSON</b> (HTML works too).</li>
    <li>Export, download the zip, unzip it, then pick <b>watch-history.json</b> below.</li></ol>
    <div class="row"><span class="btn pri file">Choose watch-history file<input type="file" id="hIn" accept=".json,.html,application/json,text/html"></span></div>
    ${hist ? `<label>Your most-watched channels</label><div class="crs" style="padding:0">${hist.top.slice(0, 12).map(c => `<div class="cr"><button class="crm" data-ch="${esc(c.id)}">${avHTML(c.id, c.title)}<div><b>${esc(c.title || NAMES[c.id] || c.id)}</b><span>${c.n} videos watched</span></div></button>${starBtn(c.id)}</div>`).join('')}</div>` : ''}
  </div>
  <div class="box">
    <h2>Favourite creators <span class="pill">${fl.length}</span></h2>
    <p>The Favs Shorts mode plays only these creators. Star them in Explore, on Shorts or under videos.</p>
    ${fl.length ? `<div class="crs" style="padding:0">${fl.map(f => `<div class="cr"><button class="crm" data-ch="${esc(f.id)}">${avHTML(f.id, f.title || NAMES[f.id])}<div><b>${esc(f.title || NAMES[f.id] || f.id)}</b></div></button>${starBtn(f.id)}</div>`).join('')}</div>` : ''}
  </div>
  <div class="box">
    <h2>Brain check</h2>
    <p>After this many Shorts in a day you get a nudge. 0 turns it off. Today: ${today().n}.</p>
    <label for="lIn">Shorts per day</label><input id="lIn" type="number" min="0" inputmode="numeric" value="${limit}">
    <div class="row"><button class="btn" id="lSave">Save</button><button class="btn" id="refresh">Refresh all feeds</button></div>
  </div>`;
}

/* ================= navigation ================= */
let view = 'home';
function setView(v) {
  view = v;
  $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $$('.view').forEach(s => s.classList.toggle('on', s.id === v));
  if (v === 'shorts') { if (!shortsLoaded) showMode(mode); else try { player?.playVideo(); } catch {} }
  else try { player?.pauseVideo(); } catch {}
  if (v === 'explore' && !exTopic) renderExplore();
  if (v === 'you') renderYou();
}

/* ================= events ================= */
document.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); });
$('.modes').addEventListener('click', e => { const b = e.target.closest('button'); if (b && (b.dataset.m !== mode || !feed.length)) showMode(b.dataset.m); });
$('#snd').onclick = () => { sound = !sound; LS.set('sound', sound); drawSound(); try { sound ? player?.unMute() : player?.mute(); } catch {} };
$('#up').onclick = () => go(-1);
$('#dn').onclick = () => go(1);
$('#sstar').onclick = () => { const v = feed[cur]; if (v) toggleFav(v.cid); };
$('#brkGo').onclick = () => { $('#brk').classList.remove('on'); try { player?.playVideo(); } catch {} };
$('#brkSmart').onclick = () => { $('#brk').classList.remove('on'); if (mode === 'smart') setView('home'); else showMode('smart'); };
$('#hchips').addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (!b) return; hchip = b.dataset.h; LS.set('hchip', hchip.startsWith('q:') ? 'foryou' : hchip); renderHome(); $('#home').scrollTop = 0; });
$('#sf').addEventListener('submit', e => { e.preventDefault(); const q = $('#sq').value.trim(); if (!q) return; $('#sq').blur(); hchip = 'q:' + q; renderHome(); $('#home').scrollTop = 0; });
$('#sback').onclick = () => history.back();
window.addEventListener('popstate', () => { if ($('#sheet').classList.contains('on')) hideSheet(); });
document.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  if (e.key === 'Escape' && $('#sheet').classList.contains('on')) history.back();
  if (view !== 'shorts' || $('#sheet').classList.contains('on')) return;
  if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1); }
  if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1); }
  if (e.key === 'm') $('#snd').click();
  if (e.key === 'f') $('#sstar').click();
});
// one delegated handler for cards, creators, stars, topic toggles and shortcuts
document.addEventListener('click', e => {
  const t = e.target;
  const star = t.closest('[data-star]'); if (star) { e.stopPropagation(); return toggleFav(star.dataset.star); }
  const tog = t.closest('[data-tog]'); if (tog) return toggleTopic(tog.dataset.tog);
  const card = t.closest('[data-v]'); if (card && !card.closest('nav')) { const v = VID.get(card.dataset.v); if (v) return openVideo(v); }
  const ch = t.closest('[data-ch]'); if (ch) return openChannel(ch.dataset.ch);
  const op = t.closest('[data-open]'); if (op) return openTopic(op.dataset.open);
  if (t.closest('[data-back]')) return renderExplore();
  const hg = t.closest('[data-hgo]'); if (hg) { hchip = hg.dataset.hgo; LS.set('hchip', hchip); setView('home'); renderHome(); return; }
  const g = t.closest('[data-go]'); if (g) { if ($('#sheet').classList.contains('on')) history.back(); return setView(g.dataset.go); }
  if (t.id === 'kSave') { key = $('#kIn').value.trim(); LS.set('key', key); toast(key ? 'Key saved' : 'Key removed'); shortsLoaded = false; renderHome(); renderYou(); }
  if (t.id === 'cSave') { clientId = $('#cIn').value.trim(); LS.set('cid', clientId); loadGis(); toast('Client ID saved'); }
  if (t.id === 'gCon') { const v = $('#cIn').value.trim(); if (v !== clientId) { clientId = v; LS.set('cid', v); loadGis(); } if (token && tokenExp > Date.now()) importSubs(); else connectGoogle(); }
  if (t.id === 'lSave') { limit = Math.max(0, +$('#lIn').value || 0); LS.set('limit', limit); toast('Saved'); }
  if (t.id === 'refresh') { LS.delPrefix('c:'); shortsLoaded = false; toast('Feeds will reload'); renderHome(); }
});
document.addEventListener('change', e => { if (e.target.id === 'hIn' && e.target.files[0]) importHistory(e.target.files[0]); });

/* ================= start ================= */
drawSound();
loadGis();
$$('.modes button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
const start = location.hash.slice(1);
setView(['shorts', 'explore', 'you'].includes(start) ? start : 'home');
if (view === 'home') renderHome();
}
