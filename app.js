import { createStore, isDemo } from './store.js?v=4';

/* ---------- Nastavení ---------- */
const TYPES = ['Hospoda', 'Pivnice', 'Craft bar', 'Restaurace', 'Bar'];
const TAGS = ['Zahrádka', 'Jídlo', 'Kuřácká', 'Nekuřácká', 'Šipky', 'Sport v TV', 'Dlouho otevřeno'];
const COLORS = ['#C8423B', '#2F6DB5', '#3C8A55', '#D98A1E', '#7B4FB0', '#1F7A80', '#A0522D', '#C2407F'];
const SIZES = [0.5, 0.4, 0.3];
// Našeptávač: běžná piva (v Ústí vede Březňák, pak Pilsner) + vše, co už je na mapě.
const COMMON_BEERS = [
  'Březňák světlý', 'Březňák 11°', 'Březňák ležák 12°', 'Pilsner Urquell 12°', 'Gambrinus 10°', 'Gambrinus 11°',
  'Zlatopramen 11°', 'Krušovice 10°', 'Krušovice 12°', 'Kozel 11°', 'Kozel tmavý', 'Radegast 12°',
  'Bernard 11°', 'Bernard 12°', 'Starobrno 10°', 'Budvar 12°', 'Staropramen 11°', 'Hoegaarden', 'Birell',
];
const STALE_DAYS = 180;
const PRICE_LEVELS = { cheap: 50, mid: 70 }; // Kč za přepočtený půllitr: do 50 = $, do 70 = $$, víc = $$$
const DEFAULT_VIEW = [50.6600, 14.0400]; // Ústí nad Labem
const ADMIN_EMAIL = 'tohlejekuba@gmail.com';

/* ---------- Stav ---------- */
const state = {
  user: null, profile: null, profiles: {}, pubs: [], food: [],
  pos: null, filters: { level: null, type: null, q: '' },
  mapMode: 'people', openId: null, unsubFood: null, editing: null, started: false,
};
let store, map, meMarker;
const markers = new Map();

/* ---------- Pomocníci ---------- */
const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeColor = c => (COLORS.includes(c) ? c : '#1E1B18');
const initial = name => (name || '?').trim().charAt(0).toUpperCase() || '?';
const nameOf = uid => state.profiles[uid]?.name || 'někdo';
const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
const fmtSize = s => String(s).replace('.', ',') + ' l';
const fmtDate = ts => (ts ? new Date(ts).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' }) : '');

const halfLitre = t => (t.price / t.size) * 0.5;
function cheapest(p) {
  const prices = (p.taps || []).filter(t => t.price > 0 && t.size > 0).map(halfLitre);
  return prices.length ? Math.min(...prices) : null;
}
function priceLevel(p) {
  const c = cheapest(p);
  if (c == null) return 0;
  return c <= PRICE_LEVELS.cheap ? 1 : c <= PRICE_LEVELS.mid ? 2 : 3;
}
const lvlHtml = n => (n ? `<span class="lvl" title="Cenová hladina">${'$'.repeat(n)}<i>${'$'.repeat(3 - n)}</i></span>` : '');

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

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
function fail(err) {
  console.error(err);
  toast('Něco se nepovedlo' + (err?.code ? ` (${err.code})` : '') + '. Zkus to znovu.');
}

/* ---------- Start ---------- */
async function boot() {
  if (isDemo) document.body.classList.add('is-demo');
  initMap();
  renderChips();
  bindUi();
  locate();

  try {
    store = await createStore();
  } catch (err) {
    fail(err);
    return;
  }
  if (isDemo) $('#loginBtn').textContent = 'Vyzkoušet ukázku';

  store.onUser(async user => {
    state.user = user;
    if (!user) { show('login'); return; }
    try {
      state.profile = await store.getProfile(user.uid);
    } catch (err) {
      fail(err);
      show('login');
      return;
    }
    if (state.profile) enterApp();
    else openProfile(true);
  });
}

function show(screen) {
  document.body.dataset.screen = screen;
  if (screen === 'app') requestAnimationFrame(() => map.invalidateSize());
}

function enterApp() {
  show('app');
  renderAvatar();
  if (state.started) return;
  state.started = true;
  store.onProfiles(p => { state.profiles = p; render(); if (state.openId) renderDetail(); }, fail);
  store.onPubs(list => { state.pubs = list; render(); if (state.openId) renderDetail(); }, fail);
}

/* ---------- Mapa ---------- */
function initMap() {
  map = L.map('map', { zoomControl: false }).setView(DEFAULT_VIEW, 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  map.on('moveend', () => { if (!state.pos) renderList(); });
}

function locate(recenter = false) {
  if (!navigator.geolocation) { toast('Tenhle prohlížeč neumí zjistit polohu.'); return; }
  navigator.geolocation.getCurrentPosition(onPosition(recenter || !isDemo), () => {
    toast('Bez polohy řadím hospody od středu mapy.');
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  if (!locate.watching) {
    locate.watching = true;
    navigator.geolocation.watchPosition(onPosition(false), () => {}, { enableHighAccuracy: true, maximumAge: 30000 });
  }
}
function onPosition(recenter) {
  return p => {
    state.pos = { lat: p.coords.latitude, lng: p.coords.longitude };
    const ll = [state.pos.lat, state.pos.lng];
    if (!meMarker) {
      meMarker = L.marker(ll, {
        icon: L.divIcon({ className: 'me', html: '<span></span>', iconSize: [18, 18] }),
        interactive: false, keyboard: false, zIndexOffset: -1000,
      }).addTo(map);
    } else {
      meMarker.setLatLng(ll);
    }
    if (recenter) map.setView(ll, Math.max(map.getZoom(), 15));
    renderList();
  };
}

const pinIcon = html => L.divIcon({ className: 'pin-wrap', html, iconSize: [0, 0] });
function pinHtml(p) {
  const color = safeColor(state.profiles[p.addedBy]?.color);
  if (state.mapMode === 'price') {
    const c = cheapest(p);
    return `<div class="pin" style="--c:${color}">${c == null ? '?' : Math.round(c)}</div>`;
  }
  return `<div class="pin" style="--c:${color}">${esc(initial(nameOf(p.addedBy)))}</div>`;
}
function renderMarkers(list) {
  const ids = new Set(list.map(p => p.id));
  for (const [id, m] of markers) {
    if (!ids.has(id)) { m.remove(); markers.delete(id); }
  }
  for (const p of list) {
    const html = pinHtml(p);
    let m = markers.get(p.id);
    if (!m) {
      m = L.marker([p.lat, p.lng], { icon: pinIcon(html), title: p.name, riseOnHover: true })
        .addTo(map)
        .on('click', () => openDetail(p.id));
      m._html = html;
      markers.set(p.id, m);
    } else {
      m.setLatLng([p.lat, p.lng]);
      if (m._html !== html) { m.setIcon(pinIcon(html)); m._html = html; }
    }
    m.getElement()?.classList.toggle('is-active', p.id === state.openId);
  }
}

/* ---------- Seznam ---------- */
function visiblePubs() {
  const ref = state.pos || map.getCenter();
  const { level, type, q } = state.filters;
  const query = q.trim().toLocaleLowerCase('cs');
  return state.pubs
    .map(p => ({ ...p, _d: distance(ref, p), _lvl: priceLevel(p) }))
    .filter(p => !level || p._lvl === level)
    .filter(p => !type || p.type === type)
    .filter(p => !query
      || p.name.toLocaleLowerCase('cs').includes(query)
      || (p.taps || []).some(t => t.beer.toLocaleLowerCase('cs').includes(query)))
    .sort((a, b) => a._d - b._d);
}

function render() {
  const list = visiblePubs();
  renderMarkers(list);
  renderList(list);
  renderAvatar();
  renderBeerSuggestions();
}

function renderList(list = visiblePubs()) {
  const n = list.length;
  $('#count').textContent = state.pubs.length
    ? `${n} ${plural(n, 'hospoda', 'hospody', 'hospod')} · ${state.pos ? 'od nejbližší' : 'od středu mapy'}`
    : '';
  if (!state.pubs.length) {
    $('#list').innerHTML = `<div class="empty"><strong>Mapa je zatím prázdná</strong>Přidej první hospodu, kterou parta zná.</div>`;
    return;
  }
  if (!n) {
    $('#list').innerHTML = `<div class="empty"><strong>Nic takového</strong>Zkus povolit filtry nebo hledat jinak.</div>`;
    return;
  }
  $('#list').innerHTML = list.map((p, i) => cardHtml(p, i)).join('');
}

function cardHtml(p, i) {
  const taps = (p.taps || []).slice(0, 3).map(t => esc(t.beer)).join(' · ');
  const meta = [esc(p.type), p.tags?.length ? esc(p.tags.slice(0, 2).join(', ').toLocaleLowerCase('cs')) : ''].filter(Boolean).join(' · ');
  return `<button class="card${p.id === state.openId ? ' is-active' : ''}" data-id="${esc(p.id)}">
    <div class="card__top"><h3>${esc(p.name)}</h3><span class="card__dist">${fmtDist(p._d)}</span></div>
    <div class="card__meta">${meta}${p._lvl ? ' · ' + lvlHtml(p._lvl) : ''}</div>
    ${taps ? `<div class="card__taps">${taps}</div>` : ''}
    <div class="card__by"><span class="dot" style="--c:${safeColor(state.profiles[p.addedBy]?.color)}"></span>${esc(nameOf(p.addedBy))} · ověřeno ${ago(p.verifiedAt || p.createdAt)}</div>
  </button>`;
}

function renderChips() {
  const f = state.filters;
  const levels = [1, 2, 3].map(n => `<button class="chip" data-level="${n}" aria-pressed="${f.level === n}" title="${['', 'Do 50 Kč', '50–70 Kč', 'Přes 70 Kč'][n]} za půllitr">${'$'.repeat(n)}</button>`).join('');
  const types = TYPES.map(t => `<button class="chip" data-type="${esc(t)}" aria-pressed="${f.type === t}">${esc(t)}</button>`).join('');
  $('#chips').innerHTML = levels + '<span class="chip-sep"></span>' + types;
}

function renderAvatar() {
  const b = $('#meBtn');
  b.style.setProperty('--c', safeColor(state.profile?.color));
  b.textContent = initial(state.profile?.name);
}

function renderBeerSuggestions() {
  const beers = [...new Set([...COMMON_BEERS, ...state.pubs.flatMap(p => (p.taps || []).map(t => t.beer))])].sort((a, b) => a.localeCompare(b, 'cs'));
  $('#beers').innerHTML = beers.map(b => `<option value="${esc(b)}">`).join('');
}

/* ---------- Detail ---------- */
function openDetail(id) {
  state.openId = id;
  state.food = [];
  state.unsubFood?.();
  state.unsubFood = store.onFood(id, f => { state.food = f; renderDetail(); });
  renderDetail();
  $('#detail').classList.add('open');
  const p = state.pubs.find(x => x.id === id);
  if (p) map.panTo([p.lat, p.lng], { animate: true });
  render();
}

function closeDetail() {
  state.unsubFood?.();
  state.unsubFood = null;
  state.openId = null;
  $('#detail').classList.remove('open');
  render();
}

function renderDetail() {
  const p = state.pubs.find(x => x.id === state.openId);
  if (!p) { closeDetail(); return; }
  const lvl = priceLevel(p);
  const verifier = p.verifiedBy || p.addedBy;
  const mine = p.addedBy === state.user?.uid || state.user?.email === ADMIN_EMAIL;
  const taps = p.taps || [];
  const meta = [esc(p.type), lvlHtml(lvl), state.pos ? fmtDist(distance(state.pos, p)) : ''].filter(Boolean);

  // Zachovat rozepsané jídlo při překreslení.
  const old = $('#foodForm');
  const draft = old ? Object.fromEntries(new FormData(old)) : null;
  const draftVerdict = old?.querySelector('[aria-pressed="true"]')?.dataset.verdict;

  $('#detailBody').innerHTML = `
    <div class="d-meta">${meta.join('<span>·</span>')}</div>
    <h2 class="d-title">${esc(p.name)}</h2>
    ${p.tags?.length ? `<div class="tags">${p.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}

    <div class="section">
      <h4 class="label">Na čepu</h4>
      ${taps.length
        ? `<div class="taps">${taps.map(t => `<div class="tap"><span class="tap__beer">${esc(t.beer)}</span><span class="tap__size">${fmtSize(t.size)}${t.at && Date.now() - t.at > STALE_DAYS * 86400000 ? ` · <span title="Cena z roku ${new Date(t.at).getFullYear()} – stojí za ověření">${new Date(t.at).getFullYear()}</span>` : ''}</span><span class="tap__price">${Math.round(t.price)} Kč</span></div>`).join('')}</div>`
        : `<p class="fine">Zatím nikdo nezapsal, co tu čepují.</p>`}
      <p class="fine">Ověřeno ${ago(p.verifiedAt || p.createdAt)} · <span class="dot" style="--c:${safeColor(state.profiles[verifier]?.color)}"></span>${esc(nameOf(verifier))}</p>
    </div>

    <div class="actions">
      <button class="btn" data-act="verify">✓ Pořád platí</button>
      <button class="btn btn--ghost" data-act="edit">Upravit</button>
      <a class="btn btn--ghost" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}" target="_blank" rel="noopener">Navigovat</a>
    </div>

    ${p.note ? `<p class="quote">${esc(p.note)}</p>` : ''}

    <div class="section">
      <h4 class="label">Jídlo</h4>
      ${state.food.length ? state.food.map(foodHtml).join('') : `<p class="fine">Ještě nikdo nic nezapsal.</p>`}
      <form class="foodform" id="foodForm">
        <input class="input" name="dish" placeholder="Co jsi měl(a)?" maxlength="60" required aria-label="Jídlo">
        <input class="input" name="price" type="number" inputmode="numeric" min="0" max="3000" placeholder="Kč" aria-label="Cena v Kč">
        <input class="input wide" name="note" placeholder="Poznámka (nepovinné)" maxlength="140" aria-label="Poznámka">
        <div class="verdict wide">
          <button type="button" class="chip" data-verdict="up" aria-pressed="true">👍 Doporučuju</button>
          <button type="button" class="chip" data-verdict="down" aria-pressed="false">👎 Nebrat</button>
        </div>
        <button class="btn wide">Zapsat jídlo</button>
      </form>
    </div>

    <div class="d-foot">
      <span>Přidáno ${fmtDate(p.createdAt)} · ${esc(nameOf(p.addedBy))}${state.profiles[p.addedBy]?.founder ? ', zakladatel mapy' : ''}</span>
      ${mine ? `<button class="linkbtn danger" data-act="delete">Smazat</button>` : ''}
    </div>`;

  if (draft) {
    const f = $('#foodForm');
    for (const [k, v] of Object.entries(draft)) f.elements.namedItem(k).value = v;
    if (draftVerdict) f.querySelectorAll('[data-verdict]').forEach(b => b.setAttribute('aria-pressed', b.dataset.verdict === draftVerdict));
  }
}

function foodHtml(f) {
  return `<div class="food">
    <div class="food__top"><strong>${f.verdict === 'down' ? '👎' : '👍'} ${esc(f.dish)}</strong>${f.price ? `<span class="tap__price">${Math.round(f.price)} Kč</span>` : ''}</div>
    ${f.note ? `<div class="food__note">${esc(f.note)}</div>` : ''}
    <div class="food__by"><span class="dot" style="--c:${safeColor(state.profiles[f.by]?.color)}"></span>${esc(nameOf(f.by))} · ${ago(f.createdAt)}${f.by === state.user?.uid ? ` · <button class="linkbtn" data-act="delfood" data-id="${esc(f.id)}">smazat</button>` : ''}</div>
  </div>`;
}

/* ---------- Přidání a úprava ---------- */
function startPlacing() {
  closeModal('detail');
  document.body.classList.add('placing');
  requestAnimationFrame(() => {
    map.invalidateSize();
    if (state.pos) map.setView([state.pos.lat, state.pos.lng], Math.max(map.getZoom(), 17));
  });
}
function stopPlacing() {
  document.body.classList.remove('placing');
  requestAnimationFrame(() => map.invalidateSize());
}

function openEditor(pub, pos) {
  state.editing = pub ? { id: pub.id, old: pub.taps || [] } : { id: null, ...pos, old: [] };
  const p = pub || { name: '', type: 'Hospoda', tags: [], taps: [], note: '' };
  const f = $('#editForm');
  f.innerHTML = `
    <div class="ed">
      <h2>${pub ? 'Upravit hospodu' : 'Nová hospoda'}</h2>
      <label class="field"><span>Název</span><input class="input" name="name" required maxlength="60" placeholder="U Kocoura" value="${esc(p.name)}"></label>
      <fieldset class="field"><legend>Typ podniku</legend><div class="seg">
        ${TYPES.map(t => `<label class="chip chip--radio"><input type="radio" name="type" value="${esc(t)}"${p.type === t ? ' checked' : ''}>${esc(t)}</label>`).join('')}
      </div></fieldset>
      <fieldset class="field"><legend>Co tam je</legend><div class="seg">
        ${TAGS.map(t => `<label class="chip chip--radio"><input type="checkbox" name="tags" value="${esc(t)}"${p.tags?.includes(t) ? ' checked' : ''}>${esc(t)}</label>`).join('')}
      </div></fieldset>
      <fieldset class="field"><legend>Na čepu</legend>
        <div id="tapRows"></div>
        <button type="button" class="addrow" id="addTap">+ Další pivo</button>
      </fieldset>
      <label class="field"><span>Poznámka</span><textarea class="input" name="note" maxlength="200" placeholder="Proč sem chodíme?">${esc(p.note)}</textarea></label>
      <button class="btn btn--big" id="saveBtn">${pub ? 'Uložit změny' : 'Přidat na mapu'}</button>
    </div>`;
  const rows = $('#tapRows', f);
  (p.taps?.length ? p.taps : [{ beer: '', size: 0.5, price: '' }]).forEach(t => rows.append(tapRow(t)));
  $('#addTap', f).onclick = () => { const r = tapRow({ beer: '', size: 0.5, price: '' }); rows.append(r); r.querySelector('input').focus(); };
  openModal('editor');
  if (!pub) setTimeout(() => f.querySelector('[name="name"]').focus(), 380);
}

function tapRow(t) {
  const row = document.createElement('div');
  row.className = 'taprow';
  row.innerHTML = `
    <input class="input" name="beer" list="beers" maxlength="40" placeholder="Pivo, např. Pilsner 12°" value="${esc(t.beer)}" aria-label="Pivo">
    <select class="input" name="size" aria-label="Objem">${SIZES.map(s => `<option value="${s}"${Number(t.size) === s ? ' selected' : ''}>${fmtSize(s)}</option>`).join('')}</select>
    <input class="input" name="price" type="number" inputmode="numeric" min="1" max="500" placeholder="Kč" value="${esc(t.price)}" aria-label="Cena v Kč">
    <button type="button" class="iconbtn" aria-label="Odebrat pivo">×</button>`;
  row.querySelector('button').onclick = () => row.remove();
  return row;
}

async function saveEditor(e) {
  e.preventDefault();
  const f = e.target, ed = state.editing, uid = state.user.uid, now = Date.now();
  const taps = [...f.querySelectorAll('.taprow')]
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
    tags: [...f.querySelectorAll('[name="tags"]:checked')].map(i => i.value),
    taps,
    note: f.querySelector('[name="note"]').value.trim(),
    verifiedAt: now,
    verifiedBy: uid,
  };
  if (!data.name) return;

  const btn = $('#saveBtn', f);
  btn.disabled = true;
  try {
    if (ed.id) {
      await store.updatePub(ed.id, data);
      closeModal('editor');
      toast('Uloženo.');
    } else {
      const id = await store.addPub({ ...data, lat: ed.lat, lng: ed.lng, addedBy: uid, createdAt: now });
      closeModal('editor');
      toast('Hospoda je na mapě.');
      openDetail(id);
    }
  } catch (err) {
    fail(err);
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Profil ---------- */
function openProfile(first) {
  show('profile');
  const f = $('#profileForm');
  const p = state.profile || {};
  const taken = Object.values(state.profiles).map(x => x.color);
  f.dataset.color = p.color || COLORS.find(c => !taken.includes(c)) || COLORS[0];
  f.querySelector('[name="name"]').value = p.name || (state.user?.name || '').split(' ')[0];
  const paint = () => {
    $('#swatches').innerHTML = COLORS.map(c => `<button type="button" class="swatch" style="--c:${c}" data-color="${c}" aria-pressed="${c === f.dataset.color}" aria-label="Barva ${c}"></button>`).join('');
  };
  paint();
  $('#swatches').onclick = e => {
    const b = e.target.closest('.swatch');
    if (b) { f.dataset.color = b.dataset.color; paint(); }
  };
  $('#profileClose').hidden = first;
}

async function saveProfile(e) {
  e.preventDefault();
  const f = e.target;
  const name = f.querySelector('[name="name"]').value.trim();
  if (!name) return;
  const data = { name, color: safeColor(f.dataset.color) };
  if (!state.profile) data.createdAt = Date.now();
  try {
    await store.saveProfile(state.user.uid, data);
    state.profile = { ...state.profile, ...data };
    enterApp();
    render();
  } catch (err) {
    fail(err);
  }
}

/* ---------- Modály ---------- */
function openModal(id) { $('#' + id).classList.add('open'); }
function closeModal(id) {
  if (id === 'detail') { if (state.openId) closeDetail(); return; }
  $('#' + id).classList.remove('open');
}

/* ---------- Události ---------- */
function bindUi() {
  $('#loginBtn').onclick = () => store?.signIn().catch(fail);
  $('#logoutBtn').onclick = () => store.signOut().catch(fail);
  $('#profileClose').onclick = () => show('app');
  $('#profileForm').onsubmit = saveProfile;
  $('#meBtn').onclick = () => openProfile(false);

  $('#q').oninput = e => { state.filters.q = e.target.value; render(); };
  $('#chips').onclick = e => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const f = state.filters;
    if (b.dataset.level) { const n = Number(b.dataset.level); f.level = f.level === n ? null : n; }
    if (b.dataset.type) { f.type = f.type === b.dataset.type ? null : b.dataset.type; }
    renderChips();
    render();
  };
  $('#list').onclick = e => { const c = e.target.closest('.card'); if (c) openDetail(c.dataset.id); };

  $('#modeBtn').onclick = () => {
    state.mapMode = state.mapMode === 'price' ? 'people' : 'price';
    $('#modeBtn').setAttribute('aria-pressed', state.mapMode === 'price');
    render();
    toast(state.mapMode === 'price' ? 'Na mapě vidíš cenu nejlevnějšího půllitru.' : 'Na mapě vidíš, kdo hospodu přidal.');
  };
  $('#locBtn').onclick = () => {
    if (state.pos) map.setView([state.pos.lat, state.pos.lng], Math.max(map.getZoom(), 16));
    else locate(true);
  };

  $('#addBtn').onclick = startPlacing;
  $('#placeCancel').onclick = stopPlacing;
  $('#placeOk').onclick = () => {
    const c = map.getCenter();
    stopPlacing();
    openEditor(null, { lat: c.lat, lng: c.lng });
  };
  $('#editForm').onsubmit = saveEditor;

  $('#detailBody').addEventListener('click', async e => {
    const v = e.target.closest('[data-verdict]');
    if (v) { v.parentElement.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === v)); return; }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const p = state.pubs.find(x => x.id === state.openId);
    if (!p) return;
    try {
      switch (a.dataset.act) {
        case 'verify':
          await store.updatePub(p.id, { verifiedAt: Date.now(), verifiedBy: state.user.uid });
          toast('Díky, nabídka ověřena.');
          break;
        case 'edit':
          openEditor(p);
          break;
        case 'delete':
          if (confirm(`Opravdu smazat „${p.name}“ z mapy?`)) {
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
  });

  $('#detailBody').addEventListener('submit', async e => {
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
      toast('Jídlo zapsáno.');
    } catch (err) {
      fail(err);
    }
  });

  document.addEventListener('click', e => {
    const c = e.target.closest('[data-close]');
    if (c) closeModal(c.closest('.modal').id);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = [...document.querySelectorAll('.modal.open')].pop();
    if (open) closeModal(open.id);
    else if (document.body.classList.contains('placing')) stopPlacing();
  });
}

boot();
