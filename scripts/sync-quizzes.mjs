// Zaplout – automatická aktualizace hospodských kvízů (spouští GitHub Actions každý den).
//
// Postup:
//  1. Načte hospody z naší databáze (anonymní přihlášení – stejné, jaké používá host v appce).
//  2. Ze sitemapy hospodskykviz.cz vezme seznam podniků a vybere jen ty, jejichž název
//     odpovídá některé naší hospodě.
//  3. Stránku každého kandidáta stáhne (pomalu, jednu po druhé), vytáhne GPS a termín
//     příštího kvízu a potvrdí shodu podle vzdálenosti (do 150 m).
//  4. Do quiz.json uloží JEN podniky, které máme na mapě – jejich databázi nekopírujeme.
//
// Spuštění ručně: node scripts/sync-quizzes.mjs   (Node 20+, bez dalších balíčků)

import { readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('..', import.meta.url);
const OUT = new URL('quiz.json', ROOT);
const SITE = 'https://www.hospodskykviz.cz';
const UA = 'ZaploutBot/1.0 (+https://github.com/jakub-hlousek/pivni-mapa)';
const MATCH_M = 150;
const PAUSE_MS = 700;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || '').toLocaleLowerCase('cs').normalize('NFD').replace(/[̀-ͯ]/g, '');
const GENERIC = new Set(['restaurace', 'restaurant', 'hospoda', 'hostinec', 'pivnice', 'pub', 'bar', 'na', 'u', 'v', 'the', 'a', 'pod', 'nad', 'hotel', 'kavarna', 'bistro', 'pivovar', 'hospudka']);
const PLACES = new Set(['praha', 'prague', 'brno', 'ostrava', 'plzen', 'usti', 'labem', 'liberec', 'olomouc', 'pardubice', 'hradec', 'kralove', 'ceske', 'budejovice', 'zizkov', 'vinohrady', 'smichov', 'karlin', 'holesovice', 'vrsovice', 'nusle', 'dejvice', 'stodulky', 'mesto', 'nove', 'stare', 'ut', 'st', 'ct', 'pa', 'po', 'so', 'ne']);
const keyWords = name => norm(name).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !GENERIC.has(w) && !PLACES.has(w));
function distance(a, b) {
  const R = 6371e3, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'cs' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

// --- 1) Naše hospody ---
async function loadPubs() {
  const cfg = await readFile(new URL('firebase-config.js', ROOT), 'utf8');
  const apiKey = cfg.match(/apiKey:\s*"([^"]+)"/)?.[1];
  const projectId = cfg.match(/projectId:\s*"([^"]+)"/)?.[1];
  if (!apiKey || !projectId) throw new Error('V firebase-config.js chybí apiKey/projectId');
  const auth = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
  }).then(r => r.json());
  if (!auth.idToken) throw new Error('Anonymní přihlášení selhalo: ' + JSON.stringify(auth.error || auth));
  const pubs = [];
  let pageToken = '';
  do {
    const q = new URLSearchParams({ pageSize: '300' });
    for (const f of ['name', 'lat', 'lng']) q.append('mask.fieldPaths', f);
    if (pageToken) q.set('pageToken', pageToken);
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/pubs?${q}`, {
      headers: { Authorization: `Bearer ${auth.idToken}` },
    }).then(x => x.json());
    if (r.error) throw new Error('Čtení hospod selhalo: ' + r.error.message);
    for (const d of r.documents || []) {
      const f = d.fields || {};
      const num = v => Number(v?.doubleValue ?? v?.integerValue);
      const p = { id: d.name.split('/').pop(), name: f.name?.stringValue || '', lat: num(f.lat), lng: num(f.lng) };
      if (p.name && Number.isFinite(p.lat) && Number.isFinite(p.lng)) pubs.push(p);
    }
    pageToken = r.nextPageToken || '';
  } while (pageToken);
  return pubs;
}

// --- 2) Kandidáti ze sitemapy ---
async function venueSlugs() {
  const robots = await get(`${SITE}/robots.txt`).catch(() => '');
  if (/Disallow:\s*\/hospody/i.test(robots) || /Disallow:\s*\/\s*$/m.test(robots)) throw new Error('robots.txt zakazuje procházení – končím.');
  let urls = [];
  // 1) Sitemapa (když ji web má).
  try {
    const xml = await get(`${SITE}/sitemap.xml`);
    urls = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1]);
    const subs = urls.filter(u => /\.xml(\?|$)/.test(u));
    for (const s of subs) { await sleep(PAUSE_MS); urls.push(...[...(await get(s)).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1])); }
  } catch (e) { console.log(`Sitemapa není (${e.message}) – projdu seznam měst.`); }
  const fromUrls = list => list.map(u => u.match(/\/hospody\/([a-z0-9-]+)\/?(?:["'?#]|$)/)?.[1]).filter(s => s && s !== 'mesto');
  let slugs = fromUrls(urls);
  // 2) Záloha: stránka „Kde hrajeme“ → všechna města → odkazy na podniky.
  if (!slugs.length) {
    const hrefs = html => [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    const index = await get(`${SITE}/hospody`);
    const cities = [...new Set(hrefs(index).map(h => h.match(/\/hospody\/mesto\/([a-z0-9-]+)/)?.[1]).filter(Boolean))];
    console.log(`Měst: ${cities.length}`);
    for (const c of cities) {
      await sleep(PAUSE_MS);
      try { slugs.push(...fromUrls(hrefs(await get(`${SITE}/hospody/mesto/${c}`)).map(h => h + '"'))); } catch (e) { console.warn('!', c, e.message); }
    }
  }
  return [...new Set(slugs)];
}

// --- 3) Detail podniku ---
const DAYS = { pondeli: 1, utery: 2, streda: 3, ctvrtek: 4, patek: 5, sobota: 6, nedele: 0 };
function parseVenue(html, slug) {
  const name = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const gps = html.match(/maps\?q=\+?(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || html.match(/data-lat="(-?\d+\.\d+)"[^>]*data-lng="(-?\d+\.\d+)"/);
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const nx = text.match(/Příští kvíz[^0-9]{0,80}(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\s+(\d{1,2}):(\d{2})/i);
  if (!gps) return null;
  let day = null, time = '', next = null;
  if (nx) {
    const [, d, m, y, hh, mm] = nx.map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12));
    day = dt.getUTCDay();
    time = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    next = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T${time}`;
  } else {
    // Bez termínu (třeba pauza přes léto): zkusit den z textu stránky.
    const w = Object.keys(DAYS).find(k => norm(text).includes(k));
    if (w) day = DAYS[w];
  }
  if (day === null) return null;
  return { name: name || slug, slug, lat: Number(gps[1]), lng: Number(gps[2]), day, time, next };
}

async function main() {
  const prev = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{"venues":[]}'));
  const pubs = await loadPubs();
  console.log(`Hospod na mapě: ${pubs.length}`);
  const slugs = await venueSlugs();
  console.log(`Podniků v sitemapě: ${slugs.length}`);
  const withKw = pubs.map(p => ({ ...p, kw: keyWords(p.name) })).filter(p => p.kw.length);
  const candidates = slugs.filter(s => { const words = new Set(s.split('-')); return withKw.some(p => p.kw.every(w => words.has(w) || s.includes(w))); });
  console.log(`Kandidátů podle názvu: ${candidates.length}`);

  const venues = [];
  let failed = 0;
  for (const slug of candidates) {
    await sleep(PAUSE_MS);
    let v;
    try { v = parseVenue(await get(`${SITE}/hospody/${slug}`), slug); } catch (e) { failed++; console.warn('!', slug, e.message); continue; }
    if (!v) continue;
    const words = new Set(slug.split('-'));
    const pub = withKw
      .filter(p => p.kw.every(w => words.has(w) || slug.includes(w)))
      .map(p => ({ p, d: distance(p, v) }))
      .filter(x => x.d <= MATCH_M)
      .sort((a, b) => a.d - b.d)[0]?.p;
    if (!pub) continue;
    venues.push({ pubId: pub.id, name: v.name, slug, lat: +v.lat.toFixed(6), lng: +v.lng.toFixed(6), day: v.day, time: v.time, next: v.next });
    console.log(`✓ ${pub.name} ← ${v.name} (${['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'][v.day]} ${v.time})`);
  }
  venues.sort((a, b) => a.slug.localeCompare(b.slug));

  // Pojistka: když web nejede nebo se změnil, nemažeme dobrá data.
  if (!venues.length && prev.venues?.length && (failed || !candidates.length)) {
    console.error('Nic nenalezeno a zároveň chyby – ponechávám původní quiz.json.');
    process.exitCode = 1;
    return;
  }
  const strip = list => JSON.stringify((list || []).map(({ next, ...rest }) => rest));
  const changed = strip(venues) !== strip(prev.venues);
  const out = {
    _info: 'Hospodské kvízy u hospod na mapě Zaplout. Soubor se aktualizuje sám každý den (GitHub Actions, scripts/sync-quizzes.mjs) podle veřejného rozpisu na hospodskykviz.cz. Ukládají se jen podniky, které máme na mapě.',
    source: SITE,
    updated: changed ? new Date().toISOString().slice(0, 10) : prev.updated,
    venues,
  };
  await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
  console.log(changed ? `Uloženo: ${venues.length} kvízů (změna).` : 'Beze změny (aktualizovány jen termíny).');
}

main().catch(e => { console.error(e); process.exitCode = 1; });
