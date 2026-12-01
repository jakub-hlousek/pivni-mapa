// Zaplout – sestavení webu pro GitHub Pages (spouští .github/workflows/deploy.yml).
//
// Zdrojáky v repozitáři zůstávají čitelné; na web jde zrychlená verze:
//  1. app.js, store.js a styles.css se zmenší (esbuild) – méně dat na mobilu.
//  2. Písmo Plus Jakarta Sans se stáhne k nám (bez spojení na Google Fonts – rychlejší a bez
//     předávání IP adres Googlu).
//  3. pubs.json = snímek hospod pro okamžitý start appky (než se připojí databáze).
//  4. h/<id>.html = stránka každé hospody s náhledem pro Messenger/WhatsApp
//     („U Zlatého kohoutku · Pilsner Urquell 12° za 49 Kč · kvíz út 19:00“).
// Když některý krok selže, web se sestaví bez něj (nic se nerozbije).
//
// Spuštění: node scripts/build-site.mjs   (Node 20+, volitelně balíček esbuild)

import { readFile, writeFile, mkdir, cp, readdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url);
const OUT = new URL('_site/', ROOT);
const BASE = 'https://jakub-hlousek.github.io/pivni-mapa/';
const SKIP = new Set(['.git', '.github', '_site', 'scripts', 'node_modules', 'README.md', 'firebase.json', 'firestore.rules', 'package.json', 'package-lock.json']);
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const DAYS = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];

const log = (...a) => console.log('•', ...a);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// --- 0) Kopie webu ---
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const name of await readdir(ROOT)) {
  if (SKIP.has(name) || name.startsWith('.')) continue;
  await cp(new URL(name, ROOT), new URL(name, OUT), { recursive: true });
}
await writeFile(new URL('.nojekyll', OUT), '');
log('zkopírováno');

// --- 1) Zmenšení kódu ---
try {
  const { transform } = await import('esbuild');
  for (const [file, loader] of [['app.js', 'js'], ['store.js', 'js'], ['styles.css', 'css']]) {
    const src = await readFile(new URL(file, ROOT), 'utf8');
    const head = src.match(/^\/\*![\s\S]*?\*\//)?.[0] || '';
    const r = await transform(src, { loader, minify: true, charset: 'utf8', legalComments: 'none', target: loader === 'js' ? 'es2022' : ['chrome100', 'safari15.4', 'firefox100'], ...(loader === 'js' ? { format: 'esm' } : {}) });
    if (loader === 'js') {
      // Pojistka: zmenšený kód musí jít přeložit, jinak necháme původní.
      const tmp = new URL(`_check-${file.replace('.js', '.mjs')}`, OUT);
      await writeFile(tmp, r.code);
      try { execFileSync(process.execPath, ['--check', tmp.pathname], { stdio: 'pipe' }); }
      catch (e) { log(`${file}: zmenšená verze neprošla kontrolou, nechávám původní`); continue; }
      finally { await rm(tmp, { force: true }); }
    }
    await writeFile(new URL(file, OUT), (head ? head + '\n' : '') + r.code);
    log(`${file}: ${(src.length / 1024).toFixed(0)} kB → ${((head.length + r.code.length) / 1024).toFixed(0)} kB`);
  }
} catch (err) {
  log('zmenšení kódu přeskočeno:', err.message);
}

// --- 2) Písmo u nás ---
try {
  let html = await readFile(new URL('index.html', OUT), 'utf8');
  const link = html.match(/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)">/);
  if (!link) throw new Error('odkaz na Google Fonts v index.html nenalezen');
  const css = await fetch(link[1].replace(/&amp;/g, '&'), { headers: { 'User-Agent': CHROME_UA } }).then(r => { if (!r.ok) throw new Error('css ' + r.status); return r.text(); });
  // Jen latinka a latinka s diakritikou (čeština); ostatní abecedy nepotřebujeme.
  const blocks = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*{[^}]+})/g)].filter(m => m[1] === 'latin' || m[1] === 'latin-ext');
  if (!blocks.length) throw new Error('v CSS nejsou bloky latin/latin-ext');
  await mkdir(new URL('fonts/', OUT), { recursive: true });
  let out = '/* Plus Jakarta Sans (SIL Open Font License 1.1) – hostováno u nás */\n';
  let preload = '';
  for (const [, subset, block] of blocks) {
    const url = block.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
    if (!url) continue;
    const buf = Buffer.from(await fetch(url).then(r => { if (!r.ok) throw new Error('font ' + r.status); return r.arrayBuffer(); }));
    const file = `jakarta-${subset}.woff2`;
    await writeFile(new URL('fonts/' + file, OUT), buf);
    out += `/* ${subset} */\n` + block.replace(url, file) + '\n';
    if (subset === 'latin') preload = `<link rel="preload" href="fonts/${file}" as="font" type="font/woff2" crossorigin>`;
  }
  await writeFile(new URL('fonts/fonts.css', OUT), out);
  html = html
    .replace(link[0], `${preload}\n  <link rel="stylesheet" href="fonts/fonts.css">`)
    .replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"[^>]*>/g, '');
  await writeFile(new URL('index.html', OUT), html);
  log('písmo hostováno u nás');
} catch (err) {
  log('písmo zůstává z Google Fonts:', err.message);
}

// --- 3+4) Snímek hospod a stránky s náhledem ---
const val = v => (v == null ? null
  : 'stringValue' in v ? v.stringValue
  : 'integerValue' in v ? Number(v.integerValue)
  : 'doubleValue' in v ? Number(v.doubleValue)
  : 'booleanValue' in v ? v.booleanValue
  : 'timestampValue' in v ? Date.parse(v.timestampValue)
  : 'arrayValue' in v ? (v.arrayValue.values || []).map(val)
  : 'mapValue' in v ? obj(v.mapValue.fields || {})
  : 'geoPointValue' in v ? v.geoPointValue
  : null);
const obj = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]));

async function loadPubs() {
  const cfg = await readFile(new URL('firebase-config.js', ROOT), 'utf8');
  const apiKey = cfg.match(/apiKey:\s*"([^"]+)"/)?.[1];
  const projectId = cfg.match(/projectId:\s*"([^"]+)"/)?.[1];
  if (!apiKey || !projectId) throw new Error('v firebase-config.js chybí apiKey/projectId');
  const auth = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
  }).then(r => r.json());
  if (!auth.idToken) throw new Error('anonymní přihlášení selhalo');
  const pubs = [];
  let pageToken = '';
  do {
    const q = new URLSearchParams({ pageSize: '300' });
    if (pageToken) q.set('pageToken', pageToken);
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/pubs?${q}`, {
      headers: { Authorization: `Bearer ${auth.idToken}` },
    }).then(x => x.json());
    if (r.error) throw new Error('čtení hospod selhalo: ' + r.error.message);
    for (const d of r.documents || []) {
      const p = { id: d.name.split('/').pop(), ...obj(d.fields || {}) };
      if (p.name && Number.isFinite(p.lat) && Number.isFinite(p.lng)) pubs.push(p);
    }
    pageToken = r.nextPageToken || '';
  } while (pageToken);
  return pubs;
}

function cheapestTap(p) {
  const taps = (p.taps || []).filter(t => t && !t.web && t.price > 0 && t.size > 0);
  if (!taps.length) return null;
  const halves = taps.filter(t => t.size === 0.5);
  const pick = (halves.length ? halves : taps).reduce((a, b) => (b.price / b.size < a.price / a.size ? b : a));
  return { beer: pick.beer, price: Math.round(pick.size === 0.5 ? pick.price : (pick.price / pick.size) * 0.5), approx: pick.size !== 0.5 };
}
function quizText(p, quiz) {
  let days = Array.isArray(p.quiz?.days) ? p.quiz.days : null, time = p.quiz?.time || '';
  if (!days && p.quiz !== null) {
    const v = (quiz?.venues || []).filter(x => x.pubId === p.id);
    if (v.length) { days = [...new Set(v.map(x => x.day))]; time = v[0].time || ''; }
  }
  if (!days?.length) return '';
  const sorted = [...days].filter(d => Number.isInteger(d)).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  return `🧠 kvíz ${sorted.map(d => DAYS[d]).join(' + ')}${time ? ' ' + time : ''}`;
}
function pubPage(p, quiz) {
  const c = cheapestTap(p);
  const bits = [
    c ? `🍺 ${c.beer} ${c.approx ? '≈ ' : 'za '}${c.price} Kč${c.approx ? ' za půllitr' : ''}` : '🍺 Cenu zatím nikdo nezapsal – doplň ji',
    quizText(p, quiz),
    p.type || '',
  ].filter(Boolean);
  const desc = bits.join(' · ') + '. Na mapě Zaplout od chábrů.';
  const app = `../#p=${encodeURIComponent(p.id)}`;
  return `<!DOCTYPE html>
<html lang="cs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.name)} · Zaplout</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Zaplout">
<meta property="og:locale" content="cs_CZ">
<meta property="og:title" content="${esc(p.name)} – kam zaplout?">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${BASE}og.png">
<meta property="og:url" content="${BASE}h/${encodeURIComponent(p.id)}.html">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="noindex, noai, noimageai">
<meta name="tdm-reservation" content="1">
<meta name="theme-color" content="#17161B">
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<meta http-equiv="refresh" content="0; url=${app}">
<script>location.replace(${JSON.stringify(app)})</script>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px system-ui,sans-serif;background:#17161B;color:#F6F5F2}a{color:#E8A33D}</style>
</head>
<body><p>Otevírám <a href="${app}">${esc(p.name)} v aplikaci Zaplout</a>…</p></body>
</html>
`;
}

try {
  const pubs = await loadPubs();
  if (!pubs.length) throw new Error('databáze nevrátila žádné hospody');
  const quiz = JSON.parse(await readFile(new URL('quiz.json', ROOT), 'utf8').catch(() => '{}'));
  await writeFile(new URL('pubs.json', OUT), JSON.stringify({ at: Date.now(), pubs }));
  await mkdir(new URL('h/', OUT), { recursive: true });
  for (const p of pubs) {
    if (!/^[\w-]{1,64}$/.test(p.id)) continue;
    await writeFile(new URL(`h/${p.id}.html`, OUT), pubPage(p, quiz));
  }
  log(`snímek: ${pubs.length} hospod, stránky s náhledem hotové`);
} catch (err) {
  log('snímek hospod přeskočen:', err.message);
}

log('hotovo → _site/');
