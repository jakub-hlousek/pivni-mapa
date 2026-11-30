// Jednorázový import: základ mapy od Šimona.
// [název, typ, lat, lng, poznámka]
export const SIMON_PUBS = [
  // Ústí nad Labem – Šimonův základ
  ['Restaurace Pod Hradem', 'Restaurace', 50.6437236, 14.0496497, ''],
  ['Restaurace Labská Bašta', 'Restaurace', 50.6455389, 14.0470189, ''],
  ['Pod Vyhlídkou', 'Hospoda', 50.6505291, 14.0613339, ''],
  ['Hospůdka U Nebožtíka', 'Hospoda', 50.6538731, 14.0647274, ''],
  ['Restaurace Praha', 'Restaurace', 50.6576249, 14.0470974, ''],
  ['Sport Bar Arena', 'Bar', 50.6605099, 14.0449061, ''],
  ['Krušovická', 'Pivnice', 50.6495509, 14.0412963, ''],
  ['Restaurace Na Předmostí', 'Restaurace', 50.6605954, 14.0424435, ''],
  ['Pivovar Na Rychtě', 'Pivnice', 50.6596817, 14.0418925, ''],
  ['Hostinec Fortuna', 'Hospoda', 50.6591885, 14.0390377, ''],
  ['Báchorka', 'Hospoda', 50.6598808, 14.0350758, ''],
  ['Restaurace Na Západě', 'Restaurace', 50.6583987, 14.0300729, ''],
  ['Restaurace Tyršovka', 'Restaurace', 50.6603359, 14.0337716, ''],
  ['Hospůdka U Beránka', 'Hospoda', 50.6611926, 14.0335246, ''],
  ['Hamburk', 'Bar', 50.662547, 14.032459, ''],
  ['Restaurace Pod Lampou', 'Restaurace', 50.665611, 14.0274635, ''],
  ['Resslovka', 'Bar', 50.6667041, 14.0243584, ''],
  ['Tipka', 'Hospoda', 50.665377, 14.0146448, ''],
  ['Pivnice U Hnáty', 'Pivnice', 50.6669444, 14.0147223, ''],
  ['U Sportovce', 'Hospoda', 50.6681293, 14.0166289, ''],
  ['Lapačka', 'Pivnice', 50.6688678, 14.0167308, ''],
  ['Žumpa', 'Pivnice', 50.6690276, 14.0168327, ''],
  ['Pivnice U Rybáře', 'Pivnice', 50.6700914, 14.0231383, ''],
  ['Mastika Bar', 'Bar', 50.6705565, 14.0225307, ''],
  ['U Kováře', 'Restaurace', 50.6734993, 14.0194866, ''],
  ['Chaloupka', 'Hospoda', 50.6759874, 14.0141492, ''],

  // Šimonův seznam oblíbených (Praha a Plzeň)
  ['U Houdků', 'Hospoda', 50.0824601, 14.445716, ''],
  ['Restaurace U Dandů', 'Restaurace', 50.07595, 14.439317, ''],
  ['Hospoda Na Spilce', 'Pivnice', 49.747298, 13.387831, 'Plzeň, tankové pivo přímo v Prazdroji.'],
  ['Restaurace a Pivnice Na Břežance', 'Pivnice', 50.073956, 14.43134, ''],
  ['Balbínova Poetická Hospůdka', 'Hospoda', 50.076908, 14.433865, ''],
  ['Zanzibar Ládví', 'Bar', 50.128225, 14.474486, ''],
  ['Vajtfiš Bar', 'Bar', 50.079879, 14.416333, ''],
  ['Bar Konírna', 'Bar', 50.085445, 14.41585, ''],
  ['Vinárna U Sudu', 'Bar', 50.078896, 14.422226, ''],
  ['Stanice 6', 'Bar', 50.10729, 14.404532, ''],
  ['Zlý časy', 'Pivnice', 50.064344, 14.442049, ''],
  ['Dva kohouti', 'Pivnice', 50.09349, 14.446846, ''],
  ['Opatovské terasy', 'Restaurace', 50.025355, 14.518738, ''],
  ['Restaurace Šeberák', 'Restaurace', 50.0104, 14.493928, ''],
  ['Turnovská pivnice Churchill', 'Pivnice', 50.084673, 14.440127, ''],
  ['Na Plech', 'Hospoda', 50.08136, 14.453932, ''],
  ['U Habásků', 'Hospoda', 50.08583, 14.446429, ''],
  ['Potrvá', 'Bar', 50.099003, 14.405792, ''],
  ['Pivnice U Světa', 'Pivnice', 50.106226, 14.47258, ''],
  ['Hostinec ResPUBlica', 'Hospoda', 50.071853, 14.433194, ''],
  ['Restaurace Olympie', 'Restaurace', 50.048319, 14.434958, ''],
  ['Spravovna', 'Bar', 50.079155, 14.448363, ''],
  ['Restaurace U Holanů', 'Restaurace', 50.071313, 14.435541, ''],
  ['Žlutá pumpa', 'Bar', 50.07186, 14.436298, ''],
  ['Retro Bar', 'Bar', 50.064934, 14.430648, ''],
];

// Starší ceny ze seminární práce J. Hrdličky (Čepovaná piva v Ústí nad Labem, duben 2023).
const APR_2023 = Date.UTC(2023, 3, 30);
export const OLD_PRICES = [
  ['Pivovar Na Rychtě', [
    { beer: 'Vlastní piva Na Rychtě (průměr)', size: 0.5, price: 53, at: APR_2023 },
  ]],
];
