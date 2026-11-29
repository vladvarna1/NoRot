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
let sound = LS.get('sound2', LS.get('sound', true));   // keeps your earlier mute choice; 'off' plays at volume 0 instead of muting
let mode = LS.get('mode', 'smart');
let defMin = LS.get('defMin', 15);          // Default-mode Shorts time nudge, minutes per day (0 = off)
let hidden = LS.get('hidden', {});          // creators marked 'Not for me'
const RATING = LS.get('rate', {});          // videoId -> 'like' | 'dislike'
let tokenScope = '';
let token = null, tokenExp = 0;
try { const t = JSON.parse(sessionStorage.getItem('bf:tok') || 'null'); if (t && t.exp > Date.now()) { token = t.v; tokenExp = t.exp; tokenScope = t.sc || ''; } } catch {}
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
// Writes (like, comment, subscribe) go straight to Google with your sign-in token.
async function ytWrite(method, path, params, body) {
  const u = new URL(API + path);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  const r = await fetch(u, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (j.error) {
    const reason = j.error.errors?.[0]?.reason || '';
    if (r.status === 401) { token = null; throw new Error('Google sign-in expired. Tap again to reconnect.'); }
    if (reason === 'quotaExceeded') throw new Error('Today\'s YouTube quota is used up.');
    if (reason === 'insufficientPermissions' || r.status === 403 && /scope|permission/i.test(j.error.message || '')) { token = null; throw new Error('Needs the full YouTube permission. Tap again to approve it.'); }
    throw new Error(j.error.message || 'YouTube refused that action');
  }
  return j;
}
// swr: when the cache is old, return it instantly and refresh it in the background for next time.
const inflight = {};
async function cached(name, ttlMin, fn, swr) {
  const c = LS.get('c:' + name);
  if (c && Date.now() - c.t < ttlMin * 6e4) return c.v;
  const run = () => inflight[name] || (inflight[name] = fn().then(v => { LS.set('c:' + name, { t: Date.now(), v }); return v; }).finally(() => { delete inflight[name]; }));
  if (c && swr) { run().catch(() => {}); return c.v; }
  return run();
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
        s: secs(v.contentDetails.duration), vw: v.statistics?.viewCount || 0, lk: v.statistics?.likeCount, cm: v.statistics?.commentCount,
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
}
const starBtn = id => `<button class="star ${isFav(id) ? 'on' : ''}" data-star="${esc(id)}" aria-label="Favourite">${STAR}</button>`;

/* ================= HOME ================= */
let hchip = LS.get('hchip', 'foryou');
let hsort = LS.get('hsort', 'recent');                                        // recent | popular | classics
let hx = LS.get('hx', CAT.filter(t => t.kind === 'smart').map(t => t.id));    // topics switched on in Home → Explore
let homeTok = 0;
const SORTS = [['recent', 'Recent'], ['popular', 'Popular'], ['classics', 'Classics']];
const QSORTS = [['popular', 'Popular'], ['recent', 'Recent'], ['classics', 'Classics'], ['shorts', 'Shorts']];
const SNOTE = { recent: 'Newest uploads', popular: 'Most viewed, last 30 days', classics: 'All-time must-sees', shorts: 'Educational Shorts · tap one to swipe through them' };
const daysAgo = n => new Date(Date.now() - n * 864e5).toISOString();
function homeChips() {
  const chips = [['foryou', 'For you'], ['explore', 'Explore'], ['subs', 'Subscriptions'], ['favs', 'Favourites']];
  if (!chips.some(c => c[0] === hchip) && !hchip.startsWith('q:')) hchip = 'foryou';
  $('#hchips').innerHTML = (hchip.startsWith('q:') ? `<button class="chip on" data-h="${esc(hchip)}">“${esc(hchip.slice(2))}”</button>` : '') +
    chips.map(([id, n]) => `<button class="chip ${id === hchip ? 'on' : ''}" data-h="${esc(id)}">${esc(n)}</button>`).join('');
  const isQ = hchip.startsWith('q:');
  if (!isQ && hsort === 'shorts') hsort = 'recent';
  const sorts = isQ ? QSORTS : SORTS;
  $('#hbar').innerHTML = !(isQ || hchip === 'explore') ? '' :
    (isQ ? `<h2 class="qh">Results for “${esc(hchip.slice(2))}”</h2>` : '') +
    (hchip === 'explore' ? topicPickerHTML() : '') +
    `<div class="seg" role="tablist">${sorts.map(([id, n]) => `<button class="${id === hsort ? 'on' : ''}" data-hs="${id}" role="tab" aria-selected="${id === hsort}">${n}</button>`).join('')}<span class="segnote">${SNOTE[hsort]}</span></div>`;
}
let tpOpen = false;
function topicPickerHTML() {
  const label = hx.length === CAT.length ? 'All topics' : hx.length ? hx.map(id => TOPIC[id]?.name).slice(0, 2).join(', ') + (hx.length > 2 ? ` +${hx.length - 2}` : '') : 'No topics';
  return `<div class="tpick"><button class="tpbtn" data-tp aria-expanded="${tpOpen}"><svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Topics: <b>${esc(label)}</b><svg class="car" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
    <div class="tpop" ${tpOpen ? '' : 'hidden'}><div class="tpg">${CAT.map(t => `<label class="tpi" style="--c:${t.color}"><input type="checkbox" data-hxc="${t.id}" ${hx.includes(t.id) ? 'checked' : ''}><span>${esc(t.name)}</span></label>`).join('')}</div>
    <div class="row"><button class="btn" data-tpall>All</button><button class="btn" data-tpnone>None</button><button class="btn pri" data-tpdone>Show videos</button></div></div></div>`;
}
function closeTopicPicker(apply) {
  if (!tpOpen) return; tpOpen = false;
  const picked = $$('#hbar [data-hxc]').filter(c => c.checked).map(c => c.dataset.hxc);
  const changed = picked.join() !== hx.join();
  hx = picked; LS.set('hx', hx);
  if (apply && changed) renderHome(); else homeChips();
}
function chPopular(id) {
  // YouTube keeps an all-time "popular uploads" list per channel; cheap to read.
  return cached('cp:' + id, 10080, async () => { try { return await plist('UULP' + id.slice(2), 10); } catch (e) { if (e.fatal) throw e; return []; } });
}
async function homeFeed(which) {
  if (which.startsWith('q:') && hsort === 'shorts') return shortsSearch(which.slice(2));
  if (which.startsWith('q:')) {
    const q = which.slice(2);
    return cached('q:' + hsort + ':' + q.toLowerCase(), 180, async () => {
      const p = { part: 'id', type: 'video', q, maxResults: 30, relevanceLanguage: 'en' };
      if (hsort === 'recent') p.order = 'date';
      else { p.order = 'viewCount'; if (hsort === 'popular') p.publishedAfter = daysAgo(30); }
      const j = await yt('search', p);
      const v = (await details((j.items || []).map(i => i.id.videoId))).filter(v => v.live || (v.s > 60 && !(v.s <= 180 && /#shorts?\b/i.test(v.t + ' ' + v.d))));
      return hsort === 'recent' ? v : v.sort((a, b) => b.vw - a.vw);
    });
  }
  if (which === 'explore') {
    if (!hx.length) return [];
    return cached('hx:' + hsort + ':' + [...hx].sort().join(','), hsort === 'classics' ? 1440 : 180, async () => {
      const handles = shuffle([...new Set(CAT.filter(t => hx.includes(t.id)).flatMap(topicCreators))]).slice(0, 24);
      const per = hsort === 'recent' ? 3 : 5;
      const ids = (await pool(handles, 8, async h => {
        const id = await toId(h); if (!id || hidden[id]) return [];
        return (hsort === 'classics' ? await chPopular(id) : await chVideos(id, 'long', 10)).slice(0, hsort === 'popular' ? 8 : per);
      })).flat();
      let v = (await details(ids)).filter(x => x.s > 180 || x.live);
      if (hsort === 'recent') return v.sort((a, b) => new Date(b.pub) - new Date(a.pub));
      if (hsort === 'popular') { const fresh = v.filter(x => new Date(x.pub) > new Date(daysAgo(30))); v = fresh.length >= 10 ? fresh : v.filter(x => new Date(x.pub) > new Date(daysAgo(90))); }
      return v.sort((a, b) => b.vw - a.vw);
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
      const hs = shuffle(CAT.filter(t => on.includes(t.id)).flatMap(topicCreators)).slice(0, 18);
      chans = (await pool(hs, 8, toId)).filter(id => id && !hidden[id]).map(id => [id, 1]);
    }
    const weight = Object.fromEntries(chans);
    const ids = (await pool(chans, 8, async ([id]) => (await chVideos(id, 'long', 8)).slice(0, 5))).flat();
    const vids = (await details(ids)).filter(v => v.s > 180 || v.live);
    const seen = new Set(LS.get('seen', []));
    const score = v => (weight[v.cid] || 1) * 2 - (Date.now() - new Date(v.pub)) / (7 * 864e5) - (seen.has(v.id) ? 4 : 0) + Math.random() * 1.5;
    return vids.map(v => [score(v), v]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  }, true);
}
// Educational Shorts on a topic: YouTube's Education + Science & Technology categories, merged in relevance order.
async function shortsSearch(q) {
  return cached('qs:' + q.toLowerCase(), 360, async () => {
    const base = { part: 'id', type: 'video', videoDuration: 'short', q, maxResults: 50, relevanceLanguage: 'en' };
    const res = await Promise.all(['27', '28'].map(c => yt('search', { ...base, videoCategoryId: c }).catch(e => { if (e.fatal) throw e; return { items: [] }; })));
    const a = res[0].items || [], b = res[1].items || [], ids = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) ids.push(a[i].id.videoId); if (b[i]) ids.push(b[i].id.videoId); }
    return (await details([...new Set(ids)])).filter(v => v.s > 0 && v.s <= 180);
  });
}
const shortCardHTML = (v, i) => `<button class="scard" data-sv="${i}"><div class="sthumb"><img src="${esc(v.th)}" alt="" loading="lazy"><span class="dur">${fmtDur(v.s)}</span></div><b>${esc(v.t)}</b><span>${esc(v.ch)} · ${views(v.vw)}</span></button>`;
let lastShortList = [];
async function renderHome() {
  homeChips();
  const tok = ++homeTok, L = $('#hlist');
  L.innerHTML = skel(6);
  try {
    const list = remember(await homeFeed(hchip)).filter(v => !hidden[v.cid]);
    if (tok !== homeTok) return;
    if (!list.length) {
      L.innerHTML = hchip === 'subs' ? emptyHTML('No subscriptions yet', 'Connect your Google account in the You tab to bring in your subscriptions.', '<button class="btn pri" data-go="you">Connect Google</button>')
        : hchip === 'favs' ? emptyHTML('No favourites yet', 'Star creators in Creators, on Shorts or under any video.', '<button class="btn pri" data-go="explore">Find creators</button>')
        : hchip === 'explore' ? emptyHTML('Pick a topic', 'Switch on at least one topic above.')
        : hchip.startsWith('q:') ? emptyHTML('No results', hsort === 'shorts' ? 'No educational Shorts found for that. Try a broader topic.' : 'Try different words or another tab.')
        : emptyHTML('Nothing here yet', 'Try another chip or refresh in the You tab.');
      return;
    }
    if (hchip.startsWith('q:') && hsort === 'shorts') { lastShortList = list.filter(v => !hidden[v.cid]); L.innerHTML = '<div class="sgrid">' + lastShortList.map(shortCardHTML).join('') + '</div>'; return; }
    L.innerHTML = gridHTML(list);
    fillAvatars(list.map(v => v.cid)).then(() => { if (tok === homeTok) $$('#hlist .card').forEach(c => { const v = VID.get(c.dataset.v); if (v && AV[v.cid]) c.querySelector('.av').outerHTML = avHTML(v.cid, v.ch); }); }).catch(() => {});
  } catch (e) { if (tok === homeTok) L.innerHTML = errHTML(e); }
}

/* ================= SHORTS ================= */
const feedEl = $('#feed');
let feed = [], rendered = 0, cur = -1, shortTok = 0, shortsLoaded = false, player = null;
const players = new Map();   // slide index -> { p: YT.Player, ready, slot }
const ytReady = new Promise(r => { window.onYouTubeIframeAPIReady = r; });
{ const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.append(s); }
const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) activate(+e.target.dataset.i); }, { root: feedEl, threshold: 0.6 });
const num = n => { n = +n; if (!n && n !== 0) return ''; return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace('.0', '') + 'K' : String(n); };
const IC = {
  like: '<svg viewBox="0 0 24 24"><path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zm0 0l4-8a2.5 2.5 0 0 1 2.5 2.5V9h5.2a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.5 20H7"/></svg>',
  dislike: '<svg viewBox="0 0 24 24"><path d="M17 13V4h3a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1zm0 0l-4 8a2.5 2.5 0 0 1-2.5-2.5V15H5.3a2 2 0 0 1-2-2.3l1.2-7A2 2 0 0 1 6.5 4H17"/></svg>',
  comments: '<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M14 5l7 7-7 7v-4c-6 0-9 2-11 5 1-6 4-10 11-11z"/></svg>',
  fav: '<svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  nope: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>'
};
function shortPool(m) {
  if (m === 'fav') return Object.keys(favs);
  const topics = CAT.filter(t => t.kind === 'smart' && on.includes(t.id));
  return [...new Set(topics.flatMap(topicCreators))];
}
// Smart: creators that appear in your watch history get picked (and ranked) more often.
async function weightedPick(handles, n) {
  const hist = LS.get('hist', null);
  if (!hist) return { ids: (await pool(shuffle(handles).slice(0, n), 8, toId)).filter(Boolean), weight: {} };
  const hc = new Map(hist.top.map(c => [c.id, c.n]));
  const ids = await pool(handles, 8, toId);
  const items = handles.map((h, i) => ({ id: ids[i], w: 1 + (hc.has(ids[i]) ? 3 + Math.log(1 + hc.get(ids[i])) : 0) })).filter(x => x.id && !hidden[x.id]);
  const weight = {}; items.forEach(x => { if (x.w > 1) weight[x.id] = 2.5; });
  const out = [];
  while (out.length < n && items.length) {
    let r = Math.random() * items.reduce((s, x) => s + x.w, 0), k = 0;
    while ((r -= items[k].w) > 0 && k < items.length - 1) k++;
    out.push(items.splice(k, 1)[0].id);
  }
  return { ids: out, weight };
}
let shortQ = LS.get('shortQ', '');
async function loadShorts(m) {
  if (m === 'search') return shortQ ? shortsSearch(shortQ) : [];
  return cached('sh:' + m, m === 'default' ? 90 : 150, async () => {
    let ids = [], weight = {};
    if (m === 'default') {
      // Your own Shorts world: most-watched channels (history), subscriptions and favourites; topped up with trending.
      const subs = LS.get('subs', []), hist = LS.get('hist', null);
      const w = new Map(); const add = (id, x) => { if (id && !hidden[id]) w.set(id, Math.max(w.get(id) || 0, x)); };
      (hist?.top || []).slice(0, 20).forEach((c, i) => add(c.id, 3 - i * 0.08));
      shuffle(subs).slice(0, 25).forEach(s => add(s.id, 2));
      shuffle(Object.keys(favs)).slice(0, 10).forEach(id => add(id, 2.5));
      const chans = [...w.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
      weight = Object.fromEntries(chans);
      if (chans.length) ids = (await pool(chans, 8, ([id]) => chVideos(id, 'short', 12))).flat();
      if (ids.length < 40) {
        const j = await yt('search', { part: 'id', type: 'video', videoDuration: 'short', q: '#shorts', order: 'viewCount', publishedAfter: daysAgo(7), regionCode: 'GB', relevanceLanguage: 'en', maxResults: 50 });
        ids = ids.concat((j.items || []).map(i => i.id.videoId));
      }
    } else if (m === 'smart') {
      const r = await weightedPick(shortPool(m), 26); weight = r.weight;
      ids = (await pool(r.ids, 8, id => chVideos(id, 'short', 15))).flat();
    } else {
      const pick = shuffle(shortPool(m)).slice(0, 26);
      ids = (await pool(pick, 8, async x => { const id = await toId(x); return id && !hidden[id] ? chVideos(id, 'short', 15) : []; })).flat();
    }
    const vids = (await details(ids)).filter(v => v.s > 0 && v.s <= 180);
    vids.forEach(v => { v.w = weight[v.cid] || 1; });
    return vids;
  }, true);
}
function orderShorts(list) {
  const seen = new Set(LS.get('seen', []));
  const sc = v => (seen.has(v.id) ? 0 : 10) + (v.w || 1) * 1.5 + Math.max(0, 3 - (Date.now() - new Date(v.pub)) / (30 * 864e5)) + Math.random() * 4;
  return list.filter(v => !hidden[v.cid]).map(v => [sc(v), v]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
function markSeen(id) { const s = LS.get('seen', []); if (!s.includes(id)) { s.push(id); LS.set('seen', s.slice(-5000)); } }
function today() { const d = new Date().toDateString(); const c = LS.get('day', null); return c && c.d === d ? c : { d, n: 0, def: 0 }; }
const isSub = id => LS.get('subs', []).some(s => s.id === id);
function actsHTML(v) {
  const r = RATING[v.id];
  return `<div class="acts">
    <button data-act="like" class="${r === 'like' ? 'on' : ''}" aria-label="Like">${IC.like}<span>${num(v.lk) || 'Like'}</span></button>
    <button data-act="dislike" class="${r === 'dislike' ? 'on' : ''}" aria-label="Dislike">${IC.dislike}<span>Dislike</span></button>
    <button data-act="comments" aria-label="Comments">${IC.comments}<span>${v.cm != null ? num(v.cm) : 'Comments'}</span></button>
    <button data-act="share" aria-label="Share">${IC.share}<span>Share</span></button>
    <button data-act="fav" class="${isFav(v.cid) ? 'on' : ''}" data-favch="${esc(v.cid)}" aria-label="Favourite creator">${IC.fav}<span>Fav</span></button>
    <button data-act="nope" aria-label="Not for me">${IC.nope}<span>Not for me</span></button>
  </div>`;
}
function slideHTML(v, i) {
  return `<div class="slide ${hidden[v.cid] ? 'gone' : ''}" data-i="${i}" data-cid="${esc(v.cid)}">
    <div class="ph" style="background-image:url('${esc(v.th)}')"></div>
    <div class="col">
      <div class="pl"><img src="${esc(v.th)}" alt="" loading="lazy"></div>
      <div class="tap" data-tap></div>
      <div class="info">
        <div class="chrow"><button class="chb" data-ch="${esc(v.cid)}">${avHTML(v.cid, v.ch)}<b>${esc(v.ch)}</b></button>
          <button class="subb ${isSub(v.cid) ? 'done' : ''}" data-act="sub">${isSub(v.cid) ? 'Subscribed' : 'Subscribe'}</button></div>
        <p class="ttl">${esc(v.t)}</p>
      </div>
      ${actsHTML(v)}
      <div class="prog"><i></i></div>
    </div>
  </div>`;
}
function renderMore() {
  // drop creators marked "Not for me" from what hasn't been drawn yet
  feed = feed.slice(0, rendered).concat(feed.slice(rendered).filter(v => !hidden[v.cid]));
  const next = feed.slice(rendered, rendered + 10);
  if (!next.length) return;
  feedEl.insertAdjacentHTML('beforeend', next.map((v, k) => slideHTML(v, rendered + k)).join(''));
  $$('#feed .slide').slice(rendered).forEach(el => io.observe(el));
  rendered += next.length;
}
const smsg = h => { feedEl.innerHTML = `<div class="smsg"><div>${h}</div></div>`; };
let startAt = 0;
function drawModes() {
  const q = $('.modes .sq');
  if (shortQ) { q.hidden = false; q.querySelector('span').textContent = shortQ; } else q.hidden = true;
  $$('.modes [data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
}
// play a topic's educational Shorts in the full Shorts player
function playShortSearch(q, list, at) {
  shortQ = q; LS.set('shortQ', q);
  startAt = at || 0; shortsLoaded = true;
  setView('shorts'); showMode('search');
}
function killPlayers() { for (const r of players.values()) try { r.p.destroy(); } catch {} players.clear(); player = null; killPre(); }
async function showMode(m) {
  if (m === 'funny') m = 'smart';
  mode = m; LS.set('mode', m); shortsLoaded = true;
  drawModes();
  killPlayers(); cur = -1; rendered = 0; feed = [];
  const tok = ++shortTok;
  if (m === 'fav' && !Object.keys(favs).length) return smsg(emptyHTML('No favourite creators yet', 'Tap the star on any Short, or star creators in the Creators tab. This feed then plays only their Shorts.', '<button class="btn pri" data-go="explore">Pick creators</button>'));
  smsg('<div class="spin"></div>Loading ' + ({ default: 'your', funny: 'Funny', smart: 'Smart', fav: 'favourite', search: 'educational' }[m]) + ' Shorts…');
  try {
    const list = await loadShorts(m);
    if (tok !== shortTok) return;
    feed = m === 'search' ? remember(list).filter(v => !hidden[v.cid]) : orderShorts(remember(list));
    if (m === 'search' && startAt > 0) { const first = feed.splice(startAt, 1)[0]; if (first) feed.unshift(first); startAt = 0; }
    if (!feed.length) return smsg(emptyHTML('No Shorts found', m === 'smart' ? 'Turn on more topics in Creators.' : 'Try another mode or refresh in the You tab.'));
    feedEl.innerHTML = ''; feedEl.scrollTop = 0;
    renderMore();
    if (m === 'default' && !LS.get('subs', []).length && !LS.get('hist', null)) toast('Default is mostly trending for now. Connect Google or import your history in You to make it yours.');
    fillAvatars(feed.slice(0, 80).map(v => v.cid)).then(() => { if (tok === shortTok) $$('#feed .slide').forEach(s => { const v = feed[+s.dataset.i]; const a = s.querySelector('.chb .av'); if (v && a && AV[v.cid]) a.outerHTML = avHTML(v.cid, v.ch); }); }).catch(() => {});
    // warm the other modes in the background so switching is instant
    if (m !== 'search') setTimeout(() => ['smart', 'default'].filter(x => x !== m).forEach(x => loadShorts(x).catch(() => {})), 4000);
  } catch (e) { if (tok === shortTok) smsg(errHTML(e)); }
}
const slotOf = i => feedEl.querySelector(`.slide[data-i="${i}"]`);
function makePlayer(i) {
  if (players.has(i) || !window.YT?.Player) return;
  const v = feed[i], slide = slotOf(i);
  if (!v || !slide || slide.classList.contains('gone')) return;
  const pl = slide.querySelector('.pl');
  pl.insertAdjacentHTML('beforeend', '<div class="yt"></div>');
  const rec = { ready: false, slide, p: null };
  rec.p = new YT.Player(pl.querySelector('.yt'), {
    videoId: v.id, width: '100%', height: '100%',
    playerVars: { autoplay: 0, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, playsinline: 1, loop: 1, playlist: v.id, rel: 0, modestbranding: 1, cc_load_policy: 0 },
    events: {
      // Preloaded players are loaded but never started: un-pausing a video makes YouTube show its controls for seconds.
      onReady: e => { rec.ready = true; applySound(e.target); rec.snd = sound; if (players.get(cur) === rec) startRec(rec); },
      onStateChange: e => {
        if (e.data === 1) { rec.started = true; if (players.get(cur) === rec) slide.classList.add('live'); else try { e.target.pauseVideo(); } catch {} }
      }
    }
  });
  players.set(i, rec);
}
// YouTube's phone player shows its ⏮⏸⏭ controls for seconds whenever a video plays *muted*.
// So "sound off" = unmuted at volume 0, never real mute. Real mute is only a fallback if autoplay gets blocked.
// Any mute/volume change on a *playing* phone player also flashes the controls, so each preloaded Short gets its
// sound level while it is still waiting off-screen; landing on it is then a plain play().
const applySound = p => { try { p.unMute(); p.setVolume(sound ? 100 : 0); } catch {} };
function startRec(rec) {
  try { if (rec.snd !== sound) { applySound(rec.p); rec.snd = sound; } rec.p.playVideo(); rec.slide.classList.remove('paused'); } catch {}
  // safety net only for autoplay-with-sound being blocked (never started at all) — not for slow buffering
  setTimeout(() => {
    if (players.get(cur) !== rec || rec.started || rec.slide.classList.contains('paused')) return;
    try { const st = rec.p.getPlayerState(); if (st === -1 || st === 5 || st === 2) { rec.p.mute(); rec.p.playVideo(); } } catch {}
  }, 2500);
}
/* ---- Clean start (phones): YouTube's phone player shows ⏮⏸⏭ for ~5 s whenever playback starts, jumps or resumes,
   but NOT when speed or volume change. So upcoming Shorts are started early in hidden, silent, quarter-speed players;
   when you swipe, one whose controls have already faded is switched to normal speed and shown. ---- */
const cleanOn = () => LS.get('cleanStart', true) && !!window.matchMedia?.('(hover: none)').matches;
const PRE_LIMIT = 3.2, CLEAN_AFTER = 6500, PRE_SLOTS = { 1: 3, 2: 1 };   // slot offset -> how many staggered copies
const pre = new Map();                                                     // slide index -> [rec]
function killRec(r) {
  let f = null; try { f = r.p.getIframe?.(); } catch {}
  try { r.p.destroy(); } catch {}
  f?.remove(); r.holder?.remove();
}
function killPre(except) { for (const [k, list] of pre) { for (const r of list) if (r !== except) killRec(r); pre.delete(k); } }
function preRec(i) {
  const v = feed[i], slide = slotOf(i);
  if (!v || !slide || slide.classList.contains('gone') || !window.YT?.Player) return null;
  const holder = document.createElement('div'); holder.className = 'yt';
  slide.querySelector('.pl').append(holder);
  const rec = { slide, holder, ready: false, t0: 0, created: Date.now(), p: null, pre: true };
  rec.p = new YT.Player(holder, {
    videoId: v.id, width: '100%', height: '100%',
    playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, playsinline: 1, loop: 1, playlist: v.id, rel: 0, cc_load_policy: 0 },
    events: {
      onReady: e => { rec.ready = true; try { e.target.unMute(); e.target.setVolume(0); e.target.setPlaybackRate(0.25); e.target.playVideo(); } catch {} },
      onStateChange: e => {
        if (e.data !== 1) return;
        if (!rec.t0) { rec.t0 = Date.now(); if (!rec.chosen) try { e.target.setPlaybackRate(0.25); } catch {} }
        if (rec.chosen) { rec.started = true; if (players.get(cur) === rec) slide.classList.add('live'); }
      }
    }
  });
  return rec;
}
function preTick() {
  if (!cleanOn() || view !== 'shorts' || cur < 0 || !window.YT?.Player) return;
  const want = new Set(Object.keys(PRE_SLOTS).map(o => cur + +o));
  for (const [k, list] of [...pre]) if (!want.has(k)) { list.forEach(killRec); pre.delete(k); }
  for (const [o, n] of Object.entries(PRE_SLOTS)) {
    const i = cur + +o; if (!feed[i] || i >= rendered) continue;
    let list = (pre.get(i) || []).filter(r => {
      let t = 0; try { t = r.p.getCurrentTime() || 0; } catch {}
      if (r.t0 && t > PRE_LIMIT && n > 1) { killRec(r); return false; }   // ran too far in: replace it
      return true;
    });
    const newest = Math.max(0, ...list.map(r => r.created));
    if (list.length < n && Date.now() - newest > 4000) { const r = preRec(i); if (r) list.push(r); }
    pre.set(i, list);
  }
}
setInterval(preTick, 500);
// pick the best hidden copy for the Short you just landed on
function takePre(i) {
  const list = pre.get(i); if (!list?.length) return null;
  const now = Date.now(), pos = r => { try { return r.p.getCurrentTime() || 0; } catch { return 9; } };
  const ok = list.filter(r => r.t0 && now - r.t0 >= CLEAN_AFTER).sort((a, b) => pos(a) - pos(b));
  const pick = ok[0] || list.filter(r => r.t0).sort((a, b) => a.t0 - b.t0)[0];
  if (!pick) return null;
  list.filter(r => r !== pick).forEach(killRec); pre.delete(i);
  pick.chosen = true; pick.started = true;
  try { pick.p.setPlaybackRate(1); applySound(pick.p); pick.snd = sound; } catch {}
  pick.slide.classList.add('live'); pick.slide.classList.remove('paused');
  return pick;
}
async function activate(i) {
  if (i === cur) return;
  cur = i;
  const v = feed[i]; if (!v) return;
  if (i >= rendered - 5) renderMore();
  markSeen(v.id);
  syncRating(v);
  await ytReady;
  if (cur !== i || view !== 'shorts') return;
  // anything that has already played (e.g. the Short you just left) is thrown away and re-loaded fresh if needed,
  // so every Short you land on starts clean instead of being un-paused
  for (const [k, r] of [...players]) {
    if (k === i) continue;
    if (k < i || k > i + 3 || r.started) { killRec(r); players.delete(k); if (!r.pre) { r.slide.querySelector('.yt')?.remove(); r.slide.querySelector('iframe')?.remove(); } r.slide.classList.remove('live', 'paused'); }
  }
  if (cleanOn()) {
    const got = !players.has(i) && takePre(i);
    if (got) { players.set(i, got); player = got.p; }
    else { makePlayer(i); const rec = players.get(i); if (rec) { player = rec.p; if (rec.ready) startRec(rec); } }
    for (const [k] of [...pre]) if (k <= i) { pre.get(k).forEach(killRec); pre.delete(k); }
    preTick();
    return;
  }
  makePlayer(i);
  const rec = players.get(i);
  if (rec) { player = rec.p; if (rec.ready) startRec(rec); }
  for (let k = i + 1; k <= i + 3; k++) makePlayer(k);   // preload the next 3
}
function go(d) {
  let n = (cur < 0 ? 0 : cur) + d;
  while (feed[n] && hidden[feed[n].cid]) n += d;
  n = Math.max(0, Math.min(rendered - 1, n));
  slotOf(n)?.scrollIntoView({ behavior: 'smooth' });
}
function togglePlay() {
  const rec = players.get(cur); if (!rec) return;
  try { if (rec.p.getPlayerState() === 1) { rec.p.pauseVideo(); rec.slide.classList.add('paused'); } else { rec.p.playVideo(); rec.slide.classList.remove('paused'); } } catch {}
}
function drawSound() {
  $('#snd').innerHTML = sound
    ? '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>';
}
// progress bar + Default-mode time tracking
setInterval(() => {
  const rec = players.get(cur);
  if (rec && view === 'shorts') { try { const d = rec.p.getDuration(), t = rec.p.getCurrentTime(); if (d) rec.slide.querySelector('.prog i').style.width = (t / d * 100) + '%'; } catch {} }
}, 250);
setInterval(() => {
  if (view !== 'shorts' || mode !== 'default' || document.hidden || $('#sheet').classList.contains('on') || $('#brk').classList.contains('on') || $('#cs').classList.contains('on')) return;
  const c = today(); c.def = (c.def || 0) + 1; LS.set('day', c);
  if (defMin > 0 && c.def >= defMin * 60 && (c.def - defMin * 60) % 600 === 0) showBreak(Math.round(c.def / 60));
}, 1000);
function showBreak(min) {
  $('#brkP').textContent = `You've spent ${min} minutes on Default Shorts today. Smart doesn't count towards this.`;
  $('#brk').classList.add('on');
  try { player?.pauseVideo(); } catch {}
}

/* ---- actions: like, dislike, comments, subscribe, share, favourite, not for me ---- */
let afterAuth = null;
function needAuth(then) {
  if (token && tokenExp > Date.now() && /force-ssl/.test(tokenScope)) return then();
  afterAuth = then; connectGoogle(true);
}
async function syncRating(v) {
  if (!(token && tokenExp > Date.now() && /force-ssl/.test(tokenScope))) return;
  try { const j = await ytWrite('GET', 'videos/getRating', { id: v.id }); const r = j.items?.[0]?.rating; if (r) { if (r === 'none') delete RATING[v.id]; else RATING[v.id] = r; LS.set('rate', RATING); paintActs(v); } } catch {}
}
function paintActs(v) {
  const s = $$('#feed .slide').find(x => feed[+x.dataset.i]?.id === v.id); if (!s) return;
  s.querySelector('.acts').outerHTML = actsHTML(v);
}
function rate(v, want) {
  needAuth(async () => {
    const before = RATING[v.id] || 'none', next = before === want ? 'none' : want;
    try {
      await ytWrite('POST', 'videos/rate', { id: v.id, rating: next });
      if (v.lk != null) v.lk = +v.lk + (next === 'like' ? 1 : 0) - (before === 'like' ? 1 : 0);
      if (next === 'none') delete RATING[v.id]; else RATING[v.id] = next;
      LS.set('rate', RATING); paintActs(v);
      toast(next === 'like' ? 'Liked on YouTube' : next === 'dislike' ? 'Disliked on YouTube' : 'Rating removed');
    } catch (e) { toast(e.message); }
  });
}
function subscribe(v) {
  if (isSub(v.cid)) return toast('Already subscribed');
  needAuth(async () => {
    try {
      await ytWrite('POST', 'subscriptions', { part: 'snippet' }, { snippet: { resourceId: { kind: 'youtube#channel', channelId: v.cid } } });
      const subs = LS.get('subs', []); subs.push({ id: v.cid, title: v.ch }); LS.set('subs', subs);
      $$(`#feed .slide[data-cid="${CSS.escape(v.cid)}"] .subb`).forEach(b => { b.textContent = 'Subscribed'; b.classList.add('done'); });
      toast('Subscribed to ' + v.ch);
    } catch (e) { toast(e.message); }
  });
}
async function share(v) {
  const url = 'https://youtube.com/shorts/' + v.id;
  try { if (navigator.share) await navigator.share({ title: v.t, url }); else { await navigator.clipboard.writeText(url); toast('Link copied'); } } catch {}
}
function notForMe(v) {
  hidden[v.cid] = { title: v.ch }; LS.set('hidden', hidden); LS.delPrefix('c:sh:');
  $$(`#feed .slide[data-cid="${CSS.escape(v.cid)}"]`).forEach(s => { if (+s.dataset.i !== cur) s.classList.add('gone'); });
  toast(`You won't see ${v.ch} again. Undo in You → Hidden creators.`);
  go(1);
}
let csVid = null;
async function openComments(v) {
  csVid = v;
  $('#cs').classList.add('on');
  $('#csh').textContent = 'Comments' + (v.cm ? ' · ' + num(v.cm) : '');
  $('#csl').innerHTML = '<div class="spin" style="margin:30px auto"></div>';
  try {
    const j = await yt('commentThreads', { part: 'snippet', videoId: v.id, maxResults: 40, order: 'relevance', textFormat: 'plainText' });
    if (csVid !== v) return;
    const items = (j.items || []).map(t => t.snippet.topLevelComment.snippet);
    $('#csl').innerHTML = items.length ? items.map(commentHTML).join('') : '<p class="empty">No comments yet.</p>';
  } catch (e) { if (csVid === v) $('#csl').innerHTML = `<p class="empty">${e.reason === 'commentsDisabled' ? 'Comments are turned off for this Short.' : esc(e.message)}</p>`; }
}
const commentHTML = c => `<div class="cm"><span class="av">${c.authorProfileImageUrl ? `<img src="${esc(c.authorProfileImageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</span>
  <div><b>${esc(c.authorDisplayName)}</b> <span class="cmt">${ago(c.publishedAt)}</span><p>${esc(c.textDisplay || c.textOriginal)}</p>${+c.likeCount ? `<span class="cmt">${IC.like} ${num(c.likeCount)}</span>` : ''}</div></div>`;
function postComment() {
  const text = $('#csi').value.trim(), v = csVid; if (!text || !v) return;
  needAuth(async () => {
    try {
      const j = await ytWrite('POST', 'commentThreads', { part: 'snippet' }, { snippet: { videoId: v.id, topLevelComment: { snippet: { textOriginal: text } } } });
      $('#csi').value = '';
      const c = j.snippet?.topLevelComment?.snippet || { authorDisplayName: 'You', textOriginal: text, publishedAt: new Date().toISOString() };
      $('#csl').insertAdjacentHTML('afterbegin', commentHTML(c));
      toast('Comment posted');
    } catch (e) { toast(e.message); }
  });
}
function closeComments() { $('#cs').classList.remove('on'); csVid = null; }
function shortAction(act, v) {
  if (act === 'like') return rate(v, 'like');
  if (act === 'dislike') return rate(v, 'dislike');
  if (act === 'comments') return openComments(v);
  if (act === 'share') return share(v);
  if (act === 'fav') { toggleFav(v.cid); return paintActs(v); }
  if (act === 'nope') return notForMe(v);
  if (act === 'sub') return subscribe(v);
}

/* ================= EXPLORE ================= */
let exTopic = null;
const kindLabel = t => t.kind === 'smart' ? 'Smart Shorts' : t.kind === 'funny' ? 'Funny Shorts' : 'Home only';
function tileHTML(t) {
  const sw = t.kind === 'smart' ? `<button class="sw ${on.includes(t.id) ? 'on' : ''}" data-tog="${t.id}" role="switch" aria-checked="${on.includes(t.id)}" aria-label="Use ${esc(t.name)} in Smart Shorts"></button>` : '';
  return `<div class="tile" style="--c:${t.color}"><button class="tmain" data-open="${t.id}"><span class="tdot"><svg viewBox="0 0 24 24">${ICON[t.id] || ''}</svg></span><b>${esc(t.name)}</b><span>${topicCreators(t).length}+ creators · ${kindLabel(t)}</span></button>${sw}</div>`;
}
function renderExplore() {
  exTopic = null;
  const nOn = on.length, nFav = Object.keys(favs).length;
  $('#explore').innerHTML = `<div class="pad"><h1>Topics</h1><div class="how"><p><b>Switches</b> choose what your <b>Smart Shorts</b> show. ${nOn} of ${CAT.filter(t => t.kind === 'smart').length} on.</p><p><b>Tap a topic</b> to see its creators, then <b>★ star</b> the ones you love: starred creators make up your <b>Favs</b> Shorts. ${nFav} starred.</p></div></div><div class="tiles">${CAT.map(tileHTML).join('')}</div>`;
}
// ---- creators per topic: hand-picked + added by you + auto-discovered on YouTube ----
let discovered = LS.get('disc', {});            // topicId -> { t, ids }
let extra = LS.get('extra', {});                // topicId -> [channelId] added by you
const DISC_TTL = 14 * 864e5;
const topicCreators = t => [...new Set([...t.ch, ...(extra[t.id] || []), ...(discovered[t.id]?.ids || [])])].filter(x => !hidden[x]);
async function discoverTopic(t) {
  const d = discovered[t.id];
  if (d && Date.now() - d.t < DISC_TTL) return d.ids;
  const j = await yt('search', { part: 'snippet', type: 'channel', q: t.disc, maxResults: 50, relevanceLanguage: 'en' });
  const ids = [...new Set((j.items || []).map(i => i.snippet?.channelId || i.id?.channelId).filter(Boolean))];
  const keep = [];
  for (let i = 0; i < ids.length; i += 50) {
    const c = await yt('channels', { part: 'snippet,statistics', id: ids.slice(i, i + 50).join(','), maxResults: 50 });
    for (const ch of c.items || []) if (+ch.statistics?.subscriberCount >= 100000) { keep.push(ch.id); noteChannel(ch.id, ch.snippet.title, ch.snippet.thumbnails?.default?.url); }
  }
  discovered[t.id] = { t: Date.now(), ids: keep }; LS.set('disc', discovered);
  return keep;
}
// background: refresh one stale topic at a time so quota use stays tiny (≈100 units per topic every 2 weeks)
function discoverLoop() {
  const t = CAT.find(t => t.disc && !(discovered[t.id] && Date.now() - discovered[t.id].t < DISC_TTL));
  if (!t || !key && !location.origin.startsWith('http')) return;
  discoverTopic(t).catch(() => {}).finally(() => setTimeout(discoverLoop, 30000));
}
setTimeout(discoverLoop, 12000);
const crRow = (id, title, sub, opts = {}) => `<div class="cr"><button class="crm" data-ch="${esc(id)}">${avHTML(id, title)}<div><b>${esc(title || NAMES[id] || id)}</b><span>${esc(sub || '')}</span></div></button>
  ${opts.add ? `<button class="btn sm" data-addto="${esc(opts.add)}" data-cid="${esc(id)}">+ Add</button>` : ''}${opts.remove ? `<button class="iconb" data-rmfrom="${esc(opts.remove)}" data-cid="${esc(id)}" aria-label="Remove from topic" title="Remove from this topic">✕</button>` : ''}
  <button class="iconb" data-hidech="${esc(id)}" aria-label="Hide creator everywhere" title="Hide everywhere"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg></button>${starBtn(id)}</div>`;
async function openTopic(id) {
  const t = TOPIC[id]; if (!t) return;
  exTopic = id;
  const ex = $('#explore');
  const mine = (extra[id] || []).filter(x => !hidden[x]);
  const sw = t.kind === 'smart' ? `<div class="row"><button class="sw ${on.includes(id) ? 'on' : ''}" style="--c:${t.color}" data-tog="${id}" role="switch" aria-checked="${on.includes(id)}" aria-label="In Smart Shorts"></button><span>In my Smart Shorts</span></div>` : '';
  ex.innerHTML = `<div class="pad"><button class="back" data-back>‹ All topics</button><h1>${esc(t.name)}</h1><p class="lead">${esc(t.desc)}</p>${sw}<div class="row"><button class="btn" data-hgo="${id}">Watch this topic on Home</button></div>
    <form class="fmc" data-fmc="${id}"><input type="search" placeholder="Find more creators for ${esc(t.name)}…" autocomplete="off" enterkeyhint="search"><button class="btn pri" type="submit">Search</button></form><div id="fmr"></div></div>
    ${mine.length ? `<h2 class="sh pad0">Added by you · ${mine.length}</h2><div class="crs">${mine.map(c => crRow(c, NAMES[c], 'Added by you', { remove: id })).join('')}</div>` : ''}
    <h2 class="sh pad0">Hand-picked · <span id="hpn">${t.ch.length}</span></h2>
    <div class="crs" id="crs">${t.ch.slice(0, 12).map(h => `<div class="cr"><span class="av"></span><div class="crm"><div><b>${esc(h)}</b><span>Loading…</span></div></div></div>`).join('')}</div>
    <h2 class="sh pad0">Discovered on YouTube · <span id="dsn">…</span></h2><div class="crs" id="dsc"><p class="note">Looking for more established channels…</p></div>`;
  ex.scrollTop = 0;
  try {
    const res = await pool(t.ch, 8, resolve);
    if (exTopic !== id) return;
    const rows = t.ch.map((h, i) => res[i]).filter(c => c && !hidden[c.id]);
    $('#hpn').textContent = rows.length;
    $('#crs').innerHTML = rows.map(c => crRow(c.id, c.title, '')).join('');
  } catch (e) { if (exTopic === id) $('#crs').innerHTML = errHTML(e); }
  try {
    const ids = (await discoverTopic(t)).filter(x => !hidden[x] && !(extra[id] || []).includes(x));
    if (exTopic !== id) return;
    const known = new Set(t.ch.map(h => LS.get('ch', {})[h]?.id).filter(Boolean));
    const fresh = ids.filter(x => !known.has(x));
    await fillAvatars(fresh);
    if (exTopic !== id) return;
    $('#dsn').textContent = fresh.length;
    $('#dsc').innerHTML = fresh.length ? fresh.map(c => crRow(c, NAMES[c], 'Found automatically')).join('') : '<p class="note">Nothing new right now.</p>';
  } catch (e) { if (exTopic === id) $('#dsc').innerHTML = `<p class="note">${esc(e.message)}</p>`; }
}
async function findCreators(topicId, q) {
  const box = $('#fmr'); if (!box) return;
  box.innerHTML = '<div class="spin" style="margin:14px auto"></div>';
  try {
    const j = await yt('search', { part: 'snippet', type: 'channel', q, maxResults: 25 });
    const ids = (j.items || []).map(i => i.snippet?.channelId || i.id?.channelId).filter(Boolean);
    let subs = {};
    if (ids.length) { const c = await yt('channels', { part: 'snippet,statistics', id: ids.join(','), maxResults: 50 }); for (const ch of c.items || []) { subs[ch.id] = +ch.statistics?.subscriberCount || 0; noteChannel(ch.id, ch.snippet.title, ch.snippet.thumbnails?.default?.url); } }
    const nf = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : n;
    const ranked = ids.filter(c => (subs[c] || 0) >= 1000).sort((a, b) => (subs[b] || 0) - (subs[a] || 0));
    const show = ranked.length ? ranked : ids;
    box.innerHTML = show.length ? '<div class="crs fmrl">' + show.map(c => crRow(c, NAMES[c], nf(subs[c] || 0) + ' subscribers', { add: topicId })).join('') + '</div>' : '<p class="note">No channels found.</p>';
  } catch (e) { box.innerHTML = `<p class="note bad">${esc(e.message)}</p>`; }
}
function hideCreator(id) {
  hidden[id] = { title: NAMES[id] || '' }; LS.set('hidden', hidden);
  LS.delPrefix('c:sh:'); LS.delPrefix('c:home'); LS.delPrefix('c:hx:'); shortsLoaded = false;
  $$(`[data-hidech="${CSS.escape(id)}"]`).forEach(b => b.closest('.cr')?.remove());
  toast(`Hidden ${NAMES[id] || 'creator'} everywhere. Undo in You → Hidden creators.`);
}
function toggleTopic(id) {
  on = on.includes(id) ? on.filter(x => x !== id) : [...on, id];
  LS.set('on', on); LS.del('c:sh:smart'); LS.del('c:home');
  $$(`[data-tog="${id}"]`).forEach(b => { b.classList.toggle('on', on.includes(id)); b.setAttribute('aria-checked', on.includes(id)); });
  if (mode === 'smart') shortsLoaded = false;
}


/* ================= LEARN: AI course designer ================= */
let courses = LS.get('courses', []);
const WP = LS.get('wp', {});                       // videoId -> { w: seconds actually watched, d: duration }
const DURS = [['quick', 'Quick · 1–2 videos', 1], ['week', '1 week', 7], ['2weeks', '2 weeks', 14], ['month', '1 month', 30]];
const durOf = k => DURS.find(d => d[0] === k) || DURS[1];
let openCourseId = null, building = false;
const saveCourses = () => LS.set('courses', courses);
const watchedPct = id => { const w = WP[id]; return w && w.d ? Math.min(1, w.w / w.d) : 0; };
function lessonDone(c, i, depth = 0) {
  const l = c.lessons[i]; if (!l) return false;
  if (l.done) return true;
  if (l.cover != null && depth < 3) return lessonDone(c, l.cover, depth + 1);
  return !!l.vid && watchedPct(l.vid) >= 0.8;
}
const dayOf = (c, i) => durOf(c.dur)[2] === 1 ? 1 : Math.floor(i * durOf(c.dur)[2] / c.lessons.length) + 1;
const courseDay = c => Math.floor((Date.now() - c.created) / 864e5) + 1;
function courseStats(c) {
  const n = c.lessons.length, done = c.lessons.filter((_, i) => lessonDone(c, i)).length;
  const vids = [...new Set(c.lessons.map(l => l.vid).filter(Boolean))];
  const total = vids.reduce((a, id) => a + (c.lessons.find(l => l.vid === id)?.v?.s || 0), 0);
  const watched = vids.reduce((a, id) => a + Math.min(WP[id]?.w || 0, WP[id]?.d || 1e9), 0);
  return { n, done, total, watched, next: c.lessons.findIndex((_, i) => !lessonDone(c, i)) };
}
const mins = s => Math.round(s / 60) + ' min';
async function aiCall(task, body) {
  const r = await fetch('/ai/' + task, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'The AI did not answer. Try again.');
  return j;
}
// drop videos that are clearly not in English (other-language words in the title, or mostly non-Latin text)
const NON_EN = /\b(hindi|urdu|tamil|telugu|bangla|bengali|marathi|kannada|malayalam|gujarati|punjabi|español|espanol|portugu[eê]s|fran[cç]ais|deutsch|italiano|türkçe|bahasa|tagalog|arabic|русск)/i;
function looksEnglish(v) {
  const t = v.t + ' ' + v.d.slice(0, 120);
  if (NON_EN.test(t)) return false;
  const letters = t.replace(/[^\p{L}]/gu, '');
  const latin = letters.replace(/[^A-Za-z\u00C0-\u024F]/g, '');
  return !letters.length || latin.length / letters.length > 0.85;
}
async function buildCourse(topic, dur, level) {
  const step = (n, msg) => { const b = $('#lbuild'); if (b) b.innerHTML = `<div class="bsteps">${['Designing the course', 'Finding videos', 'Vetting and picking the best'].map((t, k) => `<div class="${k < n ? 'ok' : k === n ? 'now' : ''}">${k < n ? '✓' : k === n ? '<span class="spin sm"></span>' : '·'} ${t}${k === n && msg ? ` <span>${esc(msg)}</span>` : ''}</div>`).join('')}</div>`; };
  step(0);
  const plan = await aiCall('plan', { topic, duration: durOf(dur)[1], level });
  const lessons = (Array.isArray(plan.lessons) ? plan.lessons : []).slice(0, 16).map(l => ({
    title: String(l.title || '').slice(0, 140), goal: String(l.goal || '').slice(0, 300),
    points: (Array.isArray(l.points) ? l.points : []).map(x => String(x).slice(0, 240)).slice(0, 6),
    query: String(l.query || l.title || topic).slice(0, 100), minutes: +l.minutes || 15
  })).filter(l => l.title);
  if (!lessons.length) throw new Error('Could not design a course for that. Try wording the topic differently.');
  step(1, `${lessons.length} lesson${lessons.length > 1 ? 's' : ''}`);
  const cands = await pool(lessons, 4, async l => {
    const j = await yt('search', { part: 'id', type: 'video', q: l.query, maxResults: 8, relevanceLanguage: 'en', videoEmbeddable: 'true' });
    return (await details((j.items || []).map(i => i.id.videoId))).filter(v => v.s >= 120 && !v.live && looksEnglish(v)).slice(0, 6);
  });
  step(2);
  const picks = [];
  for (let b = 0; b < lessons.length; b += 6) {
    const part = lessons.slice(b, b + 6).map((l, k) => ({ lesson: b + k, title: l.title, goal: l.goal,
      candidates: (cands[b + k] || []).map(v => ({ id: v.id, title: v.t, channel: v.ch, views: +v.vw || 0, likes: +v.lk || 0, minutes: Math.round(v.s / 60), year: String(v.pub).slice(0, 4), desc: v.d.slice(0, 220) })) }));
    try { const r = await aiCall('pick', { topic, level, lessons: part }); if (Array.isArray(r.picks)) picks.push(...r.picks); } catch {}
  }
  // second chance: lessons with a weak or missing pick get a differently-worded search and a re-pick
  const weak = lessons.map((l, i) => i).filter(i => { const p = picks.find(p => +p.lesson === i && p.videoId); return !p || p.confidence === 'low'; }).slice(0, 6);
  if (weak.length) {
    step(2, `taking a second look at ${weak.length} lesson${weak.length > 1 ? 's' : ''}`);
    const seenIds = new Set(cands.flat().filter(Boolean).map(v => v.id));
    const more = await pool(weak, 4, async i => {
      const q = `${lessons[i].title} ${topic} explained for beginners`.slice(0, 100);
      const j = await yt('search', { part: 'id', type: 'video', q, maxResults: 8, relevanceLanguage: 'en', videoEmbeddable: 'true', order: 'relevance' });
      return (await details((j.items || []).map(x => x.id.videoId).filter(id => !seenIds.has(id)))).filter(v => v.s >= 120 && !v.live && looksEnglish(v)).slice(0, 6);
    });
    const part = weak.map((i, k) => ({ lesson: i, title: lessons[i].title, goal: lessons[i].goal,
      candidates: [...(more[k] || []), ...(cands[i] || [])].slice(0, 8).map(v => ({ id: v.id, title: v.t, channel: v.ch, views: +v.vw || 0, likes: +v.lk || 0, minutes: Math.round(v.s / 60), year: String(v.pub).slice(0, 4), desc: v.d.slice(0, 220) })) }));
    weak.forEach((i, k) => { cands[i] = [...(more[k] || []), ...(cands[i] || [])]; });
    try {
      const r = await aiCall('pick', { topic, level, lessons: part });
      const rank = c => ({ high: 3, medium: 2, low: 1 }[c] || 0);
      for (const np of (r.picks || [])) {
        if (!np.videoId) continue;
        const k = picks.findIndex(p => +p.lesson === +np.lesson);
        if (k < 0) picks.push(np); else if (rank(np.confidence) > rank(picks[k].confidence) || !picks[k].videoId) picks[k] = np;
      }
    } catch {}
  }
  const all = new Map(cands.flat().filter(Boolean).map(v => [v.id, v]));
  lessons.forEach((l, i) => {
    const p = picks.find(p => +p.lesson === i && p.videoId);
    let v = p && all.get(String(p.videoId));
    if (v) { l.why = String(p.why || '').slice(0, 300); l.conf = ['high', 'medium', 'low'].includes(p.confidence) ? p.confidence : 'medium'; }
    else if ((v = (cands[i] || [])[0])) { l.why = 'Best match from search; the AI found no clear winner, so give it a critical eye.'; l.conf = 'low'; }
    if (v) { l.vid = v.id; l.v = { id: v.id, t: v.t, ch: v.ch, cid: v.cid, s: v.s, th: v.th, vw: v.vw, pub: v.pub, d: v.d }; }
  });
  // one great video covering several lessons: later lessons point back to the first
  lessons.forEach((l, i) => { const j = lessons.findIndex(x => x.vid && x.vid === l.vid); if (j > -1 && j < i) l.cover = j; });
  const c = { id: Date.now().toString(36), topic, dur, level, title: String(plan.title || topic).slice(0, 140), summary: String(plan.summary || '').slice(0, 600), lessons, created: Date.now() };
  courses.unshift(c); saveCourses();
  return c;
}
function renderLearn() {
  openCourseId = null;
  const list = courses.map(c => { const s = courseStats(c); const pct = s.n ? Math.round(s.done / s.n * 100) : 0;
    return `<button class="ccard" data-course="${c.id}"><div class="cct"><b>${esc(c.title)}</b><span>${esc(durOf(c.dur)[1])} · ${s.n} lesson${s.n > 1 ? 's' : ''} · ${pct === 100 ? 'Completed' : 'Day ' + Math.min(courseDay(c), durOf(c.dur)[2])}</span></div>
      <div class="bar"><i style="width:${pct}%"></i></div><span class="ccp">${s.done}/${s.n} done · ${mins(s.watched)} of ${mins(s.total)} watched</span></button>`; }).join('');
  $('#learn').innerHTML = `<div class="pad wrap">
    <h1>Learn</h1>
    <p class="lead">Type any topic. Brainfeed designs a course, finds and vets the best videos, and turns it into a to-do list that ticks itself off as you watch.</p>
    <form id="lf" class="box lform">
      <label for="lt">What do you want to learn?</label>
      <input id="lt" type="text" placeholder="e.g. How the stock market works" maxlength="200" required autocomplete="off">
      <div class="lrow">
        <div><label for="ld">Course length</label><select id="ld">${DURS.map(d => `<option value="${d[0]}" ${d[0] === 'week' ? 'selected' : ''}>${d[1]}</option>`).join('')}</select></div>
        <div><label for="ll">Your level</label><select id="ll"><option value="beginner">Beginner</option><option value="some prior knowledge">Some knowledge</option><option value="advanced">Advanced</option></select></div>
      </div>
      <div class="row"><button class="btn pri" type="submit" ${building ? 'disabled' : ''}>Build my course</button></div>
      <div id="lbuild"></div>
      <p class="fine">The AI picks videos from their title, channel, description and stats and favours credible educators. It can't watch them, so double-check anything critical. Building a course uses about 100 quota units per lesson.</p>
    </form>
    ${courses.length ? `<h2 class="sh">Your courses</h2><div class="clist">${list}</div>` : ''}
  </div>`;
}
function renderCourse(id) {
  const c = courses.find(x => x.id === id); if (!c) return renderLearn();
  openCourseId = id;
  const s = courseStats(c), today = courseDay(c), pct = s.n ? Math.round(s.done / s.n * 100) : 0;
  const nx = s.next > -1 ? c.lessons[s.next] : null, nv = nx && (nx.cover != null ? c.lessons[nx.cover] : nx).v;
  const item = (l, i) => {
    const done = lessonDone(c, i), day = dayOf(c, i), due = !done && day <= today, wp = l.vid ? watchedPct(l.vid) : 0;
    const video = l.cover != null ? `<p class="cov">Covered by the video in lesson ${l.cover + 1}, which explains both thoroughly.</p>`
      : l.v ? `<button class="lvid" data-lplay="${i}"><span class="lth"><img src="${esc(l.v.th)}" alt="" loading="lazy"><span class="dur">${fmtDur(l.v.s)}</span>${wp ? `<span class="wbar"><i style="width:${Math.round(wp * 100)}%"></i></span>` : ''}</span>
          <span class="lvt"><b>${esc(l.v.t)}</b><span>${esc(l.v.ch)} · ${views(l.v.vw)}</span>${l.why ? `<span class="why"><span class="conf ${l.conf}">${l.conf === 'high' ? 'Vetted' : l.conf === 'low' ? 'Check it' : 'Good pick'}</span>${esc(l.why)}</span>` : ''}</span></button>`
      : '<p class="cov">No suitable video found. Try searching this lesson on Home.</p>';
    return `<li class="${done ? 'done' : ''} ${due ? 'due' : ''}">
      <button class="chk" data-ltick="${i}" aria-label="${done ? 'Mark not done' : 'Mark done'}" aria-pressed="${done}">${done ? '✓' : ''}</button>
      <div class="lbody"><span class="lday">Day ${day}${due ? ' · due' : ''}${wp && !done ? ` · ${Math.round(wp * 100)}% watched` : ''}</span><b class="ltitle">${i + 1}. ${esc(l.title)}</b><p class="lgoal">${esc(l.goal)}</p>
        ${l.points.length ? `<details><summary>Key points</summary><ul>${l.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></details>` : ''}${video}</div></li>`;
  };
  $('#learn').innerHTML = `<div class="pad wrap">
    <button class="back" data-lback>‹ All courses</button>
    <h1>${esc(c.title)}</h1><p class="lead">${esc(c.summary)}</p>
    <div class="cprog"><div class="bar big"><i style="width:${pct}%"></i></div><span><b>${s.done}/${s.n}</b> lessons · <b>${mins(s.watched)}</b> of ${mins(s.total)} watched · ${esc(durOf(c.dur)[1])}</span></div>
    ${nx && nv ? `<div class="upnext"><span class="unl">Up next · Day ${dayOf(c, s.next)}</span><button class="lvid big" data-lplay="${nx.cover != null ? nx.cover : s.next}"><span class="lth"><img src="${esc(nv.th)}" alt=""><span class="dur">${fmtDur(nv.s)}</span></span><span class="lvt"><b>${esc(nx.title)}</b><span>${esc(nv.t)} · ${esc(nv.ch)}</span><span class="btn pri" style="margin-top:10px;width:max-content">▶ Watch lesson</span></span></button></div>` : (s.n && s.done === s.n ? '<div class="upnext"><b>Course complete. 🎓</b></div>' : '')}
    <h2 class="sh">To-do</h2>
    <ol class="todo">${c.lessons.map(item).join('')}</ol>
    <div class="row"><button class="btn" data-ldel="${c.id}">Delete course</button></div>
  </div>`;
}
function playLesson(i) {
  const c = courses.find(x => x.id === openCourseId); const l = c?.lessons[i]; if (!l?.v) return;
  openVideo(l.v);
}

/* ================= SHEET: video + channel ================= */
function openSheet(html) {
  $('#sbody').innerHTML = html; $('#sbody').scrollTop = 0;
  if (!$('#sheet').classList.contains('on')) { $('#sheet').classList.add('on'); history.pushState({ sheet: 1 }, ''); }
  try { player?.pauseVideo(); } catch {}
  closeComments();
}
let vplayer = null, vtrack = 0;
function stopVideoTracking() { clearInterval(vtrack); vtrack = 0; LS.set('wp', WP); try { vplayer?.destroy(); } catch {} vplayer = null; }
function hideSheet() {
  stopVideoTracking();
  $('#sheet').classList.remove('on'); $('#sbody').innerHTML = '';
  if (view === 'shorts') try { player?.playVideo(); } catch {}
  if (view === 'learn' && openCourseId) renderCourse(openCourseId);
}
function openVideo(v) {
  markSeen(v.id);
  stopVideoTracking();
  openSheet(`<div class="vp"><div id="vpp"></div></div>
    <div class="meta"><h2>${esc(v.t)}</h2><p class="sub">${views(v.vw)} · ${ago(v.pub)}</p>
      <div class="cr" style="border:0;margin-top:8px"><button class="crm" data-ch="${esc(v.cid)}">${avHTML(v.cid, v.ch)}<div><b>${esc(v.ch)}</b><span>More from this creator ›</span></div></button>${starBtn(v.cid)}</div>
      <div class="row"><a class="btn" href="https://youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener">Open in YouTube ↗</a></div>
      ${v.d ? `<p class="desc">${esc(v.d)}</p>` : ''}</div>`);
  // count seconds actually played (not skipped) so courses tick off from real watch time
  ytReady.then(() => {
    if (!$('#vpp')) return;
    vplayer = new YT.Player('vpp', { videoId: v.id, width: '100%', height: '100%', playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1 }, events: { onReady: e => { try { e.target.playVideo(); } catch {} } } });
    let tick = 0;
    vtrack = setInterval(() => {
      try {
        if (vplayer?.getPlayerState?.() !== 1) return;
        const w = WP[v.id] || (WP[v.id] = { w: 0, d: 0 });
        w.d = Math.round(vplayer.getDuration()) || v.s || w.d;
        w.w = Math.min(w.d || Infinity, w.w + 1);
        if (++tick % 5 === 0) LS.set('wp', WP);
      } catch {}
    }, 1000);
  });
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
// One Google permission covers reading subscriptions and liking / commenting / subscribing.
const SCOPE = 'https://www.googleapis.com/auth/youtube.force-ssl';
let tokenClient = null;
function connectGoogle(forAction) {
  if (!clientId) return toast('Google sign-in isn\'t set up');
  if (!window.google?.accounts?.oauth2) { loadGis(); return toast('Google sign-in is loading. Tap again in a second.'); }
  tokenClient = tokenClient || google.accounts.oauth2.initTokenClient({
    client_id: clientId, scope: SCOPE,
    callback: async r => {
      const then = afterAuth; afterAuth = null;
      if (r.error || !r.access_token) return toast('Google sign-in was cancelled');
      if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return toast('Please tick the YouTube permission so likes and comments work');
      token = r.access_token; tokenScope = r.scope || SCOPE; tokenExp = Date.now() + ((+r.expires_in || 3600) - 60) * 1000;
      try { sessionStorage.setItem('bf:tok', JSON.stringify({ v: token, exp: tokenExp, sc: tokenScope })); } catch {}
      if (then) return then();
      await importSubs();
    },
    error_callback: () => { afterAuth = null; toast('Google sign-in window was closed or blocked'); }
  });
  if (!forAction) afterAuth = null;
  tokenClient.requestAccessToken({ prompt: LS.get('subs', []).length ? '' : 'consent' });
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
    <h2>2. Google account <span class="pill ${subs.length ? 'ok' : ''}">${subs.length ? subs.length + ' subscriptions' : 'Not connected'}</span></h2>
    <p>Brings in your subscriptions (for Home and Default Shorts) and lets you like, dislike, comment and subscribe from Shorts. Google will warn that the app isn't verified: it's your own app, so choose Advanced → Continue.</p>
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
    <p>Minutes of <b>Default</b> Shorts per day before you get a nudge to switch to Smart (then again every 10 minutes). Smart is never limited. 0 turns it off. Today on Default: ${Math.round((today().def || 0) / 60)} min.</p>
    <label class="tgl"><input type="checkbox" id="csIn" ${LS.get('cleanStart', true) ? 'checked' : ''}> <span><b>Clean start on phones</b><br><small>Hides YouTube's ⏮⏸⏭ controls when you swipe; each Short joins ~2 s in.</small></span></label>
    <label for="dIn">Default Shorts minutes per day</label><input id="dIn" type="number" min="0" inputmode="numeric" value="${defMin}">
    <div class="row"><button class="btn" id="dSave">Save</button><button class="btn" id="refresh">Refresh all feeds</button></div>
  </div>
  <div class="box">
    <h2>Hidden creators <span class="pill">${Object.keys(hidden).length}</span></h2>
    <p>Creators you marked "Not for me" on Shorts. They never appear in your Shorts again.</p>
    ${Object.keys(hidden).length ? `<div class="crs" style="padding:0">${Object.entries(hidden).map(([id, h]) => `<div class="cr"><button class="crm" data-ch="${esc(id)}">${avHTML(id, h.title)}<div><b>${esc(h.title || NAMES[id] || id)}</b></div></button><button class="btn" data-unhide="${esc(id)}">Unhide</button></div>`).join('')}</div>` : ''}
  </div>`;
}
/* ================= navigation ================= */
let view = 'home';
function setView(v) {
  view = v;
  $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $$('.view').forEach(s => s.classList.toggle('on', s.id === v));
  if (v === 'shorts') { if (!shortsLoaded) showMode(mode); else { const r = players.get(cur); if (r && !r.slide.classList.contains('paused')) try { r.p.playVideo(); } catch {} } }
  else { try { player?.pauseVideo(); } catch {} closeComments(); killPre(); }
  if (v === 'explore' && !exTopic) renderExplore();
  if (v === 'you') renderYou();
  if (v === 'learn') { if (openCourseId) renderCourse(openCourseId); else renderLearn(); }
}

/* ================= events ================= */
document.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); });
$('.modes').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (b && (b.dataset.m !== mode || !feed.length)) showMode(b.dataset.m); });
$('#snd').onclick = () => { sound = !sound; LS.set('sound2', sound); drawSound(); for (const r of players.values()) { if (r.ready) { applySound(r.p); r.snd = sound; } } };
$('#up').onclick = () => go(-1);
$('#dn').onclick = () => go(1);
$('#brkGo').onclick = () => { $('#brk').classList.remove('on'); try { player?.playVideo(); } catch {} };
$('#brkSmart').onclick = () => { $('#brk').classList.remove('on'); showMode('smart'); };
$('#csx').onclick = closeComments;
$('#csf').addEventListener('submit', e => { e.preventDefault(); postComment(); });
$('#hchips').addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (!b) return; hchip = b.dataset.h; LS.set('hchip', hchip.startsWith('q:') ? 'foryou' : hchip); renderHome(); $('#home').scrollTop = 0; });
$('#hbar').addEventListener('click', e => {
  if (e.target.closest('[data-tp]')) { if (tpOpen) return closeTopicPicker(true); tpOpen = true; return homeChips(); }
  if (e.target.closest('[data-tpall]')) return $$('#hbar [data-hxc]').forEach(c => { c.checked = true; });
  if (e.target.closest('[data-tpnone]')) return $$('#hbar [data-hxc]').forEach(c => { c.checked = false; });
  if (e.target.closest('[data-tpdone]')) return closeTopicPicker(true);
  const s = e.target.closest('[data-hs]');
  if (s) { hsort = s.dataset.hs; LS.set('hsort', hsort); renderHome(); }
});
$('#sf').addEventListener('submit', e => { e.preventDefault(); const q = $('#sq').value.trim(); if (!q) return; $('#sq').blur(); hideSugg(); hchip = 'q:' + q; renderHome(); $('#home').scrollTop = 0; });
// search-as-you-type suggestions (same list YouTube's search box shows)
const SG_ICON = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
let sgTimer = 0, sgSel = -1, sgN = 0;
// Ask Google's suggestion service straight from the browser (JSONP); fall back to our server.
function fetchSuggest(q) {
  return new Promise(resolve => {
    const cb = '__bfsg' + (++sgN), s = document.createElement('script');
    const done = list => { clearTimeout(t); delete window[cb]; s.remove(); resolve(list); };
    const t = setTimeout(async () => { try { const r = await fetch('/suggest?q=' + encodeURIComponent(q)).then(r => r.json()); done(r[1] || []); } catch { done([]); } }, 1500);
    window[cb] = d => done((d?.[1] || []).map(x => Array.isArray(x) ? x[0] : x).filter(x => typeof x === 'string'));
    s.src = 'https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=en&oe=utf8&q=' + encodeURIComponent(q) + '&callback=' + cb;
    s.onerror = () => { clearTimeout(t); delete window[cb]; s.remove(); fetch('/suggest?q=' + encodeURIComponent(q)).then(r => r.json()).then(r => resolve(r[1] || [])).catch(() => resolve([])); };
    document.head.append(s);
  });
}
const hideSugg = () => { $('#sugg').hidden = true; sgSel = -1; };
function suggestInto(input, box) {
  input.addEventListener('input', () => {
    clearTimeout(sgTimer);
    const q = input.value.trim(); if (!q) { box.hidden = true; return; }
    sgTimer = setTimeout(async () => {
      try {
        const list = (await fetchSuggest(q)).slice(0, 8);
        if (input.value.trim() !== q) return;
        box.innerHTML = list.map(x => `<button type="button" data-sg="${esc(x)}">${SG_ICON}<span>${esc(x)}</span></button>`).join('');
        box.hidden = !list.length; sgSel = -1;
      } catch {}
    }, 140);
  });
  input.addEventListener('keydown', e => {
    const items = [...box.querySelectorAll('[data-sg]')]; if (box.hidden || !items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sgSel = (sgSel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((b, i) => b.classList.toggle('on', i === sgSel)); input.value = items[sgSel].dataset.sg; }
    if (e.key === 'Escape') box.hidden = true;
  });
  input.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 180));
  box.addEventListener('mousedown', e => e.preventDefault());
  box.addEventListener('click', e => { const b = e.target.closest('[data-sg]'); if (!b) return; input.value = b.dataset.sg; box.hidden = true; input.form.requestSubmit(); });
}
suggestInto($('#sq'), $('#sugg'));
suggestInto($('#ssi'), $('#ssugg'));
// Shorts screen: search educational Shorts by topic
$('#ssb').onclick = () => { $('#ssf').hidden = false; $('#ssi').value = shortQ; $('#ssi').focus(); };
$('#ssf').addEventListener('submit', e => { e.preventDefault(); const q = $('#ssi').value.trim(); $('#ssf').hidden = true; $('#ssugg').hidden = true; if (q) playShortSearch(q); });
$('#ssx').onclick = () => { $('#ssf').hidden = true; $('#ssugg').hidden = true; };
$('.modes .sq').addEventListener('click', e => { if (e.target.closest('.sqx')) { e.stopPropagation(); shortQ = ''; LS.set('shortQ', ''); if (mode === 'search') showMode('smart'); else drawModes(); } });
$('#sback').onclick = () => history.back();
window.addEventListener('popstate', () => { if ($('#sheet').classList.contains('on')) hideSheet(); });
// Shorts: tap to pause, double-tap to like, buttons in the action column
let lastTap = 0, tapTimer = null;
feedEl.addEventListener('click', e => {
  const slide = e.target.closest('.slide'); if (!slide) return;
  const v = feed[+slide.dataset.i]; if (!v) return;
  const a = e.target.closest('[data-act]');
  if (a) { e.stopPropagation(); return shortAction(a.dataset.act, v); }
  if (e.target.closest('[data-tap]')) {
    const now = Date.now();
    if (now - lastTap < 300) { clearTimeout(tapTimer); lastTap = 0; if (RATING[v.id] !== 'like') rate(v, 'like'); return; }
    lastTap = now; tapTimer = setTimeout(togglePlay, 300);
  }
});
document.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  if (e.key === 'Escape') { if ($('#cs').classList.contains('on')) return closeComments(); if ($('#sheet').classList.contains('on')) return history.back(); }
  if (view !== 'shorts' || $('#sheet').classList.contains('on')) return;
  const v = feed[cur];
  if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1); }
  if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1); }
  if (e.key === ' ') { e.preventDefault(); togglePlay(); }
  if (e.key === 'm') $('#snd').click();
  if (v && e.key === 'f') shortAction('fav', v);
  if (v && e.key === 'l') shortAction('like', v);
  if (v && e.key === 'c') shortAction('comments', v);
});
// one delegated handler for cards, creators, stars, topic toggles and settings
document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('#feed [data-act]')) return;
  const star = t.closest('[data-star]'); if (star) { e.stopPropagation(); return toggleFav(star.dataset.star); }
  const tog = t.closest('[data-tog]'); if (tog) return toggleTopic(tog.dataset.tog);
  const sc = t.closest('[data-sv]'); if (sc) return playShortSearch(hchip.slice(2), lastShortList, +sc.dataset.sv);
  const card = t.closest('[data-v]'); if (card && !card.closest('nav')) { const v = VID.get(card.dataset.v); if (v) return openVideo(v); }
  const ch = t.closest('[data-ch]'); if (ch) return openChannel(ch.dataset.ch);
  const op = t.closest('[data-open]'); if (op) return openTopic(op.dataset.open);
  if (t.closest('[data-back]')) return renderExplore();
  const hg = t.closest('[data-hgo]'); if (hg) { hchip = 'explore'; hx = [hg.dataset.hgo]; LS.set('hx', hx); LS.set('hchip', hchip); setView('home'); renderHome(); return; }
  const g = t.closest('[data-go]'); if (g) { if ($('#sheet').classList.contains('on')) history.back(); return setView(g.dataset.go); }
  const hc = t.closest('[data-hidech]'); if (hc) { e.stopPropagation(); return hideCreator(hc.dataset.hidech); }
  const ad = t.closest('[data-addto]'); if (ad) { const tid = ad.dataset.addto, cid = ad.dataset.cid; extra[tid] = [...new Set([...(extra[tid] || []), cid])]; LS.set('extra', extra); LS.delPrefix('c:sh:'); LS.delPrefix('c:hx:'); shortsLoaded = false; ad.textContent = 'Added ✓'; ad.disabled = true; toast(`Added ${NAMES[cid] || 'creator'} to ${TOPIC[tid]?.name}`); return; }
  const rm = t.closest('[data-rmfrom]'); if (rm) { const tid = rm.dataset.rmfrom; extra[tid] = (extra[tid] || []).filter(x => x !== rm.dataset.cid); LS.set('extra', extra); LS.delPrefix('c:sh:'); LS.delPrefix('c:hx:'); shortsLoaded = false; rm.closest('.cr')?.remove(); toast('Removed from topic'); return; }
  const uh = t.closest('[data-unhide]'); if (uh) { delete hidden[uh.dataset.unhide]; LS.set('hidden', hidden); LS.delPrefix('c:sh:'); shortsLoaded = false; toast('Creator unhidden'); return renderYou(); }
  if (t.id === 'kSave') { key = $('#kIn').value.trim(); LS.set('key', key); toast(key ? 'Key saved' : 'Using the server key'); shortsLoaded = false; renderHome(); renderYou(); }
  if (t.id === 'cSave') { clientId = $('#cIn').value.trim(); LS.set('cid', clientId); tokenClient = null; loadGis(); toast('Client ID saved'); }
  if (t.id === 'gCon') { const v = $('#cIn').value.trim(); if (v && v !== clientId) { clientId = v; LS.set('cid', v); tokenClient = null; loadGis(); } if (token && tokenExp > Date.now() && /force-ssl/.test(tokenScope)) importSubs(); else connectGoogle(); }
  if (t.id === 'dSave') { defMin = Math.max(0, +$('#dIn').value || 0); LS.set('defMin', defMin); toast('Saved'); }
  if (t.id === 'refresh') { LS.delPrefix('c:'); shortsLoaded = false; toast('Feeds will reload'); renderHome(); }
});
document.addEventListener('submit', e => { const f = e.target.closest('[data-fmc]'); if (!f) return; e.preventDefault(); const q = f.querySelector('input').value.trim(); if (q) findCreators(f.dataset.fmc, q); });
document.addEventListener('submit', async e => {
  if (e.target.id !== 'lf') return;
  e.preventDefault();
  const topic = $('#lt').value.trim(); if (!topic || building) return;
  building = true; $('#lf button[type=submit]').disabled = true;
  try { const c = await buildCourse(topic, $('#ld').value, $('#ll').value); building = false; if (view === 'learn') renderCourse(c.id); toast('Course ready: ' + c.lessons.length + ' lessons'); }
  catch (err) { building = false; const b = $('#lbuild'); if (b) b.innerHTML = `<p class="bad">${esc(err.message)}</p>`; const btn = $('#lf button[type=submit]'); if (btn) btn.disabled = false; }
});
$('#learn').addEventListener('click', e => {
  const t = e.target;
  const cc = t.closest('[data-course]'); if (cc) { renderCourse(cc.dataset.course); $('#learn').scrollTop = 0; return; }
  if (t.closest('[data-lback]')) return renderLearn();
  const pl = t.closest('[data-lplay]'); if (pl) return playLesson(+pl.dataset.lplay);
  const tk = t.closest('[data-ltick]'); if (tk) { const c = courses.find(x => x.id === openCourseId); const l = c?.lessons[+tk.dataset.ltick]; if (!l) return; l.done = !lessonDone(c, +tk.dataset.ltick); if (!l.done && l.vid && watchedPct(l.vid) >= 0.8) { toast('Watched 80%+ already, so it stays done'); } saveCourses(); return renderCourse(openCourseId); }
  const dl = t.closest('[data-ldel]'); if (dl) { if (dl.dataset.confirm) { courses = courses.filter(x => x.id !== dl.dataset.ldel); saveCourses(); return renderLearn(); } dl.dataset.confirm = 1; dl.textContent = 'Tap again to delete'; }
});
document.addEventListener('pointerdown', e => { if (tpOpen && !e.target.closest('.tpick')) closeTopicPicker(true); });
document.addEventListener('change', e => { if (e.target.id === 'csIn') { LS.set('cleanStart', e.target.checked); killPre(); shortsLoaded = false; toast(e.target.checked ? 'Clean start on' : 'Clean start off: Shorts play from the first frame'); } });
document.addEventListener('change', e => { if (e.target.id === 'hIn' && e.target.files[0]) importHistory(e.target.files[0]); });

/* ================= start ================= */
drawSound();
loadGis();
drawModes();
const start = location.hash.slice(1);
setView(['shorts', 'explore', 'you', 'learn'].includes(start) ? start : 'home');
if (view === 'home') renderHome();
// warm the Shorts feed in the background so the Shorts tab opens fast
setTimeout(() => { if (view !== 'shorts') loadShorts(mode).catch(() => {}); }, 2500);
}
