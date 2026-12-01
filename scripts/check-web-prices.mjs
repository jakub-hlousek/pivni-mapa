// Zaplout – kontrola cen z oficiálních webů hospod (spouští GitHub Actions každý den).
//
// Pro každou hospodu ve web-prices.json stáhne její ceník (pole „src“) a ověří, že tam
// pořád je dané pivo za danou cenu. Když ano, posune datum „checked“. Když se cena změnila
// nebo zmizela, označí položku „stale“ a appka u ní ukáže, že cena na webu možná nesedí.
// Ceny si sám nevymýšlí ani nepřepisuje – jen hlídá, jestli to, co máme, pořád platí.
//
// Spuštění ručně: node scripts/check-web-prices.mjs   (Node 20+)

import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../web-prices.json', import.meta.url);
const UA = 'ZaploutBot/1.0 (+https://github.com/jakub-hlousek/pivni-mapa)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || '').toLocaleLowerCase('cs').normalize('NFD').replace(/[̀-ͯ]/g, '');
const today = new Date().toISOString().slice(0, 10);

function pageText(html) {
  return norm(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' '));
}
// Hledá cenu (např. „75 Kč“, „75,-“, „75Kč“) do 160 znaků od klíčového slova piva.
function found(text, tap) {
  const words = norm(tap.beer).replace(/\(.*?\)|\d+°/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length >= 4);
  // „kw“ = slovo, pod kterým pivo píše ceník (třeba „Prazdroj“ místo „Pilsner Urquell“).
  const key = tap.kw ? norm(tap.kw) : (words[words.length - 1] || words[0]);
  if (!key) return false;
  const price = String(tap.price);
  const re = new RegExp(`(^|[^0-9])${price}\\s*(,-|kc|,00)`);
  let i = text.indexOf(key);
  while (i !== -1) {
    if (re.test(text.slice(i, i + 160))) return true;
    i = text.indexOf(key, i + 1);
  }
  return false;
}

const data = JSON.parse(await readFile(FILE, 'utf8'));
let changed = false;
for (const w of data.pubs || []) {
  await sleep(800);
  let text;
  try {
    const res = await fetch(w.src, { headers: { 'User-Agent': UA, 'Accept-Language': 'cs' } });
    if (!res.ok) throw new Error(res.status);
    text = pageText(await res.text());
  } catch (e) {
    console.warn(`! ${w.match}: web nejde načíst (${e.message}) – nechávám beze změny`);
    continue;
  }
  const missing = (w.taps || []).filter(t => !found(text, t)).map(t => t.beer);
  if (!missing.length) {
    if (w.stale || w.missing) { delete w.stale; delete w.missing; changed = true; }
    // Datum kontroly posouváme jednou týdně, ať repozitář nezaplavují denní změny.
    if (!w.checked || (Date.parse(today) - Date.parse(w.checked)) >= 7 * 86400000) { w.checked = today; changed = true; }
    console.log(`✓ ${w.match}: ceny sedí`);
  } else if (!w.stale || JSON.stringify(w.missing) !== JSON.stringify(missing)) {
    w.stale = true; w.missing = missing; changed = true;
    console.log(`✗ ${w.match}: na webu nesedí ${missing.join(', ')}`);
  }
}
if (changed) { await writeFile(FILE, JSON.stringify(data, null, 2) + '\n'); console.log('web-prices.json aktualizován.'); }
else console.log('Beze změny.');
