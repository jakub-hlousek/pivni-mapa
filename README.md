# zaplout 🍺

**Nejbližší použitelná hospoda, kam zaplout. Od chábrů, chábrům.**
Autor a majitel: **truffyx** (Jakub Hloušek) · © 2026 · [jakub-hlousek.github.io/pivni-mapa](https://jakub-hlousek.github.io/pivni-mapa/)

> ⚠️ **Všechna práva vyhrazena.** Kód je veřejný jen proto, že tak funguje GitHub Pages. Kopírování, úpravy, provozování kopie ani použití názvu a loga nejsou bez svolení autora dovoleny. Viz [LICENSE](LICENSE).


**Funkce:** vektorová mapa s názvy hospod a shlukováním, barvy podle ceny, hledání s překlepy, hodnocení party (trubky, obsluha, pěna, atmosféra, záchody) a vtipný verdikt, jídlo, sdílení odkazem, dohledání podniků v OpenStreetMap, tmavý režim, instalace na plochu a provoz bez signálu.

**Zabezpečení:** přihlášení přes Google, pravidla Firestore s kontrolou typů a délek všech polí, Content Security Policy, kontrola integrity knihovny mapy (SRI), veškerý text od uživatelů se vkládá ošetřený.

Hospody, které prověřila naše parta. Otevřeš web a vidíš nejbližší ověřenou hospodu: jaký je to podnik, co čepují a za kolik.

Funguje i bez Firebase v **ukázkovém režimu**, kdy se data ukládají jen v prohlížeči. Stačí otevřít `index.html` přes jakýkoli lokální server.

## Soubory

| Soubor | Co dělá |
|---|---|
| `index.html` | Struktura stránky |
| `styles.css` | Vzhled („mapa v sešitě“) |
| `app.js` | Mapa, seznam, detail, přidávání |
| `store.js` | Data: Firebase, nebo ukázka v prohlížeči |
| `firebase-config.js` | **Sem vložíš klíče z Firebase** |
| `firestore.rules` | Kdo smí co číst a měnit |

## Firebase (hotovo)

Projekt `pivni-mapa-72b4d` už je založený a zapojený:

- přihlášení přes Google je zapnuté,
- databáze Firestore běží ve Frankfurtu a jsou v ní pravidla z `firestore.rules`,
- konfigurace je vložená v `firebase-config.js`,
- doména `jakub-hlousek.github.io` je povolená pro přihlášení.

Když změníš `firestore.rules`, vlož nový obsah do **Firestore → Rules** a dej **Publish**.

## Zveřejnění na GitHub Pages

1. Na GitHubu vytvoř repozitář `pivni-mapa` a nahraj do něj všechny soubory.
2. Otevři **Settings → Pages → Source: Deploy from a branch → `main` / root → Save**.
3. Za minutu web poběží na `https://jakub-hlousek.github.io/pivni-mapa/`.

> Klíč v `firebase-config.js` není tajný. Je určený pro prohlížeč a chrání tě `firestore.rules`.

## Jen pro partu

Teď se může přihlásit kdokoli s Google účtem. Pokud chceš mapu jen pro kamarády, v `firestore.rules` odkomentuj verzi `member()` se seznamem e-mailů a pravidla znovu publikuj.

## Úpravy

- **Hranice cenové hladiny:** `PRICE_LEVELS` v `app.js`. Teď platí do 50 Kč `$`, do 70 Kč `$$` a dražší `$$$`, vždy za přepočtený půllitr.
- **Typy podniků a štítky:** `TYPES` a `TAGS` v `app.js`.
