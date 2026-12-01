/*! Zaplout © 2026 truffyx (Jakub Hloušek). Všechna práva vyhrazena. Viz LICENSE. */
import { createStore, isDemo } from './store.js?v=20';

/* =========================================================
   Nastavení
   ========================================================= */
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const START = { center: [14.035, 50.662], zoom: 13.4 }; // Ústí nad Labem
const ADMIN_EMAIL = 'tohlejekuba@gmail.com';

const TYPES = ['Hospoda', 'Pivnice', 'Craft bar', 'Restaurace', 'Bar'];
const TAGS = ['Zahrádka', 'Jídlo', 'Kuřácká', 'Nekuřácká', 'Šipky', 'Sport v TV', 'Dlouho otevřeno'];
const FILTER_TAGS = ['Zahrádka', 'Jídlo', 'Nekuřácká'];
const COLORS = ['#C8423B', '#2F6DB5', '#3C8A55', '#D98A1E', '#7B4FB0', '#1F7A80', '#A0522D', '#C2407F'];
const SIZES = [0.5, 0.4, 0.3];
const PRICE = { cheap: 50, mid: 70 }; // Kč za přepočtený půllitr
const LEVELS = [
  { n: 1, label: 'do 50 Kč', color: '#2F9E6B' },
  { n: 2, label: '50–70 Kč', color: '#E8A33D' },
  { n: 3, label: 'přes 70 Kč', color: '#D9534F' },
];
const NO_PRICE_COLOR = '#9A97A0';
const STALE_DAYS = 180;
// Našeptávač: v Ústí vede Březňák, pak Pilsner (seminárka J. Hrdličky, 2023).
const COMMON_BEERS = [
  'Březňák světlý', 'Březňák 11°', 'Březňák ležák 12°', 'Pilsner Urquell 12°', 'Gambrinus 10°', 'Gambrinus 11°',
  'Zlatopramen 11°', 'Krušovice 10°', 'Krušovice 12°', 'Kozel 11°', 'Kozel tmavý', 'Radegast 12°',
  'Bernard 11°', 'Bernard 12°', 'Starobrno 10°', 'Budvar 12°', 'Staropramen 11°', 'Hoegaarden', 'Birell',
];

/* =========================================================
   Hodnocení skvadry a vtipný verdikt
   ========================================================= */
const RATINGS = [
  { key: 'pipe', icon: '🧽', name: 'Trubky od pípy', labels: ['Sanitace? Nikdy neslyšeli', 'Občas to chutná po trubce', 'Ujde to', 'Čisté, pivo chutná, jak má', 'Čistší než operační sál'] },
  { key: 'service', icon: '🙋', name: 'Obsluha', labels: ['Rychlejší je dojít si do sklepa', 'Vrchní tě vidí, ale nekouká', 'Normálka', 'Rychlá a milá', 'Další pivo nese dřív, než dopiješ'] },
  { key: 'foam', icon: '🫧', name: 'Míra a pěna', labels: ['Půl pěny, půl zklamání', 'Trochu šidí', 'Akorát', 'Krásná čepice', 'Hladinka jak z učebnice'] },
  { key: 'vibe', icon: '🎶', name: 'Atmosféra', labels: ['Ticho jak v knihovně', 'Nic moc', 'Pohoda', 'Je tu živo', 'Zůstaneš do zavíračky'] },
  { key: 'wc', icon: '🚽', name: 'Záchody', labels: ['Raději vydržet do domu', 'Jen v nouzi', 'Dá se', 'Čisto', 'Lepší než doma'] },
];
const VERDICT = {
  price: [
    ['Ceny jsou zatím přísně tajné.', 'Kolik tu stojí pivo, zatím nikdo nezapsal.'],
    ['Peněženka tu nezapláče.', 'Cena jako za starých časů.', 'Tady se ještě dá pít za lidové peníze.'],
    ['Cena tak akorát.', 'Za pivo tu dáš normální peníze.', 'Ani lidovka, ani luxus.'],
    ['Dražší, ale prý to stojí za to.', 'Tady se pije s rozmyslem a kartou.', 'Na výplatu jak dělané.'],
  ],
  best: {
    pipe: 'Trubky čisté jak slza, pivo chutná, jak má.',
    service: 'Obsluha je rychlejší než Pendolino.',
    foam: 'Pěna drží jak přibitá.',
    vibe: 'Atmosféra, kvůli které ujede poslední vlak.',
    wc: 'Záchody tak čisté, že se tam dá i telefonovat.',
  },
  worst: {
    pipe: 'Trubky by si zasloužily sanitaci.',
    service: 'Na obsluhu se připrav jako na úřad.',
    foam: 'Míru si radši pohlídej.',
    vibe: 'Na rande dobré, na pařbu míň.',
    wc: 'Na záchod radši jinde.',
  },
  tags: {
    'Zahrádka': 'V létě se sedí venku.',
    'Kuřácká': 'Domů půjdeš navoněný.',
    'Šipky': 'Šipky jsou povinnost.',
    'Sport v TV': 'Když hraje hokej, je plno.',
    'Dlouho otevřeno': 'Zavírají, až když musí.',
    'Jídlo': 'Dá se tu i pořádně najíst.',
  },
  none: ['Hodnocení skvadry zatím chybí, tak šup tam.', 'Zatím to nikdo neohodnotil. Budeš první?'],
};
const hashStr = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

function averages(ratings = []) {
  const out = {};
  for (const c of RATINGS) {
    const vals = ratings.map(r => r[c.key]).filter(v => v >= 1 && v <= 5);
    out[c.key] = vals.length ? { avg: vals.reduce((a, b) => a + b, 0) / vals.length, n: vals.length } : null;
  }
  return out;
}

function verdict(p, ratings) {
  const seed = hashStr(p.id);
  const pick = arr => arr[seed % arr.length];
  const avg = averages(ratings);
  const parts = [pick(VERDICT.price[priceLevel(p)])];
  const rated = RATINGS.filter(c => avg[c.key]);
  if (rated.length) {
    const best = rated.reduce((a, b) => (avg[b.key].avg > avg[a.key].avg ? b : a));
    const worst = rated.reduce((a, b) => (avg[b.key].avg < avg[a.key].avg ? b : a));
    if (avg[best.key].avg >= 4) parts.push(VERDICT.best[best.key]);
    if (worst !== best && avg[worst.key].avg <= 2.4) parts.push(VERDICT.worst[worst.key]);
  } else {
    parts.push(pick(VERDICT.none));
  }
  const tag = (p.tags || []).find(t => VERDICT.tags[t]);
  if (tag && parts.length < 3) parts.push(VERDICT.tags[tag]);
  return parts.join(' ');
}

function badges(p, ratings) {
  const avg = averages(ratings);
  const c = cheapest(p);
  const out = [];
  if (profileOf(p.addedBy).founder) out.push('🏅 Šimonova klasika');
  if (c != null && c <= 45) out.push('💸 Lidová cena');
  if (avg.pipe?.avg >= 4.5) out.push('✨ Čisté trubky');
  if (avg.service?.avg >= 4.5) out.push('⚡ Bleskový vrchní');
  if (avg.vibe?.avg >= 4.5) out.push('🔥 Tady to žije');
  if (avg.wc && avg.wc.avg <= 1.5) out.push('⚠️ Záchody na vlastní nebezpečí');
  return out;
}

const MUG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h11v12a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6z" class="mug-body"/><path d="M16 9h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2" class="mug-handle"/><path d="M5 6c0-1.7 1.3-3 3-3 .6-1 1.8-1.5 3-1 1.1-.6 2.6-.3 3.4.7C16 2.9 17 4.3 16 6" class="mug-foam"/></svg>';

function ratingsHtml(p, ratings) {
  const avg = averages(ratings);
  const mine = (ratings || []).find(r => r.id === state.user?.uid) || {};
  return `<div class="rates">${RATINGS.map(c => {
    const a = avg[c.key];
    const shown = mine[c.key] || (a ? Math.round(a.avg) : 0);
    const label = shown ? c.labels[shown - 1] : 'Zatím nehodnoceno';
    return `<div class="rate">
      <div class="rate__head"><span class="rate__name">${c.icon} ${c.name}</span><span class="rate__avg">${a ? `${a.avg.toFixed(1).replace('.', ',')} · ${a.n}×` : ''}</span></div>
      <div class="rate__mugs" role="radiogroup" aria-label="${c.name}">
        ${[1, 2, 3, 4, 5].map(v => `<button class="mug${v <= shown ? ' on' : ''}${mine[c.key] === v ? ' mine' : ''}" data-rate="${c.key}" data-val="${v}" data-pub="${esc(p.id)}" role="radio" aria-checked="${mine[c.key] === v}" aria-label="${v} z 5: ${esc(c.labels[v - 1])}${mine[c.key] === v ? ' (klepnutím zrušíš)' : ''}" title="${esc(mine[c.key] === v ? 'Klepnutím hodnocení zrušíš' : c.labels[v - 1])}">${MUG}</button>`).join('')}
      </div>
      <div class="rate__label${mine[c.key] ? ' is-mine' : ''}">${esc(label)}${mine[c.key] ? ' <span>· tvoje (klepnutím zrušíš)</span>' : ''}</div>
    </div>`;
  }).join('')}</div>`;
}

async function rate(btn) {
  if (!state.user || needAccount('rate')) return;
  const pubId = btn.dataset.pub, key = btn.dataset.rate, val = Number(btn.dataset.val);
  const cat = RATINGS.find(c => c.key === key);
  const group = btn.parentElement;
  const lbl = group.nextElementSibling;
  // Klik na svoji už vybranou známku hodnocení v kategorii zruší.
  const undo = btn.classList.contains('mine');
  haptic(undo ? 4 : 8);
  if (undo) {
    const others = (state.ratings?.[pubId] || []).filter(r => r.id !== state.user.uid);
    const a = averages(others)[key];
    const shown = a ? Math.round(a.avg) : 0;
    group.querySelectorAll('.mug').forEach((m, i) => {
      m.classList.toggle('on', i < shown);
      m.classList.remove('mine');
      m.setAttribute('aria-checked', 'false');
    });
    if (lbl) { lbl.textContent = shown ? cat.labels[shown - 1] : 'Zatím nehodnoceno'; lbl.classList.remove('is-mine'); }
    try { await store.clearRating(pubId, state.user.uid, key); } catch (err) { fail(err); }
    return;
  }
  group.querySelectorAll('.mug').forEach((m, i) => {
    m.classList.toggle('on', i < val);
    m.classList.toggle('mine', i === val - 1);
    m.setAttribute('aria-checked', String(i === val - 1));
  });
  btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
  if (lbl) { lbl.innerHTML = `${esc(cat.labels[val - 1])} <span>· tvoje (klepnutím zrušíš)</span>`; lbl.classList.add('is-mine'); }
  try {
    await store.setRating(pubId, state.user.uid, { [key]: val, at: Date.now() });
  } catch (err) { fail(err); }
}

// Odběr hodnocení jedné hospody (sdílený pro detail i pravý panel).
const ratingSubs = {};
function watchRatings(pubId, slot, onChange) {
  ratingSubs[slot]?.();
  ratingSubs[slot] = null;
  if (!pubId) return;
  ratingSubs[slot] = store.onRatings(pubId, list => {
    (state.ratings ||= {})[pubId] = list;
    onChange();
  });
}

/* =========================================================
   Stav
   ========================================================= */
const state = {
  user: null, profile: null, profiles: {}, pubs: null, food: [],
  pos: null, filters: { level: null, type: null, tags: new Set(), q: '', friends: false, quiz: false, sort: 'near', beers: new Set() }, friends: [], chats: [], bans: new Map(), presence: new Map(),
  mapMode: 'names', openId: null, hoverId: null, unsubFood: null, editing: null,
  placing: null, started: false, mapReady: false, firstFix: true, pendingDeepLink: null,
};
let store, map, meMarker, peek;
let storeReady;
const storeP = new Promise(r => { storeReady = r; });
const SEEN_KEY = 'zaplout-signed-in';
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };

/* ---------- Hlášení chyb pro správce ----------
   Když appka někomu spadne, uloží se krátký záznam (text chyby, verze, prohlížeč a systém) –
   žádná poloha, žádný obsah. Max. 3 záznamy za návštěvu. Správce je vidí v Nástrojích. */
const APP_V = new URL(import.meta.url).searchParams.get('v') || 'dev';
const errBuf = [];
let errCount = 0;
function reportError(msg, where = '') {
  msg = String(msg || '').trim();
  if (!msg || errCount >= 3 || /ResizeObserver|Script error|extension:\/\/|Load failed|NetworkError|Failed to fetch/i.test(msg + ' ' + where)) return;
  errCount++;
  const ua = navigator.userAgent;
  const br = /Edg\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'jiný';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Win/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'jiný';
  const app = matchMedia('(display-mode: standalone)').matches ? ' · appka' : '';
  errBuf.push({ msg: msg.slice(0, 300), where: String(where).replace(location.origin, '').slice(0, 200), v: APP_V.slice(0, 20), ua: `${br} · ${os}${app}`.slice(0, 40), at: Date.now() });
  flushErrors();
}
function flushErrors() {
  if (!store?.logError || !state.user?.uid) return;
  while (errBuf.length) store.logError({ ...errBuf.shift(), by: state.user.uid });
}
addEventListener('error', e => reportError(e.message, e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : ''));
addEventListener('unhandledrejection', e => {
  const r = e.reason;
  if (r?.code) return; // chyby databáze (offline, oprávnění) řeší fail() a nejsou to pády appky
  reportError(r?.message || String(r), String(r?.stack || '').split('\n').find(l => /\.js/.test(l))?.trim() || 'promise');
});

/* =========================================================
   Pomocníci
   ========================================================= */
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeColor = c => (COLORS.includes(c) ? c : '#17161B');
const initial = name => (name || '?').trim().charAt(0).toUpperCase() || '?';
const profileOf = uid => state.profiles[uid] || {};
const isGuest = () => !!(state.user?.guest || state.user?.banned);
const isBannedUid = uid => !!state.bans?.has(uid);
const isChabr = uid => { const p = profileOf(uid); return p.role === 'chabr' || p.role === 'owner' || !!p.founder; };
const isPending = uid => uid !== 'simon' && !(isAdmin() && uid === state.user?.uid) && !isChabr(uid) && !isBannedUid(uid);
const nameOf = uid => profileOf(uid).name || (isGuest() ? 'chábr' : 'někdo');
const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
const fmtSize = s => String(s).replace('.', ',') + ' l';
const fmtDate = ts => (ts ? new Date(ts).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const isDesktop = () => matchMedia('(min-width: 900px)').matches;
// Skutečné zařízení (ne šířka okna): telefon/tablet podle prohlížeče a dotykové obrazovky.
// iPad se hlásí jako Mac, pozná se podle dotyku.
const isPhoneOrTablet = () => /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent)
  || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  || (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches);
const canHover = () => matchMedia('(hover: hover)').matches;
// Klientská kontrola je jen kosmetika; skutečná práva hlídají pravidla databáze.
const isAdmin = () => isDemo || state.user?.email === ADMIN_EMAIL;
const norm = s => String(s || '').toLocaleLowerCase('cs').normalize('NFD').replace(/[̀-ͯ]/g, '');
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

const halfLitre = t => (t.price / t.size) * 0.5;
function cheapest(p) {
  const prices = (p.taps || []).filter(t => t.price > 0 && t.size > 0).map(halfLitre);
  return prices.length ? Math.min(...prices) : null;
}
function priceLevel(p) {
  const c = cheapest(p);
  if (c == null) return 0;
  return c <= PRICE.cheap ? 1 : c <= PRICE.mid ? 2 : 3;
}
const levelColor = n => LEVELS[n - 1]?.color || NO_PRICE_COLOR;
// Zobrazená cena: nejlevnější skutečný půllitr; když čepují jen menší, přepočet s „≈“.
function shownPrice(p) {
  const halves = (p.taps || []).filter(t => t.size === 0.5 && t.price > 0).map(t => t.price);
  if (halves.length) return `${Math.round(Math.min(...halves))} Kč`;
  const c = cheapest(p);
  return c == null ? '' : `≈${Math.round(c)} Kč`;
}
function priceHtml(p) {
  const n = priceLevel(p);
  if (!n) return '';
  const unverified = (p.taps || []).length && p.taps.every(t => t.web);
  return `<span class="price${unverified ? ' price--web' : ''}" style="--p:${levelColor(n)}" title="${unverified ? 'Neověřená cena z internetu' : 'Nejlevnější půllitr'}">${shownPrice(p)}${unverified ? '?' : ''}</span>`;
}

function distance(a, b) {
  const R = 6371e3, rad = x => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function fmtDist(m) {
  if (m < 1000) return Math.max(10, Math.round(m / 10) * 10) + ' m';
  return (m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',') + ' km';
}
function walk(m) {
  const min = Math.round(m / 80);
  return m < 2500 ? `${Math.max(1, min)} min pěšky` : '';
}
function ago(ts) {
  if (!ts) return '';
  const d = Math.floor((Date.now() - ts) / 86400000);
  if (d < 1) return 'dnes';
  if (d === 1) return 'včera';
  if (d < 7) return `před ${d} dny`;
  if (d < 30) { const w = Math.floor(d / 7); return w === 1 ? 'před týdnem' : `před ${w} týdny`; }
  const m = Math.floor(d / 30);
  if (m < 12) return m === 1 ? 'před měsícem' : `před ${m} měsíci`;
  return 'před více než rokem';
}
function refPoint() {
  if (state.pos) return state.pos;
  const c = map?.getCenter();
  return c ? { lat: c.lat, lng: c.lng } : { lat: START.center[1], lng: START.center[0] };
}

// Krátká vibrace na Androidu (iOS ji v prohlížeči nepodporuje, tam se nic nestane).
/* ---------- Easter egg: 6️⃣7️⃣ ----------
   Kdekoli se v appce objeví samostatné číslo 67 (cena 67 Kč, 67 hospod, 67 bodů…), dostane
   nenápadný třpyt. Klepnutí na něj = „six seven“ efekt (rukama nahoru dolů, jako v tom memu).
   Poprvé za návštěvu se efekt spustí sám. Kdo má vypnuté animace, dostane jen třpyt bez pohybu. */
const RE67 = /(?<![\d.,:/])67(?![\d.,:/])/;
const SKIP67 = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'SELECT', 'CODE', 'svg', 'title']);
let seen67 = false;
function wrap67(root) {
  if (!root || root.nodeType !== 1 && root.nodeType !== 3) return;
  const nodes = [];
  if (root.nodeType === 3) nodes.push(root);
  else {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (RE67.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    while (w.nextNode()) nodes.push(w.currentNode);
  }
  for (const n of nodes) {
    const p = n.parentElement;
    if (!p || p.closest('.s67, [contenteditable], .maplibregl-ctrl, [aria-hidden="true"]') || SKIP67.has(p.tagName)) continue;
    const m = RE67.exec(n.data);
    if (!m) continue;
    const rest = n.splitText(m.index);
    rest.splitText(2);
    const s = document.createElement('span');
    s.className = 's67';
    s.title = '6️⃣7️⃣';
    rest.replaceWith(s);
    s.append(rest);
    if (!seen67 && s.offsetParent) { seen67 = true; setTimeout(() => burst67(s), 700); }
  }
}
function burst67(el) {
  if (!el?.isConnected) return;
  haptic(12);
  el.classList.remove('s67--go');
  void el.offsetWidth;
  el.classList.add('s67--go');
  if (reduceMotion()) return;
  const r = el.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'fx67';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.left = Math.min(Math.max(r.left + r.width / 2, 90), innerWidth - 90) + 'px';
  layer.style.top = Math.min(Math.max(r.top + r.height / 2, 80), innerHeight - 40) + 'px';
  layer.innerHTML = ['6️⃣', '7️⃣', '🤲', '6️⃣', '7️⃣', '🍺', '6️⃣', '7️⃣']
    .map((e, i) => `<span style="--a:${i * 45 + Math.round(Math.random() * 20)}deg;--d:${60 + Math.round(Math.random() * 50)}px;--t:${i * 30}ms">${e}</span>`).join('')
    + '<b>six seven</b>';
  document.body.append(layer);
  setTimeout(() => layer.remove(), 1500);
}
function init67() {
  const obs = new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') wrap67(m.target);
      else for (const n of m.addedNodes) wrap67(n);
    }
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  wrap67(document.body);
  document.addEventListener('click', e => { const s = e.target.closest?.('.s67'); if (s) burst67(s); });
  // A kdo napíše 67 do hledání, taky dostane odměnu.
  document.addEventListener('input', e => { if (e.target.matches?.('input[type="search"], #search') && e.target.value.trim() === '67') burst67(e.target); });
}
const haptic = (ms = 8) => {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try { navigator.vibrate?.(ms); } catch { /* nepodporováno */ }
};

// Hledání odolné vůči překlepům: „bachorka“ najde Báchorku, „brezak“ Březňák.
function lev(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}
function fuzzyMatch(query, text) {
  const t = norm(text);
  if (t.includes(query)) return true;
  const words = t.split(/[^a-z0-9]+/).filter(Boolean);
  return query.split(/\s+/).filter(Boolean).every(q => {
    const tol = q.length >= 7 ? 2 : 1;
    return words.some(w => w.startsWith(q)
      || (q.length >= 4 && (lev(q, w) <= tol || lev(q, w.slice(0, q.length)) <= tol)));
  });
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}
function fail(err) {
  console.error(err);
  const code = err?.code || '';
  const text = code === 'permission-denied' ? 'Na tohle nemáš oprávnění.'
    : code === 'unavailable' ? 'Jsi offline. Zkus to za chvíli.'
    : 'Něco se nepovedlo. Zkus to znovu.';
  toast(text);
}

const ICON = {
  route: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l18-8-8 18-2-8-8-2z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.8A8 8 0 1 1 21 12z"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
};

/* =========================================================
   Start
   ========================================================= */
async function boot() {
  initHistory();
  console.log('%czaplout%c  © 2026 truffyx · všechna práva vyhrazena · kód není volně k použití',
    'background:#E8A33D;color:#17161B;font:900 16px system-ui;padding:4px 10px;border-radius:8px', 'color:#9A97A0;font:12px system-ui');
  if (isDemo) document.body.classList.add('is-demo');
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW:', err));
  }
  // „Přidat na plochu“ (Android, Chrome na počítači). Na iPhonu přes Sdílet → Přidat na plochu.
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    state.installPrompt = e;
    $('#installBtn').hidden = false;
  });
  addEventListener('appinstalled', () => { $('#installBtn').hidden = true; toast('Zaplout je na ploše. 🍺'); });
  // Telefon vs. počítač: jiný text i návod. iPhone a Safari na Macu neumí nabídku vyvolat samy –
  // ukážeme tlačítko s návodem (jen když Zaplout ještě není nainstalovaný).
  const ua = navigator.userAgent;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  state.installOn = isPhoneOrTablet() ? 'phone' : 'pc';
  if (state.installOn === 'pc') {
    $('#installTitle').textContent = 'Zaplout na plochu počítače';
    $('#installSub').textContent = 'Nainstalovat jako aplikaci se zástupcem';
    $('#installIcon').textContent = '💻';
  }
  const iosSafari = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const macSafari = /macintosh/i.test(ua) && /safari/i.test(ua) && !/chrome|chromium|edg|firefox/i.test(ua) && navigator.maxTouchPoints <= 1;
  if ((iosSafari || macSafari) && !standalone) $('#installBtn').hidden = false;
  addEventListener('store-error', e => fail(e.detail));
  addEventListener('online', () => toast('Zase online.'));
  addEventListener('offline', () => toast('Jsi offline. Mapa jede z uložených dat.'));
  const m = location.hash.match(/^#p=([\w-]+)/);
  if (m) state.pendingDeepLink = m[1];

  renderChips();
  initChipScroll();
  bindUi();
  initSheet();
  init67();
  // Rychlé první vykreslení: kdo tu ještě nebyl přihlášený, vidí úvod hned – nečeká na databázi.
  if (!isDemo && !lsGet(SEEN_KEY)) show('login');
  const mlcss = $('#mlcss');
  if (mlcss) mlcss.rel = 'stylesheet';
  try { await loadMapLib(); } catch (err) { console.error(err); toast('Mapu se nepodařilo načíst. Zkus obnovit stránku.'); return; }
  initMap();
  locate(false);
  if (!isDemo) loadPubSnapshot();

  try {
    store = await createStore();
    storeReady(store);
  } catch (err) {
    fail(err);
    return;
  }
  if (isDemo) $('#loginBtn span').textContent = 'Vyzkoušet ukázku';

  store.onUser(async user => {
    // Změna účtu za běhu (host → přihlášení, odhlášení): čistý start.
    if (state.started && state.user?.uid !== user?.uid) { location.reload(); return; }
    state.user = user;
    try { user ? localStorage.setItem(SEEN_KEY, '1') : localStorage.removeItem(SEEN_KEY); } catch { /* nic */ }
    if (!user) { show('login'); return; }
    if (user.guest) { state.profile = null; enterApp(); return; }
    if (await store.isBanned(user.uid)) { user.banned = true; state.profile = null; enterApp(); return; }
    try {
      state.profile = await store.getProfile(user.uid);
    } catch (err) {
      fail(err);
      show('login');
      return;
    }
    if (state.profile) enterApp();
    else openOnboarding(user);
  });
}

function show(screen) {
  document.body.dataset.screen = screen;
  if (screen === 'app') requestAnimationFrame(() => { map?.resize(); updateSheetVis(); });
}

function enterApp() {
  show('app');
  renderAvatar();
  if (state.started) return;
  state.started = true;
  flushErrors();
  renderList();
  document.body.classList.toggle('is-guest', isGuest());
  if (state.user.banned) {
    $('#guestBar span').textContent = '🚫 Byl(a) jsi vyhozen(a)';
    $('#guestBar small').textContent = 'Mapu si můžeš dál prohlížet jako host';
    $('#guestBar b').textContent = 'Proč?';
  }
  store.onPubs(list => {
    const first = state.pubs === null || state.pubsFromSnapshot;
    state.pubsFromSnapshot = false;
    state.rawPubs = list;
    state.pubs = withAutoData(list);
    render();
    if (first) { fitToPubs(); loadNearby(); } else renderNearby();
    clearTimeout(state.priceWatchT);
    state.priceWatchT = setTimeout(checkPriceWatch, first ? 4000 : 800);
    if (state.openId) renderDetail();
    if (state.pendingDeepLink && list.some(p => p.id === state.pendingDeepLink)) {
      openDetail(state.pendingDeepLink, { push: false });
      state.pendingDeepLink = null;
    }
  }, fail);
  store.onPresence?.(list => { state.presence = new Map(list.map(x => [x.id, x.at || 0])); renderPresence(); });
  presenceTick = setInterval(renderPresence, 30000);
  maybeStartTour();
  loadAutoData(true);
  // Zkratky z ikony appky (dlouhé podržení na ploše): ?a=svolat / jsemtady / kvizy
  const launch = new URLSearchParams(location.search).get('a');
  if (launch) {
    history.replaceState(history.state, '', location.pathname + location.hash);
    setTimeout(() => {
      if (launch === 'svolat') openEventEditor();
      else if (launch === 'jsemtady') openCheckinPicker();
      else if (launch === 'kvizy') { state.filters.quiz = true; filtersChanged(); if (!isDesktop()) setSnap('half'); }
    }, 900);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadAutoData(); });
  if (isGuest()) { renderChips(); return; }
  // Správce webu (truffyx) je vždy Majitel – a tím i Chábr.
  if (isAdmin() && state.profile && state.profile.role !== 'owner') {
    state.profile = { ...state.profile, role: 'owner' };
    store.saveProfile(state.user.uid, { role: 'owner' });
  }
  startHeartbeat();
  store.onProfiles(p => { state.profiles = p; render(); if (state.openId) renderDetail(); }, fail);
  store.onBans(list => {
    state.bans = new Map(list.map(b => [b.id, b]));
    if (state.bans.has(state.user.uid)) { location.reload(); return; }
    if (state.page === 'admin') renderAdmin();
    if (state.page === 'profile') renderProfilePage(true);
  });
  store.onFriends(state.user.uid, list => {
    state.friends = list;
    renderAvatar();
    if (state.filters.friends) render();
    if (state.page === 'profile') renderProfilePage(true);
    if (state.page === 'activity') renderActivity();
    if (state.page === 'chats') renderChats();
  });
  store.onEvents(state.user.uid, list => {
    const first = !state.eventsLoaded;
    const known = new Set((state.events || []).map(e => e.id));
    state.events = list;
    state.eventsLoaded = true;
    const me = state.user.uid;
    // Upozornění na nové akce: při běhu hned, po otevření appky na ty, které přibyly od minula.
    const seenKey = 'zaplout-events-seen-' + me;
    let seenAt = 0;
    try { seenAt = Number(localStorage.getItem(seenKey)) || 0; } catch { /* nic */ }
    const fresh = list.filter(e => e.by !== me && e.at > Date.now() && !e.going.includes(me)
      && (first ? (e.createdAt || 0) > seenAt && seenAt : !known.has(e.id)))
      .sort((a, b) => (b.invited?.includes(me) - a.invited?.includes(me)) || a.at - b.at);
    if (fresh.length) {
      showEventAlert(fresh[0], fresh.length - 1);
      haptic([10, 60, 10]);
      systemNotify(fresh[0]);
    }
    try { localStorage.setItem(seenKey, String(Date.now())); } catch { /* nic */ }
    if (state.eventAlert && !list.some(e => e.id === state.eventAlert)) hideEventAlert();
    renderDock();
    render();
    if (state.openId) renderDetail();
  });
  // Přátelé, kteří dali vědět „jsem tady“ (vyprší samo po CHECKIN_TTL).
  store.onCheckins(state.user.uid, list => {
    state.checkins = new Map(list.filter(c => Date.now() - (c.at || 0) < CHECKIN_TTL).map(c => [c.id, c]));
    renderDock();
    if (state.openId) renderDetail();
    if (state.page === 'profile') renderProfilePage(true);
    render();
  });
  // Moderace komentářů (seznam zakázaných výrazů z adminu).
  store.onModeration(m => {
    state.moderation = m;
    // Správce: při prvním spuštění uložit výchozí seznam, ať ho vynucuje i databáze.
    if (!m && isAdmin() && !state.moderationSeeded) {
      state.moderationSeeded = true;
      store.saveModeration({ words: DEFAULT_BLOCK, re: moderationRegex(DEFAULT_BLOCK), at: Date.now() }).catch(() => {});
    }
  });
  store.onChats(state.user.uid, list => {
    const first = !state.chatsLoaded;
    const prev = Object.fromEntries(state.chats.map(c => [c.id, c.lastAt || 0]));
    state.chats = list;
    state.chatsLoaded = true;
    const me = state.user.uid;
    if (!first) for (const c of list) {
      const other = c.users.find(u => u !== me);
      const viewing = state.page === 'chat' && state.chatWith === other;
      if (c.lastBy !== me && c.lastAt > (prev[c.id] || 0) && !viewing) {
        toast(`💬 ${nameOf(other)}: ${c.lastText || ''}`);
        haptic([10, 60, 10]);
      }
    }
    renderAvatar();
    if (state.page === 'chats') renderChats();
    if (state.page === 'chat') renderMessages();
  });
  touchLastSeen();
  // Majitel dostane svůj odznak automaticky.
  if (isAdmin() && !isDemo && state.profile && state.profile.role !== 'owner') {
    state.profile.role = 'owner';
    store.saveProfile(state.user.uid, { role: 'owner' }).catch(() => {});
  }
}

/* =========================================================
   Mapa (MapLibre + OpenFreeMap)
   ========================================================= */
const DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark';
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => darkQuery.matches;

// Tmavý styl mapy, pokud ho služba nabízí; jinak světlý.
async function pickStyle() {
  if (!isDark()) return MAP_STYLE;
  try {
    const r = await fetch(DARK_STYLE);
    if (r.ok) return DARK_STYLE;
  } catch { /* offline nebo nedostupné */ }
  return MAP_STYLE;
}

// Mapa začíná tam, kde ji člověk naposledy nechal – žádné skákání kamery při startu.
const CAM_KEY = 'zaplout-cam';
function savedCamera() {
  try {
    const c = JSON.parse(localStorage.getItem(CAM_KEY));
    if (c && Number.isFinite(c.lng) && Number.isFinite(c.lat) && Number.isFinite(c.zoom)) return { center: [c.lng, c.lat], zoom: c.zoom };
  } catch { /* nic */ }
  return null;
}
/* Rychlý start: robot každý den připraví pubs.json (snímek hospod), takže seznam a mapa
   naskočí hned – ještě než se připojí databáze. Živá data z databáze ho pak přepíšou.
   Snímek zároveň říká, které hospody mají stránku s hezkým náhledem pro sdílení (h/<id>.html). */
// Knihovna mapy: HTML ji jen přednačte, spustíme ji tady – až po prvním vykreslení stránky.
function loadMapLib() {
  if (window.maplibregl) return Promise.resolve();
  const pre = $('#mljs');
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = pre?.href || 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.js';
    if (pre?.integrity) s.integrity = pre.integrity;
    s.crossOrigin = 'anonymous';
    s.onload = () => (window.maplibregl ? resolve() : reject(new Error('maplibre')));
    s.onerror = () => reject(new Error('maplibre se nenačetl'));
    document.head.append(s);
  });
}
function loadPubSnapshot() {
  fetch('pubs.json', { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : null))
    .then(d => {
      if (!Array.isArray(d?.pubs)) return;
      state.ogIds = new Set(d.pubs.map(p => p.id));
      if (state.pubs) return;
      state.rawPubs = d.pubs;
      state.pubs = withAutoData(d.pubs);
      state.pubsFromSnapshot = true;
      try { render(); } catch (err) { console.warn(err); }
    })
    .catch(() => {});
}
function pubShareUrl(p) {
  return state.ogIds?.has(p.id) ? new URL(`h/${p.id}.html`, location.href).href : location.origin + location.pathname + '#p=' + p.id;
}
function initMap() {
  const cam = savedCamera();
  state.hadCamera = !!cam;
  // Tmavý styl rovnou (žádné načítání světlého a pak přepnutí); když selže, spadne na světlý.
  const firstStyle = isDark() ? DARK_STYLE : MAP_STYLE;
  map = new maplibregl.Map({
    container: 'map', style: firstStyle, ...(cam || START),
    attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false,
    fadeDuration: 300, pixelRatio: Math.min(devicePixelRatio || 1, 2), cancelPendingTileRequestsWhileZooming: true,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  let styleFellBack = false;
  map.on('error', e => {
    if (!styleFellBack && !state.mapReady && firstStyle === DARK_STYLE && /style/i.test(e?.error?.message || '')) {
      styleFellBack = true;
      map.setStyle(MAP_STYLE);
    }
  });
  // Plynulý nástup: mapa se ukáže, až má první dlaždice (nejpozději po 2,5 s).
  const reveal = () => document.body.classList.add('map-ready');
  map.once('idle', reveal);
  setTimeout(reveal, 2500);
  map.on('moveend', debounce(() => {
    const c = map.getCenter();
    try { localStorage.setItem(CAM_KEY, JSON.stringify({ lng: +c.lng.toFixed(5), lat: +c.lat.toFixed(5), zoom: +map.getZoom().toFixed(2) })); } catch { /* nic */ }
  }, 400));
  darkQuery.addEventListener('change', async () => {
    state.mapReady = false;
    map.setStyle(await pickStyle());
  });

  // Po každém načtení stylu (i po přepnutí světlý/tmavý) znovu přidat naše vrstvy.
  map.on('style.load', () => {
    addPubLayers();
    state.mapReady = true;
    renderMap(visiblePubs());
  });

  const LAYERS = ['pubs-dot', 'pubs-label', 'pubs-cluster'];
  const pick = e => map.getLayer('pubs-dot') ? map.queryRenderedFeatures(e.point, { layers: LAYERS })[0] : null;
  map.on('mousemove', e => {
    const f = pick(e);
    if (f?.layer.id === 'pubs-cluster') { setHover(null); map.getCanvas().style.cursor = 'zoom-in'; return; }
    setHover(f?.properties.id || null);
  });
  map.on('mouseout', () => setHover(null));
  map.on('click', async e => {
    const f = pick(e);
    if (f?.layer.id === 'pubs-cluster') {
      // Shluk: přiblížit tak, aby se rozpadl.
      try {
        const zoom = await map.getSource('pubs').getClusterExpansionZoom(f.properties.cluster_id);
        map.easeTo({ center: f.geometry.coordinates, zoom: zoom + 0.3, duration: 600 });
      } catch { map.easeTo({ center: f.geometry.coordinates, zoom: map.getZoom() + 2 }); }
      return;
    }
    if (pressT.fired) { pressT.fired = false; return; }
    if (f) openDetail(f.properties.id);
    else if (state.openId && !isDesktop()) setSnap('peek');
  });

  // Podržení prstu na mapě (na počítači pravé tlačítko) = „Přidat hospodu sem?“
  const pressT = { id: 0, x: 0, y: 0, fired: false };
  const offerAddHere = e => {
    if (!e.lngLat || pick(e) || document.body.classList.contains('placing')) return;
    pressT.fired = true;
    haptic(15);
    const { lng, lat } = e.lngLat;
    state.addHere?.remove();
    state.addHere = new maplibregl.Popup({ closeButton: false, className: 'peek addhere', offset: 8 })
      .setLngLat([lng, lat])
      .setHTML(`<button class="btn btn--sm" data-addhere="${lat.toFixed(6)},${lng.toFixed(6)}">＋ Přidat hospodu sem</button>`)
      .addTo(map);
    setTimeout(() => { pressT.fired = false; }, 600);
  };
  map.on('contextmenu', e => { e.preventDefault?.(); offerAddHere(e); });
  map.on('touchstart', e => {
    clearTimeout(pressT.id);
    if (e.originalEvent.touches.length !== 1) return;
    pressT.x = e.point.x; pressT.y = e.point.y;
    pressT.id = setTimeout(() => offerAddHere(e), 550);
  });
  map.on('touchmove', e => { if (Math.hypot(e.point.x - pressT.x, e.point.y - pressT.y) > 10) clearTimeout(pressT.id); });
  map.on('touchend', () => clearTimeout(pressT.id));
  map.on('movestart', () => clearTimeout(pressT.id));

  // Na dobrém připojení si v klidu stáhnout okolí, ať mapa jede i v hospodě bez signálu.
  map.on('moveend', debounce(prefetchTiles, 2500));
  const relist = debounce(() => { if (!state.pos && state.pubs) renderList(); }, 200);
  map.on('movestart', () => document.body.classList.add('map-moving'));
  // Pohnul mapou sám? Pak mu ji první fix polohy nesmí vzít.
  map.on('dragstart', () => { state.userMovedMap = true; });
  map.on('zoomstart', e => { if (e.originalEvent) state.userMovedMap = true; });
  // Tipy „poblíž“ sledují, kam se člověk dívá.
  map.on('moveend', debounce(() => { if (state.pubs) loadNearby(); }, 1500));
  map.on('moveend', () => { document.body.classList.remove('map-moving'); relist(); });
  map.on('error', e => console.warn('Mapa:', e?.error?.message || e));
}

const prefetched = new Set();
function prefetchTiles() {
  const c = navigator.connection;
  if (!navigator.onLine || c?.saveData || /2g/.test(c?.effectiveType || '') || !map?.isStyleLoaded?.()) return;
  const id = Object.entries(map.getStyle()?.sources || {}).find(([, s]) => s.type === 'vector')?.[0];
  const tpl = id && map.getSource(id)?.tiles?.[0];
  if (!tpl) return;
  const b = map.getBounds();
  const tileX = (lng, z) => Math.floor((lng + 180) / 360 * 2 ** z);
  const tileY = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
  const urls = [];
  const z0 = Math.min(14, Math.max(11, Math.round(map.getZoom())));
  for (const z of [z0, z0 - 1]) {
    const x1 = tileX(b.getWest(), z) - 1, x2 = tileX(b.getEast(), z) + 1;
    const y1 = tileY(b.getNorth(), z) - 1, y2 = tileY(b.getSouth(), z) + 1;
    for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) {
      const u = tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y);
      if (!prefetched.has(u)) urls.push(u);
    }
  }
  // Max 40 na jeden pohyb mapy, s nízkou prioritou – nesmí brzdit to, co se právě zobrazuje.
  for (const u of urls.slice(0, 40)) {
    prefetched.add(u);
    fetch(u, { mode: 'cors', credentials: 'omit', priority: 'low' }).catch(() => prefetched.delete(u));
  }
}

function addPubLayers() {
  // Méně šumu: schovat obecné body zájmu, ať vynikají naše hospody.
  for (const id of ['poi_r1', 'poi_r7', 'poi_r20']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none');
  if (map.getSource('pubs')) return;

  const dark = isDark();
  map.addSource('pubs', {
    type: 'geojson', data: featureCollection([]), promoteId: 'id',
    cluster: true, clusterMaxZoom: 12, clusterRadius: 46,
  });
  const single = ['!', ['has', 'point_count']];
  const hover = ['boolean', ['feature-state', 'hover'], false];
  const active = ['boolean', ['feature-state', 'active'], false];

  map.addLayer({
    id: 'pubs-cluster', type: 'circle', source: 'pubs', filter: ['has', 'point_count'],
    paint: {
      'circle-color': dark ? '#F2F0EA' : '#17161B',
      'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 30, 24],
      'circle-stroke-color': dark ? '#17161B' : '#ffffff',
      'circle-stroke-width': 3,
      'circle-opacity': 0.92,
    },
  });
  map.addLayer({
    id: 'pubs-cluster-count', type: 'symbol', source: 'pubs', filter: ['has', 'point_count'],
    layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true },
    paint: { 'text-color': dark ? '#17161B' : '#ffffff' },
  });
  map.addLayer({
    id: 'pubs-halo', type: 'circle', source: 'pubs', filter: single,
    paint: {
      'circle-color': ['get', 'color'], 'circle-opacity': 0.25,
      'circle-radius': ['case', active, 20, hover, 14, 0],
      'circle-radius-transition': { duration: 250 },
    },
  });
  map.addLayer({
    id: 'pubs-dot', type: 'circle', source: 'pubs', filter: single,
    paint: {
      'circle-color': ['get', 'color'],
      'circle-stroke-color': dark ? '#1C1B20' : '#ffffff',
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 1.5, 15, 2.5],
      'circle-radius': ['interpolate', ['linear'], ['zoom'],
        10, ['case', active, 7, hover, 6, 4],
        14, ['case', active, 11, hover, 9.5, 7.5],
        17, ['case', active, 13, hover, 12, 9.5]],
    },
  });
  map.addLayer({
    id: 'pubs-label', type: 'symbol', source: 'pubs', minzoom: 11.5, filter: single,
    layout: {
      'text-field': ['get', 'label'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 16, 13.5],
      'text-variable-anchor': ['top', 'bottom', 'right', 'left'],
      'text-radial-offset': 0.95,
      'text-justify': 'auto',
      'text-max-width': 9,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 0],
      'text-optional': true,
    },
    paint: {
      'text-color': dark ? '#F2F0EA' : '#17161B',
      'text-halo-color': dark ? 'rgba(20,19,23,0.92)' : 'rgba(255,255,255,0.95)',
      'text-halo-width': 1.8,
    },
  });
}

const featureCollection = features => ({ type: 'FeatureCollection', features });

function renderMap(list) {
  if (!state.mapReady) return;
  const features = list.map((p, i) => {
    const price = shownPrice(p);
    const label = state.mapMode === 'price' && price ? `${p.name}\n${price}` : p.name;
    return {
      type: 'Feature', id: p.id,
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      properties: { id: p.id, label, color: levelColor(priceLevel(p)), rank: i },
    };
  });
  map.getSource('pubs')?.setData(featureCollection(features));
  if (state.openId) map.setFeatureState({ source: 'pubs', id: state.openId }, { active: true });
}

function setHover(id) {
  if (state.hoverId === id) return;
  if (state.hoverId && state.mapReady) map.setFeatureState({ source: 'pubs', id: state.hoverId }, { hover: false });
  $$('.card.is-hover').forEach(c => c.classList.remove('is-hover'));
  state.hoverId = id;
  if (map) map.getCanvas().style.cursor = id ? 'pointer' : '';
  if (!id) { inspectLeave(); return; }
  if (state.mapReady) map.setFeatureState({ source: 'pubs', id }, { hover: true });
  $(`.card[data-id="${CSS.escape(id)}"]`)?.classList.add('is-hover');
  inspectEnter(id);
}

/* ---------- Pravý panel (počítač) ----------
   Vlevo zůstává seznam. Vpravo: po kliknutí celý detail hospody,
   po najetí na jinou hospodu její náhled; po odjetí myší se vrátí detail. */
let inspectShowT, inspectHideT;
function panelOpen() {
  $('#inspector').classList.add('open');
  document.body.classList.add('inspecting');
}
function panelClose(instant) {
  const el = $('#inspector');
  if (instant) el.classList.add('instant');
  el.classList.remove('open');
  document.body.classList.remove('inspecting');
  if (instant) setTimeout(() => el.classList.remove('instant'), 50);
}
function inspectEnter(id) {
  if (!canHover() || !isDesktop() || document.body.classList.contains('placing')) return;
  clearTimeout(inspectHideT);
  clearTimeout(inspectShowT);
  if (state.inspectId === id) return;
  if (id === state.openId) {
    // Najetí zpět na otevřenou hospodu: hned ukázat její detail.
    if (state.inspectId) endPreview();
    return;
  }
  inspectShowT = setTimeout(() => openInspector(id), state.inspectId || state.openId ? 90 : 180);
}
function inspectLeave() {
  clearTimeout(inspectShowT);
  clearTimeout(inspectHideT);
  if (state.inspectId) inspectHideT = setTimeout(endPreview, 650);
}
function endPreview() {
  clearTimeout(inspectShowT);
  clearTimeout(inspectHideT);
  state.inspectId = null;
  watchRatings(null, 'inspect');
  watchPhotos(null, 'inspect');
  if (state.openId && isDesktop()) renderDetail();
  else panelClose();
}
function openInspector(id) {
  const p = pubById(id);
  if (!p) return;
  state.inspectId = id;
  watchRatings(id, 'inspect', () => { if (state.inspectId === id) renderInspector(); });
  watchPhotos(id, 'inspect', () => { if (state.inspectId === id) renderInspector(); });
  renderInspector();
  $('#inspectorBody').scrollTop = 0;
  panelOpen();
}
function closeInspector() { endPreview(); }
function renderInspector(swap) {
  const p = pubById(state.inspectId);
  if (!p) { endPreview(); return; }
  const d = distance(refPoint(), p);
  const r = state.ratings?.[p.id];
  const body = $('#inspectorBody');
  const same = body.dataset.id === p.id;
  body.dataset.id = p.id;
  body.innerHTML = `<div class="insp${same ? '' : ' swap'}">
    <div class="d-kicker">${[esc(p.type), priceHtml(p), fmtDist(d)].filter(Boolean).join('<span class="sep">·</span>')}</div>
    <h2 class="insp__title">${esc(p.name)}</h2>
    ${heroHtml(p, true)}
    ${!entrancePhoto(p.id) && (state.photos?.[p.id] || []).length ? `<div class="insp__photos">${state.photos[p.id].slice(0, 3).filter(x => safePhoto(x.thumb)).map(x => `<button data-photo-open="${esc(x.id)}" aria-label="Zvětšit fotku"><img src="${esc(x.thumb)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    ${verdictHtml(p)}
    ${(p.taps || []).length ? `<div class="taps taps--sm">${p.taps.map(tapHtml).join('')}</div>` : '<p class="fine">Ceny zatím nikdo nezapsal.</p>'}
    <div class="section__head" style="margin-top:18px"><span class="label">Ohodnoť to</span><span class="muted">${r?.length ? r.length + '× hodnoceno' : 'buď první'}</span></div>
    ${ratingsHtml(p, r)}
    <div class="insp__actions">
      <button class="btn" data-act="open">Otevřít detail</button>
      <button class="btn btn--ghost" data-act="edit">Upravit ceny</button>
    </div>
  </div>`;
}

function peekHtml(p) {
  const d = distance(refPoint(), p);
  const taps = (p.taps || []).slice(0, 3);
  return `<div class="peek__name">${esc(p.name)}</div>
    <div class="peek__meta">${esc(p.type)}${priceHtml(p) ? ' · ' + priceHtml(p) : ''} · ${fmtDist(d)}</div>
    ${taps.length ? `<div class="peek__taps">${taps.map(t => `${esc(t.beer)} <span>${Math.round(t.price)} Kč</span>`).join('<br>')}</div>` : ''}
    <div class="peek__hint">Klikni pro detail</div>`;
}

function mapPadding() {
  if (isDesktop()) return { left: 410 + 56, top: 80, right: state.openId || state.inspectId ? 420 : 90, bottom: 110 };
  const vis = parseFloat(document.body.style.getPropertyValue('--sheet-vis')) || innerHeight * 0.5;
  return { top: 140, bottom: Math.min(vis, innerHeight * 0.6) + 10, left: 20, right: 20 };
}

// Při prvním načtení bez polohy ukázat hospody v okolí Ústí (ne celou republiku).
// Klik na „Z“: zpátky na výchozí mapu – zavřít vše otevřené, zrušit hledání a filtry, mapu na okolí.
function goHome() {
  closeProfileMenu();
  for (const m of $$('.modal.open')) closeModal(m.id);
  if (state.openId) closeDetail();
  if (typeof endPreview === 'function') endPreview();
  const q = $('#q');
  if (q) { q.value = ''; q.blur(); }
  $('#qClear') && ($('#qClear').hidden = true);
  Object.assign(state.filters, { q: '', level: null, type: null, friends: false, quiz: false, noprice: false, sort: 'near', beers: new Set() });
  state.filters.tags.clear();
  filtersChanged();
  if (!isDesktop()) setSnap('half');
  $$('.view--list').forEach(v => v.scrollTo({ top: 0, behavior: 'smooth' }));
  $('#chips')?.scrollTo({ left: 0, behavior: 'smooth' });
  if (!map || !state.mapReady) return;
  if (state.pos) {
    map.easeTo({ center: [state.pos.lng, state.pos.lat], zoom: 15, padding: mapPadding(), duration: 800 });
  } else if (state.pubs?.length) {
    const home = { lat: START.center[1], lng: START.center[0] };
    const near = state.pubs.filter(p => distance(home, p) < 15000);
    const list = near.length ? near : state.pubs;
    const b = new maplibregl.LngLatBounds();
    list.forEach(p => b.extend([p.lng, p.lat]));
    map.fitBounds(b, { padding: mapPadding(), maxZoom: 15.5, duration: 900 });
  }
  haptic(8);
}
function fitToPubs() {
  if (state.hadCamera || state.pos || state.openId || state.pendingDeepLink || !state.pubs?.length) return;
  const run = () => {
    const home = { lat: START.center[1], lng: START.center[0] };
    const near = state.pubs.filter(p => distance(home, p) < 15000);
    if (!near.length) return;
    const b = new maplibregl.LngLatBounds();
    near.forEach(p => b.extend([p.lng, p.lat]));
    map.fitBounds(b, { padding: mapPadding(), maxZoom: 15.5, duration: 900 });
  };
  state.mapReady ? run() : map.once('load', run);
}

/* ---------- Poloha ---------- */
function locate(userAsked) {
  if (!navigator.geolocation) { if (userAsked) toast('Tenhle prohlížeč neumí zjistit polohu.'); return; }
  const opts = { enableHighAccuracy: true, maximumAge: 30000, timeout: 15000 };
  let recenter = userAsked;
  const onFix = p => {
    state.pos = { lat: p.coords.latitude, lng: p.coords.longitude };
    $('#locBtn').classList.add('is-live');
    loadNearby();
    if (!meMarker) {
      const el = document.createElement('div');
      el.className = 'me-dot';
      meMarker = new maplibregl.Marker({ element: el }).setLngLat([state.pos.lng, state.pos.lat]).addTo(map);
    } else {
      meMarker.setLngLat([state.pos.lng, state.pos.lat]);
    }
    // Po povolení polohy začíná mapa tam, kde člověk zrovna je (Praha, Ústí, Berlín…) –
    // jen když mezitím sám nezačal mapou hýbat nebo neotevřel konkrétní hospodu.
    if ((state.firstFix && !state.pendingDeepLink && !state.openId && !isDemo && !state.userMovedMap) || recenter) {
      const c = map.getCenter();
      const far = distance({ lat: c.lat, lng: c.lng }, state.pos);
      if (recenter || far > 400 || map.getZoom() < 13.5) {
        if (far > 30000 && !recenter) map.jumpTo({ center: [state.pos.lng, state.pos.lat], zoom: 15 });
        else map.easeTo({ center: [state.pos.lng, state.pos.lat], zoom: Math.max(map.getZoom(), 15), padding: mapPadding(), duration: recenter ? 700 : 1100, easing: t => 1 - Math.pow(1 - t, 3) });
      }
    }
    state.firstFix = false;
    recenter = false;
    if (state.pubs) renderList();
  };
  const onErr = () => { if (userAsked) toast('Polohu se nepodařilo zjistit. Povol ji v prohlížeči.'); };
  navigator.geolocation.getCurrentPosition(onFix, onErr, opts);
  if (!locate.watching) {
    locate.watching = true;
    navigator.geolocation.watchPosition(onFix, () => {}, opts);
  }
}

/* =========================================================
   Seznam
   ========================================================= */
// Přesnější čas pro aktivitu: „před 5 min“, „před 3 h“, jinak jako ago().
function agoShort(ts) {
  if (!ts) return '';
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 2) return 'právě teď';
  if (m < 60) return `před ${m} min`;
  if (m < 24 * 60) return `před ${Math.floor(m / 60)} h`;
  return ago(ts);
}
const pubById = id => state.pubs?.find(p => p.id === id);

function visiblePubs() {
  if (!state.pubs) return [];
  const ref = refPoint();
  const { level, type, tags, q } = state.filters;
  const query = norm(q.trim());
  return state.pubs
    .map(p => ({ ...p, _d: distance(ref, p) }))
    .filter(p => !level || priceLevel(p) === level)
    .filter(p => !type || p.type === type)
    .filter(p => !state.filters.friends || p.addedBy === state.user?.uid || friendIds().has(p.addedBy))
    .filter(p => !state.filters.quiz || quizOf(p))
    .filter(p => !state.filters.noprice || !(p.taps || []).length || p.taps.every(t => t.web))
    .filter(p => !state.filters.beers.size || (p.taps || []).some(t => state.filters.beers.has(brandOf(t.beer))))
    .filter(p => [...tags].every(t => (p.tags || []).includes(t)))
    .filter(p => !query
      || fuzzyMatch(query, p.name)
      || (p.taps || []).some(t => fuzzyMatch(query, t.beer)))
    .sort(SORTS[state.filters.sort]?.fn || SORTS.near.fn);
}
const SORTS = {
  near: { label: 'Nejblíž', fn: (a, b) => a._d - b._d },
  cheap: { label: 'Nejlevnější', fn: (a, b) => (cheapest(a) ?? 1e9) - (cheapest(b) ?? 1e9) || a._d - b._d },
  new: { label: '🆕 Nejnovější přidané', fn: (a, b) => (b.createdAt || 0) - (a.createdAt || 0) },
  verified: { label: 'Čerstvě ověřené', fn: (a, b) => (b.verifiedAt || 0) - (a.verifiedAt || 0) || a._d - b._d },
  name: { label: 'Abecedně', fn: (a, b) => a.name.localeCompare(b.name, 'cs') },
};
function activeFilters() {
  const f = state.filters;
  return (f.level ? 1 : 0) + (f.type ? 1 : 0) + f.tags.size + (f.friends ? 1 : 0) + (f.quiz ? 1 : 0) + (f.beers.size ? 1 : 0) + (f.noprice ? 1 : 0);
}
/* ---------- Piva: značky a oblíbená piva v profilu ---------- */
// „Pilsner Urquell 12° nefiltr“ → „Pilsner Urquell“: filtruje se podle pivovaru/značky, ne podle stupňovitosti.
function brandOf(beer) {
  return String(beer || '').replace(/\s*\d+([.,]\d+)?\s*°.*$/, '').replace(/\s+(světl[ýé]|tmav[ýé]|ležák|výčepní|nefiltr\w*|kvasnicov\w*|polotmav\w*)\b.*$/i, '').trim();
}
function knownBrands() {
  const n = new Map();
  for (const p of state.pubs || []) for (const b of new Set((p.taps || []).map(t => brandOf(t.beer)).filter(Boolean))) n.set(b, (n.get(b) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'cs'));
}
const myBeers = () => (isGuest() ? [] : (myProfile()?.beers || [])).filter(b => typeof b === 'string');
const sameSet = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
function openMyBeers() {
  if (needAccount('profile')) return;
  const sel = new Set(myBeers());
  setPage('mybeers', () => openMyBeers());
  const draw = () => {
    $('#pageBody').innerHTML = `<div class="mybeers">
      <h2 class="h-title">⭐ Moje piva</h2>
      <p class="muted">Vyber, co piješ. Jedním klepnutím na „⭐ Moje piva“ v liště pak uvidíš jen hospody, kde to čepují. Vidí to i tvoje skvadra v profilu.</p>
      <div class="fp__chips" id="mbChips">${beerChipsHtml(sel, 'data-mybeer')}</div>
      <form class="mybeers__add" id="mbAdd"><input class="input" name="b" maxlength="40" placeholder="Jiné pivo (třeba bezlepkové)" autocomplete="off"><button class="btn btn--ghost">Přidat</button></form>
      <p class="fine">${sel.size}/12 vybráno</p>
      <button class="btn btn--big wide" id="mbSave">Uložit</button>
    </div>`;
  };
  draw();
  openModal('page');
  $('#pageBody').onclick = e => {
    const c = e.target.closest('[data-mybeer]');
    if (c) {
      const b = c.dataset.mybeer;
      if (sel.has(b)) sel.delete(b); else if (sel.size < 12) sel.add(b); else toast('Max 12 piv.');
      draw(); return;
    }
    if (e.target.closest('#mbSave')) {
      const beers = [...sel];
      store.saveProfile(state.user.uid, { beers });
      state.profiles[state.user.uid] = { ...myProfile(), beers };
      if (state.profile) state.profile = { ...state.profile, beers };
      // Když byl filtr „Moje piva“ zapnutý, rovnou ho srovnat s novým výběrem.
      if (state.filters.beers.size) state.filters.beers = new Set(beers);
      closeModal('page');
      filtersChanged();
      toast(beers.length ? 'Uloženo. „⭐ Moje piva“ najdeš v liště filtrů.' : 'Oblíbená piva smazána.');
    }
  };
  $('#pageBody').onsubmit = e => {
    if (e.target.id !== 'mbAdd') return;
    e.preventDefault();
    const v = brandOf(e.target.b.value.trim()) || e.target.b.value.trim();
    if (v && sel.size < 12) sel.add(v.slice(0, 40));
    draw();
  };
}
function beerChipsHtml(selected, attr) {
  const mine = new Set(myBeers());
  const brands = knownBrands();
  for (const b of selected) if (!brands.some(([x]) => x === b)) brands.push([b, 0]);
  return brands.map(([b, n]) => `<button type="button" class="chip chip--flat" ${attr}="${esc(b)}" aria-pressed="${selected.has(b)}">${mine.has(b) && attr !== 'data-mybeer' ? '⭐ ' : ''}${esc(b)}${n ? ` <small class="muted">${n}</small>` : ''}</button>`).join('');
}
function renderFilterPanel() {
  const f = state.filters;
  const chip = (attr, val, on, label) => `<button class="chip chip--flat" ${attr}="${esc(val)}" aria-pressed="${on}">${label}</button>`;
  $('#fpBody').innerHTML = `
    <section><span class="label">Řazení</span><div class="fp__chips">${Object.entries(SORTS).map(([k, s]) => chip('data-fsort', k, f.sort === k, esc(s.label))).join('')}</div></section>
    <section><span class="label">Cena půllitru</span><div class="fp__chips">${LEVELS.map(l => chip('data-flevel', l.n, f.level === l.n, `<span class="pdot" style="--p:${l.color}"></span>${esc(l.label)}`)).join('')}</div></section>
    <section><span class="label">Typ podniku</span><div class="fp__chips">${TYPES.map(t => chip('data-ftype', t, f.type === t, esc(t))).join('')}</div></section>
    <section><span class="label">Pivo na čepu <small class="muted" style="text-transform:none;letter-spacing:0;font-weight:500">· hospody, kde čepují aspoň jedno vybrané</small></span>
      ${myBeers().length ? `<div class="fp__chips" style="margin-bottom:8px">${chip('data-fmine', '1', sameSet(f.beers, new Set(myBeers())), '⭐ Moje piva')}</div>` : ''}
      <div class="fp__chips">${beerChipsHtml(f.beers, 'data-fbeer')}</div>
      ${isGuest() ? '' : `<button type="button" class="linkbtn" data-fmybeers style="margin-top:8px">${myBeers().length ? 'Upravit moje piva' : '⭐ Nastavit moje oblíbená piva'}</button>`}</section>
    <section><span class="label">Vlastnosti</span><div class="fp__chips">${TAGS.map(t => chip('data-ftag', t, f.tags.has(t), esc(t))).join('')}</div></section>
    <section><label class="fp__switch"><span><b>💰 Chybí ověřená cena</b><small class="muted">Hospody, kde cenu ještě nikdo ze skvadry nezadal – mise pro chábry</small></span><input type="checkbox" id="fpNoprice"${f.noprice ? ' checked' : ''}><i></i></label></section>
    <section><label class="fp__switch"><span><b>🧠 Hospodský kvíz</b><small class="muted">Jen hospody, kde se hraje kvíz</small></span><input type="checkbox" id="fpQuiz"${f.quiz ? ' checked' : ''}><i></i></label></section>
    ${isGuest() ? '' : `<section><label class="fp__switch"><span><b>👥 Jen od maníků</b><small class="muted">Hospody, které přidali tví maníci (a ty)</small></span><input type="checkbox" id="fpFriends"${f.friends ? ' checked' : ''}><i></i></label></section>`}`;
  const n = visiblePubs().length;
  $('#fpShow').textContent = `Zobrazit ${n} ${plural(n, 'hospodu', 'hospody', 'hospod')}`;
  $('#fpReset').disabled = !activeFilters() && f.sort === 'near';
}
function filtersChanged() {
  renderChips();
  renderList.done = false;
  if (state.openId) closeDetail();
  render();
  const n = activeFilters();
  $('#filterCount').hidden = !n;
  $('#filterCount').textContent = n;
  $('#filterBtn').classList.toggle('on', n > 0 || state.filters.sort !== 'near');
  if ($('#filters').classList.contains('open')) renderFilterPanel();
}

function render() {
  const list = visiblePubs();
  renderMap(list);
  renderList(list);
  renderAvatar();
  renderBeerSuggestions();
}

function renderList(list) {
  const el = $('#list');
  if (!state.pubs) {
    el.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    $('#count').textContent = '';
    return;
  }
  list ||= visiblePubs();
  const n = list.length;
  const filtered = state.filters.q || state.filters.level || state.filters.type || state.filters.tags.size || state.filters.friends;
  $('#listTitle').textContent = filtered ? 'Výsledky' : state.filters.sort !== 'near' ? SORTS[state.filters.sort].label : state.pos ? 'Nejblíž k tobě' : 'Hospody na mapě';
  $('#count').textContent = state.pubs.length ? `${n} ${plural(n, 'hospoda', 'hospody', 'hospod')}` : '';

  if (!state.pubs.length) {
    el.innerHTML = '<div class="empty"><strong>Mapa je zatím prázdná</strong>Přidej první hospodu, kterou znáš.</div>';
    return;
  }
  // Při filtru Kvízy: odkaz na celý rozpis – kvízové hospody, které nemáte, si parta přidá sama
  // a robot k nim kvíz doplní automaticky.
  const quizMore = state.filters.quiz ? `<a class="quizmore" href="https://www.hospodskykviz.cz/hospody" target="_blank" rel="noopener">
      <span>🧠</span><span><b>Další kvízové hospody na hospodskykviz.cz ↗</b><small>Chodíte jinam? Přidej hospodu na mapu a kvíz se k ní do druhého dne doplní sám.</small></span></a>`
    // Bez filtru jen nenápadný řádek na konci seznamu.
    : `<p class="quizhint">🧠 Rádi kvízujete? <a href="https://www.hospodskykviz.cz/hospody" target="_blank" rel="noopener">Kde se hraje Hospodský kvíz ↗</a></p>`;
  if (!n) {
    el.innerHTML = '<div class="empty"><strong>Nic takového</strong>Zkus jiné hledání nebo vypni filtry.</div>' + quizMore;
    return;
  }
  // Animovat jen při první várce, ne při každém pohnutí mapou.
  const animate = !renderList.done;
  renderList.done = true;
  el.innerHTML = list.slice(0, 80).map((p, i) => cardHtml(p, animate ? i : -1)).join('') + quizMore;
}

function cardHtml(p, i) {
  const taps = (p.taps || []).slice(0, 3).map(t => esc(t.beer)).join(' · ');
  const style = i >= 0 ? ` style="animation-delay:${Math.min(i, 10) * 35}ms"` : ' style="animation:none"';
  return `<button class="card${p.id === state.openId ? ' is-active' : ''}" data-id="${esc(p.id)}"${style}>
    <span class="card__name">${esc(p.name)}</span>
    <span class="card__dist">${fmtDist(p._d)}</span>
    <span class="card__meta">${esc(p.type)}${priceHtml(p) ? '<span class="sep">·</span>' + priceHtml(p) : ''}</span>
    ${taps ? `<span class="card__taps">${taps}</span>` : ''}
    ${cardBadges(p)}
  </button>`;
}
const NEW_DAYS = 7; // jak dlouho je hospoda „nová“
const isFresh = p => p.createdAt && Date.now() - p.createdAt < NEW_DAYS * 86400000;
// Po hromadném importu by byla „nová“ úplně každá hospoda – pak štítek nedává smysl a schová se.
const bulkImported = () => { const all = state.pubs || []; return all.length > 5 && all.filter(isFresh).length / all.length > 0.4; };
function cardBadges(p) {
  const out = [];
  if (isFresh(p) && !bulkImported()) out.push(`<span class="cbadge cbadge--new">🆕 Nová · ${esc(ago(p.createdAt))}</span>`);
  const ev = eventsAt(p.id)[0];
  if (ev) out.push(`<span class="cbadge cbadge--ev">📅 ${esc(fmtWhen(ev.at))} · ${ev.going.length} ${plural(ev.going.length, 'jde', 'jdou', 'jde')}</span>`);
  const q = quizOf(p);
  if (q) out.push(`<span class="cbadge${quizToday(p) ? ' cbadge--today' : ''}">🧠 Kvíz ${quizToday(p) ? 'dnes ' + esc(q.time || '') : esc(quizLabel(q))}</span>`);
  return out.length ? `<span class="card__badges">${out.join('')}</span>` : '';
}

/* ---------- Hospodský kvíz ---------- */
const DAYS = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
const DAYS_FULL = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
const DAYS_IN = ['v neděli', 'v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu'];
/* ---------- Data, která se aktualizují sama ----------
   quiz.json a web-prices.json každý den přepisuje GitHub Actions (scripts/). Appka je načte
   při startu a vždy, když se vrátí na popředí, a přimíchá je k hospodám – nic se kvůli tomu
   nezapisuje do databáze. Co zadala parta, má vždy přednost. */
const AUTO = { quiz: null, prices: null, at: 0 };
async function loadAutoData(force) {
  if (!force && Date.now() - AUTO.at < 10 * 60000) return;
  AUTO.at = Date.now();
  const get = f => fetch(f, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const [quiz, prices] = await Promise.all([get('quiz.json'), get('web-prices.json')]);
  if (quiz) AUTO.quiz = quiz;
  if (prices) AUTO.prices = prices;
  if (state.rawPubs) {
    state.pubs = withAutoData(state.rawPubs);
    render();
    if (state.openId) renderDetail();
  }
}
function autoQuizFor(p) {
  const venues = AUTO.quiz?.venues || [];
  const kw = keyWords(p.name);
  const mine = venues.filter(v => v.pubId === p.id
    || (!v.pubId && distance(p, v) <= 150 && kw.length && kw.every(w => norm(v.name + ' ' + v.slug).includes(w))));
  if (!mine.length) return undefined;
  const days = [...new Set(mine.map(v => v.day))];
  const pick = mine.find(v => v.day === new Date().getDay()) || mine[0];
  return { days, time: pick.time || '', slug: pick.slug, auto: true, updated: AUTO.quiz.updated };
}
function withAutoData(list) {
  const prices = AUTO.prices?.pubs || [];
  return list.map(p => {
    let out = p;
    // Kvíz: zadaný partou (i „není“ = null) > automatický z hospodskykviz.cz.
    if (!('quiz' in p)) { const q = autoQuizFor(p); if (q) out = { ...out, quiz: q, quizAuto: true }; }
    // Ceny z webů: jen doplní piva, která parta nezadala; u starších z webu převezme aktuální stav kontroly.
    const w = prices.find(x => new RegExp(x.match, 'i').test(norm(p.name)) || new RegExp(x.match, 'i').test(p.name));
    if (w) {
      const key = t => brandOf(t.beer).toLowerCase() + '|' + t.size;
      const taps = [...(out.taps || [])].map(t => {
        const fromWeb = t.web && (w.taps || []).find(x => key(x) === key(t));
        return fromWeb ? { ...t, price: fromWeb.price, src: w.src, stale: !!w.stale && (w.missing || []).includes(fromWeb.beer) } : t;
      });
      const have = new Set(taps.map(key));
      for (const t of w.taps || []) if (!have.has(key(t))) taps.push({ beer: t.beer, size: t.size, price: t.price, at: Date.parse(w.checked) || 0, web: true, src: w.src, stale: !!w.stale && (w.missing || []).includes(t.beer) });
      out = { ...out, taps };
    }
    return out;
  });
}

function quizOf(p) {
  // Kvíz zadaný partou má přednost; jinak automatický rozpis z hospodskykviz.cz (quiz.json).
  // (quiz: null = někdo kvíz v editoru vědomě odškrtl → nic.)
  const q = p?.quiz;
  if (!q || !Array.isArray(q.days) || !q.days.length) return null;
  return { days: q.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6), time: /^\d{1,2}:\d{2}$/.test(q.time || '') ? q.time : '', slug: /^[a-z0-9-]{1,90}$/.test(q.slug || '') ? q.slug : '' };
}
const quizToday = p => !!quizOf(p)?.days.includes(new Date().getDay());
const quizLabel = q => `${[...q.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => DAYS[d]).join(' + ')}${q.time ? ' ' + q.time : ''}`;
const quizUrl = q => (q.slug ? `https://www.hospodskykviz.cz/hospody/${q.slug}` : 'https://www.hospodskykviz.cz/hospody');
function quizHtml(p) {
  const q = quizOf(p);
  if (!q) return '';
  const today = quizToday(p);
  return `<div class="quizbar${today ? ' quizbar--today' : ''}">
    <span class="quizbar__icon">🧠</span>
    <span class="quizbar__txt"><b>Hospodský kvíz${today ? ' dnes!' : ''}</b><small>Každý týden: ${esc([...q.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => DAYS_FULL[d]).join(' a '))}${q.time ? ' od ' + esc(q.time) : ''}${p.quizAuto ? ' · rozpis se aktualizuje sám' : ''}</small></span>
    <a class="btn btn--ghost btn--sm" href="${esc(quizUrl(q))}" target="_blank" rel="noopener">Rezervace ↗</a>
    <button class="btn btn--sm" data-act="quizteam">Sehnat tým</button>
  </div>`;
}

/* ---------- Akce: svolej skvadru ---------- */
const EVENT_TYPES = { beer: { icon: '🍺', label: 'Jdeme na pivo' }, quiz: { icon: '🧠', label: 'Kvíz' }, other: { icon: '🎉', label: 'Jiné' } };
const EVENT_KEEP = 4 * 3600000; // akce je vidět ještě 4 h po začátku
function upcomingEvents() {
  const now = Date.now();
  return (state.events || []).filter(e => e.at > now - EVENT_KEEP && pubById(e.pubId)).sort((a, b) => a.at - b.at);
}
const eventsAt = pubId => upcomingEvents().filter(e => e.pubId === pubId && e.at - Date.now() < 36 * 3600000);
function pendingInvites() {
  const me = state.user?.uid;
  return upcomingEvents().filter(e => e.by !== me && e.invited?.includes(me) && !e.going.includes(me));
}
function fmtWhen(at) {
  const d = new Date(at), now = new Date();
  const t = d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
  if (at <= Date.now()) return 'teď';
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 86400000);
  if (diff === 0) return `dnes ${t}`;
  if (diff === 1) return `zítra ${t}`;
  if (diff < 7) return `${DAYS[d.getDay()]} ${t}`;
  return `${d.getDate()}. ${d.getMonth() + 1}. ${t}`;
}
function eventCardHtml(e, { compact } = {}) {
  const me = state.user?.uid;
  const p = pubById(e.pubId);
  const T = EVENT_TYPES[e.type] || EVENT_TYPES.other;
  const going = e.going.includes(me);
  const full = e.spots > 0 && e.going.length >= e.spots;
  const missing = e.spots > 0 ? Math.max(0, e.spots - e.going.length) : 0;
  const invitedMe = e.invited?.includes(me) && !going && e.by !== me;
  return `<article class="ev${invitedMe ? ' ev--invite' : ''}${e.at <= Date.now() ? ' ev--live' : ''}" data-ev="${esc(e.id)}">
    <div class="ev__top">
      <span class="ev__icon">${T.icon}</span>
      <div class="ev__main">
        <b class="ev__title">${esc(e.title || T.label)}</b>
        <span class="ev__meta">${esc(fmtWhen(e.at))}${compact ? '' : ` · <button class="linkbtn" data-open-pub="${esc(e.pubId)}">${esc(p?.name || '')}</button>`}</span>
      </div>
      ${e.spots > 0 ? `<span class="ev__spots${full ? ' full' : ''}">${full ? 'plno' : `hledáme ${missing}`}</span>` : ''}
    </div>
    ${e.note ? `<p class="ev__note">„${esc(e.note)}“</p>` : ''}
    <div class="ev__bottom">
      <span class="ev__people">${e.going.slice(0, 6).map(u => `<span data-profile="${esc(u)}">${avatarHtml(u, 'avatar--xs')}</span>`).join('')}<small class="muted">${e.going.length}${e.spots ? '/' + e.spots : ''} ${plural(e.going.length, 'jde', 'jdou', 'jde')}${invitedMe ? ` · ${esc(nameOf(e.by))} tě zve` : ''}</small></span>
      ${e.by === me
        ? `<button class="btn btn--ghost btn--sm" data-evact="cancel">Zrušit</button>`
        : going
          ? `<button class="btn btn--ghost btn--sm" data-evact="leave">Jdu ✓</button>`
          : `<button class="btn btn--sm" data-evact="join"${full ? ' disabled' : ''}>${full ? 'Plno' : 'Přidám se'}</button>`}
    </div>
    ${going && e.at > Date.now() ? `<div class="ev__cal">
      <button class="ev__calbtn" data-evact="cal">📆 Do kalendáře <small>s upozorněním</small></button>
      <button class="linkbtn" data-evact="cal-alt">${isAndroid() ? 'soubor .ics' : 'Google Kalendář'}</button>
    </div>` : ''}
    ${compact || isGuest() ? '' : commentsHtml(e)}
  </article>`;
}

/* ---------- Komentáře u akcí ----------
   „Jdu, letsgo“, „dorazím později“. Hlídá se nenávist (rasismus, nacismus, výhrůžky);
   běžné „vole“ projde. Seznam zakázaných výrazů spravuje admin a vynucují ho i pravidla databáze. */
const COMMENT_QUICK = ['Jdu! 🍻', 'Dorazím později', 'Dneska nemůžu', 'Kdo jede se mnou?'];
// Výchozí seznam (admin ho může v Nástrojích upravit). Zápis: „slovo“ = celé slovo,
// „slovo*“ = cokoli, co tak začíná, víc slov = celá fráze. Hledá se s diakritikou i bez.
const DEFAULT_BLOCK = ['negr', 'negri', 'negry', 'negru', 'negrum', 'negre', 'negrem', 'nigger*', 'nigga*',
  'cigan*', 'cikan*', 'cigos*', 'cikos*', 'zidak*', 'buzerant*', 'teplous*', 'faggot*', 'kike',
  'heil', 'hajl', 'sieg heil', 'zig hajl', '1488', '14/88', 'white power', 'hitler*', 'do plynu', 'plyn s nimi',
  'chcipni', 'zabiju te', 'zabiju vas', 'podriznu te', 'kill yourself'];
const blockWords = () => (state.moderation?.words?.length ? state.moderation.words : DEFAULT_BLOCK);
function badComment(text) {
  const t = ' ' + norm(text).replace(/[0@]/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/\$/g, 's').replace(/[^a-z0-9/]+/g, ' ') + ' ';
  return blockWords().find(w => {
    const pre = /\*$/.test(w), n = norm(String(w).replace(/\*$/, '')).replace(/[^a-z0-9/]+/g, ' ').trim();
    if (!n) return false;
    return pre ? t.includes(' ' + n) : t.includes(' ' + n + ' ');
  });
}
// Regulární výraz pro pravidla databáze (RE2): celý text malými písmeny, s diakritikou i bez.
function moderationRegex(words) {
  const esc2 = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
  const parts = new Set();
  for (const w of words) {
    const pre = /\*$/.test(w), base = String(w).replace(/\*$/, '').toLowerCase().trim();
    for (const v of new Set([base, norm(base)])) if (v) parts.add(pre ? `\\b${esc2(v)}` : `\\b${esc2(v)}\\b`);
  }
  return parts.size ? `(?s).*(${[...parts].join('|')}).*` : '(?s)$^';
}
function commentsHtml(e) {
  const open = state.openComments?.has(e.id);
  const list = state.comments?.[e.id] || [];
  const me = state.user?.uid;
  if (!open) return `<button class="ev__ctoggle" data-evact="comments">💬 Komentáře${list.length ? ` · ${list.length}` : ''}</button>`;
  return `<div class="ev__comments">
    <button class="ev__ctoggle is-open" data-evact="comments">💬 Komentáře${list.length ? ` · ${list.length}` : ''} <span>▴</span></button>
    <div class="cmts">${list.length ? list.map(c => `<div class="cmt${c.by === me ? ' is-me' : ''}">
        <button data-profile="${esc(c.by)}">${avatarHtml(c.by, 'avatar--xs')}</button>
        <div><b>${esc(nameOf(c.by))}</b> <small class="muted">${agoShort(c.at)}</small><p>${esc(c.text)}</p></div>
        ${c.by === me || isAdmin() || e.by === me ? `<button class="cmt__x" data-cdel="${esc(c.id)}" aria-label="Smazat komentář">✕</button>` : ''}
      </div>`).join('') : '<p class="fine">Zatím nic. Dej vědět, jestli jdeš.</p>'}</div>
    <div class="cmt-quick">${COMMENT_QUICK.map(q => `<button class="chip chip--flat chip--xs" data-cquick="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <form class="cmt-form" data-cform="${esc(e.id)}"><input class="input" name="t" maxlength="300" placeholder="Napiš něco skvadře…" autocomplete="off"><button class="btn btn--sm">Poslat</button></form>
  </div>`;
}
function toggleComments(id) {
  state.openComments ||= new Set();
  state.commentSubs ||= {};
  if (state.openComments.has(id)) {
    state.openComments.delete(id);
    state.commentSubs[id]?.(); delete state.commentSubs[id];
  } else {
    state.openComments.add(id);
    state.commentSubs[id] = store.onComments(id, list => {
      (state.comments ||= {})[id] = list;
      rerenderEvent(id);
    });
  }
  rerenderEvent(id);
}
function rerenderEvent(id) {
  const e = (state.events || []).find(x => x.id === id);
  if (!e) return;
  for (const el of $$(`.ev[data-ev="${CSS.escape(id)}"]`)) {
    const focus = el.contains(document.activeElement) && document.activeElement.name === 't';
    const draft = el.querySelector('[name="t"]')?.value || '';
    const tmp = document.createElement('div');
    tmp.innerHTML = eventCardHtml(e, { compact: el.closest('.insp') ? true : false });
    const fresh = tmp.firstElementChild;
    el.replaceWith(fresh);
    const inp = fresh.querySelector('[name="t"]');
    if (inp) { inp.value = draft; if (focus) inp.focus(); }
    const box = fresh.querySelector('.cmts');
    if (box) box.scrollTop = box.scrollHeight;
  }
}
async function sendComment(eventId, text) {
  text = String(text || '').trim().slice(0, 300);
  if (!text) return false;
  const bad = badComment(text);
  if (bad) { toast('Tohle tu nepíšeme. Rasismus, nacismus a výhrůžky v aplikaci Zaplout nemají místo. 🚫'); haptic([20, 40, 20]); return false; }
  try {
    await store.addComment(eventId, { by: state.user.uid, text, at: Date.now() });
    return true;
  } catch { toast('Komentář se nepodařilo poslat.'); return false; }
}
document.addEventListener('submit', async ev => {
  const f = ev.target.closest('[data-cform]');
  if (!f) return;
  ev.preventDefault();
  if (await sendComment(f.dataset.cform, f.t.value)) f.t.value = '';
});
document.addEventListener('click', async ev => {
  const q = ev.target.closest('[data-cquick]');
  if (q) {
    const id = q.closest('[data-ev]')?.dataset.ev;
    if (!id) return;
    // „Jdu!“ rovnou i přihlásí na akci.
    const e = (state.events || []).find(x => x.id === id);
    if (/^Jdu/.test(q.dataset.cquick) && e && !e.going.includes(state.user.uid)) store.joinEvent(id, state.user.uid, true);
    sendComment(id, q.dataset.cquick);
    return;
  }
  const d = ev.target.closest('[data-cdel]');
  if (d) { const id = d.closest('[data-ev]')?.dataset.ev; if (id) store.deleteComment(id, d.dataset.cdel); }
});
function eventsTabHtml() {
  const list = upcomingEvents();
  const inv = pendingInvites();
  return `<button class="btn wide ev-new" data-evnew>📅 Svolat skvadru</button>
    ${inv.length ? `<p class="label" style="margin:16px 2px 8px">Zve tě</p>${inv.map(e => eventCardHtml(e)).join('')}` : ''}
    <p class="label" style="margin:16px 2px 8px">Co se chystá</p>
    ${list.filter(e => !inv.includes(e)).map(e => eventCardHtml(e)).join('') || '<p class="fine">Zatím nic. Buď první a svolej skvadru – na pivo, na kvíz, kamkoli.</p>'}`;
}
/* ---------- Akce → kalendář v telefonu ---------- */
const APP_URL = 'https://jakub-hlousek.github.io/pivni-mapa/';
const isAndroid = () => /android/i.test(navigator.userAgent);
const isApple = () => /iphone|ipad|ipod|macintosh/i.test(navigator.userAgent);
const EVENT_LEN = { beer: 3, quiz: 3, other: 2 }; // hodin
function eventForCal(e) {
  const p = pubById(e.pubId);
  const T = EVENT_TYPES[e.type] || EVENT_TYPES.other;
  const end = e.at + (EVENT_LEN[e.type] || 2) * 3600000;
  const people = e.going.map(nameOf).filter(Boolean);
  const desc = [
    e.note,
    people.length ? `Jdou: ${people.join(', ')}` : '',
    p?.quiz?.slug && e.type === 'quiz' ? `Rezervace: ${quizUrl(p.quiz)}` : '',
    `Zaplout: ${APP_URL}`,
  ].filter(Boolean).join('\n');
  return {
    title: `${T.icon} ${e.title || T.label}${p ? ' – ' + p.name : ''}`,
    place: [p?.name, p?.address].filter(Boolean).join(', '),
    start: e.at, end, desc, lat: p?.lat, lng: p?.lng,
  };
}
function icsFor(e) {
  const c = eventForCal(e);
  const d = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const tx = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  // Dlouhé řádky se podle normy lámou po 75 bajtech.
  const fold = line => {
    const out = []; let cur = '', bytes = 0;
    for (const ch of line) {
      const n = new TextEncoder().encode(ch).length;
      if (bytes + n > 74) { out.push(cur); cur = ' '; bytes = 1; }
      cur += ch; bytes += n;
    }
    return [...out, cur].join('\r\n');
  };
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zaplout//Akce skvadry//CS', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.id}@zaplout`, `DTSTAMP:${d(Date.now())}`, `DTSTART:${d(c.start)}`, `DTEND:${d(c.end)}`,
    `SUMMARY:${tx(c.title)}`, c.place ? `LOCATION:${tx(c.place)}` : '',
    Number.isFinite(c.lat) ? `GEO:${c.lat.toFixed(5)};${c.lng.toFixed(5)}` : '',
    `DESCRIPTION:${tx(c.desc)}`, `URL:${APP_URL}`,
    // Dvě připomínky: hodinu předem (vyrazit) a ráno v den akce, pokud je večer.
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT1H', `DESCRIPTION:${tx('Za hodinu: ' + c.title)}`, 'END:VALARM',
    ...(new Date(c.start).getHours() >= 17 ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT8H', `DESCRIPTION:${tx('Dneska večer: ' + c.title)}`, 'END:VALARM'] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).map(fold).join('\r\n');
}
function googleCalUrl(e) {
  const c = eventForCal(e);
  const d = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const q = new URLSearchParams({ action: 'TEMPLATE', text: c.title, dates: `${d(c.start)}/${d(c.end)}`, details: c.desc, location: c.place, ctz: 'Europe/Prague' });
  return `https://calendar.google.com/calendar/render?${q}`;
}
async function addToCalendar(e, alt) {
  // Android → Google Kalendář (soubor .ics tam neumí otevřít každý telefon). iPhone, Mac, Outlook → .ics.
  const google = alt ? !isAndroid() : isAndroid();
  if (google) { window.open(googleCalUrl(e), '_blank', 'noopener'); return; }
  const ics = icsFor(e);
  const name = `zaplout-${(pubById(e.pubId)?.name || 'akce').toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-')}.ics`;
  const file = new File([ics], name, { type: 'text/calendar' });
  // iPhone: sdílení souboru nabídne rovnou „Kalendář“; jinde obyčejné stažení, které kalendář otevře.
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (err) { if (err?.name === 'AbortError') return; }
  }
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) { location.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics); return; }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('Otevři stažený soubor – akce se přidá do kalendáře i s upozorněním.');
}

async function eventAction(btn) {
  const card = btn.closest('[data-ev]');
  const e = (state.events || []).find(x => x.id === card?.dataset.ev);
  if (!e) return;
  const me = state.user.uid, act = btn.dataset.evact;
  if (act === 'cal' || act === 'cal-alt') return addToCalendar(e, act === 'cal-alt');
  if (act === 'comments') return toggleComments(e.id);
  try {
    if (act === 'join') { await store.joinEvent(e.id, me, true); haptic([10, 40, 10]); toast('Jsi tam. Na zdraví! 🍻 Přidej si to do kalendáře 📆'); }
    if (act === 'leave') {
      if (!(await confirmDialog('Nakonec nejdeš?', 'Nejdu', { tone: 'ok', cancel: 'Jdu' }))) return;
      await store.joinEvent(e.id, me, false);
    }
    if (act === 'cancel') {
      if (!(await confirmDialog('Zrušit akci?', 'Zrušit', { sub: 'Zmizí všem, kdo se přidali.' }))) return;
      await store.deleteEvent(e.id);
      toast('Akce zrušena.');
    }
  } catch (err) { fail(err); }
}

function openEventEditor(pubId, type) {
  if (needAccount('people')) return;
  const p = pubById(pubId);
  const q = quizOf(p);
  const t = type || (q && quizToday(p) ? 'quiz' : 'beer');
  const fr = [...friendIds()];
  // Hospody od nejbližší (poloha jen v telefonu, do akce se ukládá jen vybraná hospoda).
  const ref = refPoint();
  const pubs = [...(state.pubs || [])].map(x => ({ ...x, _d: distance(ref, x) })).sort((a, b) => a._d - b._d);
  if (!pubId && pubs.length) {
    const qp = t === 'quiz' ? pubs.find(x => quizOf(x) && quizToday(x)) : null;
    pubId = (qp || pubs[0]).id;
  }
  const defTime = t === 'quiz' && q?.time ? q.time : '19:00';
  const day0 = t === 'quiz' && q && !quizToday(p)
    ? [1, 2, 3, 4, 5, 6].find(k => q.days.includes((new Date().getDay() + k) % 7)) || 0 : 0;
  state.evDraft = { type: t, invited: new Set(), vis: 'friends', day: day0 };
  $('#evBody').innerHTML = `<form id="evForm" class="stack">
    <h2 class="h-title">Svolat skvadru</h2>
    <div class="seg-tabs seg-tabs--3">${Object.entries(EVENT_TYPES).map(([k, v]) => `<button type="button" data-evtype="${k}" aria-selected="${t === k}">${v.icon} ${v.label}</button>`).join('')}</div>
    <div class="field"><span class="label">Kam</span>
      <div id="evSuggest" class="ev-sugg"></div>
      <select class="input" name="pub" required>${pubs.map(x => `<option value="${esc(x.id)}"${x.id === pubId ? ' selected' : ''}>${esc(x.name)}${state.pos ? ` · ${fmtDist(x._d)}` : ''}</option>`).join('')}</select></div>
    <div class="field"><span class="label">Kdy</span>
      <div class="row row--wrap" id="evDays">${['Dnes', 'Zítra', 'Pozítří'].map((l, i) => `<button type="button" class="chip chip--flat" data-evday="${i}" aria-pressed="${i === day0}">${l}</button>`).join('')}
        ${day0 > 2 ? `<button type="button" class="chip chip--flat" data-evday="${day0}" aria-pressed="true">${DAYS_IN[(new Date().getDay() + day0) % 7]}</button>` : ''}
        <input class="input ev-time" name="time" type="time" value="${defTime}" required></div></div>
    <label class="field"><span class="label">Název</span><input class="input" name="title" maxlength="80" placeholder="${t === 'quiz' ? 'Kvíz – hledáme lidi do týmu' : 'Jdeme na jedno'}"></label>
    <label class="field ev-spots"${t === 'beer' ? ' hidden' : ''}><span class="label">Kolik nás má být (i s tebou)</span><input class="input" name="spots" type="number" min="0" max="20" value="${t === 'quiz' ? 5 : 0}"><span class="fine">0 = kolik přijde, tolik přijde. Tým na Hospodský kvíz má max. 6 lidí.</span></label>
    ${fr.length ? `<div class="field"><span class="label">Označ, koho zveš</span><div class="row row--wrap" id="evInv">${fr.map(u => `<button type="button" class="chip chip--flat ev-inv" data-evinv="${esc(u)}" aria-pressed="false">${avatarHtml(u, 'avatar--xs')} ${esc(nameOf(u))}</button>`).join('')}</div></div>` : ''}
    <div class="field"><span class="label">Kdo to uvidí</span>
      <div class="seg-tabs seg-tabs--2"><button type="button" data-evvis="friends" aria-selected="true">👥 Jen maníci</button><button type="button" data-evvis="party" aria-selected="false">🍻 Celá skvadra</button></div></div>
    <label class="field"><span class="label">Poznámka</span><input class="input" name="note" maxlength="200" placeholder="Rezervace na Pepu, sraz před hospodou…"></label>
    <button class="btn btn--big">📅 Svolat</button>
    <p class="fine">Akce ukazuje jen hospodu a čas, nikdy tvou polohu.</p>
  </form>`;
  renderEvSuggest();
  openModal('eventModal');
}
// Tipy „nejblíž tobě“: 3 nejbližší hospody, u kvízu ty s kvízem (dnešní napřed).
function renderEvSuggest() {
  const box = $('#evSuggest'), sel = $('#evForm [name="pub"]');
  if (!box || !sel) return;
  const type = state.evDraft?.type;
  const ref = refPoint();
  let list = (state.pubs || []).map(x => ({ ...x, _d: distance(ref, x) }));
  if (type === 'quiz') {
    // Hospody s kvízem napřed (dnešní první), zbytek doplnit nejbližšími.
    list.sort((a, b) => (!!quizOf(b) - !!quizOf(a)) || (quizToday(b) - quizToday(a)) || a._d - b._d);
  } else list.sort((a, b) => a._d - b._d);
  const top = list.slice(0, 3);
  const head = state.pos ? `📍 Nejblíž tobě${type === 'quiz' && list.some(x => quizOf(x)) ? ' s kvízem' : ''}`
    : `🗺️ Nejblíž středu mapy`;
  box.innerHTML = `<div class="ev-sugg__head"><small>${head}</small>${state.pos ? '' : '<button type="button" class="linkbtn" data-evloc>📍 Podle mé polohy</button>'}</div>
    <div class="ev-sugg__row">${top.map(x => {
      const price = cheapest(x);
      return `<button type="button" class="ev-sugg__pub" data-evpub="${esc(x.id)}" aria-pressed="${sel.value === x.id}">
        <b>${esc(x.name)}</b>
        <small>${fmtDist(x._d)}${state.pos && walk(x._d) ? ` · ${walk(x._d)}` : ''}${price ? ` · ${Math.round(price)} Kč` : ''}${quizOf(x) && quizToday(x) ? ' · 🧠 dnes' : ''}</small>
      </button>`;
    }).join('')}</div>`;
}
async function saveEvent(f) {
  const d = state.evDraft, me = state.user.uid;
  const [hh, mm] = f.time.value.split(':').map(Number);
  const when = new Date();
  when.setDate(when.getDate() + (d.day || 0));
  when.setHours(hh || 19, mm || 0, 0, 0);
  if (when.getTime() < Date.now() - 30 * 60000) { toast('Tenhle čas už byl. Vyber pozdější.'); return; }
  const invited = [...d.invited];
  const T = EVENT_TYPES[d.type];
  const data = {
    by: me, type: d.type, title: f.title.value.trim().slice(0, 80) || (d.type === 'quiz' ? 'Kvíz – hledáme lidi do týmu' : T.label),
    pubId: f.pub.value, at: when.getTime(), spots: d.type === 'beer' ? 0 : Math.max(0, Math.min(20, Number(f.spots.value) || 0)),
    going: [me], invited, vis: d.vis,
    audience: d.vis === 'friends' ? [...new Set([me, ...friendIds(), ...invited])] : [],
    note: f.note.value.trim().slice(0, 200), createdAt: Date.now(),
  };
  try {
    await store.addEvent(data);
    closeModal('eventModal');
    haptic([10, 40, 10]);
    toast(invited.length ? `Svoláno! Pozvánka šla ${invited.length} ${plural(invited.length, 'člověku', 'lidem', 'lidem')}.` : 'Schůze svolána! 🍻');
  } catch (err) { fail(err); }
}

/* ---------- Pub detail: kvíz a akce ---------- */
function pubEventsHtml(p) {
  const list = eventsAt(p.id);
  return `<section class="section">
    <div class="section__head"><span class="label">Akce tady</span>${list.length ? `<span class="muted">${list.length}</span>` : ''}</div>
    ${list.map(e => eventCardHtml(e, { compact: true })).join('')}
    <button class="btn btn--ghost wide" data-act="newevent">📅 Svolat skvadru sem</button>
  </section>`;
}

// Filtry jdou posouvat i myší: kolečkem, tažením a šipkami na okrajích.
function updateChipNav() {
  const el = $('#chips'), wrap = el.parentElement;
  const max = el.scrollWidth - el.clientWidth;
  wrap.classList.toggle('can-l', el.scrollLeft > 4);
  wrap.classList.toggle('can-r', el.scrollLeft < max - 4);
}
function initChipScroll() {
  const el = $('#chips');
  el.addEventListener('scroll', updateChipNav, { passive: true });
  addEventListener('resize', debounce(updateChipNav, 100));
  el.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
    e.preventDefault();
    el.scrollLeft += e.deltaY;
  }, { passive: false });
  let drag = null;
  el.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, left: el.scrollLeft, moved: false };
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5) { drag.moved = true; el.classList.add('dragging'); }
    if (drag.moved) el.scrollLeft = drag.left - dx;
  });
  addEventListener('pointerup', () => {
    if (drag?.moved) el.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true });
    drag = null;
    el.classList.remove('dragging');
  });
  const step = d => el.scrollBy({ left: d * el.clientWidth * 0.7, behavior: 'smooth' });
  $('#chipsPrev').onclick = () => step(-1);
  $('#chipsNext').onclick = () => step(1);
  requestAnimationFrame(updateChipNav);
}
function renderChips() {
  const f = state.filters;
  const levels = LEVELS.map(l => `<button class="chip" data-level="${l.n}" aria-pressed="${f.level === l.n}"><span class="pdot" style="--p:${l.color}"></span>${l.label}</button>`).join('');
  const types = TYPES.map(t => `<button class="chip" data-type="${esc(t)}" aria-pressed="${f.type === t}">${esc(t)}</button>`).join('');
  const tags = FILTER_TAGS.map(t => `<button class="chip" data-tag="${esc(t)}" aria-pressed="${f.tags.has(t)}">${esc(t)}</button>`).join('');
  const friends = `<button class="chip" data-friends aria-pressed="${f.friends}">👥 Od maníků</button>`;
  const quiz = `<button class="chip" data-quiz aria-pressed="${f.quiz}">🧠 Kvízy</button>`;
  const mb = myBeers();
  const mine = mb.length
    ? `<button class="chip" data-mine aria-pressed="${sameSet(f.beers, new Set(mb))}" title="${esc(mb.join(', '))}">⭐ Moje piva</button>`
    : f.beers.size ? `<button class="chip" data-mine aria-pressed="true">🍺 ${esc([...f.beers][0])}${f.beers.size > 1 ? ` +${f.beers.size - 1}` : ''} ✕</button>` : '';
  const fresh = `<button class="chip" data-sortnew aria-pressed="${f.sort === 'new'}">🆕 Nejnovější</button>`;
  $('#chips').innerHTML = mine + fresh + levels + quiz + types + tags + (isGuest() ? '' : friends);
  updateChipNav();
}

function renderAvatar() {
  renderDock();
  const b = $('#meBtn');
  if (isGuest()) { b.textContent = '?'; b.setAttribute('aria-label', 'Host: přihlásit se'); return; }
  const p = myProfile();
  b.style.setProperty('--c', safeColor(p.color));
  const photo = safePhoto(p.photo);
  b.classList.toggle('has-photo', !!photo);
  b.innerHTML = (photo ? `<img src="${esc(photo)}" alt="" referrerpolicy="no-referrer">` : esc(initial(p.name))) + crownHtml(p);
  b.classList.toggle('is-owner', p.role === 'owner');
  const n = incomingRequests().length + unreadChats().length;
  b.parentElement.classList.toggle('has-badge', n > 0);
  b.setAttribute('aria-label', n ? `Profil (${n} ${plural(n, 'novinka', 'novinky', 'novinek')})` : 'Profil');
}

function renderBeerSuggestions() {
  const beers = [...new Set([...COMMON_BEERS, ...(state.pubs || []).flatMap(p => (p.taps || []).map(t => t.beer))])]
    .sort((a, b) => a.localeCompare(b, 'cs'));
  $('#beers').innerHTML = beers.map(b => `<option value="${esc(b)}">`).join('');
}

/* =========================================================
   Panel: tažení na mobilu
   ========================================================= */
// Panel se chová jako nativní „bottom sheet“: tahá se za úchyt i za obsah,
// pohyb jde přesně s prstem a dojezd má křivku jako iOS (bez přestřelení).
const SNAPS = ['full', 'half', 'peek']; // shora dolů
const sheetGeo = { h: 0, y: 0, pos: { full: 0, half: 0, peek: 0 } };
let safeTop = 0, safeBottom = 0;

function readSafeArea() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
  document.body.append(probe);
  const cs = getComputedStyle(probe);
  safeTop = parseFloat(cs.paddingTop) || 0;
  safeBottom = parseFloat(cs.paddingBottom) || 0;
  probe.remove();
}

function measureSheet() {
  const sheet = $('#sheet');
  if (isDesktop()) { sheet.style.height = ''; sheet.style.transform = ''; return; }
  // Spodní lišta zabírá kus obrazovky – panel sedí nad ní.
  const nav = navHeight();
  const H = innerHeight - nav;
  const top = 72 + safeTop; // celý panel končí těsně pod vyhledáváním
  sheetGeo.h = H - top;
  sheet.style.height = sheetGeo.h + 'px';
  sheet.style.bottom = nav + 'px';
  sheetGeo.pos = {
    full: 0,
    half: Math.max(0, sheetGeo.h - Math.round(innerHeight * 0.48)),
    peek: sheetGeo.h - (nav ? 112 : 132 + safeBottom),
  };
}

function navHeight() {
  const n = $('#bnav');
  return n && !isDesktop() && getComputedStyle(n).display !== 'none' ? n.offsetHeight : 0;
}
// Spodní lišta: co je zrovna „aktivní“ a odznaky novinek.
function renderNav() {
  const nav = $('#bnav');
  if (!nav) return;
  const pageOpen = $('#page').classList.contains('open') && state.page === 'social';
  const active = pageOpen ? (state.socialTab === 'events' ? 'events' : 'people')
    : $('#sheet').dataset.snap === 'peek' && $('#views').dataset.view === 'list' ? 'map' : 'list';
  for (const b of $$('[data-nav]', nav)) b.classList.toggle('is-active', b.dataset.nav === active);
  const guest = !state.user || isGuest();
  const inv = guest ? 0 : pendingInvites().length;
  const ppl = guest ? 0 : unreadChats().length + incomingRequests().length;
  const set = (k, n) => { const b = $(`[data-nav="${k}"] .bnav__badge`, nav); b.hidden = !n; b.textContent = n; };
  set('events', inv); set('people', ppl);
}
function navGo(where) {
  if (where === 'add') return $('#addBtn').click();
  if (where === 'events') return openSocial('events');
  if (where === 'people') return openSocial(state.socialTab && state.socialTab !== 'events' ? state.socialTab : 'friends');
  if ($('#page').classList.contains('open')) closeModal('page');
  if ($('#views').dataset.view === 'detail') closeDetail();
  if (where === 'map') setSnap('peek');
  if (where === 'list') setSnap($('#sheet').dataset.snap === 'peek' ? 'half' : 'full');
  renderNav();
}

function setSheetY(y, animate) {
  const sheet = $('#sheet');
  sheetGeo.y = y;
  sheet.classList.toggle('anim', !!animate);
  sheet.style.transform = `translate3d(0, ${y}px, 0)`;
  document.body.style.setProperty('--sheet-vis', Math.max(0, sheetGeo.h - y) + 'px');
}

function setSnap(snap) {
  const sheet = $('#sheet');
  sheet.dataset.snap = snap;
  document.body.classList.toggle('sheet-full', snap === 'full' && !isDesktop());
  if (isDesktop()) return;
  setSheetY(sheetGeo.pos[snap], true);
  renderNav();
}
function updateSheetVis() {
  if (isDesktop()) return;
  measureSheet();
  setSheetY(sheetGeo.pos[$('#sheet').dataset.snap || 'half'], false);
}
const snapY = snap => sheetGeo.pos[snap];
const nearestSnap = y => SNAPS.reduce((best, s) => (Math.abs(snapY(s) - y) < Math.abs(snapY(best) - y) ? s : best), 'half');

function initSheet() {
  const sheet = $('#sheet');
  readSafeArea();
  let t = null;

  sheet.addEventListener('touchstart', e => {
    if (isDesktop() || e.touches.length > 1 || document.body.classList.contains('placing')) { t = null; return; }
    const touch = e.touches[0];
    t = {
      x0: touch.clientX, y0: touch.clientY, y: sheetGeo.y,
      lastY: touch.clientY, lastX: touch.clientX, lastT: performance.now(), vy: 0, vx: 0, dx: 0,
      mode: null, view: e.target.closest('.view'),
      onHandle: !!e.target.closest('.sheet__grip, .view__head, .view__bar'),
      onField: !!e.target.closest('input, textarea, select'),
      edge: touch.clientX < 28 && $('#views').dataset.view === 'detail',
      snap0: sheet.dataset.snap,
    };
  }, { passive: true });

  sheet.addEventListener('touchmove', e => {
    if (!t) return;
    const touch = e.touches[0];
    const dx = touch.clientX - t.x0, dy = touch.clientY - t.y0;
    if (!t.mode) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (t.edge && Math.abs(dx) > Math.abs(dy)) {
        t.mode = 'back';
        for (const v of $$('.view')) v.style.transition = 'none';
      } else if (Math.abs(dy) > Math.abs(dx) && !t.onField) {
        const full = sheet.dataset.snap === 'full';
        const atTop = !t.view || t.view.scrollTop <= 0;
        t.mode = t.onHandle || !full || (dy > 0 && atTop) ? 'sheet' : 'scroll';
      } else {
        t.mode = 'scroll';
      }
      if (t.mode === 'sheet') { sheet.classList.remove('anim'); document.body.classList.add('dragging'); }
    }
    const now = performance.now(), dt = Math.max(1, now - t.lastT);
    t.vy = (touch.clientY - t.lastY) / dt;
    t.vx = (touch.clientX - t.lastX) / dt;
    t.lastY = touch.clientY; t.lastX = touch.clientX; t.lastT = now;

    if (t.mode === 'sheet') {
      e.preventDefault();
      let y = t.y + dy;
      if (y < 0) y *= 0.25; // gumový odpor nad horním okrajem
      setSheetY(y, false);
    } else if (t.mode === 'back') {
      e.preventDefault();
      t.dx = Math.max(0, dx);
      const p = Math.min(1, t.dx / innerWidth);
      $('.view--detail').style.transform = `translateX(${t.dx}px)`;
      const list = $('.view--list');
      list.style.visibility = 'visible';
      list.style.opacity = String(p);
      list.style.transform = `translateX(${-28 + p * 28}%)`;
    }
  }, { passive: false });

  const end = () => {
    if (!t) return;
    const cur = t;
    t = null;
    document.body.classList.remove('dragging');
    if (cur.mode === 'sheet') {
      const y = sheetGeo.y;
      // Detail stažený úplně dolů (z nejnižší polohy ještě kus níž) = zavřít hospodu.
      if ($('#views').dataset.view === 'detail' && cur.snap0 === 'peek' && (y > snapY('peek') + 48 || cur.vy > 0.5)) {
        haptic(6);
        closeDetail();
        setSnap('peek');
        return;
      }
      let snap;
      if (Math.abs(cur.vy) > 0.4) {
        snap = cur.vy > 0
          ? (SNAPS.find(s => snapY(s) > y + 8) || 'peek')
          : ([...SNAPS].reverse().find(s => snapY(s) < y - 8) || 'full');
      } else {
        snap = nearestSnap(y);
      }
      if (snap !== $('#sheet').dataset.snap) haptic(6);
      setSnap(snap);
    } else if (cur.mode === 'back') {
      const go = cur.dx > innerWidth * 0.33 || cur.vx > 0.45;
      for (const v of $$('.view')) { v.style.transition = ''; v.style.transform = ''; v.style.opacity = ''; v.style.visibility = ''; }
      if (go) { haptic(6); closeDetail(); }
    }
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
  // Klepnutí na úchyt přepíná polovinu a celou výšku.
  $('#grip').addEventListener('click', () => { if (!isDesktop()) setSnap($('#sheet').dataset.snap === 'full' ? 'half' : 'full'); });

  let wasDesktop = isDesktop();
  const relayout = () => {
    readSafeArea(); measureSheet(); setSnap($('#sheet').dataset.snap || 'half'); map?.resize();
    // Přechod mezi mobilním a počítačovým rozložením s otevřenou hospodou.
    if (wasDesktop !== isDesktop() && state.openId) {
      if (isDesktop()) { $('#detail').innerHTML = ''; setView('list'); renderDetail(); panelOpen(); highlightCard(state.openId); }
      else { panelClose(true); $('#inspectorBody').innerHTML = ''; renderDetail(); setView('detail'); }
    }
    wasDesktop = isDesktop();
  };
  addEventListener('resize', debounce(relayout, 100));
  addEventListener('orientationchange', () => setTimeout(relayout, 250));
  measureSheet();
  setSnap('half');
  setSheetY(sheetGeo.pos.half, false);
}

/* =========================================================
   Detail
   ========================================================= */
// Plynulý přechod: název hospody „přeletí“ z karty do nadpisu detailu (View Transitions API).
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Slabší telefon nebo úsporný režim dat: animace vynecháme, ať nic necuká.
const lowEnd = () => (navigator.hardwareConcurrency || 4) < 4 || (navigator.deviceMemory && navigator.deviceMemory < 3) || !!navigator.connection?.saveData;
function morph(fromEl, update, toEl) {
  if (!document.startViewTransition || reduceMotion() || (!isDesktop() && lowEnd()) || !fromEl || !fromEl.isConnected) { update(); return; }
  const views = $('#views');
  fromEl.style.viewTransitionName = 'pub-name';
  views.classList.add('instant');
  const t = document.startViewTransition(() => {
    fromEl.style.viewTransitionName = '';
    update();
    const to = toEl();
    if (to) to.style.viewTransitionName = 'pub-name';
  });
  t.finished.finally(() => {
    views.classList.remove('instant');
    const to = toEl();
    if (to) to.style.viewTransitionName = '';
  });
}

// Kam se kreslí detail: na počítači do pravého panelu, na mobilu do vytahovacího panelu.
const detailEl = () => (isDesktop() ? $('#inspectorBody') : $('#detail'));
function highlightCard(id, scroll) {
  $$('.card').forEach(c => c.classList.toggle('is-active', c.dataset.id === id));
  if (scroll && id) $(`.card[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function setView(view) {
  $('#views').dataset.view = view;
  $$('.card').forEach(c => c.classList.toggle('is-active', view === 'detail' && c.dataset.id === state.openId));
}

function openDetail(id, { push = true } = {}) {
  const p = pubById(id);
  if (!p) return;
  if (state.openId && state.mapReady) map.setFeatureState({ source: 'pubs', id: state.openId }, { active: false });
  setHover(null);
  const same = state.openId === id;
  state.openId = id;
  if (!same) {
    state.food = [];
    state.unsubFood?.();
    state.unsubFood = store.onFood(id, f => { state.food = f; renderDetail(); });
    watchRatings(id, 'detail', () => { if (state.openId === id) renderDetail(); });
    watchPhotos(id, 'detail', () => { if (state.openId === id) renderDetail(); });
  }
  if (isDesktop()) {
    // Seznam zůstává vlevo, detail se otevře vpravo.
    clearTimeout(inspectShowT);
    clearTimeout(inspectHideT);
    state.inspectId = null;
    watchRatings(null, 'inspect');
  watchPhotos(null, 'inspect');
    $('#detail').innerHTML = '';
    renderDetail();
    if (!same) $('#inspectorBody').scrollTop = 0;
    panelOpen();
    highlightCard(id, true);
  } else {
    const fromCard = $('#views').dataset.view === 'list' ? $(`.card[data-id="${CSS.escape(id)}"] .card__name`) : null;
    morph(fromCard, () => {
      renderDetail();
      if (!same) $('.view--detail').scrollTop = 0;
      setView('detail');
    }, () => $('#detail .d-title'));
  }
  haptic();
  if (!isDesktop() && $('#sheet').dataset.snap === 'peek') setSnap('half');
  if (state.mapReady) map.setFeatureState({ source: 'pubs', id }, { active: true });
  // Kurátor výčepu potřebuje hodnocení a jídla celé skvadry – načíst jednou, pak už z paměti.
  if (!globalStats && !isGuest()) loadGlobalStats().then(() => { if (state.openId === id) renderDetail(); }).catch(() => {});
  requestAnimationFrame(() => {
    map.easeTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 15.5), padding: mapPadding(), duration: 700 });
  });
  if (push && history.state?.p !== id) pushHistory(() => [{ p: id }, '#p=' + id]);
  else if (!push) history.replaceState({ p: id, root: !history.state?.p && !push && state.pendingDeepLink === id }, '', '#p=' + id);
}

function closeDetail({ fromHistory = false } = {}) {
  if (!state.openId) return;
  if (!fromHistory && history.state?.p && !history.state.root && !history.state.zl && !ignorePops) { history.back(); return; }
  if (state.mapReady) map.setFeatureState({ source: 'pubs', id: state.openId }, { active: false });
  state.unsubFood?.();
  state.unsubFood = null;
  watchRatings(null, 'detail');
  watchPhotos(null, 'detail');
  const id = state.openId;
  state.openId = null;
  if (isDesktop()) {
    highlightCard(null);
    if (!state.inspectId) panelClose();
  } else {
    morph($('#detail .d-title'), () => setView('list'), () => $(`.card[data-id="${CSS.escape(id)}"] .card__name`));
  }
  if (!fromHistory && !history.state?.zl && !ignorePops) history.replaceState(null, '', location.pathname + location.search);
}

function renderDetail() {
  const p = pubById(state.openId);
  if (!p) {
    // Hospodu mezitím někdo smazal.
    closeDetail({ fromHistory: true });
    history.replaceState(null, '', location.pathname + location.search);
    return;
  }
  // Na počítači právě ukazujeme náhled jiné hospody; detail se překreslí, až náhled skončí.
  if (isDesktop() && state.inspectId && state.inspectId !== p.id) return;
  const host = detailEl();
  const d = distance(refPoint(), p);
  const author = profileOf(p.addedBy);
  const verifier = p.verifiedBy || p.addedBy;
  const canManage = p.addedBy === state.user?.uid || isAdmin();
  const taps = p.taps || [];
  const kicker = [esc(p.type), priceHtml(p), state.pos ? `${fmtDist(d)}${walk(d) ? ' · ' + walk(d) : ''}` : ''].filter(Boolean);
  const verifiedToday = p.verifiedAt && Date.now() - p.verifiedAt < 86400000 && p.verifiedBy === state.user?.uid;

  // Zachovat rozepsané jídlo při živém překreslení.
  const old = host.querySelector('#foodForm');
  const draft = old ? Object.fromEntries(new FormData(old)) : null;
  const draftVerdict = old?.querySelector('[aria-pressed="true"]')?.dataset.verdict;
  const wasOpen = host.querySelector('details.adder')?.open;
  const samePub = host.querySelector('article.d')?.dataset.id === p.id;
  host.dataset.id = p.id;

  host.innerHTML = `<article class="d" data-id="${esc(p.id)}"${samePub ? ' style="animation:none"' : ''}>
    ${heroHtml(p)}
    <div class="d-kicker">${kicker.join('<span class="sep">·</span>')}</div>
    <h1 class="d-title">${esc(p.name)}</h1>
    ${p.tags?.length ? `<div class="tags">${p.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
    ${verdictHtml(p)}

    <div class="actions" style="grid-template-columns:repeat(${friendIds().size ? 5 : 4},1fr)">
      <a class="action action--primary" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}" target="_blank" rel="noopener">${ICON.route}Trasa</a>
      <button class="action${verifiedToday ? ' done' : ''}" data-act="verify" ${verifiedToday ? 'title="Klepni znovu a vrátíš to"' : ''}>${ICON.check}${verifiedToday ? 'Ověřeno' : (p.taps || []).some(t => t.web) ? 'Ověřit ceny' : 'Pořád platí'}</button>
      <button class="action" data-act="edit">${ICON.edit}Upravit</button>
      <button class="action" data-act="share">${ICON.share}Sdílet</button>
      ${friendIds().size && canChat() ? `<button class="action" data-act="send">${ICON.chat}Poslat</button>` : ''}
    </div>

    ${quizHtml(p)}
    ${checkinHtml(p)}
    ${isGuest() ? '' : pubEventsHtml(p)}

    <section class="section">
      <div class="section__head"><span class="label">Na čepu</span></div>
      ${taps.length
        ? `<div class="taps">${taps.map(tapHtml).join('')}</div>`
        : `<div class="noprice">
            <span class="noprice__icon">💰</span>
            <div><b>Kolik tu stojí pivo?</b><small>Jsi tady nebo víš? Zadej, co čepují a za kolik – 10 vteřin a celá skvadra ti poděkuje.</small></div>
            <button class="btn btn--sm" data-act="edit">Zadat ceny</button>
          </div>`}
      <div class="verified"><span class="avatar avatar--xs" style="--c:${safeColor(profileOf(verifier).color)}">${esc(initial(nameOf(verifier)))}</span>Ověřil(a) ${esc(nameOf(verifier))} ${ago(p.verifiedAt || p.createdAt)}</div>
    </section>

    <section class="section">
      <div class="section__head"><span class="label">Fotky</span><span class="muted">${(state.photos?.[p.id] || []).length}/${MAX_PHOTOS}</span></div>
      ${photosHtml(p)}
    </section>

    <section class="section">
      <div class="section__head"><span class="label">Hodnocení skvadry</span><span class="muted">Klepni na půllitr</span></div>
      ${ratingsHtml(p, state.ratings?.[p.id])}
    </section>

    ${p.note ? `<p class="note">„${esc(p.note)}“</p>` : ''}

    <section class="section">
      <div class="section__head"><span class="label">Jídlo</span><span class="muted">${state.food.length ? state.food.length + '×' : ''}</span></div>
      ${state.food.length ? state.food.map((f, i) => foodHtml(f, samePub ? -1 : i)).join('') : '<p class="fine">Ještě nikdo nic nezapsal.</p>'}
      <details class="adder"${wasOpen ? ' open' : ''}>
        <summary>Co sis tu dal(a)?</summary>
        <form class="foodform" id="foodForm">
          <input class="input" name="dish" placeholder="Jídlo" maxlength="60" required aria-label="Jídlo">
          <input class="input" name="price" type="number" inputmode="numeric" min="0" max="3000" placeholder="Kč" aria-label="Cena v Kč">
          <input class="input wide" name="note" placeholder="Poznámka (nepovinné)" maxlength="140" aria-label="Poznámka">
          <div class="verdict wide">
            <button type="button" class="chip" data-verdict="up" aria-pressed="true">👍 Doporučuju</button>
            <button type="button" class="chip" data-verdict="down" aria-pressed="false">👎 Nebrat</button>
          </div>
          <button class="btn wide">Zapsat</button>
        </form>
      </details>
    </section>

    <button class="cameo${author.founder ? ' cameo--founder' : ''}" data-profile="${esc(p.addedBy)}" aria-label="Profil: ${esc(author.name || nameOf(p.addedBy))}">
      ${avatarHtml(p.addedBy, '', author)}
      <div class="cameo__text">Na mapu ji přidal(a) <strong>${esc(author.name || nameOf(p.addedBy))}</strong>${author.founder ? ' <em>· zakladatel mapy</em>' : ''}<br>${fmtDate(p.createdAt)}</div>
      <span class="cameo__go" aria-hidden="true">›</span>
    </button>
    ${(() => {
      const c = curatorOf(p);
      if (!c) return `<p class="curator-none">🎖️ Kurátora výčepu tahle hospoda zatím nemá. Ověř ceny, ohodnoť ji, a je tvoje.</p>`;
      return `<button class="cameo cameo--curator" data-profile="${esc(c.uid)}" aria-label="Profil: ${esc(nameOf(c.uid))}">
        ${avatarHtml(c.uid)}
        <div class="cameo__text">🎖️ Kurátor výčepu <strong>${esc(nameOf(c.uid))}</strong><br>stará se o ni nejvíc ze skvadry</div>
        <span class="cameo__go" aria-hidden="true">›</span>
      </button>`;
    })()}
    ${canManage ? `<div class="d-foot"><button class="linkbtn" data-act="move">Upravit polohu</button><button class="linkbtn danger" data-act="delete">Smazat hospodu</button></div>` : ''}
  </article>`;

  if (draft) {
    const f = host.querySelector('#foodForm');
    for (const [k, v] of Object.entries(draft)) f.elements.namedItem(k).value = v;
    if (draftVerdict) f.querySelectorAll('[data-verdict]').forEach(b => b.setAttribute('aria-pressed', b.dataset.verdict === draftVerdict));
  }
}

function verdictHtml(p) {
  const r = state.ratings?.[p.id];
  const b = badges(p, r);
  return `<div class="verdict-card">
    <div class="verdict-card__head"><span>Verdikt skvadry</span></div>
    <p>${esc(verdict(p, r))}</p>
    ${b.length ? `<div class="badges">${b.map(x => `<span class="badge">${esc(x)}</span>`).join('')}</div>` : ''}
  </div>`;
}

// Podzimní zdražení pivovarů 2026 (ČT24, Kurzy.cz): cena zapsaná před datem zdražení daného piva
// dostane štítek „před zdražením“, ať parta ví, že je čas ji ověřit. Další vlny stačí připsat sem.
const PRICE_HIKES = [
  { from: '2026-10-01', re: /pilsner|plzen|prazdroj|gambrinus|radegast|kozel|birell|velkopopovick/, who: 'Prazdroj' },
  { from: '2026-10-15', re: /bernard/, who: 'Bernard' },
  { from: '2026-11-01', re: /budvar|budweiser|budejovick/, who: 'Budvar' },
];
function hikeFor(t) {
  if (!t.at || t.web) return null;
  const b = norm(t.beer);
  return PRICE_HIKES.find(h => h.re.test(b) && t.at < Date.parse(h.from) && Date.now() >= Date.parse(h.from)) || null;
}
function tapHtml(t) {
  const hike = hikeFor(t);
  const old = hike
    ? `<span class="tap__old tap__hike" title="${esc(hike.who)} od ${new Date(hike.from).toLocaleDateString('cs')} zdražil – cena je zapsaná dřív, stojí za ověření">před zdražením</span>`
    : t.at && Date.now() - t.at > STALE_DAYS * 86400000
      ? `<span class="tap__old" title="Cena z roku ${new Date(t.at).getFullYear()}, stojí za ověření">${new Date(t.at).getFullYear()}</span>` : '';
  // Cena z internetu: označená „neověřeno“, dokud ji někdo z party nepotvrdí svým jménem.
  const src = typeof t.src === 'string' && /^https:\/\//.test(t.src) ? t.src : '';
  const web = t.web ? `<span class="tap__web${t.stale ? ' is-stale' : ''}" title="${t.stale ? 'Při poslední kontrole cena na webu hospody nesouhlasila – mohla se změnit' : 'Cena z webu hospody, nikdo ze skvadry ji zatím nepotvrdil'}">${t.stale ? '⚠️ na webu se změnila?' : 'neověřeno'}${src ? ` · <a href="${esc(src)}" target="_blank" rel="noopener">zdroj</a>` : ''}</span>` : '';
  return `<div class="tap${t.web ? ' tap--web' : ''}"><span class="tap__beer">${esc(t.beer)}${old}${web}</span><span class="tap__size">${fmtSize(t.size)}</span><span class="tap__price">${Math.round(t.price)} Kč</span></div>`;
}

function foodHtml(f, i) {
  const pr = profileOf(f.by);
  const mine = f.by === state.user?.uid || isAdmin();
  return `<div class="food" style="${i < 0 ? 'animation:none' : `animation-delay:${Math.min(i, 6) * 40}ms`}">
    <div class="food__top"><span>${f.verdict === 'down' ? '👎' : '👍'} ${esc(f.dish)}</span>${f.price ? `<span class="tap__price">${Math.round(f.price)} Kč</span>` : ''}</div>
    ${f.note ? `<div class="food__note">${esc(f.note)}</div>` : ''}
    <div class="food__by"><span class="avatar avatar--xs" style="--c:${safeColor(pr.color)}">${esc(initial(pr.name))}</span>${esc(pr.name || 'někdo')} · ${ago(f.createdAt)}${mine ? ` · <button class="linkbtn" data-act="delfood" data-id="${esc(f.id)}">smazat</button>` : ''}</div>
  </div>`;
}

/* =========================================================
   OpenStreetMap: dohledání podniků (Photon, bez klíče)
   ========================================================= */
const OSM_TYPES = { pub: 'Hospoda', biergarten: 'Hospoda', bar: 'Bar', nightclub: 'Bar', cafe: 'Bar', restaurant: 'Restaurace', fast_food: 'Restaurace' };
const STRIP = /^(hostinec|hospoda|hospůdka|hospudka|restaurace|pivnice|pivovar|bar|pub|beer\s*&\s*burger)\s+/;
const coreName = s => norm(s).replace(STRIP, '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

// Tvoje poloha nikdy neopouští telefon přesně: do databáze se neukládá vůbec,
// mapovým službám jde nanejvýš zaokrouhlená na ~1 km (2 desetinná místa).
const coarse = p => ({ lat: Math.round(p.lat * 100) / 100, lng: Math.round(p.lng * 100) / 100 });
async function osmSearch(query, near, { limit = 8, radius = 5000 } = {}) {
  const q = query.trim();
  if (q.length < 2) return [];
  // Soukromí: službě posíláme jen hrubou oblast (~1 km); přesné vzdálenosti se počítají až v telefonu.
  const c = coarse(near);
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${c.lat}&lon=${c.lng}&limit=${limit}&osm_tag=amenity`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('osm ' + res.status);
  const data = await res.json();
  return data.features
    .map(f => {
      const pr = f.properties;
      const lat = f.geometry.coordinates[1], lng = f.geometry.coordinates[0];
      const street = [pr.street, pr.housenumber].filter(Boolean).join(' ');
      return {
        name: pr.name || '', lat, lng, kind: pr.osm_value,
        type: OSM_TYPES[pr.osm_value] || null,
        address: [street, pr.district || pr.locality || pr.city].filter(Boolean).join(', '),
        id: `${pr.osm_type}${pr.osm_id}`,
        dist: distance(near, { lat, lng }),
      };
    })
    .filter(r => r.name && r.dist <= radius)
    .sort((a, b) => a.dist - b.dist);
}

// Nejlepší shoda jména v okolí (pro kontrolu poloh).
function bestMatch(name, results) {
  const n = coreName(name);
  if (!n) return null;
  return results.find(r => {
    const m = coreName(r.name);
    return m && (m === n || m.includes(n) || n.includes(m));
  }) || null;
}

/* =========================================================
   Přidání, úprava, přesun
   ========================================================= */
function startPlacing(mode, pub) {
  state.placing = { mode, id: pub?.id || null };
  clearTimeout(inspectShowT);
  if (state.inspectId) endPreview();
  panelClose(true);
  closeProfileMenu();
  setHover(null);
  $('#placeText').textContent = mode === 'move'
    ? `Posuň mapu tak, aby špendlík ukazoval na nové místo „${pub.name}“.`
    : 'Posuň mapu tak, aby špendlík ukazoval na hospodu.';
  $('#placeOk').textContent = mode === 'move' ? 'Uložit polohu' : 'Tady to je';
  document.body.classList.add('placing');
  const target = pub ? [pub.lng, pub.lat] : state.pos ? [state.pos.lng, state.pos.lat] : null;
  map.easeTo({ ...(target ? { center: target } : {}), zoom: Math.max(map.getZoom(), 17), padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 700 });
}
function stopPlacing(confirmed = false) {
  const was = state.placing;
  document.body.classList.remove('placing');
  if (state.openId && isDesktop()) panelOpen();
  state.placing = null;
  // Zrušené umisťování: vrátit rozepsanou hospodu, ať o nic nepřijde.
  if (!confirmed && was?.mode === 'add' && state.editDraft) {
    openEditor(null, state.pos || map.getCenter(), { noPin: true });
    restoreEditor(state.editDraft);
    state.editDraft = null;
  }
}
// Rozepsaný formulář hospody: uložit hodnoty a vrátit je do nově otevřeného editoru.
function editorFields(f) {
  return [...f.querySelectorAll('input, textarea, select')].filter(el => el.id !== 'gmapsLink');
}
function snapshotEditor(f) {
  return {
    taps: $('#tapRows', f)?.children.length || 1,
    values: editorFields(f).map(el => (el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value)),
  };
}
function restoreEditor(d) {
  const f = $('#editForm');
  if (!f || !d) return;
  const rows = $('#tapRows', f);
  while (rows.children.length < d.taps) rows.append(tapRow({ beer: '', size: 0.5, price: '' }));
  const els = editorFields(f);
  if (els.length !== d.values.length) return;
  els.forEach((el, i) => { if (el.type === 'checkbox' || el.type === 'radio') el.checked = d.values[i]; else el.value = d.values[i]; });
  const more = $('.quiz-ed__more', f);
  if (more) more.hidden = !f.quizOn.checked;
  checkDuplicate(f.name.value);
}
async function confirmPlacing() {
  const c = map.getCenter();
  const placing = state.placing;
  if (!placing) return;
  stopPlacing(true);
  if (placing.mode === 'move') {
    try {
      await store.updatePub(placing.id, { lat: c.lat, lng: c.lng });
      toast('Poloha uložena.');
    } catch (err) { fail(err); }
  } else {
    openEditor(null, { lat: c.lat, lng: c.lng });
    restoreEditor(state.editDraft);
    state.editDraft = null;
    const info = $('#pinInfo');
    if (info) { info.hidden = false; info.innerHTML = '<span class="pin-info__dot"></span>Poloha z mapy ✓ Zbytek jsem ti nechal vyplněný.'; }
  }
}

function openEditor(pub, pos, { noPin = false } = {}) {
  state.editing = pub ? { id: pub.id, lat: pub.lat, lng: pub.lng, old: pub.taps || [] } : { id: null, ...pos, old: [], noPin };
  const p = pub || { name: '', type: 'Hospoda', tags: [], taps: [], note: '' };
  const f = $('#editForm');
  f.innerHTML = `
    <div class="ed">
      <h2 class="h-title" id="edTitle">${pub ? 'Upravit hospodu' : 'Nová hospoda'}</h2>
      <label class="field"><span class="label">Název</span><input class="input" name="name" required maxlength="60" placeholder="U Beránka" value="${esc(p.name)}" autocomplete="off"></label>
      ${pub ? '' : `<div class="suggest" id="suggest" aria-live="polite">${noPin ? '<div class="suggest__hint">Napiš název a najdu ho na mapě – nemusíš nic klikat.</div>' : ''}</div><p class="pin-info" id="pinInfo" hidden></p>
      ${noPin ? `<div class="place-alt">
        <label class="field" style="margin:0"><span class="label">Nebo vlož web hospody, adresu či odkaz z Google Map</span>
          <textarea class="input input--auto" id="gmapsLink" rows="1" placeholder="ukocoura.cz nebo Nerudova 2, Ústí n. L." autocomplete="off" enterkeyhint="search"></textarea></label>
        <button type="button" class="linkbtn" id="placeManual">📍 Raději ji umístím ručně na mapě</button>
      </div>` : ''}`}
      <div class="warn" id="dupWarn" hidden></div>
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Typ podniku</legend><div class="seg">
        ${TYPES.map(t => `<label class="chip chip--radio"><input type="radio" name="type" value="${esc(t)}"${p.type === t ? ' checked' : ''}>${esc(t)}</label>`).join('')}
      </div></fieldset>
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Co tam je</legend><div class="seg">
        ${TAGS.map(t => `<label class="chip chip--radio"><input type="checkbox" name="tags" value="${esc(t)}"${p.tags?.includes(t) ? ' checked' : ''}>${esc(t)}</label>`).join('')}
      </div></fieldset>
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Na čepu</legend>
        <div id="tapRows"></div>
        <button type="button" class="addrow" id="addTap">+ Další pivo</button>
      </fieldset>
      <fieldset class="field quiz-ed" style="border:0;padding:0;margin:0">
        <label class="check"><input type="checkbox" name="quizOn"${quizOf(p) ? ' checked' : ''}><span>🧠 Hraje se tu Hospodský kvíz</span></label>
        <div class="quiz-ed__more"${quizOf(p) ? '' : ' hidden'}>
          <div class="seg">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label class="chip chip--radio"><input type="checkbox" name="quizDay" value="${d}"${quizOf(p)?.days.includes(d) ? ' checked' : ''}>${DAYS[d]}</label>`).join('')}</div>
          <div class="row"><label class="field" style="margin:0"><span class="label">Od</span><input class="input" type="time" name="quizTime" value="${esc(quizOf(p)?.time || '19:00')}"></label>
          <label class="field" style="margin:0;flex:2"><span class="label">Odkaz na hospodskykviz.cz</span><input class="input" name="quizLink" inputmode="url" placeholder="https://www.hospodskykviz.cz/hospody/…" value="${quizOf(p)?.slug ? esc(quizUrl(quizOf(p))) : ''}"></label></div>
        </div>
      </fieldset>
      <label class="field"><span class="label">Poznámka</span><textarea class="input" name="note" maxlength="200" placeholder="Proč sem chodíme?">${esc(p.note)}</textarea></label>
      <button class="btn btn--big" id="saveBtn">${pub ? 'Uložit změny' : 'Přidat na mapu'}</button>
    </div>`;
  const rows = $('#tapRows', f);
  (p.taps?.length ? p.taps : [{ beer: '', size: 0.5, price: '' }]).forEach(t => rows.append(tapRow(t)));
  $('#addTap', f).onclick = () => { const r = tapRow({ beer: '', size: 0.5, price: '' }); rows.append(r); r.querySelector('input').focus(); };
  const nameInput = f.querySelector('[name="name"]');
  nameInput.addEventListener('input', debounce(() => checkDuplicate(nameInput.value), 200));
  if (!pub) {
    state.editing.origin = { lat: pos.lat, lng: pos.lng };
    nameInput.addEventListener('input', debounce(() => suggestPlaces(nameInput.value), 320));
    $('#suggest', f).onclick = e => {
      const b = e.target.closest('[data-i]');
      if (b) pickPlace(state.editing.results[Number(b.dataset.i)]);
    };
    if (noPin) {
      // Rozepsaný formulář se při umisťování na mapě uloží a po potvrzení (i zrušení) vrátí.
      $('#placeManual', f).onclick = () => { state.editDraft = snapshotEditor(f); closeModal('editor'); startPlacing('add'); };
      const link = $('#gmapsLink', f);
      link.addEventListener('input', debounce(() => useGmapsLink(link.value), 700));
      link.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); useGmapsLink(link.value); } });
    }
  }
  checkDuplicate(p.name);
  f.quizOn.onchange = () => { $('.quiz-ed__more', f).hidden = !f.quizOn.checked; };
  openModal('editor');
  if (!pub) setTimeout(() => nameInput.focus(), 400);
}

function checkDuplicate(name) {
  const ed = state.editing;
  const warn = $('#dupWarn');
  if (!ed || !warn) return;
  const here = { lat: ed.lat, lng: ed.lng };
  const n = norm(name).trim();
  const dup = (state.pubs || []).find(p => p.id !== ed.id && (
    (n.length > 2 && norm(p.name).includes(n) && distance(here, p) < 1500) || (!ed.id && distance(here, p) < 25)));
  warn.hidden = !dup;
  if (dup) warn.innerHTML = `Pozor, blízko už je <strong>${esc(dup.name)}</strong> (${fmtDist(distance(here, dup))}). Není to ta samá?`;
}

async function suggestPlaces(text) {
  const ed = state.editing;
  const box = $('#suggest');
  if (!ed || ed.id || !box) return;
  if (ed.picked && norm(text) === norm(ed.picked.name)) return;
  const token = (ed.token = (ed.token || 0) + 1);
  if (text.trim().length < 2) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="suggest__hint">Hledám v mapových datech…</div>';
  try {
    const radius = ed.noPin ? 30000 : 4000;
    let results = await osmSearch(text, ed.origin, { limit: 10, radius });
    const core = coreName(text);
    if (!results.length && core.length > 2 && core !== norm(text).trim()) results = await osmSearch(core, ed.origin, { limit: 10, radius });
    results = results.slice(0, 5);
    if (token !== ed.token) return; // mezitím se psalo dál
    ed.results = results;
    box.innerHTML = results.length
      ? `<div class="suggest__hint">${ed.noPin ? 'Vyber, která to je – polohu doplním sám.' : 'Je to některý z těchto podniků? Špendlík se posune na přesné místo.'}</div>` +
        results.map((r, i) => `<button type="button" class="suggest__item" data-i="${i}" style="animation-delay:${i * 30}ms">
          <span class="suggest__name">${esc(r.name)}</span>
          <span class="suggest__meta">${esc(r.address || r.type || '')}${r.address ? ' · ' : ''}${fmtDist(r.dist)} ${ed.noPin ? (state.pos ? 'od tebe' : 'od středu mapy') : 'od špendlíku'}</span>
        </button>`).join('')
      : ed.noPin
        ? '<div class="suggest__hint">V mapových datech jsem nic nenašel. Zkus jiný název, vlož odkaz z Google Map, nebo ji umísti ručně.</div>'
        : '<div class="suggest__hint">V mapových datech nic takového poblíž není. Nevadí, špendlík zůstane, kde jsi ho dal(a).</div>';
  } catch {
    if (token === ed.token) box.innerHTML = '';
  }
}

function pickPlace(r) {
  const ed = state.editing;
  if (!ed || !r) return;
  const f = $('#editForm');
  const moved = distance({ lat: ed.lat, lng: ed.lng }, r);
  ed.lat = r.lat;
  ed.lng = r.lng;
  ed.picked = r;
  f.querySelector('[name="name"]').value = r.name;
  if (r.type) f.querySelectorAll('[name="type"]').forEach(i => { i.checked = i.value === r.type; });
  $('#suggest').innerHTML = '';
  const info = $('#pinInfo');
  info.hidden = false;
  info.innerHTML = `<span class="pin-info__dot"></span>${esc(r.address || r.name)}${ed.noPin ? ' · poloha nalezena ✓' : moved > 15 ? ` · špendlík posunut o ${fmtDist(moved)}` : ' · špendlík sedí'}`;
  ed.located = true;
  checkDuplicate(r.name);
}

// Odkaz z Google Map: vytáhne polohu (a název) přímo z adresy, bez placeného rozhraní Googlu.
function parseGmapsLink(raw) {
  const s = String(raw || '').trim();
  if (!/^https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(s)) return null;
  if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(s)) return { short: true };
  let lat, lng;
  const d = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  const at = s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const q = s.match(/[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  const m = d || q || at;
  if (m) { lat = Number(m[1]); lng = Number(m[2]); }
  let name = '';
  const pl = s.match(/\/maps\/place\/([^/@?]+)/);
  if (pl) { try { name = decodeURIComponent(pl[1].replace(/\+/g, ' ')).trim(); } catch { /* nic */ } }
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return name ? { name } : null;
  return { lat, lng, name: name.slice(0, 60) };
}
// Adresa → poloha (Photon / OpenStreetMap, zdarma). Okolí posíláme jen hrubě (~1 km).
async function geocodeAddress(text) {
  const near = coarse(state.pos || (map ? map.getCenter() : { lat: 50.08, lng: 14.43 }));
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&lat=${near.lat}&lon=${near.lng}&limit=1`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('photon ' + res.status);
  const f = (await res.json()).features?.[0];
  if (!f) return null;
  const pr = f.properties;
  const street = [pr.street || (pr.osm_key === 'highway' ? pr.name : ''), pr.housenumber].filter(Boolean).join(' ');
  return {
    lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0],
    label: [street || pr.name, pr.city || pr.town || pr.village || pr.locality].filter(Boolean).join(', '),
    exact: !!pr.housenumber || !['city', 'town', 'village', 'county', 'state', 'country', 'postcode'].includes(pr.osm_value),
  };
}
// Web hospody → najdeme ji v OpenStreetMap podle uvedeného webu a vyplníme, co tam je:
// název, typ, poloha, zahrádka, jídlo, kouření, šipky a piva od pivovaru. Ceny zůstávají na skvadře.
async function useWebsite(url, warn) {
  const ed = state.editing;
  const info = $('#pinInfo');
  const f = $('#editForm');
  let host;
  try { host = new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { warn('Tenhle odkaz nějak nečtu.'); return; }
  if (/(facebook|instagram|tiktok|google|goo\.gl|seznam|mapy\.cz|tripadvisor|restu\.cz)\b/.test(host)) {
    warn('Z odkazu na Facebook, Instagram nebo katalog hospodu nevyčtu. Vlož její vlastní web, adresu, nebo ji umísti ručně.');
    return;
  }
  info.hidden = false;
  info.innerHTML = `<span class="pin-info__dot"></span>Hledám hospodu podle webu ${esc(host)}…`;
  const re = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const q = `[out:json][timeout:25];(nwr["website"~"${re}",i](47.7,12.0,51.1,22.6);nwr["contact:website"~"${re}",i](47.7,12.0,51.1,22.6););out center tags 5;`;
  let el;
  try {
    const res = await fetch(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout?.(30000) });
    if (!res.ok) throw new Error('overpass ' + res.status);
    const list = (await res.json()).elements || [];
    el = list.find(x => x.tags?.amenity && OSM_TYPES[x.tags.amenity]) || list.find(x => x.tags?.name);
  } catch { warn('Hledání podle webu teď nejde. Zkus to za chvíli, napiš adresu, nebo ji umísti ručně.'); return; }
  if (state.editing !== ed) return;
  if (!el) { warn(`Hospodu s webem ${esc(host)} jsem v mapových datech nenašel. Napiš sem její adresu, třeba „Nerudova 2, Ústí nad Labem“.`); return; }
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
  const filled = [];
  if (t.name && !f.name.value.trim()) { f.name.value = t.name.slice(0, 60); filled.push('název'); }
  const type = OSM_TYPES[t.amenity];
  if (type) { const r = f.querySelector(`[name="type"][value="${type}"]`); if (r) { r.checked = true; filled.push('typ'); } }
  const tag = (name, on) => { const c = f.querySelector(`[name="tags"][value="${name}"]`); if (c && on) { c.checked = true; filled.push(name.toLowerCase()); } };
  tag('Zahrádka', t.outdoor_seating === 'yes' || t.beer_garden === 'yes');
  tag('Jídlo', t.food === 'yes' || !!t.cuisine || t.amenity === 'restaurant');
  tag('Kuřácká', t.smoking === 'yes' || t.smoking === 'separated');
  tag('Nekuřácká', t.smoking === 'no' || t.smoking === 'outside');
  tag('Šipky', /darts/.test(t.sport || '') || t.darts === 'yes');
  const beers = String(t.brewery || '').split(';').map(s => s.trim()).filter(s => s && !/^(various|yes|no)$/i.test(s)).slice(0, 6);
  if (beers.length) {
    const rows = $('#tapRows', f);
    const empty = [...rows.querySelectorAll('[name="beer"]')].every(i => !i.value.trim());
    if (empty) {
      rows.innerHTML = '';
      beers.forEach(b => rows.append(tapRow({ beer: b, size: 0.5, price: '' })));
      filled.push('piva');
    }
  }
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    ed.lat = lat; ed.lng = lng; ed.located = true; ed.picked = null;
    filled.push('poloha');
  }
  const addr = [[t['addr:street'] || t['addr:place'], t['addr:housenumber'] || t['addr:conscriptionnumber']].filter(Boolean).join(' '), t['addr:city']].filter(Boolean).join(', ');
  info.innerHTML = `<span class="pin-info__dot"></span>Podle webu ✓ ${esc(t.name || host)}${addr ? ' · ' + esc(addr) : ''}<br><small>Vyplnil jsem: ${esc(filled.join(', ') || 'nic navíc')}. Ceny doplň, ty na webech nebývají.</small>`;
  $('#suggest').innerHTML = '';
  checkDuplicate(f.name.value);
  haptic(10);
}
async function useGmapsLink(value) {
  const ed = state.editing;
  const info = $('#pinInfo');
  if (!ed || !info) return;
  if (!value.trim()) return;
  const f = $('#editForm');
  const warn = msg => { info.hidden = false; info.innerHTML = `<span class="pin-info__dot pin-info__dot--warn"></span>${msg}`; };
  if (/^(www\.)?[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(value.trim())) value = 'https://' + value.trim(); // „ukocoura.cz“ bez https
  const hasUrl = /https?:\/\//i.test(value);
  const r = hasUrl ? parseGmapsLink(value.match(/https?:\/\/\S+/i)[0]) : null;
  // Sdílení z appky Google Map na mobilu dá „Název\nAdresa\nhttps://maps.app.goo.gl/…“ – krátký
  // odkaz přečíst nejde, ale název a adresu z textu ano. Bez odkazu je to rovnou adresa.
  if (!hasUrl || r?.short) {
    const lines = value.replace(/https?:\/\/\S+/gi, '').split(/\n+/).map(s => s.trim()).filter(Boolean);
    if (lines.length > 1 && !/\d/.test(lines[0]) && !f.name.value.trim()) f.name.value = lines[0].slice(0, 60);
    const addr = (lines.length > 1 ? lines.slice(1) : lines).join(', ');
    if (addr.length < 4) {
      warn(r?.short ? 'Z krátkého odkazu polohu nevyčtu. Napiš sem adresu, třeba „Nerudova 2, Ústí nad Labem“.' : 'Napiš celou adresu, třeba „Nerudova 2, Ústí nad Labem“.');
      return;
    }
    info.hidden = false;
    info.innerHTML = '<span class="pin-info__dot"></span>Hledám adresu…';
    try {
      const g = await geocodeAddress(addr);
      if (state.editing !== ed) return;
      if (!g) { warn('Tuhle adresu jsem nenašel. Zkus ji napsat i s městem, nebo hospodu umísti ručně na mapě.'); return; }
      ed.lat = g.lat; ed.lng = g.lng; ed.located = true; ed.picked = null;
      info.innerHTML = g.exact
        ? `<span class="pin-info__dot"></span>Poloha podle adresy ✓ · ${esc(g.label)}`
        : `<span class="pin-info__dot pin-info__dot--warn"></span>Našel jsem jen město (${esc(g.label)}). Doplň ulici s číslem, ať to kámoš najde.`;
      if (!g.exact) ed.located = false;
      $('#suggest').innerHTML = '';
      checkDuplicate(f.name.value);
    } catch { warn('Hledání adresy teď nejde (jsi offline?). Hospodu můžeš umístit ručně na mapě.'); }
    return;
  }
  info.hidden = false;
  if (!r) { await useWebsite(value.match(/https?:\/\/\S+/i)[0], warn); return; }
  if (r.name && !f.name.value.trim()) f.name.value = r.name;
  if (!Number.isFinite(r.lat)) { info.innerHTML = '<span class="pin-info__dot pin-info__dot--warn"></span>V odkazu chybí poloha. Zkus odkaz přímo na místo (s @ a čísly).'; return; }
  ed.lat = r.lat; ed.lng = r.lng; ed.located = true; ed.picked = null;
  info.innerHTML = `<span class="pin-info__dot"></span>Poloha z Google Map ✓${r.name ? ' · ' + esc(r.name) : ''}`;
  $('#suggest').innerHTML = '';
  checkDuplicate(f.name.value);
}

/* ---------- Kontrola poloh všech hospod (správce) ---------- */
async function checkPositions() {
  closeProfileMenu();
  const pubs = [...(state.pubs || [])];
  const body = $('#checkBody');
  const found = [];
  let missing = 0;
  openModal('checker');
  const bar = () => `<div class="progress"><i style="width:${(done / pubs.length) * 100}%"></i></div>`;
  let done = 0;
  for (const p of pubs) {
    body.innerHTML = `<p class="lead">Porovnávám s mapovými daty… ${done + 1}/${pubs.length}</p>${bar()}<p class="fine">${esc(p.name)}</p>`;
    try {
      let m = bestMatch(p.name, await osmSearch(p.name, p, { limit: 10, radius: 1500 }));
      const core = coreName(p.name);
      if (!m && core && core !== norm(p.name)) {
        await new Promise(r => setTimeout(r, 1100));
        m = bestMatch(p.name, await osmSearch(core, p, { limit: 10, radius: 1500 }));
      }
      if (!m) missing++;
      else if (distance(p, m) > 40) found.push({ p, m, d: distance(p, m) });
    } catch { missing++; }
    done++;
    if (!$('#checker').classList.contains('open')) return; // zavřeno uprostřed
    await new Promise(r => setTimeout(r, 1100)); // šetrně k bezplatné službě
  }
  found.sort((a, b) => b.d - a.d);
  body.innerHTML = `
    <p class="lead">${found.length
      ? `U ${found.length} ${plural(found.length, 'hospody', 'hospod', 'hospod')} je v mapových datech jiná poloha.`
      : 'Všechny nalezené hospody sedí.'}</p>
    ${found.map((x, i) => `<div class="check-row" data-i="${i}">
      <div><strong>${esc(x.p.name)}</strong><span class="muted">V mapě „${esc(x.m.name)}“${x.m.address ? ', ' + esc(x.m.address) : ''} · o ${fmtDist(x.d)} jinde</span></div>
      <div class="row"><button class="btn btn--ghost" data-show="${i}">Ukázat</button><button class="btn" data-move="${i}">Přesunout</button></div>
    </div>`).join('')}
    ${missing ? `<p class="fine">${missing} ${plural(missing, 'hospodu', 'hospody', 'hospod')} mapová data neznají, ty zůstávají beze změny.</p>` : ''}`;
  body.onclick = async e => {
    const mv = e.target.closest('[data-move]'), sh = e.target.closest('[data-show]');
    if (sh) {
      const x = found[Number(sh.dataset.show)];
      closeModal('checker');
      openDetail(x.p.id);
      new maplibregl.Popup({ closeButton: true, className: 'peek', offset: 10 })
        .setLngLat([x.m.lng, x.m.lat]).setHTML(`<div class="peek__name">${esc(x.m.name)}</div><div class="peek__hint">Poloha podle OpenStreetMap</div>`).addTo(map);
      return;
    }
    if (!mv) return;
    const x = found[Number(mv.dataset.move)];
    mv.disabled = true;
    try {
      await store.updatePub(x.p.id, { lat: x.m.lat, lng: x.m.lng });
      mv.closest('.check-row').classList.add('done');
      mv.textContent = 'Přesunuto';
    } catch (err) { fail(err); mv.disabled = false; }
  };
}

function tapRow(t) {
  const row = document.createElement('div');
  row.className = 'taprow';
  row.innerHTML = `
    <input class="input" name="beer" list="beers" maxlength="40" placeholder="Pivo" value="${esc(t.beer)}" aria-label="Pivo">
    <select class="input" name="size" aria-label="Objem">${SIZES.map(s => `<option value="${s}"${Number(t.size) === s ? ' selected' : ''}>${fmtSize(s)}</option>`).join('')}</select>
    <input class="input" name="price" type="number" inputmode="numeric" min="1" max="500" placeholder="Kč" value="${esc(t.price)}" aria-label="Cena v Kč">
    <button type="button" class="iconbtn" aria-label="Odebrat pivo"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
  row.querySelector('button').onclick = () => row.remove();
  return row;
}

async function saveEditor(e) {
  e.preventDefault();
  const f = e.target, ed = state.editing, uid = state.user.uid, now = Date.now();
  const taps = $$('.taprow', f)
    .map(r => ({
      beer: r.querySelector('[name="beer"]').value.trim(),
      size: Number(r.querySelector('[name="size"]').value),
      price: Number(r.querySelector('[name="price"]').value),
    }))
    .filter(t => t.beer && t.price > 0)
    .map(t => ed.old.find(o => o.beer === t.beer && o.size === t.size && o.price === t.price) || { ...t, by: uid, at: now });

  const data = {
    name: f.querySelector('[name="name"]').value.trim(),
    type: f.querySelector('[name="type"]:checked')?.value || 'Hospoda',
    tags: $$('[name="tags"]:checked', f).map(i => i.value),
    taps,
    note: f.querySelector('[name="note"]').value.trim(),
    quiz: (() => {
      if (!f.quizOn?.checked) return null;
      const days = $$('[name="quizDay"]:checked', f).map(i => Number(i.value));
      if (!days.length) return null;
      const m = String(f.quizLink.value || '').match(/hospodskykviz\.cz\/hospody\/([a-z0-9-]{1,90})/);
      return { days, time: f.quizTime.value || '19:00', ...(m ? { slug: m[1] } : {}) };
    })(),
    verifiedAt: now,
    verifiedBy: uid,
  };
  if (!data.name) return;
  if (!ed.id && ed.noPin && !ed.located) {
    const info = $('#pinInfo');
    info.hidden = false;
    info.innerHTML = '<span class="pin-info__dot pin-info__dot--warn"></span>Ještě nevím, kde to je. Vyber podnik z návrhů, vlož odkaz z Google Map, nebo ji umísti ručně.';
    info.scrollIntoView({ block: 'center', behavior: 'smooth' });
    haptic([20, 40, 20]);
    return;
  }

  const btn = $('#saveBtn', f);
  btn.disabled = true;
  try {
    if (ed.id) {
      await store.updatePub(ed.id, data);
      closeModal('editor');
      toast('Uloženo.');
    } else {
      const id = await store.addPub({ ...data, lat: ed.lat, lng: ed.lng, addedBy: uid, createdAt: now, ...(ed.picked ? { osm: ed.picked.id } : ed.osm ? { osm: ed.osm } : {}) });
      closeModal('editor');
      haptic([12, 50, 12]);
      toast('Hospoda je na mapě. Díky!');
      setTimeout(() => openDetail(id), 250);
    }
  } catch (err) {
    fail(err);
  } finally {
    btn.disabled = false;
  }
}

/* =========================================================
   Profil (rozbalovací) a onboarding
   ========================================================= */
function paintSwatches(container, selected, onPick) {
  container.innerHTML = COLORS.map(c => `<button type="button" class="swatch" style="--c:${c}" data-color="${c}" aria-pressed="${c === selected}" aria-label="Barva"></button>`).join('');
  container.onclick = e => {
    const b = e.target.closest('.swatch');
    if (!b) return;
    container.querySelectorAll('.swatch').forEach(s => s.setAttribute('aria-pressed', s === b));
    onPick(b.dataset.color);
  };
}

function openProfileMenu() {
  const menu = $('#profileMenu');
  const p = myProfile();
  $('#pmName').textContent = p.name || '';
  const st = statsFor(state.user?.uid);
  $('#pmStats').textContent = `${st.pubs} ${plural(st.pubs, 'přidaná hospoda', 'přidané hospody', 'přidaných hospod')}`;
  const r = rankFor(st.points);
  $('#pmRank').innerHTML = `<span>${r.icon} ${esc(r.name)}</span><div class="progress"><i style="width:${Math.round(r.progress * 100)}%"></i></div>`;
  $('#pmAvatar').outerHTML = avatarHtml(state.user?.uid, 'avatar--lg', p).replace('<span class="avatar', '<span id="pmAvatar" class="avatar');
  $('#adminBtn').hidden = !isAdmin();
  const pend = isAdmin() ? Object.keys(state.profiles).filter(isPending).length : 0;
  $('#adminBtn').innerHTML = `👑 Správa webu${pend ? ` <span class="count-badge">${pend}</span>` : ''}`;
  const inc = incomingRequests().length;
  $('#profileBtn').innerHTML = inc ? `Můj profil <span class="count-badge">${inc}</span>` : 'Můj profil';
  const unread = unreadChats().length;
  $('#chatsBtn').innerHTML = `💬 Zprávy${unread ? ` <span class="count-badge">${unread}</span>` : ''}`;
  menu.classList.remove('closing');
  if (menu.hidden) pushLayer({ type: 'menu' });
  menu.hidden = false;
  $('#meBtn').setAttribute('aria-expanded', 'true');
}
function closeProfileMenu(fromHistory) {
  const menu = $('#profileMenu');
  if (menu.hidden || menu.classList.contains('closing')) return;
  if (fromHistory !== true) dropLayer(l => l.type === 'menu');
  menu.classList.add('closing');
  $('#meBtn').setAttribute('aria-expanded', 'false');
  setTimeout(() => { menu.hidden = true; menu.classList.remove('closing'); }, 160);
}

async function saveProfile(name, color, isNew, extra = {}) {
  const data = { name: name.trim(), color: safeColor(color), ...extra };
  if (!data.name) return false;
  if (isNew) data.createdAt = Date.now();
  await store.saveProfile(state.user.uid, data);
  state.profile = { ...state.profile, ...data };
  renderAvatar();
  if (state.pubs) render();
  return true;
}

function openOnboarding(user) {
  show('onboard');
  const f = $('#onboardForm');
  const taken = Object.values(state.profiles).map(x => x.color);
  f.dataset.color = COLORS.find(c => !taken.includes(c) && c !== '#A0522D') || COLORS[0];
  f.querySelector('[name="name"]').value = (user.name || '').split(' ')[0];
  $('#obPhotoRow').hidden = !safePhoto(user.photo);
  paintSwatches($('#obSwatches'), f.dataset.color, c => { f.dataset.color = c; });
  f.onsubmit = async e => {
    e.preventDefault();
    try {
      const extra = {};
      const bio = f.bio.value.trim().slice(0, 160);
      if (bio) extra.bio = bio;
      if (safePhoto(user.photo) && f.usePhoto.checked) extra.photo = safePhoto(user.photo);
      if (await saveProfile(f.querySelector('[name="name"]').value, f.dataset.color, true, extra)) enterApp();
    } catch (err) { fail(err); }
  };
}

/* =========================================================
   Lidé: profilovky, hodnosti, odznaky
   ========================================================= */
const NAME_COOLDOWN = 30 * 86400000; // přezdívka max 1× za 30 dní
const RANKS = [
  { min: 0, name: 'Pacholek u výčepu', icon: '🌱' },
  { min: 10, name: 'Štamgast', icon: '🍺' },
  { min: 40, name: 'Úderník výčepu', icon: '⚒️' },
  { min: 100, name: 'Zasloužilý pivař', icon: '⭐' },
  { min: 250, name: 'Hrdina pivní práce', icon: '👑' },
];
const POINTS = { pub: 10, verify: 3, rating: 2, food: 2 };
const ACHIEVEMENTS = [
  { icon: '🍺', name: 'První hospoda', desc: 'Přidej první hospodu', test: s => s.pubs >= 1 },
  { icon: '🗺️', name: 'Pětiletka', desc: 'Přidej 5 hospod', test: s => s.pubs >= 5 },
  { icon: '🏆', name: 'Plán splněn na 150 %', desc: 'Přidej 15 hospod', test: s => s.pubs >= 15 },
  { icon: '✅', name: 'Brigádník', desc: 'Ověř ceny ve 3 cizích hospodách', test: s => s.verified >= 3 },
  { icon: '🎖️', name: 'Kurátor výčepu', desc: 'Starej se o hospodu nejvíc ze skvadry', test: s => s.curated >= 1 },
  { icon: '⭐', name: 'Kritik', desc: 'Ohodnoť 5 hospod', test: s => s.rated >= 5 },
  { icon: '🍽️', name: 'Labužník', desc: 'Zapiš 3 jídla', test: s => s.foods >= 3 },
  { icon: '🏅', name: 'Zakladatel', desc: 'Položil základy mapy', test: (s, p) => !!p.founder, secret: true },
  { icon: '🍺', name: 'Chábr', desc: 'Ověřený chábr', test: (s, p) => p.role === 'chabr' || p.role === 'owner', secret: true },
  { icon: '👑', name: 'Majitel', desc: 'Spravuje Zaplout', test: (s, p) => p.role === 'owner', secret: true },
];

// Bezpečná profilovka: jen zmenšený obrázek uložený u nás, nebo fotka z Google účtu.
const safePhoto = u => (typeof u === 'string'
  && (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u) || /^https:\/\/lh3\.googleusercontent\.com\/[^"'\s<>()]+$/.test(u)) ? u : '');
function avatarHtml(uid, cls = '', profile) {
  const p = profile || profileOf(uid);
  const photo = safePhoto(p.photo);
  return `<span class="avatar ${cls}${photo ? ' has-photo' : ''}${p.role === 'owner' ? ' is-owner' : ''}" style="--c:${safeColor(p.color)}">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc(initial(p.name))}${crownHtml(p)}</span>`;
}
// Korunka nad profilovkou majitele (truffyx).
const crownHtml = p => (p?.role === 'owner' ? '<i class="crown" title="Majitel Zaplout" aria-label="Majitel">👑</i>' : '');

let globalStats = null;
/* ---------- Kurátor výčepu (rajonizace) ----------
   Každá hospoda má svého štamgasta, který se o ni stará nejvíc: ověřuje ceny, hodnotí, zapisuje
   jídla, chodí tam na akce. Kdo nasbírá nejvíc (aspoň CURATOR_MIN), je Kurátor výčepu. */
const CURATOR_MIN = 4;
function curatorScores(p) {
  const s = new Map();
  const add = (u, n) => { if (u && !isBannedUid(u)) s.set(u, (s.get(u) || 0) + n); };
  add(p.addedBy, 1);
  add(p.verifiedBy, 3);
  if (globalStats) {
    for (const r of globalStats.ratings) if (r.pubId === p.id && RATINGS.some(c => r[c.key])) add(r.uid, 2);
    const food = {};
    for (const f of globalStats.food) if (f.pubId === p.id && (food[f.by] = (food[f.by] || 0) + 1) <= 2) add(f.by, 1);
  }
  const ev = {};
  for (const e of state.events || []) if (e.pubId === p.id) for (const u of e.going || []) if ((ev[u] = (ev[u] || 0) + 1) <= 3) add(u, 1);
  return s;
}
function curatorOf(p) {
  if (!p) return null;
  const best = [...curatorScores(p)].sort((a, b) => b[1] - a[1] || (a[0] === p.verifiedBy ? -1 : b[0] === p.verifiedBy ? 1 : 0))[0];
  return best && best[1] >= CURATOR_MIN ? { uid: best[0], score: best[1] } : null;
}
const curatedBy = uid => (state.pubs || []).filter(p => curatorOf(p)?.uid === uid);

/* ---------- Nástěnka úderníků ----------
   Počítá přínos pro skvadru (hospody, ověřené ceny, hodnocení, jídla) – nikdy ne vypitá piva. */
function monthScores(ts = Date.now()) {
  const d = new Date(ts), from = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), to = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  const inM = t => t >= from && t < to;
  const s = new Map();
  const add = (u, n) => { if (u && u !== 'simon' && !isBannedUid(u) && state.profiles[u]) s.set(u, (s.get(u) || 0) + n); };
  for (const p of state.pubs || []) {
    if (inM(p.createdAt)) add(p.addedBy, POINTS.pub);
    if (inM(p.verifiedAt)) add(p.verifiedBy, POINTS.verify);
  }
  if (globalStats) {
    for (const r of globalStats.ratings) if (inM(r.at) && RATINGS.some(c => r[c.key])) add(r.uid, POINTS.rating);
    for (const f of globalStats.food) if (inM(f.createdAt)) add(f.by, POINTS.food);
  }
  return [...s].sort((a, b) => b[1] - a[1]);
}
function boardHtml() {
  const month = monthScores();
  const all = Object.keys(state.profiles).filter(u => u !== 'simon' && !isBannedUid(u))
    .map(u => [u, statsFor(u).points]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const mName = new Date().toLocaleDateString('cs-CZ', { month: 'long' });
  const top = month[0];
  return `<section class="board" aria-label="Nástěnka úderníků">
    <div class="board__head"><span>📌 Nástěnka úderníků</span><small>${esc(mName)} ${new Date().getFullYear()}</small></div>
    ${top ? `<button class="board__hero" data-profile="${esc(top[0])}">
        ${avatarHtml(top[0])}
        <span><small>⚒️ Úderník měsíce</small><b>${esc(nameOf(top[0]))}</b><em>plán splněn: ${top[1]} b.</em></span>
      </button>` : `<p class="board__empty">Úderník měsíce zatím není. Ověř ceny v pár hospodách a nástěnka je tvoje.</p>`}
    ${month.length > 1 ? `<ol class="board__list">${month.slice(1, 5).map(([u, n], i) => `<li><button data-profile="${esc(u)}"><span>${i + 2}.</span><b>${esc(nameOf(u))}</b><em>${n} b.</em></button></li>`).join('')}</ol>` : ''}
    ${all.length ? `<p class="board__all">Za celou dobu: ${all.map(([u, n]) => `<button class="linkbtn" data-profile="${esc(u)}">${rankFor(n).icon} ${esc(nameOf(u))}</button>`).join(' · ')}</p>` : ''}
    <p class="board__rules">Body za přínos pro skvadru: hospoda ${POINTS.pub}, ověření ceny ${POINTS.verify}, hodnocení ${POINTS.rating}, jídlo ${POINTS.food}. Piva se nepočítají.</p>
  </section>`;
}

async function loadGlobalStats(force) {
  if (globalStats && !force && Date.now() - globalStats.at < 60000) return globalStats;
  const [ratings, food] = await Promise.all([store.getAllRatings().catch(() => []), store.getAllFood().catch(() => [])]);
  globalStats = { ratings, food, at: Date.now() };
  return globalStats;
}
function statsFor(uid) {
  const all = state.pubs || [];
  const pubList = all.filter(p => p.addedBy === uid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const verified = all.filter(p => p.verifiedBy === uid && p.addedBy !== uid).length;
  const rated = globalStats ? globalStats.ratings.filter(r => r.uid === uid && RATINGS.some(c => r[c.key])).length : 0;
  const foods = globalStats ? globalStats.food.filter(f => f.by === uid).length : 0;
  const points = pubList.length * POINTS.pub + verified * POINTS.verify + rated * POINTS.rating + foods * POINTS.food;
  return { pubs: pubList.length, pubList, verified, rated, foods, points, get curated() { return curatedBy(uid).length; } };
}
/* ---------- Seznamka štamgastů: kam kdo chodí a co máte společného ----------
   „Kam chodí“ skládáme z toho, co člověk v appce dělá: přidal, ověřil cenu, hodnotil, zapsal jídlo,
   šel na akci, dal „jsem tady“. Čím víc stop, tím spíš je to jeho hospoda. */
function favPubsOf(uid) {
  const score = new Map();
  const add = (id, n, why) => { if (!id || !pubById(id)) return; const s = score.get(id) || { n: 0, why: new Set() }; s.n += n; s.why.add(why); score.set(id, s); };
  for (const p of state.pubs || []) {
    if (p.addedBy === uid) add(p.id, 1, 'přidal(a)');
    if (p.verifiedBy === uid) add(p.id, 2, 'ověřil(a) ceny');
  }
  if (globalStats) {
    for (const r of globalStats.ratings) if (r.uid === uid) add(r.pubId, 2, 'hodnotil(a)');
    for (const f of globalStats.food) if (f.by === uid) add(f.pubId, 1, 'zapsal(a) jídlo');
  }
  for (const e of state.events || []) if (e.going?.includes(uid)) add(e.pubId, 3, 'chodí na akce');
  const c = checkinOf(uid);
  if (c) add(c.pubId, 3, 'teď tam je');
  return [...score].map(([id, s]) => ({ p: pubById(id), n: s.n, why: [...s.why] })).sort((a, b) => b.n - a.n);
}
function commonWith(uid) {
  const me = state.user?.uid;
  if (!me || uid === me) return { items: [], score: 0 };
  const a = new Set((myProfile().beers || []).map(b => b.toLowerCase()));
  const beers = (profileOf(uid).beers || []).filter(b => a.has(String(b).toLowerCase()));
  const mineFav = new Set(favPubsOf(me).slice(0, 12).map(x => x.p.id));
  const pubs = favPubsOf(uid).slice(0, 12).filter(x => mineFav.has(x.p.id)).map(x => x.p);
  // Stejná hodnost/typ podniků: oblíbený typ hospody (podle toho, kam chodí).
  const typeOf = list => { const m = {}; for (const x of list.slice(0, 8)) m[x.p.type] = (m[x.p.type] || 0) + x.n; return Object.entries(m).sort((x, y) => y[1] - x[1])[0]?.[0]; };
  const t1 = typeOf(favPubsOf(me)), t2 = typeOf(favPubsOf(uid));
  const sameType = t1 && t1 === t2 ? t1 : null;
  const items = [
    ...(beers.length ? [`🍺 oba pijete ${beers.slice(0, 2).join(' a ')}`] : []),
    ...(pubs.length ? [`🏠 společná hospoda: ${pubs.slice(0, 2).map(p => p.name).join(' a ')}`] : []),
    ...(sameType ? [`🍻 oba nejradši ${sameType === 'Bar' ? 'bary' : sameType === 'Pivnice' ? 'pivnice' : sameType === 'Restaurace' ? 'restaurace' : 'hospody'}`] : []),
  ];
  return { items, beers, pubs, score: beers.length * 2 + pubs.length * 3 + (sameType ? 1 : 0) };
}
// Návrhy lidí z party, se kterými máš něco společného (a ještě nejste maníci).
function suggestPeople(limit = 3) {
  const me = state.user?.uid;
  if (!me) return [];
  return Object.keys(state.profiles)
    .filter(u => u !== me && u !== 'simon' && !isBannedUid(u) && friendRel(u) === 'none')
    .map(u => ({ u, c: commonWith(u) }))
    .filter(x => x.c.score > 0)
    .sort((a, b) => b.c.score - a.c.score)
    .slice(0, limit);
}
function rankFor(points) {
  let r = RANKS[0];
  for (const x of RANKS) if (points >= x.min) r = x;
  const next = RANKS.find(x => x.min > points);
  return { ...r, next, progress: next ? (points - r.min) / (next.min - r.min) : 1 };
}
const myProfile = () => ({ ...profileOf(state.user?.uid), ...state.profile });
function nameLockLeft(p) {
  if (isAdmin() || !p.nameChangedAt) return 0;
  return Math.max(0, p.nameChangedAt + NAME_COOLDOWN - Date.now());
}

// Zmenšení obrázku v prohlížeči (fotka z telefonu má klidně 5 MB, do databáze jdou desítky kB).
async function compressImage(file, maxSide, maxChars) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  }
  const w = src.width, h = src.height, k = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  let q = 0.84, url;
  do { url = c.toDataURL('image/jpeg', q); q -= 0.08; } while (url.length > maxChars && q > 0.3);
  if (url.length > maxChars) throw Object.assign(new Error('too-big'), { code: 'too-big' });
  return url;
}
async function compressSquare(file, side, maxChars) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const m = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = c.height = side;
  c.getContext('2d').drawImage(bmp, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, side, side);
  let q = 0.85, url;
  do { url = c.toDataURL('image/jpeg', q); q -= 0.1; } while (url.length > maxChars && q > 0.3);
  return url;
}

/* ---------- Profilová stránka ---------- */
async function openProfilePage(uid) {
  closeProfileMenu();
  setPage('profile', () => openProfilePage(uid));
  state.pageUid = uid;
  renderProfilePage();
  openModal('page');
  $('#pageBody').scrollTop = 0;
  await loadGlobalStats();
  if (state.page === 'profile' && state.pageUid === uid) renderProfilePage(true);
}

function renderProfilePage(keepForm) {
  const adderOpen = !!$('#pageBody .adder[open]');
  const uid = state.pageUid;
  const own = uid === state.user?.uid;
  const p = own ? myProfile() : profileOf(uid);
  const st = statsFor(uid);
  const rank = rankFor(st.points);
  const ach = ACHIEVEMENTS.filter(a => !a.secret || a.test(st, p));
  const lock = own ? nameLockLeft(p) : 0;
  const draft = keepForm && $('#profEdit') ? Object.fromEntries(new FormData($('#profEdit'))) : null;

  $('#pageBody').innerHTML = `<article class="prof">
    <header class="prof__hero" style="--c:${safeColor(p.color)}">
      <div class="prof__avatar">
        ${avatarHtml(uid, 'avatar--xl', p)}
        ${own ? `<label class="prof__cam" title="Změnit profilovou fotku" aria-label="Změnit profilovou fotku"><input type="file" accept="image/*" id="avatarInput" hidden>📷</label>` : ''}
      </div>
      <h2 class="prof__name">${esc(p.name || 'Neznámý')}</h2>
      <div class="prof__rank">${rank.icon} ${esc(rank.name)}${p.role === 'owner' ? ' <span class="prof__owner">👑 Majitel</span>' : ''}${p.role === 'chabr' || p.role === 'owner' ? ' <span class="prof__owner prof__chabr">🍺 Chábr</span>' : uid !== 'simon' && !isBannedUid(uid) ? ' <span class="prof__owner prof__stamgast">🪑 Štamgast</span>' : ''}${isBannedUid(uid) ? ' <span class="prof__owner prof__banned">Vyhozen</span>' : ''}${p.founder ? ' <span class="prof__owner">Zakladatel</span>' : ''}</div>
      ${p.bio ? `<p class="prof__bio">${esc(p.bio)}</p>` : own ? '<p class="prof__bio muted">Bio zatím prázdné. Napiš o sobě pár slov níž.</p>' : ''}
      <div class="prof__level">
        <div class="progress"><i style="width:${Math.round(rank.progress * 100)}%"></i></div>
        <span>${st.points} b. · ${rank.next ? `do „${esc(rank.next.name)}“ chybí ${rank.next.min - st.points} b.` : 'nejvyšší hodnost'}</span>
      </div>
      ${uid !== 'simon' && state.profiles[uid] ? (() => {
        const s = statusOf(uid), c = (own || friendIds().has(uid)) && checkinOf(uid);
        return `<p class="prof__status"><i class="st-dot st-dot--${s.key}"></i> ${esc(s.label)}${c ? ` · 📍 <button class="linkbtn" data-gopub="${esc(c.pubId)}">zaplul(a): ${esc(pubById(c.pubId).name)}</button>` : ''}</p>`;
      })() : ''}
      <p class="fine">${st.pubs === 0 ? 'Zatím nepřidal(a) žádnou hospodu. ' : ''}${p.createdAt ? 'Na mapě od ' + fmtDate(p.createdAt) : ''}</p>
      ${!own && uid !== 'simon' && state.profiles[uid] ? `<div class="prof__friend">${friendButtons(uid)}</div>` : ''}
    </header>

    ${!own && state.user && !isGuest() ? (() => {
      const c = commonWith(uid);
      return c.items.length ? `<section class="common">
        <span class="label">Co máte společného</span>
        <ul>${c.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
        ${friendRel(uid) === 'none' ? '<small class="muted">Přidej si ho mezi maníky – třeba se potkáte u piva naživo.</small>' : ''}
      </section>` : '';
    })() : ''}

    ${(() => {
      const cur = curatedBy(uid);
      if (!cur.length) return '';
      return `<section class="section">
        <div class="section__head"><span class="label">🎖️ Kurátor výčepu</span><span class="muted">${cur.length} ${plural(cur.length, 'hospoda', 'hospody', 'hospod')}</span></div>
        <div class="minilist">${cur.map(p => `<button class="minilist__item" data-open-pub="${esc(p.id)}"><span>${esc(p.name)}</span><span class="muted">${esc(shownPrice(p) || 'cena chybí')}</span></button>`).join('')}</div>
      </section>`;
    })()}

    ${(() => {
      const fav = favPubsOf(uid).slice(0, 5);
      if (!fav.length) return '';
      return `<section class="section">
        <div class="section__head"><span class="label">🏠 ${own ? 'Kam nejvíc chodím' : 'Kam nejvíc chodí'}</span><span class="muted">podle aktivity</span></div>
        <div class="minilist">${fav.map((x, i) => `<button class="minilist__item fav" data-open-pub="${esc(x.p.id)}"><span>${i === 0 ? '🥇 ' : ''}${esc(x.p.name)}</span><span class="muted">${esc(x.why.slice(0, 2).join(', '))}</span></button>`).join('')}</div>
      </section>`;
    })()}

    <div class="stats">
      <div class="stat"><b>${st.pubs}</b><span>${plural(st.pubs, 'hospoda', 'hospody', 'hospod')}</span></div>
      <div class="stat"><b>${st.verified}</b><span>ověření</span></div>
      <div class="stat"><b>${globalStats ? st.rated : '…'}</b><span>hodnocení</span></div>
      <div class="stat"><b>${globalStats ? st.foods : '…'}</b><span>${plural(st.foods, 'jídlo', 'jídla', 'jídel')}</span></div>
    </div>
    <p class="fine prof__points">Body: hospoda ${POINTS.pub}, ověření ceny ${POINTS.verify}, hodnocení ${POINTS.rating}, jídlo ${POINTS.food}.</p>

    ${(() => {
      const beers = (p.beers || []).filter(b => typeof b === 'string');
      if (!own && !beers.length) return '';
      return `<section class="section">
        <div class="section__head"><span class="label">${own ? '⭐ Moje piva' : '⭐ Pije'}</span>${own ? '<button class="linkbtn" data-myb>Upravit</button>' : ''}</div>
        ${beers.length ? `<div class="fp__chips">${beers.map(b => `<span class="chip chip--flat">${esc(b)}</span>`).join('')}</div>`
          : '<p class="fine">Nastav si oblíbená piva – filtr „⭐ Moje piva“ ti pak ukáže jen hospody, kde je čepují.</p>'}
      </section>`;
    })()}

    ${own ? friendsSectionHtml() : ''}

    <section class="section">
      <div class="section__head"><span class="label">Odznaky</span><span class="muted">${ach.filter(a => a.test(st, p)).length}/${ach.length}</span></div>
      <div class="ach">${ach.map((a, i) => {
        const ok = a.test(st, p);
        return `<div class="ach__item${ok ? ' on' : ''}" style="animation-delay:${i * 30}ms" title="${esc(a.desc)}"><span class="ach__icon">${a.icon}</span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div>`;
      }).join('')}</div>
    </section>

    <section class="section">
      <div class="section__head"><span class="label">${own ? 'Moje hospody' : 'Přidané hospody'}</span><span class="muted">${st.pubs}</span></div>
      ${st.pubList.length ? `<div class="minilist">${st.pubList.slice(0, 30).map(x => `<button class="minilist__item" data-open-pub="${esc(x.id)}"><span>${esc(x.name)}</span><span class="muted">${esc(x.type)}${priceHtml(x) ? ' · ' + priceHtml(x) : ''}</span></button>`).join('')}</div>`
        : `<p class="fine">${own ? 'Zatím žádná. Klepni na „Přidat hospodu“ a staň se štamgastem.' : 'Zatím žádná.'}</p>`}
    </section>

    ${own ? `<section class="section">
      <div class="section__head"><span class="label">Upravit profil</span></div>
      <form id="profEdit" class="stack">
        <label class="field"><span class="label">Přezdívka</span>
          <input class="input" name="name" maxlength="24" required value="${esc(draft?.name ?? p.name ?? '')}"${lock ? ' readonly' : ''} autocomplete="nickname">
          <span class="fine">${lock ? `Přezdívku můžeš znovu změnit za ${Math.ceil(lock / 86400000)} ${plural(Math.ceil(lock / 86400000), 'den', 'dny', 'dní')}.` : 'Přezdívku jde měnit nejvýš jednou za 30 dní.'}</span>
        </label>
        <label class="field"><span class="label">Bio</span>
          <textarea class="input" name="bio" maxlength="160" rows="3" placeholder="Co piješ, kam chodíš, čím jsi proslul(a)…">${esc(draft?.bio ?? p.bio ?? '')}</textarea>
          <span class="fine" id="bioCount">${(draft?.bio ?? p.bio ?? '').length}/160</span>
        </label>
        <div class="field"><span class="label">Barva na mapě</span><div class="swatches" id="profSwatches"></div></div>
        <div class="field"><span class="label">Profilová fotka</span>
          <div class="row row--wrap">
            <label class="btn btn--ghost"><input type="file" accept="image/*" id="avatarInput2" hidden>Nahrát fotku</label>
            ${safePhoto(state.user?.photo) ? '<button type="button" class="btn btn--ghost" data-photo="google">Fotka z Google</button>' : ''}
            ${safePhoto(p.photo) ? '<button type="button" class="btn btn--ghost" data-photo="remove">Odebrat</button>' : ''}
          </div>
        </div>
        <button class="btn btn--big">Uložit profil</button>
      </form>
    </section>
    <div class="prof__foot">
      <button class="btn btn--ghost" data-go="activity">Aktivita</button>
      ${isAdmin() ? '<button class="btn btn--ghost" data-go="admin">👑 Správa webu</button>' : ''}
      <button class="linkbtn" data-go="logout">Odhlásit se</button>
    </div>` : ''}
  </article>`;

  if (adderOpen) $('#pageBody .adder')?.setAttribute('open', '');
  if (own) {
    const f = $('#profEdit');
    f.dataset.color = safeColor(draft?.color || p.color);
    paintSwatches($('#profSwatches'), f.dataset.color, c => { f.dataset.color = c; });
    f.bio.addEventListener('input', () => { $('#bioCount').textContent = `${f.bio.value.length}/160`; });
  }
}

async function saveProfilePage(e) {
  e.preventDefault();
  const f = e.target;
  const p = myProfile();
  const name = f.name.value.trim();
  const data = { name, bio: f.bio.value.trim().slice(0, 160), color: safeColor(f.dataset.color) };
  if (!name) return;
  if (name !== p.name) {
    if (nameLockLeft(p)) { toast('Přezdívku teď ještě změnit nejde.'); return; }
    data.nameChangedAt = Date.now();
  }
  if (isAdmin()) data.role = 'owner';
  try {
    await store.saveProfile(state.user.uid, data);
    state.profile = { ...state.profile, ...data };
    state.profiles[state.user.uid] = { ...profileOf(state.user.uid), ...data };
    renderAvatar();
    render();
    renderProfilePage();
    haptic(10);
    toast('Profil uložen.');
  } catch (err) { fail(err); }
}

async function setAvatar(file) {
  if (!file) return;
  try {
    const photo = await compressSquare(file, 256, 60000);
    await applyAvatar(photo);
  } catch (err) { console.error(err); toast('Tenhle obrázek se nepovedlo načíst.'); }
}
async function applyAvatar(photo) {
  await store.saveProfile(state.user.uid, { photo });
  state.profile = { ...state.profile, photo };
  state.profiles[state.user.uid] = { ...profileOf(state.user.uid), photo };
  renderAvatar();
  if (state.page === 'profile') renderProfilePage(true);
  toast(photo ? 'Profilovka nastavena.' : 'Profilovka odebrána.');
}

/* =========================================================
   Přátelé
   ========================================================= */
const friendDoc = uid => state.friends.find(f => f.users.includes(uid) && f.users.includes(state.user?.uid) && uid !== state.user?.uid);
function friendIds() {
  const me = state.user?.uid;
  return new Set(state.friends.filter(f => f.status === 'accepted').flatMap(f => f.users).filter(u => u !== me));
}
const incomingRequests = () => state.friends.filter(f => f.status === 'pending' && f.to === state.user?.uid);
function friendRel(uid) {
  const f = friendDoc(uid);
  if (!f) return 'none';
  if (f.status === 'accepted') return 'friends';
  return f.from === state.user?.uid ? 'out' : 'in';
}
// Psát zprávy můžou Chábři (a majitel). Štamgast tvoří akce a přidává se k nim.
const canChat = () => !isGuest() && (isAdmin() || ['chabr', 'owner'].includes(myProfile().role) || isChabr(state.user?.uid));
function friendButtons(uid) {
  const rel = friendRel(uid);
  const u = esc(uid);
  if (rel === 'friends') return `${canChat() && isChabr(uid) ? `<button class="btn btn--sm" data-chat="${u}">💬 Napsat</button>` : ''}<button class="btn btn--ghost btn--sm" data-friend="remove" data-uid="${u}" aria-label="Odebrat z maníků">✓ Maník</button>`;
  if (rel === 'out') return `<button class="btn btn--ghost btn--sm" data-friend="cancel" data-uid="${u}">Žádost odeslána · zrušit</button>`;
  if (rel === 'in') return `<button class="btn btn--sm" data-friend="accept" data-uid="${u}">Přijmout</button><button class="btn btn--ghost btn--sm" data-friend="decline" data-uid="${u}">Odmítnout</button>`;
  return `<button class="btn btn--sm" data-friend="add" data-uid="${u}">＋ Přidat mezi maníky</button>`;
}
async function friendAction(btn) {
  const uid = btn.dataset.uid, act = btn.dataset.friend, me = state.user.uid;
  const f = friendDoc(uid);
  const name = nameOf(uid);
  try {
    if (act === 'add') {
      // Když mi ten druhý už žádost poslal, rovnou ji přijmu.
      if (f && f.status === 'pending' && f.to === me) await store.acceptFriend(f.id);
      else if (!f) await store.requestFriend(me, uid);
      haptic(10);
      toast(f ? `${name} je teď tvůj maník.` : `Žádost pro ${name} odeslána.`);
    }
    if (act === 'accept' && f) { await store.acceptFriend(f.id); haptic([10, 40, 10]); toast(`${name} je teď tvůj maník. Na zdraví!`); }
    if ((act === 'decline' || act === 'cancel') && f) await store.removeFriend(f.id);
    if (act === 'remove' && f) {
      if (!(await confirmDialog(`Odebrat ${name} z maníků?`, 'Odebrat'))) return;
      await store.removeFriend(f.id);
    }
  } catch (err) { fail(err); }
}
function friendsSectionHtml() {
  const me = state.user?.uid;
  const inc = incomingRequests();
  const ids = [...friendIds()];
  const out = state.friends.filter(f => f.status === 'pending' && f.from === me);
  const others = Object.keys(state.profiles).filter(u => u !== me && u !== 'simon' && friendRel(u) === 'none' && !isBannedUid(u));
  const row = (uid, extra) => `<div class="friend">
      <button class="friend__who" data-profile="${esc(uid)}">${avatarHtml(uid, 'avatar--sm')}<span><b>${esc(nameOf(uid))}</b>${extra ? `<small class="muted">${extra}</small>` : ''}</span></button>
      <div class="friend__acts">${friendButtons(uid)}</div>
    </div>`;
  return `<section class="section">
    <div class="section__head"><span class="label">Maníci</span><span class="muted">${ids.length}</span></div>
    ${inc.length ? `<div class="friend-req"><span class="label">Chtějí být tví maníci</span>${inc.map(f => row(f.from, agoShort(f.at))).join('')}</div>` : ''}
    ${ids.length ? ids.map(u => row(u, rankFor(statsFor(u).points).name)).join('') : '<p class="fine">Zatím nikoho. Přidej si maníky a uvidíš jejich hospody a co dělají.</p>'}
    ${out.length ? out.map(f => row(f.to, 'čeká na potvrzení')).join('') : ''}
    ${others.length ? `<details class="adder"><summary>Přidat maníky <span class="muted">(${others.length})</span></summary>${others.map(u => row(u, rankFor(statsFor(u).points).name)).join('')}</details>` : ''}
  </section>`;
}

/* =========================================================
   Host: všechno jde vidět, ale ne měnit
   ========================================================= */
const GUEST_WHY = {
  add: 'Přidávat hospody můžou jen přihlášení chábři.',
  rate: 'Hodnotit trubky, obsluhu a další můžou jen přihlášení.',
  edit: 'Ceny a nabídku upravují jen přihlášení.',
  food: 'Jídla zapisují jen přihlášení.',
  photo: 'Fotky nahrávají jen přihlášení.',
  people: 'Kdo co přidal, maníky a zprávy uvidíš po přihlášení.',
  me: 'Profil, hodnosti a odznaky má jen přihlášený chábr.',
};
function needAccount(why) {
  if (!isGuest()) return false;
  closeProfileMenu();
  const banned = !!state.user?.banned;
  $('#ggTitle').textContent = banned ? 'Tady už nezaplouváš' : 'Na tohle potřebuješ účet';
  $('#ggText').textContent = banned
    ? 'Správce tě vyhodil. Mapu si můžeš dál prohlížet, ale přidávat, hodnotit a psát už ne.'
    : (GUEST_WHY[why] || 'Tohle umí jen přihlášení.') + ' Přihlášení přes Google zabere pár vteřin.';
  $('#ggLogin').hidden = banned;
  $('#ggLeave').textContent = banned ? 'Odhlásit se' : 'Zpět na úvod';
  openModal('guestGate');
  haptic(8);
  return true;
}

/* =========================================================
   Tipy: hospody v okolí, které na mapě ještě nemáme (OpenStreetMap)
   ========================================================= */
const OVERPASS = 'https://overpass-api.de/api/interpreter';
let nearbyFor = null;
// Kde hledat tipy: tam, kam se člověk zrovna dívá. Když je mapa u něj (do 2 km), bere se jeho poloha;
// když prohlíží jiné místo (Praha, cokoli ve světě), bere se střed mapy.
function tipRef() {
  const c = state.mapReady && map ? map.getCenter() : null;
  const center = c ? { lat: c.lat, lng: c.lng } : null;
  if (state.pos && (!center || distance(center, state.pos) < 2000)) return { at: state.pos, mine: true };
  if (center && map.getZoom() >= 12) return { at: center, mine: false };
  return null;
}
async function loadNearby(force) {
  const ref = tipRef();
  if (!ref || !state.pubs) { state.nearby = null; renderNearby(); return; }
  const at = ref.at;
  state.nearbyMine = ref.mine;
  // Soukromí: mapové službě posíláme jen hrubou oblast (~1 km), ne tvou přesnou polohu.
  const area = coarse(at);
  if (!force && nearbyFor && nearbyFor.lat === area.lat && nearbyFor.lng === area.lng) { renderNearby(); return; }
  nearbyFor = area;
  const q = `[out:json][timeout:15];nwr(around:2500,${area.lat},${area.lng})[amenity~"^(pub|bar|biergarten)$"][name];out center 80;`;
  try {
    const res = await fetch(OVERPASS, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    state.nearby = (data.elements || []).map(e => ({
      name: String(e.tags?.name || '').slice(0, 60),
      lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon,
      type: e.tags?.amenity === 'bar' ? 'Bar' : e.tags?.amenity === 'biergarten' ? 'Hospoda' : (/pivnic/i.test(e.tags?.name || '') ? 'Pivnice' : 'Hospoda'),
      osm: `${e.type}/${e.id}`,
    })).filter(x => x.name && Number.isFinite(x.lat) && Number.isFinite(x.lng));
  } catch (err) { console.warn('nearby', err); state.nearby = []; }
  renderNearby();
}
function nearbyTips() {
  const ref = tipRef();
  if (!state.nearby || !ref) return [];
  const known = state.pubs || [];
  const dismissed = JSON.parse(localStorage.getItem('zaplout-tips-hidden') || '[]');
  return state.nearby
    .filter(x => !dismissed.includes(x.osm))
    .filter(x => !known.some(p => p.osm === x.osm || distance(p, x) < 70 || (distance(p, x) < 400 && fuzzyMatch(norm(x.name), p.name))))
    .map(x => ({ ...x, d: distance(ref.at, x) }))
    .filter(x => x.d <= 1500)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
}
function renderNearby() {
  const el = $('#nearby');
  if (!el) return;
  const tips = nearbyTips();
  el.hidden = !tips.length;
  if (!tips.length) { el.innerHTML = ''; return; }
  const mine = tipRef()?.mine;
  el.innerHTML = `<div class="nearby__head"><span class="label">${mine ? '🧭 Poblíž tebe, ale ještě ne na mapě' : '🧭 Tady kolem, ale ještě ne na mapě'}</span><span class="muted">Znáš to?</span></div>
    ${tips.map((t, i) => `<div class="tip" style="animation-delay:${i * 50}ms">
      <div class="tip__txt"><b>${esc(t.name)}</b><span class="muted">${esc(t.type)} · ${mine ? fmtDist(t.d) : fmtDist(t.d) + ' od středu mapy'}</span></div>
      <a class="iconbtn tip__look" href="https://www.google.com/maps/search/${encodeURIComponent(t.name)}/@${t.lat},${t.lng},18z" target="_blank" rel="noopener" aria-label="Ukázat na Google Mapách">↗</a>
      <button class="btn btn--sm" data-tip="${i}">Přidat</button>
      <button class="iconbtn tip__x" data-tipx="${esc(t.osm)}" aria-label="Nezajímá mě">✕</button>
    </div>`).join('')}`;
  el.onclick = e => {
    const x = e.target.closest('[data-tipx]');
    if (x) {
      const hidden = JSON.parse(localStorage.getItem('zaplout-tips-hidden') || '[]');
      try { localStorage.setItem('zaplout-tips-hidden', JSON.stringify([...hidden, x.dataset.tipx].slice(-200))); } catch { /* nic */ }
      renderNearby();
      return;
    }
    const b = e.target.closest('[data-tip]');
    if (!b || needAccount('add')) return;
    const t = tips[Number(b.dataset.tip)];
    openEditor(null, { lat: t.lat, lng: t.lng });
    const f = $('#editForm');
    f.name.value = t.name;
    const r = f.querySelector(`[name="type"][value="${t.type}"]`);
    if (r) r.checked = true;
    state.editing.osm = t.osm;
    checkDuplicate(t.name);
  };
}

/* =========================================================
   Sdílení
   ========================================================= */
const isMobileOS = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
let shareData = null;
function openShare(data) {
  shareData = data;
  $('#shTitle').textContent = data.heading || 'Sdílet';
  $('#shSub').textContent = data.sub || '';
  $('#shMore').hidden = !navigator.share;
  closeProfileMenu();
  openModal('share');
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'absolute'; ta.style.left = '-9999px';
    document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}
async function doShare(kind) {
  const d = shareData;
  if (!d) return;
  const u = encodeURIComponent(d.url), msg = `${d.text} ${d.url}`, tx = encodeURIComponent(d.text);
  const go = url => window.open(url, '_blank', 'noopener');
  switch (kind) {
    case 'whatsapp': go(`https://wa.me/?text=${encodeURIComponent(msg)}`); break;
    case 'x': go(`https://x.com/intent/post?text=${tx}&url=${u}`); break;
    case 'telegram': go(`https://t.me/share/url?url=${u}&text=${tx}`); break;
    case 'messenger':
      if (isMobileOS()) location.href = `fb-messenger://share/?link=${u}`;
      else { await copyText(d.url); toast('Odkaz zkopírován – vlož ho do Messengeru.'); go('https://www.messenger.com/'); }
      break;
    case 'instagram':
      // Instagram neumí sdílet odkaz přímo: zkopírujeme ho a otevřeme zprávy.
      await copyText(d.url);
      toast('Odkaz zkopírován – vlož ho do zprávy na Instagramu.');
      if (isMobileOS()) location.href = 'instagram://direct-inbox';
      else go('https://www.instagram.com/direct/inbox/');
      break;
    case 'copy':
      toast((await copyText(d.url)) ? 'Odkaz zkopírován. 🍺' : 'Kopírování se nepovedlo.');
      break;
    case 'more':
      await navigator.share?.({ title: d.title, text: d.text, url: d.url }).catch(() => {});
      break;
  }
  haptic(8);
  closeModal('share');
}

/* =========================================================
   Kdo je online
   ========================================================= */
// Šetříme bezplatný limit databáze: „jsem online“ jednou za 3 min, online = posledních 7 min.
const ONLINE_MS = 7 * 60000;
const IDLE_MS = 2 * 3600000; // „nečinný“: byl tu v posledních 2 h
const HEARTBEAT_MS = 3 * 60000;
let presenceTick = null, heartbeatT = null;
const isOnline = uid => Date.now() - (state.presence.get(uid) || 0) < ONLINE_MS;
// Tři stavy – bez „neviditelného“ režimu: Zaplout je o tom, aby se lidi potkávali.
function statusOf(uid) {
  const at = Math.max(state.presence.get(uid) || 0, profileOf(uid).lastSeen || 0);
  const d = Date.now() - at;
  if (at && d < ONLINE_MS) return { key: 'online', label: 'online', dot: '🟢' };
  if (at && d < IDLE_MS) return { key: 'idle', label: `nečinný · ${agoShort(at)}`, dot: '🟡' };
  return { key: 'offline', label: at ? `offline · ${agoShort(at)}` : 'offline', dot: '⚪' };
}
const statusDot = uid => `<i class="st-dot st-dot--${statusOf(uid).key}" title="${esc(statusOf(uid).label)}"></i>`;

/* ---------- „Jsem tady“: dobrovolný check-in v hospodě ----------
   Vidí ho jen maníci (seznam v audience), vyprší sám po 3 h a dá se kdykoli zrušit.
   Nikdy se neposílá GPS – jen která hospoda. Poloha slouží jen v telefonu k nabídce nejbližší hospody. */
const CHECKIN_TTL = 3 * 3600000;
function checkinOf(uid) {
  const c = state.checkins?.get(uid);
  return c && Date.now() - c.at < CHECKIN_TTL && pubById(c.pubId) ? c : null;
}
const friendsHere = pubId => [...(state.checkins?.values() || [])].filter(c => c.pubId === pubId && c.id !== state.user?.uid && checkinOf(c.id));
async function checkIn(pubId) {
  if (needAccount('people')) return;
  const me = state.user.uid, p = pubById(pubId);
  const audience = [...friendIds()].slice(0, 300);
  if (!audience.length) { toast('Zatím nemáš maníky – přidej si někoho ze skvadry, ať ví, kde tě najde.'); return; }
  await store.setCheckin(me, { pubId, at: Date.now(), audience });
  haptic([8, 40, 8]);
  toast(`📍 Maníci vidí, že jsi tady: ${p?.name || 'v hospodě'}. Samo se to zruší za 3 h.`);
}
async function checkOut() {
  await store.clearCheckin(state.user.uid);
  toast('Zrušeno – maníci už nevidí, kde jsi.');
}
function checkinHtml(p) {
  if (isGuest() || !state.user) return '';
  const me = state.user.uid, mine = checkinOf(me);
  const here = friendsHere(p.id);
  const near = state.pos && distance(state.pos, p) < 150;
  const hereNow = mine?.pubId === p.id;
  return `<section class="here${hereNow ? ' is-here' : ''}">
    ${here.length ? `<div class="here__who">${here.slice(0, 5).map(c => `<button data-profile="${esc(c.id)}" title="${esc(nameOf(c.id))}">${avatarHtml(c.id, 'avatar--sm')}</button>`).join('')}
      <span><b>Teď tu ${here.length === 1 ? 'je' : 'jsou'} ${esc(here.map(c => nameOf(c.id)).slice(0, 3).join(', '))}${here.length > 3 ? ` a další` : ''}</b><small>dali vědět ${agoShort(Math.max(...here.map(c => c.at)))}</small></span></div>` : ''}
    ${hereNow
      ? `<div class="here__me"><span>📍 <b>Maníci vidí, že jsi tady</b><small>zruší se samo ${new Date(mine.at + CHECKIN_TTL).toLocaleTimeString('cs', { hour: '2-digit', minute: '2-digit' })}</small></span><button class="btn btn--sm btn--ghost" data-act="checkout">Odejít</button></div>`
      : `<button class="here__btn${near ? ' is-near' : ''}" data-act="checkin">📍 ${near ? 'Jsi tady? Dej vědět maníkům' : 'Jsem tady – dát vědět maníkům'}<small>Uvidí jen maníci, žádná poloha, zruší se samo za 3 h</small></button>`}
  </section>`;
}
/* ---------- Upozornění na novou akci ----------
   V appce: karta nahoře s „Přidám se“ a „Do kalendáře“. Když je appka otevřená na pozadí
   a člověk povolil upozornění, přijde i systémové upozornění. (Když je appka úplně zavřená,
   upozornění neumíme – na to by byl potřeba placený server.) */
function showEventAlert(e, more = 0) {
  const T = EVENT_TYPES[e.type] || EVENT_TYPES.other;
  const p = pubById(e.pubId);
  const me = state.user.uid;
  const inv = e.invited?.includes(me);
  let box = $('#evalert');
  if (box?.classList.contains('evalert--price')) { box.remove(); box = null; }
  if (!box) { box = document.createElement('aside'); box.id = 'evalert'; box.className = 'evalert'; box.setAttribute('role', 'status'); document.body.append(box); }
  state.eventAlert = e.id;
  box.innerHTML = `<button class="evalert__x" data-eva="x" aria-label="Zavřít">✕</button>
    <div class="evalert__body"><span class="evalert__icon">${T.icon}</span>
      <div><small>${inv ? `📨 ${esc(nameOf(e.by))} tě zve` : `Nová akce od ${esc(nameOf(e.by))}`}${more ? ` · +${more} další` : ''}</small>
      <b>${esc(e.title || T.label)}</b>
      <span>${esc(fmtWhen(e.at))} · ${esc(p?.name || '')}${e.spots ? ` · hledají ${Math.max(0, e.spots - e.going.length)}` : ''}</span></div></div>
    <div class="evalert__acts">
      <button class="btn btn--sm" data-eva="join">Přidám se</button>
      <button class="btn btn--sm btn--ghost" data-eva="cal">📆 Do kalendáře</button>
      <button class="linkbtn" data-eva="open">Detail</button>
    </div>`;
  box.classList.remove('out');
  clearTimeout(state.eventAlertT);
  state.eventAlertT = setTimeout(hideEventAlert, 20000);
}
function hideEventAlert() {
  const box = $('#evalert');
  state.eventAlert = null;
  if (box) { box.classList.add('out'); setTimeout(() => box.remove(), 250); }
}
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-eva]');
  if (!b) return;
  const e = (state.events || []).find(x => x.id === state.eventAlert);
  const a = b.dataset.eva;
  if (a === 'x' || !e) return hideEventAlert();
  if (a === 'join') { await store.joinEvent(e.id, state.user.uid, true); toast('Jsi tam. Na zdraví! 🍻'); haptic([10, 40, 10]); }
  if (a === 'cal') { addToCalendar(e); return; }
  if (a === 'open') openSocial('events');
  hideEventAlert();
});
/* ---------- Hlídač zdražení ----------
   Hlídá ověřené ceny v hospodách, kam člověk chodí (přidal, ověřil, hodnotil, chodí na akce).
   Když tam někdo z party zapíše vyšší cenu, ukáže se karta s nejbližší levnější hospodou
   (ideálně s jeho pivem). Vše jen v tomto zařízení – nic se neukládá do databáze. */
const verifiedCheapest = p => cheapest({ taps: (p.taps || []).filter(t => !t.web) });
function cheaperNear(p, than) {
  const mine = new Set(myBeers().map(b => norm(brandOf(b))));
  return (state.pubs || [])
    .filter(x => x.id !== p.id && !x.closed)
    .map(x => ({ x, c: verifiedCheapest(x), d: distance(p, x), beer: (x.taps || []).some(t => !t.web && mine.has(norm(brandOf(t.beer)))) }))
    .filter(o => o.c != null && o.c < than && o.d < 2000)
    .sort((a, b) => (b.beer - a.beer) || (a.d - b.d))[0] || null;
}
function checkPriceWatch() {
  const me = state.user?.uid;
  if (!me || isGuest() || !state.rawPubs) return;
  const key = 'zaplout-pricewatch-' + me;
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(key) || '{}'); } catch { /* poškozené – začneme znovu */ }
  const fresh = !Object.keys(seen).length;
  const raw = new Map(state.rawPubs.map(p => [p.id, p]));
  const ups = [];
  for (const { p } of favPubsOf(me).slice(0, 12)) {
    const c = verifiedCheapest(raw.get(p.id) || p);
    if (c == null) continue;
    const was = seen[p.id];
    if (!fresh && was != null && c - was >= 1) ups.push({ p, was, now: c });
    seen[p.id] = Math.round(c);
  }
  try { localStorage.setItem(key, JSON.stringify(seen)); } catch { /* plné úložiště */ }
  if (!ups.length) return;
  if ($('#evalert')) { state.priceWatchT = setTimeout(checkPriceWatch, 22000); return; }
  showPriceAlert(ups.sort((a, b) => (b.now - b.was) - (a.now - a.was))[0], ups.length - 1);
}
function showPriceAlert({ p, was, now }, more) {
  const alt = cheaperNear(p, now);
  const box = document.createElement('aside');
  box.id = 'evalert'; box.className = 'evalert evalert--price'; box.setAttribute('role', 'status');
  box.innerHTML = `<button class="evalert__x" data-pa="x" aria-label="Zavřít">✕</button>
    <div class="evalert__body"><span class="evalert__icon">📈</span>
      <div><small>Hlídač zdražení${more ? ` · +${more} další` : ''}</small>
      <b>Zdražili: ${esc(p.name)}</b>
      <span>${Math.round(was)} → <strong>${Math.round(now)} Kč</strong> za půllitr${alt ? ` · levněji: ${esc(alt.x.name)} ${Math.round(alt.c)} Kč (${fmtDist(alt.d)})${alt.beer ? ' ⭐' : ''}` : ''}</span></div></div>
    <div class="evalert__acts">
      ${alt ? `<button class="btn btn--sm" data-pa="alt" data-id="${esc(alt.x.id)}">Ukázat levnější</button>` : ''}
      <button class="${alt ? 'linkbtn' : 'btn btn--sm'}" data-pa="pub" data-id="${esc(p.id)}">Detail</button>
    </div>`;
  document.body.append(box);
  const close = () => { box.classList.add('out'); setTimeout(() => box.remove(), 250); };
  box.addEventListener('click', ev => {
    const b = ev.target.closest('[data-pa]');
    if (!b) return;
    if (b.dataset.id) openDetail(b.dataset.id);
    close();
  });
  setTimeout(close, 15000);
}
function systemNotify(e) {
  if (document.visibilityState === 'visible' || !('Notification' in window) || Notification.permission !== 'granted') return;
  const T = EVENT_TYPES[e.type] || EVENT_TYPES.other;
  try {
    const n = new Notification(`${T.icon} ${e.title || T.label}`, {
      body: `${nameOf(e.by)} · ${fmtWhen(e.at)} · ${pubById(e.pubId)?.name || ''}`,
      icon: 'icon-192.png', tag: 'zaplout-event-' + e.id,
    });
    n.onclick = () => { focus(); openSocial('events'); n.close(); };
  } catch { /* některé prohlížeče chtějí jen přes service worker */ }
}
async function askNotifications() {
  if (!('Notification' in window)) { toast('Tenhle prohlížeč upozornění neumí.'); return; }
  const r = await Notification.requestPermission();
  toast(r === 'granted' ? '🔔 Upozornění zapnutá – dáme vědět, když někdo svolá skvadru.' : 'Upozornění zůstávají vypnutá. Zapneš je v nastavení prohlížeče.');
  renderSocial(true);
}

// Výběr hospody pro „Jsem v hospodě“ (z Party): nejbližší podle polohy v telefonu nebo středu mapy.
function openCheckinPicker() {
  if (needAccount('people')) return;
  const ref = refPoint();
  const list = [...(state.pubs || [])].map(p => ({ ...p, _d: distance(ref, p) })).sort((a, b) => a._d - b._d).slice(0, 6);
  setPage('checkin', () => openCheckinPicker());
  $('#pageBody').innerHTML = `<div class="picker">
    <h2 class="h-title">📍 Kde jsi?</h2>
    <p class="muted">Vyber hospodu – maníci uvidí jen ji, ne tvou polohu. Za 3 h se to samo zruší.</p>
    ${list.map(p => `<button class="picker__pub" data-checkin="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(p.type)}${state.pos ? ' · ' + fmtDist(p._d) : ''}</small></button>`).join('')}
    <p class="fine">Hospoda tu není? Najdi ji na mapě a v detailu dej „Jsem tady“.</p>
  </div>`;
  openModal('page');
}
function onlineCount() {
  let n = 0;
  for (const [uid, at] of state.presence) if (Date.now() - at < ONLINE_MS && !isBannedUid(uid)) n++;
  return n;
}
function memberCount() {
  return Object.keys(state.profiles).filter(u => u !== 'simon' && !isBannedUid(u)).length;
}
function renderPresence() {
  const el = $('#presence');
  if (!el) return;
  const on = onlineCount(), all = memberCount();
  el.hidden = !on && !all;
  el.innerHTML = `<i class="live${on ? '' : ' off'}"></i><b>${on}</b> online${all ? `<span class="sep">·</span>${all} ${plural(all, 'chábr', 'chábři', 'chábrů')} dohromady` : ''}`;
  if (state.page === 'chats') renderChats();
  renderDock();
}
function startHeartbeat() {
  const beat = () => { if (document.visibilityState === 'visible' && state.user && !isGuest()) store.heartbeat(state.user.uid).catch(() => {}); };
  beat();
  heartbeatT = setInterval(beat, HEARTBEAT_MS);
  document.addEventListener('visibilitychange', beat);
}

/* =========================================================
   Parta: samostatná část vpravo (přátelé, kdo je online, zprávy, aktivita)
   Na počítači šuplík vpravo, který neblokuje mapu; na mobilu přes celou obrazovku.
   ========================================================= */
const SOCIAL_TABS = [['events', 'Akce'], ['friends', 'Maníci'], ['chats', 'Zprávy'], ['activity', 'Aktivita']];
function socialPeople() {
  const me = state.user?.uid, fr = friendIds();
  const all = Object.keys(state.profiles).filter(u => u !== me && u !== 'simon' && !isBannedUid(u));
  const online = all.filter(isOnline).sort((a, b) => (fr.has(b) - fr.has(a)) || (state.presence.get(b) || 0) - (state.presence.get(a) || 0));
  return { all, online, fr };
}
function renderDock() {
  const dock = $('#dock');
  if (!dock) return;
  const off = !state.user || isGuest();
  $('#dockFab').hidden = off;
  if (off) { dock.hidden = true; return; }
  dock.hidden = false;
  const { online } = socialPeople();
  const unread = unreadChats().length, reqs = incomingRequests().length;
  const faces = online.slice(0, 3);
  $('#dockPeople').innerHTML = `${faces.length
    ? faces.map((u, i) => `<span class="dock__face" style="z-index:${5 - i}">${avatarHtml(u, 'avatar--sm')}<i class="online-dot"></i></span>`).join('')
    : '<span class="dock__icon">👥</span>'}
    <span class="dock__label">Maníci</span><span class="dock__count">${onlineCount() ? `${onlineCount()} online` : 'nikdo online'}</span>${reqs ? `<b class="dock__badge">${reqs}</b>` : ''}`;
  $('#dockChats').innerHTML = `<span class="dock__icon">💬</span><span class="dock__label">Zprávy</span>${unread ? `<b class="dock__badge">${unread}</b>` : ''}`;
  const inv = pendingInvites().length, soon = upcomingEvents().filter(e => e.at - Date.now() < 24 * 3600000).length;
  $('#dockEvents').innerHTML = `<span class="dock__icon">📅</span><span class="dock__label">Akce</span>${inv ? `<b class="dock__badge">${inv}</b>` : soon ? `<b class="dock__badge dock__badge--soft">${soon}</b>` : ''}`;
  $('#dockAct').innerHTML = `<span class="dock__icon">⚡</span><span class="dock__label">Aktivita</span>`;
  renderEvbar();
  const news = unread + reqs + inv;
  $('#dockFab').innerHTML = `<span class="dock__icon">👥</span>${news ? `<b class="dock__badge">${news}</b>` : online.length ? `<i class="online-dot"></i>` : ''}`;
  $('#dockFab').setAttribute('aria-label', `Skvadra${news ? ` (${news} novinek)` : ''}`);
  if (state.page === 'social') renderSocial(true);
  renderNav();
  // Odznak na ikoně nainstalované appky (jako u nativních aplikací): zprávy, pozvánky, žádosti.
  try {
    if ('setAppBadge' in navigator) news ? navigator.setAppBadge(news) : navigator.clearAppBadge();
  } catch { /* nepodporováno */ }
}
/* Akce nahoře uprostřed mapy – hlavní „co se dneska děje“. */
function renderEvbar() {
  const bar = $('#evbar');
  if (!bar) return;
  if (!state.user || isGuest()) { bar.hidden = true; return; }
  bar.hidden = false;
  const me = state.user.uid;
  const list = upcomingEvents().filter(e => e.at - Date.now() < 48 * 3600000);
  const inv = pendingInvites();
  const shown = [...inv, ...list.filter(e => !inv.includes(e))].slice(0, isDesktop() ? 2 : 1);
  const chip = e => {
    const T = EVENT_TYPES[e.type] || EVENT_TYPES.other;
    const p = pubById(e.pubId);
    const mine = e.going.includes(me);
    const n = e.spots > 0 ? `${e.going.length}/${e.spots}` : `${e.going.length} ${plural(e.going.length, 'jde', 'jdou', 'jde')}`;
    return `<button class="evbar__ev${inv.includes(e) ? ' is-invite' : ''}${mine ? ' is-mine' : ''}" data-evbar-ev="${esc(e.id)}">
      <span class="evbar__icon">${T.icon}</span>
      <span class="evbar__txt"><b>${esc(fmtWhen(e.at))} · ${esc(p?.name || '')}</b><small>${inv.includes(e) ? 'Zve tě ' + esc(nameOf(e.by)) : esc(e.title || T.label)} · ${n}${mine ? ' · jdeš ✓' : ''}</small></span>
    </button>`;
  };
  const more = list.length + inv.filter(e => !list.includes(e)).length - shown.length;
  bar.innerHTML = `<div class="evbar__in">
    <button class="evbar__head" data-evbar="all" title="Všechny akce skvadry"><span>📅</span><b>Akce</b>${more > 0 ? `<small>+${more}</small>` : ''}</button>
    ${shown.length ? shown.map(chip).join('') : (() => {
      // Nic svolaného? Nenápadně připomenout dnešní kvíz v hospodě z mapy (nejbližší, který ještě nezačal).
      const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
      const ref = refPoint();
      const qz = (state.pubs || []).filter(p => quizToday(p)).map(p => ({ p, q: quizOf(p) }))
        .filter(x => { const [h, m] = (x.q.time || '19:00').split(':').map(Number); return h * 60 + m + 30 > mins; })
        .sort((a, b) => distance(ref, a.p) - distance(ref, b.p))[0];
      return qz
        ? `<button class="evbar__ev evbar__quiz" data-evbar-quiz="${esc(qz.p.id)}"><span class="evbar__icon">🧠</span><span class="evbar__txt"><b>Dnes kvíz · ${esc(qz.p.name)}</b><small>od ${esc(qz.q.time || '19:00')} · seženeš tým?</small></span></button>`
        : `<span class="evbar__empty">Zatím nikdo nic nesvolal. Buď první 🍻</span>`;
    })()}
    <button class="evbar__new" data-evbar="new">＋ <span>Svolat skvadru</span></button>
  </div>`;
}
function openSocial(tab) {
  if (needAccount('people')) return;
  closeProfileMenu();
  state.socialTab = tab || state.socialTab || 'events';
  setPage('social', () => openSocial(state.socialTab));
  // Na počítači je Parta „přišpendlená“ vpravo a mapa zůstává použitelná.
  $('#page').classList.toggle('dock-mode', isDesktop());
  renderSocial();
  openModal('page');
  $('#pageBody').scrollTop = 0;
  if (state.socialTab === 'activity' || state.socialTab === 'friends') loadGlobalStats().then(() => { if (state.page === 'social') renderSocial(true); });
}
function renderSocial(keep) {
  const tab = state.socialTab;
  const unread = unreadChats().length, reqs = incomingRequests().length;
  const { online } = socialPeople();
  const scroll = keep ? $('#pageBody').scrollTop : 0;
  $('#pageBody').innerHTML = `<div class="social">
    <header class="social__head">
      <h2 class="h-title">Skvadra</h2>
      <span class="muted"><i class="live${onlineCount() ? '' : ' off'}"></i> ${onlineCount()} online</span>
    </header>
    <div class="seg-tabs" role="tablist">${SOCIAL_TABS.map(([k, l]) => {
      const n = k === 'chats' ? unread : k === 'friends' ? reqs : k === 'events' ? pendingInvites().length : 0;
      return `<button role="tab" aria-selected="${tab === k}" data-stab="${k}">${l}${n ? ` <b class="count-badge">${n}</b>` : ''}</button>`;
    }).join('')}</div>
    <div id="socialInner" class="social__inner"></div>
  </div>`;
  if (tab === 'chats') renderChats();
  else if (tab === 'activity') {
    renderActivity();
    if (!globalStats) loadGlobalStats().then(() => { if (state.page === 'social' && state.socialTab === 'activity') renderActivity(); }).catch(() => {});
  }
  else if (tab === 'events') $('#socialInner').innerHTML = eventsTabHtml();
  else $('#socialInner').innerHTML = friendsTabHtml();
  if (keep) $('#pageBody').scrollTop = scroll;
}
function friendsTabHtml() {
  const { all, online, fr } = socialPeople();
  const inc = incomingRequests();
  const row = (u, extra) => `<div class="friend">
      <button class="friend__who" data-profile="${esc(u)}"><span class="av-wrap">${avatarHtml(u, 'avatar--sm')}${statusDot(u)}</span><span><b>${esc(nameOf(u))}</b>${extra ? `<small class="muted">${extra}</small>` : ''}</span></button>
      <div class="friend__acts">${friendButtons(u)}</div>
    </div>`;
  const seen = u => {
    const c = fr.has(u) && checkinOf(u);
    return c ? `📍 ${esc(pubById(c.pubId).name)} · ${agoShort(c.at)}` : `${statusOf(u).dot} ${statusOf(u).label}`;
  };
  const rank = { online: 0, idle: 1, offline: 2 };
  const friends = [...fr].sort((a, b) => (!!checkinOf(b) - !!checkinOf(a)) || rank[statusOf(a).key] - rank[statusOf(b).key] || (profileOf(b).lastSeen || 0) - (profileOf(a).lastSeen || 0));
  const others = all.filter(u => !fr.has(u) && friendRel(u) === 'none');
  const out = [...fr].map(u => ({ u, c: checkinOf(u) })).filter(x => x.c).sort((a, b) => b.c.at - a.c.at);
  const mine = checkinOf(state.user.uid);
  const notifyOff = 'Notification' in window && Notification.permission === 'default';
  return `
    ${inc.length ? `<section class="friend-req"><span class="label">Chtějí být tví maníci</span>${inc.map(f => row(f.from, agoShort(f.at))).join('')}</section>` : ''}
    <section class="section section--tight whereis">
      <div class="section__head"><span class="label">Kdo kde je</span><span class="muted">${out.length ? `${out.length} venku` : ''}${online.length ? `${out.length ? ' · ' : ''}${online.length} online` : ''}</span></div>
      ${mine ? `<div class="whereis__me">📍 Maníci vidí, že jsi tady: <button class="linkbtn" data-gopub="${esc(mine.pubId)}">${esc(pubById(mine.pubId).name)}</button><button class="btn btn--sm btn--ghost" data-checkout>Odejít</button></div>` : ''}
      ${out.map(({ u, c }) => `<button class="whereis__row" data-gopub="${esc(c.pubId)}">
          <span class="av-wrap">${avatarHtml(u, 'avatar--sm')}${statusDot(u)}</span>
          <span><span><b>${esc(nameOf(u))}</b> zaplul(a): <b>${esc(pubById(c.pubId).name)}</b></span><small>${agoShort(c.at)}${state.pos ? ' · ' + fmtDist(distance(state.pos, pubById(c.pubId))) + ' od tebe' : ''}</small></span><i>›</i>
        </button>`).join('')}
      ${online.length ? `<div class="online-strip">${online.slice(0, 12).map(u => `<button class="online-strip__item" data-profile="${esc(u)}"><span class="av-wrap">${avatarHtml(u)}${statusDot(u)}</span><small>${esc(nameOf(u))}</small></button>`).join('')}</div>` : ''}
      ${!out.length && !mine ? `<div class="whereis__empty">
          <b>${online.length ? 'Někdo je online, ale nikdo zatím nedal vědět, kde je.' : 'Teď nikdo nedal vědět, kde je.'}</b>
          <small>Buď první – ať se dneska potkáte naživo, ne jen tady.</small>
          <div class="whereis__acts"><button class="btn btn--sm" data-checkpick>📍 Jsem v hospodě</button><button class="btn btn--sm btn--ghost" data-evnew>📅 Svolat skvadru</button></div>
        </div>` : mine ? '' : `<div class="whereis__acts"><button class="btn btn--sm btn--ghost" data-checkpick>📍 Jsem v hospodě</button></div>`}
      ${notifyOff ? `<button class="notify-ask" data-notify>🔔 Zapnout upozornění na akce skvadry</button>` : ''}
    </section>
    <section class="section section--tight">
      <div class="section__head"><span class="label">Maníci</span><span class="muted">${fr.size}</span></div>
      ${friends.length ? friends.map(u => row(u, seen(u))).join('') : '<p class="fine">Zatím nikoho. Přidej si maníky níž.</p>'}
    </section>
    ${(() => {
      const sug = suggestPeople(3);
      return sug.length ? `<section class="section section--tight">
        <div class="section__head"><span class="label">🤝 Mohli byste si sednout</span><span class="muted">podle piv a hospod</span></div>
        ${sug.map(({ u, c }) => row(u, esc(c.items[0]))).join('')}
      </section>` : '';
    })()}
    ${others.length ? `<section class="section section--tight">
      <div class="section__head"><span class="label">Další ze skvadry</span><span class="muted">${others.length}</span></div>
      ${others.slice(0, 30).map(u => row(u, seen(u))).join('')}
    </section>` : ''}`;
}

/* =========================================================
   Zprávy mezi přáteli
   ========================================================= */
const pairOf = uid => [state.user.uid, uid].sort().join('_');
function chatOf(uid) { return state.chats.find(c => c.id === pairOf(uid)); }
function unreadChats() {
  const me = state.user?.uid, fr = friendIds();
  return state.chats.filter(c => c.lastAt && c.lastBy !== me && (c.seen?.[me] || 0) < c.lastAt
    && fr.has(c.users.find(u => u !== me)));
}
function setPage(name, reopen) {
  // Přechod mezi podstránkami (profil → zprávy → chat…) je krok, který jde vrátit tlačítkem Zpět.
  if (reopen) {
    if ($('#page').classList.contains('open') && state.pageReopen && !state.restoringPage) pushLayer({ type: 'pagenav', back: state.pageReopen });
    state.pageReopen = reopen;
  }
  if (state.page === 'chat' && name !== 'chat') leaveChat();
  state.page = name;
  $('#pageBody').classList.toggle('page__body--chat', name === 'chat');
}
function leaveChat() {
  state.unsubMsgs?.();
  state.unsubMsgs = null;
  state.chatWith = null;
  $('#pageBody')?.classList.remove('page__body--chat');
}
function autoGrow(el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 140) + 'px'; }

// Zprávy žijí v Partě (záložka Zprávy).
function openChats() { openSocial('chats'); }
function renderChats() {
  const me = state.user.uid;
  if (!canChat()) {
    const box = state.page === 'social' ? $('#socialInner') : $('#pageBody');
    box.innerHTML = `<div class="nochat">
      <span>💬</span><b>Zprávy jsou pro Chábry</b>
      <p>Psát si můžou ti, které správce označil jako Chábry. Jako štamgast můžeš <b>svolávat akce</b>, přidávat se k nim a psát do komentářů u akcí – tam se domluvíte taky.</p>
      <button class="btn btn--sm" data-evnew>📅 Svolat skvadru</button>
    </div>`;
    return;
  }
  const ids = [...friendIds()].sort((a, b) => (chatOf(b)?.lastAt || 0) - (chatOf(a)?.lastAt || 0));
  const unread = new Set(unreadChats().map(c => c.id));
  const inSocial = state.page === 'social';
  (inSocial ? $('#socialInner') : $('#pageBody')).innerHTML = `<div class="chats">
    ${inSocial ? '' : `<h2 class="h-title">Zprávy</h2>
    <p class="muted" style="margin:4px 0 14px">Domluvte se, kam se jde. Psát si můžou jen maníci.</p>`}
    ${ids.length ? `<div class="chatlist">${ids.map((u, i) => {
      const c = chatOf(u);
      const un = unread.has(c?.id);
      const ticks = c?.lastBy === me ? ((c.seen?.[u] || 0) >= c.lastAt ? '✓✓ ' : '✓ ') : '';
      const prev = c?.lastText ? ticks + (c.lastBy === me ? 'Ty: ' : '') + c.lastText : 'Zatím žádná zpráva. Napiš první!';
      return `<button class="chatlist__item${un ? ' unread' : ''}" data-chat="${esc(u)}" style="animation-delay:${i * 30}ms">
        <span class="av-wrap">${avatarHtml(u)}${isOnline(u) ? '<i class="online-dot" title="Online"></i>' : ''}</span>
        <span class="chatlist__txt"><b>${esc(nameOf(u))}</b><span>${esc(prev)}</span></span>
        <span class="chatlist__meta">${c?.lastAt ? esc(agoShort(c.lastAt)) : ''}${un ? '<i class="dot"></i>' : ''}</span>
      </button>`;
    }).join('')}</div>`
      : `<p class="fine">Zatím nemáš maníky. Přidej si maníky ve svém profilu a můžete si psát.</p>
         <button class="btn" style="margin-top:14px" data-go="me">Najít maníky</button>`}
  </div>`;
}

function openChat(uid) {
  if (!friendIds().has(uid)) { toast('Psát si můžou jen maníci.'); return; }
  if (!canChat()) { toast('Zprávy jsou pro Chábry. Domluvit se můžete v komentářích u akcí.'); return; }
  if (!isChabr(uid)) { toast(`${nameOf(uid)} zatím není Chábr, takže zprávy psát nemůže. Svolej akci a domluvte se v komentářích.`); return; }
  closeProfileMenu();
  if (state.chatWith !== uid) leaveChat();
  setPage('chat', () => openChat(uid));
  state.chatWith = uid;
  state.messages = [];
  const p = profileOf(uid);
  $('#pageBody').innerHTML = `<div class="chat">
    <header class="chat__head">
      <button class="iconbtn" data-go="chats" aria-label="Zpět na zprávy">‹</button>
      <button class="chat__who" data-profile="${esc(uid)}">${avatarHtml(uid, 'avatar--sm', p)}<span><b>${esc(p.name || '?')}</b><small class="muted">${isOnline(uid) ? '🟢 online' : p.lastSeen ? 'aktivní ' + esc(agoShort(p.lastSeen)) : ''}</small></span></button>
    </header>
    <div class="chat__list" id="chatList" aria-live="polite"><p class="fine chat__empty">Načítám…</p></div>
    <form class="chat__composer" id="chatForm" autocomplete="off">
      <textarea class="input" name="msg" rows="1" maxlength="1000" placeholder="Zpráva pro ${esc(p.name || 'kámoše')}…" enterkeyhint="send" aria-label="Zpráva"></textarea>
      <button class="chat__send" aria-label="Odeslat">${ICON.send}</button>
    </form>
  </div>`;
  openModal('page');
  const pair = pairOf(uid);
  state.unsubMsgs = store.onMessages(pair, list => {
    if (state.chatWith !== uid) return;
    state.messages = list;
    renderMessages();
    const c = chatOf(uid);
    const me = state.user.uid;
    if (list.length && (c?.seen?.[me] || 0) < (list.at(-1).at || 0)) store.markSeen(pair, [me, uid].sort(), me).catch(() => {});
  });
  if (canHover()) setTimeout(() => $('#chatForm [name=msg]')?.focus({ preventScroll: true }), 350);
}

function renderMessages() {
  const box = $('#chatList');
  if (!box) return;
  const me = state.user.uid;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 120 || !box.dataset.ready;
  const list = state.messages;
  if (!list.length) {
    const qs = ['Jdeme na pivo? 🍺', 'Kam dneska?', 'Platím první rundu.'];
    box.innerHTML = `<div class="chat__empty"><span class="chat__wave">🍻</span><p class="fine">Tady začíná váš pokec. Co takhle:</p>
      <div class="chat__quick">${qs.map(q => `<button class="chip chip--flat" data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>`;
    box.dataset.ready = '1';
    return;
  }
  let html = '', prev = null;
  for (const m of list) {
    if (!prev || m.at - prev.at > 3600000 || dayLabel(m.at) !== dayLabel(prev.at)) {
      html += `<div class="chat__time">${esc(dayLabel(m.at))} ${new Date(m.at).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}</div>`;
    }
    const mine = m.by === me;
    const cont = prev && prev.by === m.by && m.at - prev.at < 300000;
    let body;
    if (m.pubId) {
      const pub = pubById(m.pubId);
      body = pub ? `<button class="chat__pub" data-open-pub="${esc(pub.id)}"><span class="chat__pubpin">📍</span><span><b>${esc(pub.name)}</b><small>${[esc(pub.type), priceHtml(pub)].filter(Boolean).join(' · ')}</small></span></button>`
        : '<span class="muted">Hospoda už není na mapě.</span>';
    } else body = esc(m.text).replace(/\n/g, '<br>');
    html += `<div class="msg${mine ? ' msg--me' : ''}${cont ? ' msg--cont' : ''}${m.pubId ? ' msg--pub' : ''}" title="${esc(new Date(m.at).toLocaleString('cs-CZ'))}">${body}</div>`;
    prev = m;
  }
  const c = chatOf(state.chatWith);
  const last = list.at(-1);
  // Stav poslední mé zprávy, jako v Messengeru: Odesílám… → Doručeno ✓ → Přečteno ✓✓ (s časem).
  if (last.by === me) {
    const seenAt = c?.seen?.[state.chatWith] || 0;
    const hhmm = t => new Date(t).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
    const when = t => (dayLabel(t) === dayLabel(Date.now()) ? hhmm(t) : `${dayLabel(t)} ${hhmm(t)}`);
    html += seenAt >= last.at
      ? `<div class="msg__seen msg__seen--read" title="${esc(new Date(seenAt).toLocaleString('cs-CZ'))}"><span aria-hidden="true">✓✓</span> Přečteno ${esc(when(seenAt))}</div>`
      : last.pending
        ? '<div class="msg__seen msg__seen--pending"><span class="msg__clock" aria-hidden="true"></span>Odesílám…</div>'
        : '<div class="msg__seen"><span aria-hidden="true">✓</span> Doručeno</div>';
  }
  box.innerHTML = html;
  if (near) box.scrollTop = box.scrollHeight;
  box.dataset.ready = '1';
}

async function sendChat(text, pubId) {
  const uid = state.chatWith;
  text = String(text || '').trim().slice(0, 1000);
  if (!uid || (!text && !pubId)) return;
  const me = state.user.uid;
  try {
    await store.sendMessage(pairOf(uid), [me, uid].sort(), pubId ? { by: me, text: '', pubId } : { by: me, text });
    haptic(8);
    const box = $('#chatList');
    if (box) box.scrollTop = box.scrollHeight;
  } catch (err) { fail(err); }
}

// „Poslat“ z detailu hospody: vybereš kámoše a hospoda mu přijde do chatu.
function openSendPub(pubId) {
  state.sendPubId = pubId;
  setPage('sendpub', () => openSendPub(pubId));
  const p = pubById(pubId);
  const ids = [...friendIds()].sort((a, b) => (chatOf(b)?.lastAt || 0) - (chatOf(a)?.lastAt || 0));
  $('#pageBody').innerHTML = `<div>
    <h2 class="h-title">Poslat hospodu</h2>
    <p class="muted" style="margin:4px 0 14px">${esc(p?.name || '')} · komu?</p>
    <div class="chatlist">${ids.map(u => `<button class="chatlist__item" data-sendpub="${esc(u)}">${avatarHtml(u)}<span class="chatlist__txt"><b>${esc(nameOf(u))}</b></span><span class="chatlist__meta">${ICON.send}</span></button>`).join('')}</div>
  </div>`;
  openModal('page');
}
async function sendPubTo(uid) {
  const pubId = state.sendPubId;
  openChat(uid);
  await sendChat('', pubId);
  toast(`Posláno: ${nameOf(uid)}`);
}

/* =========================================================
   Aktivita
   ========================================================= */
const LASTSEEN_EVERY = 6 * 3600000;
function touchLastSeen() {
  const p = state.profile;
  if (!state.user || !p) return;
  if (p.lastSeen && Date.now() - p.lastSeen < LASTSEEN_EVERY) return;
  const lastSeen = Date.now();
  state.profile = { ...p, lastSeen };
  store.saveProfile(state.user.uid, { lastSeen }).catch(() => {});
}
function lastSeenText(t) {
  if (!t) return 'zatím neznámo';
  return agoShort(t);
}
function activityItems() {
  const items = [];
  for (const p of state.pubs || []) {
    if (p.createdAt) items.push({ at: p.createdAt, by: p.addedBy, pub: p, icon: '📍', verb: 'přidal(a) na mapu' });
    if (p.verifiedAt && p.verifiedBy && p.verifiedAt - (p.createdAt || 0) > 60000)
      items.push({ at: p.verifiedAt, by: p.verifiedBy, pub: p, icon: '✅', verb: 'ověřil(a) ceny:' });
  }
  if (globalStats) {
    for (const r of globalStats.ratings) {
      const p = pubById(r.pubId);
      if (p && r.at && RATINGS.some(c => r[c.key])) items.push({ at: r.at, by: r.uid, pub: p, icon: '⭐', verb: 'ohodnotil(a)' });
    }
    for (const f of globalStats.food) {
      const p = pubById(f.pubId);
      if (p && f.createdAt) items.push({ at: f.createdAt, by: f.by, pub: p, icon: f.verdict === 'down' ? '👎' : '🍽️', verb: `zapsal(a) jídlo „${f.dish}“:` });
    }
  }
  return items.sort((a, b) => b.at - a.at);
}
function dayLabel(ts) {
  const d = new Date(ts), t = new Date();
  const start = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(t) - start(d)) / 86400000);
  if (diff === 0) return 'Dnes';
  if (diff === 1) return 'Včera';
  if (diff < 7) return d.toLocaleDateString('cs-CZ', { weekday: 'long' }).replace(/^./, c => c.toUpperCase());
  return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
}
async function openActivity(tab) {
  closeProfileMenu();
  setPage('activity', () => openActivity(state.actTab));
  state.actTab = tab || state.actTab || (friendIds().size ? 'friends' : 'all');
  renderActivity();
  openModal('page');
  $('#pageBody').scrollTop = 0;
  await loadGlobalStats();
  if (state.page === 'activity') renderActivity();
}
function renderActivity() {
  const tab = state.actTab;
  const me = state.user?.uid;
  const fr = friendIds();
  let items = activityItems();
  if (tab === 'friends') items = items.filter(i => i.by === me || fr.has(i.by));
  if (tab === 'mine') items = items.filter(i => i.by === me);
  items = items.slice(0, 80);
  let lastDay = '', html = '';
  items.forEach((i, n) => {
    const day = dayLabel(i.at);
    if (day !== lastDay) { html += `<div class="feed__day">${esc(day)}</div>`; lastDay = day; }
    html += `<button class="feed__item" data-open-pub="${esc(i.pub.id)}" style="animation-delay:${Math.min(n, 12) * 25}ms">
      <span class="feed__av" data-profile="${esc(i.by)}">${avatarHtml(i.by, 'avatar--sm')}<span class="feed__icon">${i.icon}</span></span>
      <span class="feed__text"><span><b>${esc(nameOf(i.by))}</b> ${esc(i.verb)} <b>${esc(i.pub.name)}</b></span><small class="muted">${agoShort(i.at)}</small></span>
    </button>`;
  });
  const tabs = [['friends', '👥 Maníci'], ['all', 'Všichni'], ['mine', 'Moje']];
  const inSocial = state.page === 'social';
  (inSocial ? $('#socialInner') : $('#pageBody')).innerHTML = `<div class="activity">
    ${inSocial ? '' : `<h2 class="h-title">Aktivita</h2>
    <p class="muted" style="margin:4px 0 14px">Co se ve skvadře děje: nové hospody, ověřené ceny, hodnocení a jídla.</p>`}
    ${boardHtml()}
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button class="chip chip--flat" role="tab" aria-selected="${tab === k}" data-acttab="${k}">${l}</button>`).join('')}</div>
    ${!globalStats ? '<p class="fine">Načítám hodnocení a jídla…</p>' : ''}
    <div class="feed">${html || (tab === 'friends' && !fr.size
      ? '<p class="fine">Zatím nemáš maníky. Přidej si je ve svém profilu a tady uvidíš, co dělají.</p>'
      : '<p class="fine">Zatím tu nic není.</p>')}</div>
  </div>`;
}

/* =========================================================
   Fotky hospod
   ========================================================= */
const MAX_PHOTOS = 6;
function watchPhotos(pubId, slot, onChange) {
  ratingSubs['ph-' + slot]?.();
  ratingSubs['ph-' + slot] = null;
  if (!pubId) return;
  ratingSubs['ph-' + slot] = store.onPhotos(pubId, list => {
    (state.photos ||= {})[pubId] = list;
    onChange();
  });
}
const gmapsPlace = p => `https://www.google.com/maps/search/${encodeURIComponent(p.name)}/@${p.lat},${p.lng},18z`;
const streetView = p => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p.lat},${p.lng}`;

function photosHtml(p) {
  const photos = (state.photos?.[p.id] || []).filter(x => safePhoto(x.thumb));
  const canAdd = photos.length < MAX_PHOTOS;
  return `<div class="gallery${photos.length ? '' : ' gallery--empty'}">
    ${photos.map((x, i) => `<button class="gallery__item" data-photo-open="${esc(x.id)}" style="animation-delay:${i * 40}ms" aria-label="Zvětšit fotku"><img src="${esc(x.thumb)}" alt="Fotka ${esc(p.name)}" loading="lazy"></button>`).join('')}
    ${canAdd ? `<label class="gallery__add" title="Přidat fotku"><input type="file" accept="image/*" data-photo-add="${esc(p.id)}" hidden><span>📷</span><small>${photos.length ? 'Přidat' : 'Přidat první fotku'}</small></label>` : ''}
  </div>
  <div class="links">
    <a href="${gmapsPlace(p)}" target="_blank" rel="noopener">Fotky na Google Mapách ↗</a>
    <a href="${streetView(p)}" target="_blank" rel="noopener">Jak to vypadá zvenku ↗</a>
  </div>`;
}

// Fotka vchodu: nejnovější fotka označená jako vchod (ukazuje se velká nahoře v detailu).
const entrancePhoto = pubId => (state.photos?.[pubId] || []).filter(x => x.kind === 'vchod' && safePhoto(x.thumb)).at(-1);
/* ---------- Fotka z webu, když parta ještě nic nenafotila ----------
   Zdroj: OpenStreetMap (štítky image / wikimedia_commons u podniku) a Wikimedia Commons
   (fotky v okolí, jejichž název obsahuje jméno hospody). Obojí je volně k použití s uvedením autora.
   Hledá se podle polohy HOSPODY, nikdy podle polohy uživatele. Výsledek se pamatuje 14 dní. */
const WEB_PHOTO_KEY = 'zaplout-webphoto-v2';
const WEB_PHOTO_TTL = 14 * 86400000;
const webPhotoCache = (() => { try { return JSON.parse(localStorage.getItem(WEB_PHOTO_KEY)) || {}; } catch { return {}; } })();
const webPhotoPending = new Set();
const GENERIC_WORDS = /\b(restaurace|restaurant|hospoda|hostinec|pivnice|pub|bar|na|u|v|the|a|pod|nad|hotel|kavarna|bistro)\b/g;
// Města a obecná slova by našla cizí fotky („Restaurace Praha“ ≠ jakákoli fotka Prahy).
const PLACE_WORDS = new Set(['praha', 'prague', 'prag', 'brno', 'ostrava', 'plzen', 'usti', 'labem', 'liberec', 'olomouc', 'pardubice', 'hradec', 'kralove', 'ceske', 'budejovice', 'cesky', 'ceska', 'mesto', 'nove', 'stare', 'mala', 'strana', 'nadrazi', 'namesti', 'centrum', 'zlata', 'zlaty', 'zlateho', 'stara', 'novy', 'nova']);
const keyWords = name => norm(name).replace(GENERIC_WORDS, ' ').split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !PLACE_WORDS.has(w));
// Shoda jen když název obsahuje VŠECHNA podstatná slova jména (a aspoň jedno takové slovo je).
const nameMatches = (name, text) => { const kw = keyWords(name); const t = norm(text); return kw.length > 0 && kw.every(w => t.includes(w)); };
function cachedWebPhoto(p) {
  const c = webPhotoCache[p.id];
  return c && Date.now() - c.at < WEB_PHOTO_TTL && c.lat === p.lat ? c : null;
}
function storeWebPhoto(p, photo) {
  webPhotoCache[p.id] = { ...(photo || {}), none: !photo, at: Date.now(), lat: p.lat };
  try { localStorage.setItem(WEB_PHOTO_KEY, JSON.stringify(webPhotoCache)); } catch { /* plno */ }
}
async function commonsInfo(params) {
  const q = new URLSearchParams({ action: 'query', format: 'json', origin: '*', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '900', ...params });
  const j = await (await fetch(`https://commons.wikimedia.org/w/api.php?${q}`)).json();
  if (j?.error) throw new Error(j.error.code); // např. „too busy“ – zkusit jindy, neukládat „nic není“
  const pages = Object.values(j?.query?.pages || {});
  return pages.filter(x => x.imageinfo?.[0]?.thumburl && /\.(jpe?g|png|webp)$/i.test(x.title));
}
function commonsPhoto(page, via) {
  const ii = page.imageinfo[0], m = ii.extmetadata || {};
  const strip = s => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return { url: ii.thumburl, link: ii.descriptionurl, author: strip(m.Artist?.value), license: strip(m.LicenseShortName?.value), via };
}
// Vrací fotku, null (opravdu nic není) nebo undefined (služba nejela – zkusit příště).
async function findWebPhoto(p) {
  let failed = false;
  // 1) OpenStreetMap: podnik v okruhu 60 m se stejným jménem a odkazem na fotku.
  try {
    const q = `[out:json][timeout:10];nwr(around:60,${p.lat},${p.lng})[name][~"^(amenity|tourism)$"~"."];out tags 15;`;
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }) });
    const els = (await r.json()).elements || [];
    const el = els.find(e => nameMatches(p.name, e.tags.name) || norm(e.tags.name) === norm(p.name));
    const t = el?.tags || {};
    const file = (t.wikimedia_commons || '').match(/^File:(.+)$/i)?.[1]
      || (t.image || '').match(/commons\.wikimedia\.org\/wiki\/File:([^?#]+)/i)?.[1];
    if (file) {
      const [pg] = await commonsInfo({ titles: 'File:' + decodeURIComponent(file).replace(/_/g, ' ') });
      if (pg) return commonsPhoto(pg, 'OpenStreetMap');
    }
    if (/^https:\/\/[^\s]+\.(jpe?g|png|webp)(\?.*)?$/i.test(t.image || '')) return { url: t.image, link: t.image, author: '', license: '', via: 'OpenStreetMap' };
  } catch { failed = true; /* Overpass nedostupný – zkusíme Commons */ }
  // 2) Wikimedia Commons: fotky do 120 m, jejichž název obsahuje jméno hospody.
  try {
    if (!keyWords(p.name).length) return null;
    const pages = await commonsInfo({ generator: 'geosearch', ggscoord: `${p.lat}|${p.lng}`, ggsradius: '120', ggsnamespace: '6', ggslimit: '30' });
    const hit = pages.find(x => nameMatches(p.name, x.title));
    if (hit) return commonsPhoto(hit, 'Wikimedia Commons');
  } catch { failed = true; }
  return failed ? undefined : null;
}
/* ---------- Prohlídka: pár tipů, nenásilně ----------
   Malá karta dole, nic neblokuje, mapa jde dál používat. Jde přeskočit jedním klepnutím,
   ukáže se jen jednou (pak už jen z menu profilu). Na mobilu se objeví až po chvíli a malá. */
const TOUR_KEY = 'zaplout-tour-v1';
function tourSteps() {
  const m = !isDesktop(), guest = isGuest();
  return [
    { icon: '🍺', t: 'Hospody kolem tebe', d: 'Klepni na hospodu na mapě nebo v seznamu – uvidíš, co čepují a za kolik.', el: m ? '[data-nav="list"]' : '#sheet .card' },
    { icon: '⭐', t: 'Filtry a tvoje piva', d: 'Cena, typ podniku, kvízy nebo jen hospody s tvým pivem. Oblíbená piva si nastavíš v profilu.', el: '#filterBtn' },
    ...(guest ? [] : [
      { icon: '📅', t: 'Svolej skvadru', d: 'Založ akci „dnes jdeme na pivo“ nebo „hledáme lidi na kvíz“ a ostatní se přidají.', el: m ? '[data-nav="events"]' : '#evbar .evbar__in' },
      { icon: '👥', t: 'Skvadra', d: 'Maníci, kdo je online a zprávy. Hospodu pošleš kámošovi jedním klepnutím.', el: m ? '[data-nav="people"]' : '#dockPeople' },
    ]),
    { icon: '＋', t: 'Přidej hospodu', d: guest ? 'S účtem můžeš přidávat hospody, ceny a fotky.' : 'Chybí tu tvoje hospoda? Najdi ji podle jména a doplň ceny.', el: m ? '[data-nav="add"]' : '#addBtn' },
  ];
}
function tourSeen() { try { return !!localStorage.getItem(TOUR_KEY); } catch { return true; } }
function maybeStartTour() {
  if (tourSeen() || state.tourTimer) return;
  // Až se člověk rozkouká: na mobilu později, a nikdy přes otevřené okno.
  state.tourTimer = setTimeout(function tryStart() {
    if (document.querySelector('.modal.open') || document.body.classList.contains('placing') || state.openId) {
      state.tourTimer = setTimeout(tryStart, 4000); return;
    }
    startTour();
  }, isDesktop() ? 2500 : 6000);
}
function startTour(i = 0) {
  state.tour = i;
  let box = $('#tour');
  if (!box) { box = document.createElement('aside'); box.id = 'tour'; box.className = 'tour'; box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  renderTour();
}
function renderTour() {
  const steps = tourSteps(), i = state.tour, s = steps[i], box = $('#tour');
  if (!s || !box) return endTour();
  $$('.tour-hl').forEach(x => x.classList.remove('tour-hl'));
  $(s.el)?.classList.add('tour-hl');
  box.innerHTML = `<button class="tour__x" data-tour="skip" aria-label="Přeskočit prohlídku">✕</button>
    <div class="tour__body"><span class="tour__icon">${s.icon}</span><div><b>${esc(s.t)}</b><p>${esc(s.d)}</p></div></div>
    <div class="tour__foot">
      <span class="tour__dots">${steps.map((_, k) => `<i${k === i ? ' class="on"' : ''}></i>`).join('')}</span>
      <button class="linkbtn" data-tour="skip">Přeskočit</button>
      <button class="btn btn--sm" data-tour="next">${i === steps.length - 1 ? 'Jdu na to 🍻' : 'Další'}</button>
    </div>`;
  box.classList.remove('out');
}
function endTour() {
  try { localStorage.setItem(TOUR_KEY, '1'); } catch { /* nic */ }
  clearTimeout(state.tourTimer);
  $$('.tour-hl').forEach(x => x.classList.remove('tour-hl'));
  const box = $('#tour');
  if (box) { box.classList.add('out'); setTimeout(() => box.remove(), 250); }
  state.tour = null;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tour]');
  if (!b) return;
  if (b.dataset.tour === 'skip') return endTour();
  if (b.dataset.tour === 'next') { state.tour++; state.tour >= tourSteps().length ? endTour() : renderTour(); }
});

/* ---------- Autorská práva a zdroje ---------- */
function openLegal() {
  setPage('legal', () => openLegal());
  $('#pageBody').innerHTML = `<article class="legal">
    <h2 class="h-title">Autorská práva a zdroje</h2>
    <section>
      <h3>© 2026 truffyx (Jakub Hloušek)</h3>
      <p><b>👑 Majitel a autor nápadu: truffyx (Jakub Hloušek)</b> – jediný vlastník aplikace Zaplout.</p>
      <p>Kód, design, logo „zaplout“ a texty aplikace jsou autorským dílem truffyx. Autorské právo vzniká samo okamžikem vytvoření díla, bez registrace (autorský zákon č.&nbsp;121/2000&nbsp;Sb.). Kód je na GitHubu veřejně k nahlédnutí, ale <b>není volně k použití</b> – kopírovat, upravovat nebo provozovat kopii jde jen se souhlasem autora.</p>
      <p><a href="https://github.com/jakub-hlousek/pivni-mapa/blob/main/LICENSE" target="_blank" rel="noopener">Celé licenční podmínky (LICENSE) ↗</a></p>
      <p class="fine">Název „Zaplout“ není registrovaná ochranná známka.</p>
    </section>
    <section>
      <h3>⚖️ Právní rámec</h3>
      <ul>
        <li><b>Česko:</b> autorský zákon č.&nbsp;121/2000&nbsp;Sb. (dílo a počítačový program, databáze § 88–94, vytěžování dat § 39c), občanský zákoník č.&nbsp;89/2012&nbsp;Sb. (licenční smlouva, nekalá soutěž), trestní zákoník § 270</li>
        <li><b>EU:</b> směrnice 2009/24/ES (programy), 96/9/ES (databáze), 2001/29/ES, (EU) 2019/790 (digitální jednotný trh), 2004/48/ES (vymáhání práv), nařízení o AI (EU) 2024/1689</li>
        <li><b>Svět:</b> Bernská úmluva, dohoda TRIPS, smlouva WIPO o právu autorském</li>
      </ul>
      <p><b>Automatické vytěžování textů a dat z této stránky ve smyslu čl. 4 směrnice (EU) 2019/790 a § 39c autorského zákona, včetně trénování umělé inteligence, je bez souhlasu truffyx zakázáno.</b></p>
    </section>
    <section class="legal__collab">
      <h3>🤝 Chceš spolupracovat?</h3>
      <p>Zaplout pro tvoji skvadru nebo město, propojení s hospodou, pivovarem nebo akcí, nápad na funkci, pomoc s designem či vývojem – ozvi se. Než cokoli zkopíruješ nebo postavíš něco podobného, napiš. Většinou se dá domluvit férová spolupráce.</p>
      <p><a href="https://github.com/jakub-hlousek" target="_blank" rel="noopener">Napsat truffyxovi přes GitHub ↗</a></p>
    </section>
    <section>
      <h3>Příspěvky skvadry</h3>
      <p>Fotky, hodnocení, ceny a texty patří tomu, kdo je přidal. Přidáním souhlasíš, že se zobrazí ostatním v aplikaci. Kdo chce něco svého smazat, napíše správci.</p>
    </section>
    <section>
      <h3>Použité zdroje</h3>
      <ul>
        <li>Mapová data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">přispěvatelé OpenStreetMap</a> (ODbL), dlaždice <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a></li>
        <li>Zobrazení mapy: <a href="https://maplibre.org" target="_blank" rel="noopener">MapLibre GL JS</a> (BSD-3)</li>
        <li>Hledání adres: <a href="https://photon.komoot.io" target="_blank" rel="noopener">Photon / komoot</a>, tipy v okolí: Overpass API (data OpenStreetMap)</li>
        <li>Fotky z webu: <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a> – autor a licence jsou vždy u fotky</li>
        <li>Písmo loga Archivo Black a písmo Plus Jakarta Sans (SIL Open Font License)</li>
        <li>Přihlášení a databáze: Google Firebase</li>
        <li>Hospodský kvíz: jen odkazy na <a href="https://www.hospodskykviz.cz" target="_blank" rel="noopener">hospodskykviz.cz</a>, s pořadateli nejsme nijak spojeni</li>
      </ul>
    </section>
  </article>`;
  openModal('page');
  $('#pageBody').scrollTop = 0;
}
document.addEventListener('click', e => { if (e.target.closest('[data-legal]')) openLegal(); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-addhere]');
  if (!b) return;
  state.addHere?.remove();
  state.addHere = null;
  if (needAccount('add')) return;
  const [lat, lng] = b.dataset.addhere.split(',').map(Number);
  if (Number.isFinite(lat) && Number.isFinite(lng)) openEditor(null, { lat, lng });
});

// Fotka z webu, která se nenačte (smazaná, blokovaná), se prostě schová.
document.addEventListener('error', e => {
  if (e.target?.matches?.('.hero--web img')) e.target.closest('.hero').hidden = true;
}, true);
function loadWebPhoto(p) {
  if (cachedWebPhoto(p) || webPhotoPending.has(p.id) || !navigator.onLine) return;
  webPhotoPending.add(p.id);
  // Jedno hledání po druhém – veřejné služby nechceme zahltit (třeba při přejíždění myší po mapě).
  loadWebPhoto.chain = (loadWebPhoto.chain || Promise.resolve()).then(() => findWebPhoto(p)).then(photo => {
    if (photo !== undefined) storeWebPhoto(p, photo);
    if (!photo) { setTimeout(() => webPhotoPending.delete(p.id), 120000); return; }
    webPhotoPending.delete(p.id);
    for (const el of $$(`[data-hero="${CSS.escape(p.id)}"]`)) el.outerHTML = heroHtml(p, el.classList.contains('hero--sm'));
  });
}

function heroHtml(p, compact) {
  const e = entrancePhoto(p.id);
  if (e) {
    return `<figure class="hero${compact ? ' hero--sm' : ''}">
      <button class="hero__img" data-photo-open="${esc(e.id)}" aria-label="Zvětšit fotku vchodu"><img src="${esc(e.thumb)}" alt="Vchod: ${esc(p.name)}"></button>
      <figcaption><span>🚪 Vchod · ${esc(nameOf(e.by))} · ${ago(e.at)}</span>${compact ? '' : `<label class="hero__redo"><input type="file" accept="image/*" capture="environment" data-photo-add="${esc(p.id)}" data-kind="vchod" hidden>Vyfotit vchod</label>`}</figcaption>
    </figure>`;
  }
  // Bez fotky vchodu: poslední fotka od party.
  const any = (state.photos?.[p.id] || []).filter(x => safePhoto(x.thumb)).at(-1);
  if (any) {
    return `<figure class="hero${compact ? ' hero--sm' : ''}">
      <button class="hero__img" data-photo-open="${esc(any.id)}" aria-label="Zvětšit fotku"><img src="${esc(any.thumb)}" alt="${esc(p.name)}"></button>
      <figcaption><span>📷 ${esc(nameOf(any.by))} · ${ago(any.at)}</span>${compact ? '' : `<label class="hero__redo"><input type="file" accept="image/*" capture="environment" data-photo-add="${esc(p.id)}" data-kind="vchod" hidden>🚪 Vyfotit vchod</label>`}</figcaption>
    </figure>`;
  }
  // Ani to ne: fotka z webu (OpenStreetMap / Wikimedia Commons).
  const w = cachedWebPhoto(p);
  if (w && !w.none) {
    const credit = [w.author, w.license].filter(Boolean).join(' · ');
    return `<figure class="hero hero--web${compact ? ' hero--sm' : ''}" data-hero="${esc(p.id)}">
      <a class="hero__img" href="${esc(w.link)}" target="_blank" rel="noopener" aria-label="Fotka na ${esc(w.via)}"><img src="${esc(w.url)}" alt="${esc(p.name)}" referrerpolicy="no-referrer"></a>
      <figcaption><a href="${esc(w.link)}" target="_blank" rel="noopener">📷 ${esc(w.via)}${credit ? ` · ${esc(credit)}` : ''} ↗</a>${compact ? '' : `<label class="hero__redo"><input type="file" accept="image/*" capture="environment" data-photo-add="${esc(p.id)}" data-kind="vchod" hidden>🚪 Vyfotit vchod</label>`}</figcaption>
    </figure>`;
  }
  loadWebPhoto(p);
  if (compact) return `<span hidden data-hero="${esc(p.id)}" class="hero--sm"></span>`;
  return `<div class="hero hero--empty" data-hero="${esc(p.id)}">
    <div class="hero__empty">
      <span class="hero__door">🚪</span>
      <b>Jak vypadá vchod?</b>
      <small>Ať to kámoš najde i po třetím pivu.</small>
      <div class="hero__btns">
        <label class="btn btn--sm"><input type="file" accept="image/*" capture="environment" data-photo-add="${esc(p.id)}" data-kind="vchod" hidden>📷 Vyfotit vchod</label>
        <a class="btn btn--ghost btn--sm" href="${streetView(p)}" target="_blank" rel="noopener">Street View ↗</a>
      </div>
    </div>
  </div>`;
}

async function addPubPhoto(input) {
  const file = input.files?.[0];
  const pubId = input.dataset.photoAdd;
  const kind = input.dataset.kind === 'vchod' ? 'vchod' : undefined;
  input.value = '';
  if (!file || !pubId) return;
  const label = input.closest('.gallery__add, .hero, label');
  label?.classList.add('busy');
  try {
    const [thumb, full] = await Promise.all([
      kind ? compressImage(file, 760, 58000) : compressImage(file, 420, 45000),
      compressImage(file, 1400, 380000),
    ]);
    await store.addPhoto(pubId, { thumb, full, by: state.user.uid, at: Date.now(), ...(kind ? { kind } : {}) });
    haptic([10, 40, 10]);
    toast(kind ? 'Vchod vyfocen. Teď už to najde každej. 🚪' : 'Fotka přidána. Díky!');
  } catch (err) {
    console.error(err);
    toast(err.code === 'too-big' ? 'Fotka je moc velká, zkus jinou.' : 'Fotku se nepovedlo nahrát.');
  } finally { label?.classList.remove('busy'); }
}

async function openLightbox(pubId, photoId) {
  const list = state.photos?.[pubId] || [];
  let i = Math.max(0, list.findIndex(x => x.id === photoId));
  const box = $('#lightbox');
  const show = async () => {
    const ph = list[i];
    if (!ph) return;
    const img = $('#lbImg');
    img.src = safePhoto(ph.thumb);
    img.classList.add('loading');
    const pr = profileOf(ph.by);
    $('#lbMeta').innerHTML = `${avatarHtml(ph.by, 'avatar--xs')} ${esc(pr.name || 'někdo')} · ${ago(ph.at)} · ${i + 1}/${list.length}`;
    $('#lbDel').hidden = !(ph.by === state.user?.uid || isAdmin());
    $('#lbPrev').hidden = $('#lbNext').hidden = list.length < 2;
    const full = safePhoto(await store.getPhotoFull(pubId, ph.id).catch(() => null));
    if (list[i] === ph && full) img.src = full;
    img.classList.remove('loading');
  };
  box._step = d => { i = (i + d + list.length) % list.length; show(); };
  box._del = async () => {
    const ph = list[i];
    if (!ph || !(await confirmDialog('Smazat tuhle fotku?'))) return;
    await store.deletePhoto(pubId, ph.id);
    closeModal('lightbox');
    toast('Fotka smazána.');
  };
  await show();
  openModal('lightbox');
}

/* =========================================================
   Správa webu (jen majitel)
   ========================================================= */
async function openAdmin(tab) {
  if (!isAdmin()) return;
  closeProfileMenu();
  setPage('admin', () => openAdmin(state.adminTab));
  state.adminTab = tab || state.adminTab || 'overview';
  renderAdmin();
  openModal('page');
  $('#pageBody').scrollTop = 0;
  await loadGlobalStats(true);
  if (state.page === 'admin') renderAdmin();
}

const ADMIN_PEOPLE_SORTS = {
  new: { label: '🆕 Nejnovější', fn: (a, b) => (b.createdAt || 0) - (a.createdAt || 0) },
  active: { label: 'Naposledy aktivní', fn: (a, b) => (b.lastSeen || 0) - (a.lastSeen || 0) },
  points: { label: 'Nejvíc bodů', fn: (a, b) => b.st.points - a.st.points },
  name: { label: 'Abecedně', fn: (a, b) => (a.name || '').localeCompare(b.name || '', 'cs') },
};
const ADMIN_PUB_SORTS = {
  new: { label: '🆕 Nejnovější', fn: (a, b) => (b.createdAt || 0) - (a.createdAt || 0) },
  verified: { label: 'Naposledy ověřené', fn: (a, b) => (b.verifiedAt || 0) - (a.verifiedAt || 0) },
  stale: { label: 'Dlouho neověřené', fn: (a, b) => (a.verifiedAt || 0) - (b.verifiedAt || 0) },
  name: { label: 'Abecedně', fn: (a, b) => a.name.localeCompare(b.name, 'cs') },
};
function renderAdmin() {
  const tab = state.adminTab;
  const pubs = state.pubs || [];
  const adminSortHtml = (sorts, cur, attr) => `<div class="sortbar"><span class="muted">Řadit:</span>${Object.entries(sorts).map(([k, s]) => `<button class="chip chip--flat chip--xs" ${attr}="${k}" aria-pressed="${cur === k}">${s.label}</button>`).join('')}</div>`;
  const people = Object.entries(state.profiles).map(([uid, p]) => ({ uid, ...p, st: statsFor(uid) }))
    .sort((a, b) => b.st.points - a.st.points);
  const q = norm(state.adminQ || '');
  const tabs = [['overview', 'Přehled'], ['people', 'Lidé'], ['pubs', 'Hospody'], ['tools', 'Nástroje']];
  let body = '';
  if (tab === 'overview') {
    const recent = [...pubs].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
    const verified = [...pubs].filter(p => p.verifiedAt).sort((a, b) => b.verifiedAt - a.verifiedAt).slice(0, 6);
    body = `<div class="stats">
        <div class="stat"><b>${pubs.length}</b><span>hospod</span></div>
        <div class="stat"><b>${people.length}</b><span>lidí</span></div>
        <div class="stat"><b>${onlineCount()}</b><span>online teď</span></div>
        <div class="stat"><b>${globalStats ? globalStats.ratings.length : '…'}</b><span>hodnocení</span></div>
      </div>
      ${people.filter(x => isPending(x.uid)).length ? `<button class="pending-alert" data-pf="pending"><b>${people.filter(x => isPending(x.uid)).length}</b><span>${plural(people.filter(x => isPending(x.uid)).length, 'nový člověk čeká', 'noví lidé čekají', 'nových lidí čeká')} na schválení</span><i>Projít ›</i></button>` : ''}
      ${(() => { const n = pubs.filter(p => !(p.taps || []).length || p.taps.every(t => t.web)).length; return n ? `<button class="pending-alert pending-alert--price" data-noprice><b>${n}</b><span>${plural(n, 'hospoda nemá', 'hospody nemají', 'hospod nemá')} ověřenou cenu</span><i>Ukázat na mapě ›</i></button>` : ''; })()}
      <button class="btn btn--ghost wide" style="margin-top:12px" data-go="activity">Celá aktivita skvadry</button>
      <section class="section"><div class="section__head"><span class="label">Nově přidané</span></div>
        <div class="minilist">${recent.map(p => `<button class="minilist__item" data-open-pub="${esc(p.id)}"><span>${esc(p.name)}</span><span class="muted">${esc(nameOf(p.addedBy))} · ${ago(p.createdAt)}</span></button>`).join('')}</div></section>
      <section class="section"><div class="section__head"><span class="label">Naposledy ověřené</span></div>
        <div class="minilist">${verified.map(p => `<button class="minilist__item" data-open-pub="${esc(p.id)}"><span>${esc(p.name)}</span><span class="muted">${esc(nameOf(p.verifiedBy))} · ${ago(p.verifiedAt)}</span></button>`).join('')}</div></section>
      <section class="section"><div class="section__head"><span class="label">Nástěnka úderníků</span></div>
        <div class="minilist">${people.slice(0, 8).map((x, i) => `<button class="minilist__item" data-profile="${esc(x.uid)}"><span>${i + 1}. ${esc(x.name || '?')}</span><span class="muted">${rankFor(x.st.points).icon} ${x.st.points} b.</span></button>`).join('')}</div></section>`;
  } else if (tab === 'people') {
    const groups = { pending: x => isPending(x.uid), chabr: x => isChabr(x.uid) && !isBannedUid(x.uid), banned: x => isBannedUid(x.uid), all: () => true };
    const counts = Object.fromEntries(Object.entries(groups).map(([k, f]) => [k, people.filter(f).length]));
    const pf = state.peopleFilter || (counts.pending ? 'pending' : 'all');
    const labels = { pending: 'Ke schválení', chabr: '🍺 Chábři', banned: 'Vyhození', all: 'Všichni' };
    const ps = state.adminPeopleSort || 'new';
    const shown = people.filter(groups[pf]).sort(ADMIN_PEOPLE_SORTS[ps].fn);
    const me = state.user.uid;
    body = `<div class="fp__chips" style="margin-bottom:8px">${Object.keys(groups).map(k => `<button class="chip chip--flat" data-pf="${k}" aria-pressed="${pf === k}">${labels[k]} <span class="muted">${counts[k]}</span></button>`).join('')}</div>
      ${adminSortHtml(ADMIN_PEOPLE_SORTS, ps, 'data-psort')}
      ${pf === 'pending' ? '<p class="fine" style="margin:0 2px 10px">Noví lidé, co se přihlásili. Udělej z nich Chábry, nebo je vyhoď.</p>' : ''}
      ${!shown.length ? '<p class="fine">Nikdo.</p>' : ''}
      <div class="minilist">${shown.map(x => {
        const protectedUser = x.uid === me || x.uid === 'simon' || x.role === 'owner' || x.founder;
        const ban = state.bans.get(x.uid);
        const canLinkSimon = !!state.profiles.simon && x.uid !== 'simon' && x.uid !== me && !ban && !x.founder;
        return `<div class="admin-row${ban ? ' is-banned' : ''}">
        <div class="admin-row__main" data-profile="${esc(x.uid)}">${avatarHtml(x.uid)}<div><b>${esc(x.name || '?')}${isChabr(x.uid) ? ' <span class="tagchip">🍺 Chábr</span>' : isPending(x.uid) ? ' <span class="tagchip tagchip--new">nový</span>' : ''}</b><span class="muted">${rankFor(x.st.points).name} · ${x.st.pubs} ${plural(x.st.pubs, 'hospoda', 'hospody', 'hospod')}${x.createdAt ? ' · od ' + fmtDate(x.createdAt) : ''}</span>${x.uid !== 'simon' ? `<span class="muted">Naposledy aktivní: ${lastSeenText(x.lastSeen)}</span>` : ''}${ban ? `<span class="muted">Vyhozen(a) ${agoShort(ban.at)}</span>` : ''}${x.bio ? `<span class="muted">„${esc(x.bio)}“</span>` : ''}</div></div>
        <div class="admin-row__acts">
          ${!protectedUser && !ban && !isChabr(x.uid) ? `<button class="btn" data-admin="chabr" data-uid="${esc(x.uid)}">🍺 Udělat Chábrem</button>` : ''}
          ${!protectedUser && !ban && x.role === 'chabr' ? `<button class="btn btn--ghost" data-admin="unchabr" data-uid="${esc(x.uid)}">Odebrat Chábra</button>` : ''}
          ${!protectedUser && !ban ? `<button class="btn btn--danger" data-admin="kick" data-uid="${esc(x.uid)}">Vyhodit</button>` : ''}
          ${ban ? `<button class="btn" data-admin="unban" data-uid="${esc(x.uid)}">Vrátit zpátky</button>` : ''}
          ${canLinkSimon ? `<button class="btn btn--ghost" data-admin="linksimon" data-uid="${esc(x.uid)}">🏅 Tohle je Šimon</button>` : ''}
          ${x.uid === 'simon' ? '<span class="fine">Zástupný profil bez účtu. Až se Šimon přihlásí, klepni u něj na „Tohle je Šimon“.</span>' : ''}
          ${x.nameChangedAt ? `<button class="btn btn--ghost" data-admin="unlock" data-uid="${esc(x.uid)}">Povolit změnu přezdívky</button>` : ''}
          ${safePhoto(x.photo) ? `<button class="btn btn--ghost" data-admin="nophoto" data-uid="${esc(x.uid)}">Odebrat fotku</button>` : ''}
          ${x.bio ? `<button class="btn btn--ghost" data-admin="nobio" data-uid="${esc(x.uid)}">Smazat bio</button>` : ''}
        </div>
      </div>`; }).join('')}</div>`;
  } else if (tab === 'pubs') {
    const bs = state.adminPubSort || 'new';
    const list = pubs.filter(p => !q || norm(p.name).includes(q) || norm(nameOf(p.addedBy)).includes(q))
      .sort(ADMIN_PUB_SORTS[bs].fn);
    body = `<input class="input" id="adminQ" placeholder="Hledat hospodu nebo autora" value="${esc(state.adminQ || '')}" autocomplete="off">
      <div style="margin-top:10px">${adminSortHtml(ADMIN_PUB_SORTS, bs, 'data-bsort')}</div>
      <p class="fine" style="margin:8px 2px">${list.length} z ${pubs.length}</p>
      <div class="minilist">${list.map(p => `<div class="admin-row">
        <div class="admin-row__main" data-open-pub="${esc(p.id)}"><div><b>${esc(p.name)}</b><span class="muted">${esc(p.type)} · přidal(a) ${esc(nameOf(p.addedBy))} ${p.createdAt ? ago(p.createdAt) : ''}${p.verifiedAt ? ` · ověřeno ${ago(p.verifiedAt)}` : ''}</span></div></div>
        <div class="admin-row__acts"><button class="btn btn--ghost" data-open-pub="${esc(p.id)}">Otevřít</button><button class="btn btn--danger" data-admin="delpub" data-id="${esc(p.id)}">Smazat</button></div>
      </div>`).join('')}</div>`;
  } else {
    body = `<div class="stack">
      <button class="btn btn--ghost" data-admin="check">Zkontrolovat polohy hospod (OpenStreetMap)</button>
      <div class="autobox">
        <b>🤖 Automatické aktualizace</b>
        <p class="fine">Každý den ráno se samy obnoví <b>hospodské kvízy</b> (${(AUTO.quiz?.venues || []).length} ${plural((AUTO.quiz?.venues || []).length, 'termín', 'termíny', 'termínů')}, poslední změna ${esc(AUTO.quiz?.updated || '–')}) a zkontrolují <b>ceny z webů hospod</b> (${(AUTO.prices?.pubs || []).length} ${plural((AUTO.prices?.pubs || []).length, 'hospoda', 'hospody', 'hospod')}${(AUTO.prices?.pubs || []).some(x => x.stale) ? `, ⚠️ nesedí: ${esc(AUTO.prices.pubs.filter(x => x.stale).map(x => x.match).join(', '))}` : ''}). Běh najdeš na GitHubu v záložce Actions.</p>
        <div class="row row--wrap"><button class="btn btn--sm btn--ghost" data-admin="autosync">Načíst nejnovější teď</button><a class="btn btn--sm btn--ghost" href="https://github.com/jakub-hlousek/pivni-mapa/actions" target="_blank" rel="noopener">GitHub Actions ↗</a></div>
      </div>
      <details class="modbox" id="errBox">
        <summary>🐞 Chyby v appce <span class="muted">(co komu spadlo)</span></summary>
        <p class="fine">Když appka někomu spadne, uloží se sem krátký záznam: text chyby, verze a prohlížeč. Žádná poloha ani obsah.</p>
        <div id="errList"><button class="btn btn--sm btn--ghost" data-admin="errload">Načíst</button></div>
      </details>
      <details class="modbox">
        <summary>🛡️ Hlídání komentářů <span class="muted">(${blockWords().length} výrazů)</span></summary>
        <p class="fine">Komentáře s těmito výrazy se neodešlou (hlídá to appka i databáze). Jeden výraz na řádek. <b>slovo</b> = celé slovo, <b>slovo*</b> = všechno, co tak začíná, víc slov = fráze. Běžné nadávky jako „vole“ sem nepatří.</p>
        <textarea class="input" id="modWords" rows="8">${esc(blockWords().join('\n'))}</textarea>
        <label class="field" style="margin-top:8px"><span class="label">Vyzkoušet</span><input class="input" id="modTest" placeholder="Napiš komentář a uvidíš, jestli projde"></label>
        <p class="fine" id="modTestOut"></p>
        <button class="btn btn--sm" data-admin="modsave">Uložit seznam</button>
      </details>
      <a class="btn btn--ghost" href="import.html">Stránka pro import hospod</a>
      <p class="fine">Přihlásit se může kdokoli s Google účtem. Nové lidi najdeš v Lidé → Ke schválení: Chábra necháš, ostatní vyhodíš. Vyhozený už nic nepřidá, neohodnotí ani nenapíše (hlídá to databáze).</p>
    </div>`;
  }
  $('#pageBody').innerHTML = `<div class="admin">
    <h2 class="h-title">👑 Správa webu</h2>
    <p class="muted" style="margin:4px 0 14px">Přihlášen(a) jako ${esc(state.user?.email || '')}</p>
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button class="chip chip--flat" role="tab" aria-selected="${tab === k}" aria-pressed="${tab === k}" data-tab="${k}">${l}</button>`).join('')}</div>
    <div class="admin__body">${body}</div>
  </div>`;
  if (tab === 'pubs') {
    const inp = $('#adminQ');
    inp.oninput = debounce(() => { state.adminQ = inp.value; renderAdmin(); const n = $('#adminQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 200);
  }
}

async function adminAction(btn) {
  const act = btn.dataset.admin, uid = btn.dataset.uid, id = btn.dataset.id;
  try {
    if (act === 'chabr') { await store.saveProfile(uid, { role: 'chabr' }); toast(`${nameOf(uid)} je Chábr. 🍺`); haptic([10, 40, 10]); return; }
    if (act === 'unchabr') await store.saveProfile(uid, { role: '' });
    if (act === 'kick') {
      const name = nameOf(uid);
      if (!(await confirmDialog(`${name}: vyhodit? Mapu pak uvidí jen jako host.`, 'Vyhodit'))) return;
      await store.ban(uid, { at: Date.now(), by: state.user.uid, name });
      const theirs = (state.pubs || []).filter(p => p.addedBy === uid);
      if (theirs.length && await confirmDialog(`Smazat i hospody, které přidal(a) ${name}? (${theirs.length})`, 'Smazat')) {
        await Promise.all(theirs.map(p => store.deletePub(p.id)));
      }
      toast(`${name} vyhozen(a).`);
      return;
    }
    if (act === 'linksimon') {
      const name = nameOf(uid);
      const sim = profileOf('simon');
      const pubs = (state.pubs || []).filter(p => p.addedBy === 'simon' || p.verifiedBy === 'simon' || (p.taps || []).some(t => t.by === 'simon'));
      if (!(await confirmDialog(`Převést Šimonův profil na účet „${name}“? Přejde na něj ${pubs.length} ${plural(pubs.length, 'hospoda', 'hospody', 'hospod')}, odznak Zakladatel a bio.`, 'Převést'))) return;
      toast('Převádím…');
      for (const p of pubs) {
        const upd = {};
        if (p.addedBy === 'simon') upd.addedBy = uid;
        if (p.verifiedBy === 'simon') upd.verifiedBy = uid;
        if ((p.taps || []).some(t => t.by === 'simon')) upd.taps = p.taps.map(t => (t.by === 'simon' ? { ...t, by: uid } : t));
        await store.updatePub(p.id, upd);
      }
      const mine = profileOf(uid);
      await store.saveProfile(uid, {
        founder: true, role: 'chabr',
        ...(mine.bio ? {} : sim.bio ? { bio: sim.bio } : {}),
        ...(sim.color ? { color: sim.color } : {}),
        ...(mine.createdAt && sim.createdAt && sim.createdAt < mine.createdAt ? { createdAt: sim.createdAt } : {}),
      });
      await store.deleteProfile('simon');
      haptic([10, 40, 10]);
      toast(`Hotovo. ${name} je Šimon, zakladatel. 🏅`);
      return;
    }
    if (act === 'unban') { await store.unban(uid); toast(`${nameOf(uid)} je zpátky.`); return; }
    if (act === 'unlock') await store.saveProfile(uid, { nameChangedAt: 0 });
    if (act === 'nophoto') await store.saveProfile(uid, { photo: '' });
    if (act === 'nobio') await store.saveProfile(uid, { bio: '' });
    if (act === 'delpub') {
      const p = pubById(id);
      if (!p || !(await confirmDialog(`Smazat „${p.name}“ z mapy?`))) return;
      if (state.openId === id) closeDetail();
      await store.deletePub(id);
    }
    if (act === 'check') { closeModal('page'); checkPositions(); return; }
    if (act === 'modsave') {
      const words = [...new Set($('#modWords').value.split(/\n|,/).map(w => w.trim().toLowerCase()).filter(Boolean))].slice(0, 300);
      await store.saveModeration({ words, re: moderationRegex(words), at: Date.now() });
      toast(`Uloženo: ${words.length} hlídaných výrazů.`);
      return;
    }
    if (act === 'errload' || act === 'errclear') {
      const box = $('#errList');
      let list = await store.getErrors();
      if (act === 'errclear') { await Promise.all(list.map(x => store.deleteError(x.id))); list = []; toast('Smazáno.'); }
      box.innerHTML = list.length
        ? `<ul class="errlist">${list.map(x => `<li><b>${esc(x.msg)}</b><small>${esc(agoShort(x.at))} · ${esc(x.ua)} · ${esc(x.v)} · ${esc(nameOf(x.by) || 'host')}${x.where ? `<br><code>${esc(x.where)}</code>` : ''}</small></li>`).join('')}</ul>
           <button class="btn btn--sm btn--ghost" data-admin="errclear">Smazat vše</button>`
        : '<p class="fine">Nic nespadlo. 🍻</p>';
      return;
    }
    if (act === 'autosync') { await loadAutoData(true); toast('Načteno nejnovější: kvízy a ceny z webů.'); renderAdmin(); return; }
    toast('Hotovo.');
  } catch (err) { fail(err); }
}

/* =========================================================
   Modály
   ========================================================= */
let lastFocus;
const FOCUSABLE = 'button:not([disabled]), [href], input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';
/* =========================================================
   Historie: tlačítko Zpět zavře vždy jen horní vrstvu
   (okno → podstránka → detail hospody), jako v nativní appce.
   ========================================================= */
const layers = [];
let ignorePops = 0;
const pendingPush = [];
function pushHistory(make) {
  // make() vrací [state, url]; když právě čekáme na „zpět“, počkáme s dalším krokem.
  if (ignorePops) { pendingPush.push(make); return; }
  const [st, url] = make();
  history.pushState(st, '', url ?? location.href);
}
function pushLayer(entry) {
  layers.push(entry);
  const depth = layers.length;
  pushHistory(() => [{ ...(history.state || {}), zl: depth }]);
}
function dropLayer(match) {
  const i = layers.findLastIndex(match);
  if (i < 0) return;
  const n = layers.length - i;
  layers.splice(i);
  ignorePops++;
  history.go(-n);
}
function closeLayer(l) {
  if (l.type === 'modal') closeModal(l.id, { fromHistory: true });
  else if (l.type === 'menu') closeProfileMenu(true);
  else if (l.type === 'pagenav') { state.restoringPage = true; try { l.back(); } finally { state.restoringPage = false; } }
}
function initHistory() {
  addEventListener('popstate', e => {
    if (ignorePops) {
      ignorePops--;
      e.stopImmediatePropagation();
      if (!ignorePops) while (pendingPush.length) { const [st, url] = pendingPush.shift()(); history.pushState(st, '', url ?? location.href); }
      return;
    }
    if (layers.length) {
      e.stopImmediatePropagation();
      closeLayer(layers.pop());
    }
  });
}

function openModal(id) {
  lastFocus = document.activeElement;
  const m = $('#' + id);
  if (!m.classList.contains('open')) pushLayer({ type: 'modal', id });
  m.classList.add('open');
  renderNav();
  // Fokus do okna (pokud si ho okno nenastaví samo), ať funguje klávesnice i čtečka obrazovky.
  setTimeout(() => {
    if (!m.contains(document.activeElement)) (m.querySelector('[data-autofocus]') || m.querySelector('.modal__card ' + FOCUSABLE))?.focus({ preventScroll: true });
  }, 60);
}
function closeModal(id, { fromHistory = false } = {}) {
  const m = $('#' + id);
  if (!m.classList.contains('open')) return;
  if (!fromHistory) dropLayer(l => l.type === 'modal' && l.id === id);
  m.classList.remove('open');
  if (id === 'page') { state.page = null; state.pageReopen = null; leaveChat(); m.classList.remove('dock-mode'); renderDock(); }
  lastFocus?.focus?.({ preventScroll: true });
}
function confirmDialog(text, okLabel = 'Smazat', { sub = '', tone = 'danger', cancel = 'Zpět' } = {}) {
  return new Promise(resolve => {
    $('#cfText').textContent = text;
    $('#cfSub').textContent = sub;
    $('#cfSub').hidden = !sub;
    $('#cfOk').textContent = okLabel;
    $('#cfOk').className = tone === 'ok' ? 'btn' : 'btn btn--danger';
    $('#confirm .btn[data-close]').textContent = cancel;
    $('#confirm .btn[data-close]').hidden = !cancel; // jen informace s jedním tlačítkem
    openModal('confirm');
    const done = v => { closeModal('confirm'); $('#cfOk').onclick = null; $('#confirm').onclick = null; resolve(v); };
    $('#cfOk').onclick = () => done(true);
    $('#confirm').onclick = e => { if (e.target.closest('[data-close]')) done(false); };
  });
}

/* =========================================================
   Události
   ========================================================= */
function bindPages() {
  const page = $('#page');
  page.addEventListener('click', async e => {
    const t = e.target;
    const prof = t.closest('[data-profile]');
    if (prof) { openProfilePage(prof.dataset.profile); return; }
    const pub = t.closest('[data-open-pub]');
    if (pub) { closeModal('page'); openDetail(pub.dataset.openPub); return; }
    const ch = t.closest('[data-chat]');
    if (ch) { openChat(ch.dataset.chat); return; }
    const sp = t.closest('[data-sendpub]');
    if (sp) { sendPubTo(sp.dataset.sendpub); return; }
    const qr = t.closest('[data-quick]');
    if (qr) { sendChat(qr.dataset.quick); return; }
    const fb = t.closest('[data-friend]');
    if (fb) { friendAction(fb); return; }
    if (t.closest('[data-myb]')) { openMyBeers(); return; }
    if (t.closest('[data-noprice]')) { closeModal('page'); state.filters.noprice = true; filtersChanged(); if (!isDesktop()) setSnap('half'); return; }
    const ci = t.closest('[data-checkin]');
    if (ci) { await checkIn(ci.dataset.checkin); closeModal('page'); return; }
    if (t.closest('[data-checkpick]')) { openCheckinPicker(); return; }
    if (t.closest('[data-checkout]')) { await checkOut(); renderSocial(true); return; }
    if (t.closest('[data-notify]')) { askNotifications(); return; }
    const goPub = t.closest('[data-gopub]');
    if (goPub) { closeModal('page'); openDetail(goPub.dataset.gopub); return; }
    const pfb = t.closest('[data-pf]');
    if (pfb) { state.peopleFilter = pfb.dataset.pf; state.adminTab = 'people'; renderAdmin(); return; }
    const srt = t.closest('[data-psort], [data-bsort]');
    if (srt) {
      if (srt.dataset.psort) state.adminPeopleSort = srt.dataset.psort;
      if (srt.dataset.bsort) state.adminPubSort = srt.dataset.bsort;
      renderAdmin(); return;
    }
    const evb = t.closest('[data-evact]');
    if (evb) { eventAction(evb); return; }
    if (t.closest('[data-evnew]')) { openEventEditor(state.openId || null); return; }
    const st = t.closest('[data-stab]');
    if (st) {
      state.socialTab = st.dataset.stab;
      renderSocial();
      if (state.socialTab === 'activity') loadGlobalStats().then(() => { if (state.page === 'social' && state.socialTab === 'activity') renderSocial(true); });
      return;
    }
    if (t.closest('[data-go="invite"]')) { $('#inviteBtn').click(); return; }
    const at = t.closest('[data-acttab]');
    if (at) { state.actTab = at.dataset.acttab; renderActivity(); return; }
    const tab = t.closest('[data-tab]');
    if (tab) { state.adminTab = tab.dataset.tab; renderAdmin(); $('#pageBody').scrollTop = 0; return; }
    const adm = t.closest('[data-admin]');
    if (adm) { adminAction(adm); return; }
    const go = t.closest('[data-go]');
    if (go?.dataset.go === 'admin') { openAdmin(); return; }
    if (go?.dataset.go === 'activity') { openActivity(); return; }
    if (go?.dataset.go === 'chats') { openChats(); return; }
    if (go?.dataset.go === 'me') { openProfilePage(state.user.uid); return; }
    if (go?.dataset.go === 'logout') { closeModal('page'); store.signOut().catch(fail); return; }
    const ph = t.closest('[data-photo]');
    if (ph) { applyAvatar(ph.dataset.photo === 'google' ? safePhoto(state.user?.photo) : '').catch(fail); return; }
    if (t.closest('[data-close]')) closeModal('page');
  });
  page.addEventListener('change', e => { if (e.target.matches('#avatarInput, #avatarInput2')) setAvatar(e.target.files?.[0]); });
  page.addEventListener('submit', e => {
    if (e.target.id === 'profEdit') saveProfilePage(e);
    if (e.target.id === 'chatForm') { e.preventDefault(); const i = e.target.msg; sendChat(i.value); i.value = ''; i.focus(); autoGrow(i); }
  });
  page.addEventListener('input', e => {
    if (e.target.name === 'msg') autoGrow(e.target);
    if (e.target.id === 'modTest' || e.target.id === 'modWords') {
      // Živý test moderace podle toho, co je zrovna napsané v seznamu (i neuložené).
      const words = $('#modWords').value.split(/\n|,/).map(w => w.trim().toLowerCase()).filter(Boolean);
      const saved = state.moderation;
      state.moderation = { words };
      const hit = $('#modTest').value.trim() ? badComment($('#modTest').value) : null;
      state.moderation = saved;
      $('#modTestOut').textContent = !$('#modTest').value.trim() ? '' : hit ? `🚫 Neprojde (zachytí „${hit}“)` : '✅ Projde';
    }
  });
  page.addEventListener('keydown', e => {
    if (e.target.name === 'msg' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && canHover()) { e.preventDefault(); e.target.form.requestSubmit(); }
  });
  const lb = $('#lightbox');
  lb.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal('lightbox'); });
  $('#lbPrev').onclick = () => lb._step?.(-1);
  $('#lbNext').onclick = () => lb._step?.(1);
  $('#lbDel').onclick = () => lb._del?.();
  lb.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') lb._step?.(-1); if (e.key === 'ArrowRight') lb._step?.(1); });
  let sx = null;
  lb.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) lb._step?.(dx < 0 ? 1 : -1); sx = null; });
}

function bindUi() {
  $('#loginBtn').onclick = () => storeP.then(s => s.signIn()).catch(fail);
  $('#logoutBtn').onclick = () => { closeProfileMenu(); store.signOut().catch(fail); };
  $('#installBtn').onclick = async () => {
    const pr = state.installPrompt;
    closeProfileMenu();
    if (!pr) {
      if (state.installOn === 'pc') {
        await confirmDialog('Zaplout do Docku na Macu', 'Jasně', {
          tone: 'ok', cancel: '',
          sub: 'V Safari otevři nahoře menu Soubor → „Přidat do Docku…“. Zaplout pak najdeš v Docku a ve složce Aplikace a otevře se ve vlastním okně jako normální aplikace.',
        });
      } else {
        await confirmDialog('Zaplout na plochu iPhonu', 'Jasně', {
          tone: 'ok', cancel: '',
          sub: 'V Safari klepni dole na Sdílet (čtvereček se šipkou ⬆️), sjeď níž a vyber „Přidat na plochu“. Pak se Zaplout otevírá jako normální appka, přes celou obrazovku.',
        });
      }
      return;
    }
    pr.prompt();
    await pr.userChoice.catch(() => {});
    state.installPrompt = null;
    $('#installBtn').hidden = true;
  };
  $('#checker').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal('checker'); });
  $('#meBtn').onclick = e => { e.stopPropagation(); if (needAccount('me')) return; $('#profileMenu').hidden ? openProfileMenu() : closeProfileMenu(); };
  $('#guestBtn').onclick = () => storeP.then(s => s.signInGuest()).catch(fail);
  $('#guestBar').onclick = () => needAccount();
  $('#ggLogin').onclick = () => { closeModal('guestGate'); store.signIn().catch(fail); };
  $('#ggLeave').onclick = () => { closeModal('guestGate'); store.signOut().catch(fail); };
  $('#guestGate').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal('guestGate'); });
  $('#profileBtn').onclick = () => openProfilePage(state.user.uid);
  $('#adminBtn').onclick = () => openAdmin();
  $('#activityBtn').onclick = () => openActivity();
  $('#share').addEventListener('click', e => {
    if (e.target.closest('[data-close]')) { closeModal('share'); return; }
    const b = e.target.closest('[data-sh]');
    if (b) doShare(b.dataset.sh);
  });
  $('#shMore').onclick = () => doShare('more');
  $('#inviteBtn').onclick = () => openShare({ heading: 'Pozvat chábry', sub: 'Pošli kámošům odkaz na Zaplout', title: 'Zaplout', text: 'Chábři, máme vlastní pivní mapu 🍺 Kam dneska zaplujem?', url: location.origin + location.pathname });
  $('#chatsBtn').onclick = () => openSocial('chats');
  $('#tourBtn').onclick = () => { closeProfileMenu(); setTimeout(() => startTour(0), 200); };
  $('#dockPeople').onclick = () => openSocial('friends');
  $('#dockEvents').onclick = () => openSocial('events');
  $('#bnav').onclick = ev => { const b = ev.target.closest('[data-nav]'); if (b) navGo(b.dataset.nav); };
  $('#evbar').onclick = ev => {
    const qb = ev.target.closest('[data-evbar-quiz]');
    if (qb) { openEventEditor(qb.dataset.evbarQuiz, 'quiz'); return; }
    const b = ev.target.closest('[data-evbar], [data-evbar-ev]');
    if (!b) return;
    if (b.dataset.evbar === 'new') return openEventEditor();
    openSocial('events');
    if (b.dataset.evbarEv) requestAnimationFrame(() => {
      const card = $(`#socialInner [data-ev="${CSS.escape(b.dataset.evbarEv)}"]`);
      if (card) { card.scrollIntoView({ block: 'center' }); card.classList.add('ev--flash'); }
    });
  };
  addEventListener('resize', () => renderEvbar());
  const evm = $('#eventModal');
  evm.addEventListener('click', e => {
    const t = e.target, d = state.evDraft;
    if (t.closest('[data-close]')) { closeModal('eventModal'); return; }
    const ty = t.closest('[data-evtype]');
    if (ty && d) {
      d.type = ty.dataset.evtype;
      $$('[data-evtype]', evm).forEach(b => b.setAttribute('aria-selected', b === ty));
      const sp = $('.ev-spots', evm); sp.hidden = d.type === 'beer';
      if (d.type === 'quiz' && !(Number(sp.querySelector('input').value) > 0)) sp.querySelector('input').value = 5;
      $('[name="title"]', evm).placeholder = d.type === 'quiz' ? 'Kvíz – hledáme lidi do týmu' : d.type === 'beer' ? 'Jdeme na jedno' : 'Co se chystá?';
      // U kvízu rovnou nabídnout nejbližší hospodu, kde se kvíz hraje.
      if (d.type === 'quiz') {
        const ref = refPoint();
        const qp = (state.pubs || []).filter(x => quizOf(x)).sort((a, b) => (quizToday(b) - quizToday(a)) || distance(ref, a) - distance(ref, b))[0];
        if (qp) $('[name="pub"]', evm).value = qp.id;
      }
      renderEvSuggest();
      return;
    }
    const sp = t.closest('[data-evpub]');
    if (sp) { $('[name="pub"]', evm).value = sp.dataset.evpub; haptic(6); renderEvSuggest(); return; }
    if (t.closest('[data-evloc]')) {
      t.closest('[data-evloc]').textContent = 'Hledám polohu…';
      locate(false);
      const started = Date.now();
      const wait = setInterval(() => {
        if (state.pos || Date.now() - started > 15000 || !$('#eventModal').classList.contains('open')) {
          clearInterval(wait);
          if (!state.pos) { toast('Polohu se nepodařilo zjistit. Povol ji v prohlížeči.'); renderEvSuggest(); return; }
          const ref = state.pos;
          const near = [...(state.pubs || [])].sort((a, b) => distance(ref, a) - distance(ref, b));
          const pick = (d.type === 'quiz' && near.find(x => quizOf(x) && quizToday(x))) || near[0];
          if (pick) $('[name="pub"]', evm).value = pick.id;
          // Doplnit vzdálenosti i do rozbalovacího seznamu.
          for (const o of $$('[name="pub"] option', evm)) {
            const x = pubById(o.value);
            if (x) o.textContent = `${x.name} · ${fmtDist(distance(ref, x))}`;
          }
          renderEvSuggest();
        }
      }, 300);
      return;
    }
    const dy = t.closest('[data-evday]');
    if (dy && d) { d.day = Number(dy.dataset.evday); $$('[data-evday]', evm).forEach(b => b.setAttribute('aria-pressed', b === dy)); return; }
    const vs = t.closest('[data-evvis]');
    if (vs && d) { d.vis = vs.dataset.evvis; $$('[data-evvis]', evm).forEach(b => b.setAttribute('aria-selected', b === vs)); return; }
    const iv = t.closest('[data-evinv]');
    if (iv && d) { const u = iv.dataset.evinv; d.invited.has(u) ? d.invited.delete(u) : d.invited.add(u); iv.setAttribute('aria-pressed', d.invited.has(u)); }
  });
  evm.addEventListener('submit', e => { e.preventDefault(); saveEvent(e.target); });
  evm.addEventListener('change', e => { if (e.target.name === 'pub') renderEvSuggest(); });
  $('#dockChats').onclick = () => openSocial('chats');
  $('#dockAct').onclick = () => openSocial('activity');
  $('#dockFab').onclick = () => openSocial(pendingInvites().length ? 'events' : unreadChats().length ? 'chats' : incomingRequests().length ? 'friends' : upcomingEvents().length ? 'events' : 'friends');
  bindPages();
  document.addEventListener('pointerdown', e => {
    if (!$('#profileMenu').hidden && !e.target.closest('#profileMenu, #meBtn')) closeProfileMenu();
  });

  const q = $('#q');
  const onSearch = debounce(() => { renderList.done = false; render(); }, 120);
  q.addEventListener('input', () => {
    state.filters.q = q.value;
    $('#qClear').hidden = !q.value;
    if (state.openId) closeDetail();
    onSearch();
  });
  q.addEventListener('focus', () => { if (!isDesktop()) setSnap('full'); });
  q.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const first = visiblePubs()[0];
      if (first) { q.blur(); openDetail(first.id); }
    }
  });
  $('#homeBtn').onclick = goHome;
  $('#qClear').onclick = () => { q.value = ''; state.filters.q = ''; $('#qClear').hidden = true; render(); q.focus(); };

  $('#filterBtn').onclick = () => { renderFilterPanel(); openModal('filters'); };
  $('#filters').addEventListener('click', e => {
    const t = e.target, f = state.filters;
    if (t.closest('[data-close]')) { closeModal('filters'); return; }
    if (t.closest('[data-fmybeers]')) { closeModal('filters'); openMyBeers(); return; }
    const b = t.closest('[data-fsort],[data-flevel],[data-ftype],[data-ftag],[data-fbeer],[data-fmine]');
    if (!b) return;
    const d = b.dataset;
    if (d.fbeer) f.beers.has(d.fbeer) ? f.beers.delete(d.fbeer) : f.beers.add(d.fbeer);
    if (d.fmine) f.beers = sameSet(f.beers, new Set(myBeers())) ? new Set() : new Set(myBeers());
    if (d.fsort) f.sort = d.fsort;
    if (d.flevel) { const n = Number(d.flevel); f.level = f.level === n ? null : n; }
    if (d.ftype) f.type = f.type === d.ftype ? null : d.ftype;
    if (d.ftag) f.tags.has(d.ftag) ? f.tags.delete(d.ftag) : f.tags.add(d.ftag);
    haptic(6);
    filtersChanged();
  });
  $('#filters').addEventListener('change', e => {
    if (e.target.id === 'fpFriends') { state.filters.friends = e.target.checked; filtersChanged(); }
    if (e.target.id === 'fpQuiz') { state.filters.quiz = e.target.checked; filtersChanged(); }
    if (e.target.id === 'fpNoprice') { state.filters.noprice = e.target.checked; filtersChanged(); }
  });
  $('#fpReset').onclick = () => {
    Object.assign(state.filters, { level: null, type: null, friends: false, quiz: false, noprice: false, sort: 'near', beers: new Set() });
    state.filters.tags.clear();
    filtersChanged();
  };
  $('#chips').onclick = e => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const f = state.filters;
    if (b.dataset.level) { const n = Number(b.dataset.level); f.level = f.level === n ? null : n; }
    if (b.dataset.type) f.type = f.type === b.dataset.type ? null : b.dataset.type;
    if (b.dataset.tag) f.tags.has(b.dataset.tag) ? f.tags.delete(b.dataset.tag) : f.tags.add(b.dataset.tag);
    if ('quiz' in b.dataset) f.quiz = !f.quiz;
    if ('sortnew' in b.dataset) {
      f.sort = f.sort === 'new' ? 'near' : 'new';
      // Ať je výsledek hned vidět: na mobilu vytáhnout seznam.
      if (f.sort === 'new' && !isDesktop() && $('#sheet').dataset.snap === 'peek') setSnap('half');
    }
    if ('mine' in b.dataset) {
      const mb = new Set(myBeers());
      f.beers = !mb.size || sameSet(f.beers, mb) ? new Set() : mb;
      if (f.beers.size && !visiblePubs().length) toast('Tvoje piva tu zatím nikdo nezapsal. Zkus oddálit mapu nebo upravit výběr.');
    }
    if ('friends' in b.dataset) {
      f.friends = !f.friends;
      if (f.friends && !friendIds().size) toast('Zatím nemáš žádné maníky. Přidáš je v profilu.');
    }
    filtersChanged();
  };

  const list = $('#list');
  list.onclick = e => { const c = e.target.closest('.card'); if (c) openDetail(c.dataset.id); };
  list.addEventListener('pointerover', e => {
    if (!canHover()) return;
    const c = e.target.closest('.card');
    if (c) setHover(c.dataset.id);
  });
  list.addEventListener('pointerleave', () => setHover(null));

  const insp = $('#inspector');
  insp.addEventListener('pointerenter', () => clearTimeout(inspectHideT));
  insp.addEventListener('pointerleave', () => inspectLeave());
  $('#inspClose').onclick = () => { if (state.inspectId) endPreview(); else closeDetail(); };

  $('#backBtn').onclick = () => closeDetail();
  addEventListener('popstate', e => {
    const id = e.state?.p;
    if (id && pubById(id)) openDetail(id, { push: false });
    else closeDetail({ fromHistory: true });
  });

  $('#modeBtn').onclick = () => {
    state.mapMode = state.mapMode === 'price' ? 'names' : 'price';
    $('#modeBtn').setAttribute('aria-pressed', state.mapMode === 'price');
    renderMap(visiblePubs());
    toast(state.mapMode === 'price' ? 'Na mapě vidíš i cenu nejlevnějšího půllitru.' : 'Na mapě vidíš názvy hospod.');
  };
  $('#locBtn').onclick = () => locate(true);

  // Přidání: nejdřív stačí napsat název (najde se na mapě), špendlík je jen záloha.
  $('#addBtn').onclick = () => {
    if (needAccount('add')) return;
    const c = map.getCenter();
    openEditor(null, state.pos ? { ...state.pos } : { lat: c.lat, lng: c.lng }, { noPin: true });
  };
  $('#placeCancel').onclick = () => stopPlacing();
  $('#placeOk').onclick = () => { haptic(10); confirmPlacing(); };
  $('#editForm').onsubmit = saveEditor;

  const onDetailClick = async e => {
    const ph = e.target.closest('[data-photo-open]');
    if (ph) { openLightbox(e.target.closest('.insp') ? state.inspectId : state.openId, ph.dataset.photoOpen); return; }
    const prof = e.target.closest('[data-profile]');
    if (prof) { if (!needAccount('people')) openProfilePage(prof.dataset.profile); return; }
    const rb = e.target.closest('[data-rate]');
    if (rb) { rate(rb); return; }
    const v = e.target.closest('[data-verdict]');
    if (v) { v.parentElement.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === v)); return; }
    const evb = e.target.closest('[data-evact]');
    if (evb) { eventAction(evb); return; }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'newevent' || a.dataset.act === 'quizteam') {
      openEventEditor(e.target.closest('.insp') ? state.inspectId : state.openId, a.dataset.act === 'quizteam' ? 'quiz' : null);
      return;
    }
    if (a.dataset.act === 'checkin') { checkIn(e.target.closest('.insp') ? state.inspectId : state.openId); return; }
    if (a.dataset.act === 'checkout') { checkOut(); return; }
    if (isGuest() && ['verify', 'edit', 'move', 'delete', 'send'].includes(a.dataset.act)) { needAccount(a.dataset.act === 'send' ? 'people' : 'edit'); return; }
    const inPreview = !!e.target.closest('.insp');
    const p = pubById(inPreview ? state.inspectId : state.openId);
    if (!p) return;
    try {
      switch (a.dataset.act) {
        case 'open':
          openDetail(p.id);
          break;
        case 'verify': {
          const mineNow = p.verifiedBy === state.user.uid && p.verifiedAt && Date.now() - p.verifiedAt < 86400000;
          if (mineNow) {
            // Odkliknutí: vrátí ověření tomu, kdo ho měl předtím.
            if (!p.prevVerifiedBy) { toast('Tohle ověření už vrátit nejde.'); break; }
            if (!(await confirmDialog('Vzít ověření zpátky?', 'Vzít zpátky', { sub: 'Ceny pak zase budou vypadat podle předchozího ověření.', tone: 'ok', cancel: 'Nechat' }))) break;
            const upd = { verifiedBy: p.prevVerifiedBy, verifiedAt: p.prevVerifiedAt || p.createdAt || 0 };
            if (p.prevTaps) { upd.taps = p.prevTaps; upd.prevTaps = null; }
            await store.updatePub(p.id, upd);
            toast('Ověření vráceno.');
            break;
          }
          const webTaps = (p.taps || []).some(t => t.web);
          const ok = await confirmDialog('Opravdu ověřit ceny?', 'Jo, ověřuju', {
            sub: `Byl(a) jsi v ${p.name} nedávno a víš, kolik co stojí? ${webTaps ? 'Ceny z internetu tím potvrdíš pod svým jménem.' : 'Ověření se ukáže pod tvým jménem.'}`,
            tone: 'ok', cancel: 'Ještě ne',
          });
          if (!ok) break;
          haptic([10, 40, 10]);
          a.classList.add('done', 'pop');
          const upd = { verifiedAt: Date.now(), verifiedBy: state.user.uid, prevVerifiedBy: p.verifiedBy || p.addedBy, prevVerifiedAt: p.verifiedAt || p.createdAt || 0 };
          if (webTaps) {
            upd.prevTaps = p.taps;
            upd.taps = p.taps.map(t => (t.web ? { beer: t.beer, size: t.size, price: t.price, by: state.user.uid, at: Date.now() } : t));
          }
          await store.updatePub(p.id, upd);
          toast('Díky! Ceny jsou ověřené tvým jménem. ✅');
          break;
        }
        case 'edit':
          openEditor(p);
          break;
        case 'share':
          openShare({ title: p.name, text: `${p.name}, zaplujem? 🍺`, url: pubShareUrl(p), sub: p.name });
          break;
        case 'send':
          openSendPub(p.id);
          break;
        case 'move':
          startPlacing('move', p);
          break;
        case 'delete':
          if (await confirmDialog(`Opravdu smazat „${p.name}“ z mapy?`)) {
            closeDetail();
            await store.deletePub(p.id);
            toast('Smazáno.');
          }
          break;
        case 'delfood':
          await store.deleteFood(p.id, a.dataset.id);
          break;
      }
    } catch (err) {
      fail(err);
    }
  };
  $('#detail').addEventListener('click', onDetailClick);
  for (const el of [$('#detail'), $('#inspectorBody')]) {
    el.addEventListener('change', e => { if (e.target.matches('[data-photo-add]')) addPubPhoto(e.target); });
    el.addEventListener('click', e => {
      if (!isGuest()) return;
      const t = e.target;
      const why = t.closest('[data-photo-add], .gallery__add, .hero label') ? 'photo' : t.closest('details.adder summary') ? 'food' : null;
      if (why) { e.preventDefault(); e.stopPropagation(); needAccount(why); }
    }, true);
  }
  $('#inspectorBody').addEventListener('click', onDetailClick);

  const onFoodSubmit = async e => {
    if (e.target.id !== 'foodForm') return;
    e.preventDefault();
    const f = e.target;
    const fd = new FormData(f);
    const verdict = f.querySelector('[data-verdict][aria-pressed="true"]')?.dataset.verdict || 'up';
    const dish = String(fd.get('dish')).trim();
    if (!dish) return;
    try {
      f.reset();
      await store.addFood(state.openId, {
        dish, verdict,
        price: Number(fd.get('price')) || null,
        note: String(fd.get('note')).trim(),
        by: state.user.uid,
        createdAt: Date.now(),
      });
      toast('Zapsáno. Dobrou chuť!');
    } catch (err) {
      fail(err);
    }
  };
  $('#detail').addEventListener('submit', onFoodSubmit);
  $('#inspectorBody').addEventListener('submit', onFoodSubmit);

  document.addEventListener('click', e => {
    const c = e.target.closest('[data-close]');
    if (c && c.closest('.modal')?.id === 'editor') closeModal('editor');
  });
  // Na mobilu posunout pole nad klávesnici.
  document.addEventListener('focusin', e => {
    if (isDesktop() || !e.target.matches('input, textarea, select') || e.target.closest('.searchbar')) return;
    setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
  });
  // Tabulátor nevyskočí z otevřeného okna.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const m = $$('.modal.open').pop();
    if (!m) return;
    const items = $$(FOCUSABLE, m).filter(el => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  document.addEventListener('keydown', e => {
    const typing = e.target.closest('input, textarea, select');
    if (e.key === '/' && !typing) { e.preventDefault(); $('#q').focus(); return; }
    if (e.key !== 'Escape') return;
    const open = $$('.modal.open').pop();
    if (open) { open.id === 'confirm' ? open.querySelector('[data-close]').click() : closeModal(open.id); return; }
    if (!$('#profileMenu').hidden) { closeProfileMenu(); return; }
    if (state.inspectId) { closeInspector(); return; }
    if (document.body.classList.contains('placing')) { stopPlacing(); return; }
    if (typing === $('#q') && $('#q').value) { $('#qClear').click(); return; }
    if (state.openId) closeDetail();
  });
}

boot();
