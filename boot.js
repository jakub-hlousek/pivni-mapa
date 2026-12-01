/*! Zaplout © 2026 truffyx (Jakub Hloušek). Všechna práva vyhrazena. Viz LICENSE. */
// Drobný první skript: kdo tu ještě nebyl přihlášený, uvidí úvod hned při prvním vykreslení –
// nečeká se na mapu ani na databázi (tlačítka ožijí, jakmile se načte appka).
try {
  if (!/[?&]demo/.test(location.search) && !localStorage.getItem('zaplout-signed-in')) document.documentElement.dataset.fresh = '1';
} catch (e) { /* bez úložiště prostě postaru */ }
