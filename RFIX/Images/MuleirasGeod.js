// Geodézia: DXF beolvasása EOV-ban, telek azonosítása, illesztés a modell vízszintes–függőleges rendszerébe, visszaírás EOV-ba.
// A fájl nem kerül az Archicadbe: itt olvassuk, a rajza külön, zárolt munkalapra megy, saját fólia nélkül.
// doc.geod = { fajlok: [{ ut, nev, tip }], szerep: { fólia: szerep }, mag: [Y, X] a telek egy belső pontja, telek: [[Y, X]…], hrsz, szomszed: [hrsz…],
//   mod: 'uj' | 'modell', oldal, tr: { fi, E: [Y, X], M: [x, y] }, jova, korny, lep, lap }
var GD_SZEREP = [['telek', 'Telekhatár'], ['epulet', 'Meglévő épület'], ['terep', 'Terep, magasság'], ['ut', 'Út, járda'], ['fa', 'Fa, növény'], ['kozmu', 'Közmű'], ['felirat', 'Felirat, hrsz.'], ['egyeb', 'Egyéb'], ['ki', 'Nem kell']];
var GD_SZIN = { telek: [17, 17, 17], epulet: [90, 90, 90], terep: [150, 110, 60], ut: [120, 120, 120], fa: [60, 130, 60], kozmu: [40, 80, 170], felirat: [60, 60, 60], egyeb: [150, 150, 150] }, GD_MM = { telek: 0.35, epulet: 0.25, terep: 0.1, ut: 0.13, fa: 0.13, kozmu: 0.18, felirat: 0.13, egyeb: 0.1 };
var GD_KOZMU = [[/csat|szenny|csapad|^cs|^sz(\b|_|\d)/i, [130, 80, 30], 'Csatorna'], [/v[ií]z(?!.*(szenny|csapad))|^vi(\b|_|\d)/i, [30, 110, 200], 'Víz'], [/g[áa]z|^ga(\b|_|\d)/i, [200, 150, 0], 'Gáz'], [/elektro|villam|áram|aram|erős|eros|^el(\b|_|\d)|^va(\b|_|\d)/i, [200, 40, 40], 'Elektromos'], [/h[ií]r|t[áa]vk|telefon|optik|^hi(\b|_|\d)|^tk/i, [40, 150, 70], 'Hírközlés'], [/t[áa]vh|h[őo]v|^th/i, [150, 50, 150], 'Távhő']];
var GD_HIBA = { '#nem_dxf': 'Csak DXF olvasható. A DWG-t mentsd DXF-be, vagy kérj DXF-et a geodétától.', '#fajl_nincs': 'A fájl nincs a megadott helyen. Válaszd ki újra.', '#nagy': 'A fájl 80 MB-nál nagyobb.', '#fajl_olvasas': 'A fájl nem olvasható.' };
var gdAll = { adat: {}, uzenet: '', jo: '', fut: false, lapok: null, kep: null, proba: false };
function Gd () { return doc.geod = doc.geod || { fajlok: [], szerep: {} }; }

// --- DXF olvasása -----------------------------------------------------------------------------------------------------------
function GdDekod (b64) {
  var s = atob (b64), n = s.length, u = new Uint8Array (n); for (var i = 0; i < n; i++) u[i] = s.charCodeAt (i);
  if (s.substr (0, 18) === 'AutoCAD Binary DXF') throw new Error ('Ez bináris DXF. Szöveges (ASCII) DXF-et kérj, vagy mentsd újra úgy.');
  var fej = s.substr (0, 6000), ver = (/\$ACADVER\s+1\s+(AC\d+)/.exec (fej) || [])[1] || '', kod = (/\$DWGCODEPAGE\s+3\s+(\S+)/.exec (fej) || [])[1] || '';
  // R2007-től UTF-8; régebbinél a kódlap. Amelyik fájl hibátlan UTF-8, azt akkor is annak vesszük
  try { return new TextDecoder ('utf-8', { fatal: true }).decode (u); } catch (e) { /* nem UTF-8 */ }
  var cp = (/(\d{3,4})$/.exec (kod) || [])[1]; return new TextDecoder (ver >= 'AC1021' ? 'utf-8' : /^125\d$/.test (cp || '') ? 'windows-' + cp : 'windows-1250').decode (u);
}
function GdSzoveg (s) { return String (s).replace (/\\U\+([0-9A-Fa-f]{4})/g, function (m, h) { return String.fromCharCode (parseInt (h, 16)); }).replace (/%%[dD]/g, '°').replace (/%%[pP]/g, '±').replace (/%%[cC]/g, '⌀').replace (/%%[uUoO]/g, ''); }
function GdMText (s) { return GdSzoveg (s).replace (/\\P/g, '\n').replace (/\\[ACFHQTWfp][^;]*;/g, '').replace (/\\S([^;]*?)[\^#]([^;]*);/g, '$1/$2').replace (/\\[LlOoKk]/g, '').replace (/\\~/g, ' ').replace (/\\([\\{}])/g, '\u0001$1').replace (/(^|[^\u0001])[{}]/g, '$1').replace (/(^|[^\u0001])[{}]/g, '$1').replace (/\u0001/g, ''); }
function GdOlvas (szov) {
  var L = szov.split (/\r\n|\r|\n/), n = L.length, i = 0, k = 0, v = ''; if (n < 10) throw new Error ('A fájl üres vagy nem DXF.');
  function Kov () { if (i + 1 >= n) { k = -1; return false; } k = parseInt (L[i], 10); v = L[i + 1]; i += 2; return true; }
  // egy elem összes csoportkódja a következő 0-ig: [[kód, érték]…]
  function Elem () { var e = []; while (i + 1 < n) { var kk = parseInt (L[i], 10); if (kk === 0) break; e.push ([kk, L[i + 1]]); i += 2; } return e; }
  function Sz (e, c, alap) { for (var j = 0; j < e.length; j++) if (e[j][0] === c) return parseFloat (e[j][1]); return alap; }
  function St (e, c) { for (var j = 0; j < e.length; j++) if (e[j][0] === c) return e[j][1].trim (); return ''; }
  function Fo (e) { return e.length ? St (e, 8) || '0' : '0'; }
  function Elemek () { // a blokk vagy a szakasz végéig
    var l = [];
    for (;;) {
      if (!Kov ()) return l; if (k !== 0) continue; var t = v.trim (); if (t === 'ENDSEC' || t === 'ENDBLK' || t === 'EOF') return l;
      var e = Elem (), o = { tip: t, e: e };
      if (t === 'POLYLINE' || t === 'INSERT' && Sz (e, 66, 0) === 1) { o.al = []; while (i + 1 < n) { var kk = parseInt (L[i], 10), tt = (L[i + 1] || '').trim (); if (kk !== 0) { i += 2; continue; } if (tt === 'SEQEND') { i += 2; Elem (); break; } if (tt !== 'VERTEX' && tt !== 'ATTRIB') break; i += 2; o.al.push (Elem ()); } }
      l.push (o);
    }
  }
  var lay = {}, blokk = {}, el = [];
  while (Kov ()) {
    if (k !== 0 || v.trim () !== 'SECTION') continue; if (!Kov ()) break; var nev = v.trim ();
    if (nev === 'TABLES') { while (Kov ()) { if (k !== 0) continue; var t = v.trim (); if (t === 'ENDSEC') break; if (t === 'LAYER') { var e = Elem (), ln = GdSzoveg (St (e, 2)); if (ln) lay[ln] = { szin: Math.abs (Sz (e, 62, 7)), ki: Sz (e, 62, 7) < 0 || (Sz (e, 70, 0) & 1) === 1 }; } } }
    else if (nev === 'BLOCKS') { while (Kov ()) { if (k !== 0) continue; var t2 = v.trim (); if (t2 === 'ENDSEC') break; if (t2 === 'BLOCK') { var b = Elem (); blokk[St (b, 2)] = { x: Sz (b, 10, 0), y: Sz (b, 20, 0), l: Elemek () }; } } }
    else if (nev === 'ENTITIES') el = Elemek ();
  }
  var ki = [], kimaradt = {}, db = 0;
  // m: a blokk helyzete { a, b, c, d, x, y }; a fóliát a 0 fóliás elem a beillesztésből örökli
  function Alkalmaz (p, m) { return m ? [m.a * p[0] + m.b * p[1] + m.x, m.c * p[0] + m.d * p[1] + m.y, p[2]] : p; }
  function Iv (cx, cy, r, a0, a1, f, ex) { var h = a1 - a0; while (h <= 1e-9) h += 2 * Math.PI; var lep = Math.min (Math.PI / 12, 2 * Math.acos (Math.max (0, 1 - 0.002 / Math.max (r, 0.003)))), q = Math.max (2, Math.ceil (h / lep)), l = []; for (var j = 0; j <= q; j++) { var a = a0 + h * j / q; l.push ([cx + r * Math.cos (a), cy + r * Math.sin (a), f]); } return ex < 0 ? l.map (function (p) { return [-p[0], p[1], p[2]]; }) : l; }
  function Bulge (p, q, b) { // a két pont közti ív belső pontjai
    if (Math.abs (b) < 1e-9) return []; var h = Tav (p, q); if (h < 1e-9) return []; var fi = 4 * Math.atan (b), r = h / 2 / Math.sin (fi / 2), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, d = r * Math.cos (fi / 2), cx = mx - (q[1] - p[1]) / h * d, cy = my + (q[0] - p[0]) / h * d, a0 = Math.atan2 (p[1] - cy, p[0] - cx), R = Math.abs (r), lep = Math.min (Math.PI / 12, 2 * Math.acos (Math.max (0, 1 - 0.002 / Math.max (R, 0.003)))), m = Math.ceil (Math.abs (fi) / lep), l = [];
    for (var j = 1; j < m; j++) { var a = a0 + fi * j / m; l.push ([cx + R * Math.cos (a), cy + R * Math.sin (a), p[2]]); } return l;
  }
  function Vonal (l, fo, m, zart) { if (l.length < 2 || !l.every (function (p) { return isFinite (p[0]) && isFinite (p[1]); })) return; ki.push ({ t: 'v', lay: fo, p: l.map (function (p) { return Alkalmaz (p, m); }), zart: !!zart }); }
  function Felir (x, y, z, s, mag, r, fo, m, ig) { s = s.trim (); if (!s || !isFinite (x)) return; var p = Alkalmaz ([x, y, z], m), f = m ? Math.atan2 (m.c, m.a) : 0, sk = m ? Math.sqrt (Math.abs (m.a * m.d - m.b * m.c)) : 1; s.split ('\n').forEach (function (q, j) { if (q.trim ()) ki.push ({ t: 's', lay: fo, x: p[0] + Math.sin (r + f) * j * mag * sk * 1.6, y: p[1] - Math.cos (r + f) * j * mag * sk * 1.6, z: z, s: q.trim (), m: mag * sk, r: r + f, ig: ig }); }); }
  function Ker (o, m, szulo, mely) {
    var e = o.e, t = o.tip, fo = GdSzoveg (Fo (e)), ex = Sz (e, 230, 1), z = Sz (e, 30, 0); if (Sz (e, 67, 0) === 1 || Sz (e, 60, 0) === 1) return; if (fo === '0' && szulo) fo = szulo; if (++db > 2000000) return;
    function T (p) { return ex < 0 ? [-p[0], p[1], p[2]] : p; }
    if (t === 'LINE') Vonal ([[Sz (e, 10), Sz (e, 20), z], [Sz (e, 11), Sz (e, 21), Sz (e, 31, 0)]], fo, m);
    else if (t === 'LWPOLYLINE' || t === 'POLYLINE') {
      var cs = [], zart = (Sz (e, 70, 0) & 1) === 1;
      if (t === 'POLYLINE') { if (Sz (e, 70, 0) & 80) { kimaradt.POLYFACE = (kimaradt.POLYFACE || 0) + 1; return; } o.al.forEach (function (q) { if (Sz (q, 70, 0) & 16) return; cs.push ({ p: [Sz (q, 10), Sz (q, 20), Sz (q, 30, z)], b: Sz (q, 42, 0) }); }); }
      else { var el2 = Sz (e, 38, 0); e.forEach (function (q) { if (q[0] === 10) cs.push ({ p: [parseFloat (q[1]), 0, el2], b: 0 }); else if (q[0] === 20 && cs.length) cs[cs.length - 1].p[1] = parseFloat (q[1]); else if (q[0] === 42 && cs.length) cs[cs.length - 1].b = parseFloat (q[1]); }); }
      var l = []; cs.forEach (function (q, j) { l.push (q.p); var kv = cs[j + 1] || (zart ? cs[0] : null); if (kv) l = l.concat (Bulge (q.p, kv.p, q.b)); }); if (zart && l.length > 2 && Tav (l[0], l[l.length - 1]) < 1e-6) l.pop (); Vonal (t === 'POLYLINE' && (Sz (e, 70, 0) & 8) ? l : l.map (T), fo, m, zart && l.length > 2);
    } else if (t === 'ARC') Vonal (Iv (Sz (e, 10), Sz (e, 20), Sz (e, 40), Sz (e, 50) * Math.PI / 180, Sz (e, 51) * Math.PI / 180, z, ex), fo, m);
    else if (t === 'CIRCLE') { var c = Iv (Sz (e, 10), Sz (e, 20), Sz (e, 40), 0, 2 * Math.PI, z, ex); c.pop (); Vonal (c, fo, m, true); }
    else if (t === 'ELLIPSE') { var cx = Sz (e, 10), cy = Sz (e, 20), ax = Sz (e, 11), ay = Sz (e, 21), ar = Sz (e, 40), u0 = Sz (e, 41, 0), u1 = Sz (e, 42, 2 * Math.PI), le = []; while (u1 <= u0) u1 += 2 * Math.PI; var tele = u1 - u0 > 2 * Math.PI - 1e-6, sg = ex < 0 ? -1 : 1; for (var j = 0; j <= 48 - (tele ? 1 : 0); j++) { var u = u0 + (u1 - u0) * j / 48; le.push ([cx + ax * Math.cos (u) - sg * ay * ar * Math.sin (u), cy + ay * Math.cos (u) + sg * ax * ar * Math.sin (u), z]); } Vonal (le, fo, m, tele); }
    else if (t === 'SPLINE') { var fit = [], ctr = [], cs2 = [], w = []; e.forEach (function (q) { var x = parseFloat (q[1]); if (q[0] === 11) fit.push ([x, 0, 0]); else if (q[0] === 21 && fit.length) fit[fit.length - 1][1] = x; else if (q[0] === 10) ctr.push ([x, 0, 0]); else if (q[0] === 20 && ctr.length) ctr[ctr.length - 1][1] = x; else if (q[0] === 40) cs2.push (x); else if (q[0] === 41) w.push (x); }); Vonal (GdSpline (Sz (e, 71, 3), ctr, cs2, w) || (fit.length > 1 ? fit : ctr), fo, m, false); }
    else if (t === 'TEXT') { var ig = Sz (e, 72, 0) || Sz (e, 73, 0), p = ig && isFinite (Sz (e, 11, NaN)) ? [Sz (e, 11), Sz (e, 21), z] : [Sz (e, 10), Sz (e, 20), z]; p = T (p); Felir (p[0], p[1], z, GdSzoveg (St (e, 1)), Sz (e, 40, 1), Sz (e, 50, 0) * Math.PI / 180, fo, m, Sz (e, 72, 0) === 1 || Sz (e, 72, 0) === 4 ? 'k' : Sz (e, 72, 0) === 2 ? 'j' : 'b'); }
    else if (t === 'MTEXT') { var s = ''; e.forEach (function (q) { if (q[0] === 3) s += q[1]; }); s += St (e, 1); var r = isFinite (Sz (e, 11, NaN)) ? Math.atan2 (Sz (e, 21, 0), Sz (e, 11)) : Sz (e, 50, 0) * Math.PI / 180, ap = Sz (e, 71, 1); Felir (Sz (e, 10), Sz (e, 20), z, GdMText (s), Sz (e, 40, 1), r, fo, m, ap % 3 === 2 ? 'k' : ap % 3 === 0 ? 'j' : 'b'); }
    else if (t === 'POINT') { var pp = Alkalmaz (T ([Sz (e, 10), Sz (e, 20), z]), m); if (isFinite (pp[0])) ki.push ({ t: 'p', lay: fo, x: pp[0], y: pp[1], z: z }); }
    else if (t === 'INSERT') {
      var bn = St (e, 2), B = blokk[bn], sx = Sz (e, 41, 1), sy = Sz (e, 42, 1), ro = Sz (e, 50, 0) * Math.PI / 180, ix = Sz (e, 10), iy = Sz (e, 20), at = {}; if (!isFinite (ix)) return;
      (o.al || []).forEach (function (q) { at[St (q, 2)] = GdSzoveg (St (q, 1)); });
      var ip = Alkalmaz (T ([ix, iy, z]), m); if (!mely) ki.push ({ t: 'p', lay: fo, x: ip[0], y: ip[1], z: z, blk: GdSzoveg (bn), at: at });
      if (B && mely < 8) { var co = Math.cos (ro), si = Math.sin (ro), M = { a: co * sx, b: -si * sy, c: si * sx, d: co * sy }; M.x = ix - M.a * B.x - M.b * B.y; M.y = iy - M.c * B.x - M.d * B.y; if (ex < 0) { M.a = -M.a; M.b = -M.b; M.x = -M.x; } if (m) M = { a: m.a * M.a + m.b * M.c, b: m.a * M.b + m.b * M.d, c: m.c * M.a + m.d * M.c, d: m.c * M.b + m.d * M.d, x: m.a * M.x + m.b * M.y + m.x, y: m.c * M.x + m.d * M.y + m.y }; B.l.forEach (function (q) { if (q.tip !== 'ATTDEF') Ker (q, M, fo, mely + 1); }); }
      (o.al || []).forEach (function (q) { if (Sz (q, 70, 0) & 1) return; Ker ({ tip: 'TEXT', e: q }, m, fo, mely + 1); });
    } else if (t === 'SOLID' || t === '3DFACE' || t === 'TRACE') { var f = [[Sz (e, 10), Sz (e, 20), z], [Sz (e, 11), Sz (e, 21), Sz (e, 31, z)], [Sz (e, 13, Sz (e, 12)), Sz (e, 23, Sz (e, 22)), Sz (e, 33, z)], [Sz (e, 12), Sz (e, 22), Sz (e, 32, z)]]; if (t === '3DFACE') f = [f[0], f[1], f[3], f[2]]; Vonal (f, fo, m, true); }
    else if (t !== 'VIEWPORT' && t !== 'ATTDEF') kimaradt[t] = (kimaradt[t] || 0) + 1;
  }
  el.forEach (function (o) { Ker (o, null, '', 0); });
  return { el: ki, lay: lay, kimaradt: kimaradt };
}
// B-spline pontjai a vezérlőpontokból és a csomóvektorból (De Boor)
function GdSpline (p, c, u, w) {
  var n = c.length - 1; if (n < p || u.length < n + p + 2) return null; var ki = [], db = Math.min (400, (n - p + 1) * 8);
  for (var j = 0; j <= db; j++) {
    var t = u[p] + (u[n + 1] - u[p]) * j / db, k = p; while (k < n && t >= u[k + 1]) k++;
    var d = []; for (var i = 0; i <= p; i++) { var q = c[k - p + i], ww = w[k - p + i] || 1; d.push ([q[0] * ww, q[1] * ww, ww]); }
    for (var r = 1; r <= p; r++) for (i = p; i >= r; i--) { var ne = u[i + 1 + k - r] - u[i + k - p], a = ne > 1e-12 ? (t - u[i + k - p]) / ne : 0; d[i] = [0, 1, 2].map (function (x) { return (1 - a) * d[i - 1][x] + a * d[i][x]; }); }
    ki.push ([d[p][0] / d[p][2], d[p][1] / d[p][2], 0]);
  }
  return ki;
}

// --- Szerepek, telkek ---------------------------------------------------------------------------------------------------------
function GdTipp (lay, tip) {
  if (tip === 'kozmu') return 'kozmu'; var s = lay.toLowerCase ();
  if (/hrsz|helyrajz|felirat|név|nev$|szöveg|szoveg|text/.test (s)) return 'felirat'; if (/telek|telk|földrész|foldresz|fr_?hat|birtok|parcel|jogi.*hat|^hat[áa]r|kitűz.*hat|telekh|ingatlan.*hat/.test (s)) return 'telek';
  if (/víz|viz|csat|gáz|gaz|elektr|villany|akna|közm|kozm|telefon|távk|tavk|hírk|hirk|vezet/.test (s)) return 'kozmu'; if (/épület|epulet|^ép|^ep|ház|haz|eresz|tető|teto/.test (s)) return 'epulet';
  if (/szintv|magas|terep|domb|pont|rézsű|rezsu|kóta|kota/.test (s)) return 'terep'; if (/^fa|fák|fak|növ|nov|bokor|zöld|zold|erd/.test (s)) return 'fa'; if (/út|^ut|jár|jarda|burkol|szeg|park|aszf/.test (s)) return 'ut'; return 'egyeb';
}
function GdSzer (e) { return Gd ().szerep[e.lay] || GdTipp (e.lay, e.tip); }
function GdElemek () { return [].concat.apply ([], Gd ().fajlok.map (function (f) { return (gdAll.adat[f.ut] || { el: [] }).el; })); }
// Zárt telkek a határvonalak hálójából. A vonalak metszéspontnál, ráfutásnál is összekapcsolódnak; tűrés 3 cm
function GdLapok (szak, tur, kicsi) {
  var TUR = tur || 0.03, C = 10, racs = {}, pont = [], prac = {};
  function Pt (x, y) { var a = Math.floor (x / 0.1), b = Math.floor (y / 0.1); for (var i = -1; i < 2; i++) for (var j = -1; j < 2; j++) { var l = prac[(a + i) + '|' + (b + j)]; if (l) for (var k = 0; k < l.length; k++) if (Tav (pont[l[k]], [x, y]) < TUR) return l[k]; } pont.push ([x, y]); (prac[a + '|' + b] = prac[a + '|' + b] || []).push (pont.length - 1); return pont.length - 1; }
  var S = []; szak.forEach (function (s) { if (Tav (s[0], s[1]) < TUR) return; S.push ({ a: s[0], b: s[1], v: [] }); }); S.forEach (function (s, i) { var x0 = Math.floor (Math.min (s.a[0], s.b[0]) / C - 0.01), x1 = Math.floor (Math.max (s.a[0], s.b[0]) / C + 0.01), y0 = Math.floor (Math.min (s.a[1], s.b[1]) / C - 0.01), y1 = Math.floor (Math.max (s.a[1], s.b[1]) / C + 0.01); s.c = [x0, x1, y0, y1]; for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) (racs[x + '|' + y] = racs[x + '|' + y] || []).push (i); });
  S.forEach (function (s, i) {
    var volt = {}, dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], h = Math.sqrt (dx * dx + dy * dy); s.v.push ([0, s.a], [1, s.b]);
    for (var x = s.c[0]; x <= s.c[1]; x++) for (var y = s.c[2]; y <= s.c[3]; y++) (racs[x + '|' + y] || []).forEach (function (j) {
      if (j === i || volt[j]) return; volt[j] = 1; var q = S[j]; [q.a, q.b].forEach (function (p) { var t = ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / h / h; if (t > 0 && t < 1 && Math.abs ((p[0] - s.a[0]) * dy - (p[1] - s.a[1]) * dx) / h < TUR) s.v.push ([t, p]); });
      var ex = q.b[0] - q.a[0], ey = q.b[1] - q.a[1], D = dx * ey - dy * ex; if (Math.abs (D) < 1e-9 * h) return; var t = ((q.a[0] - s.a[0]) * ey - (q.a[1] - s.a[1]) * ex) / D, u = ((q.a[0] - s.a[0]) * dy - (q.a[1] - s.a[1]) * dx) / D; if (t > 0 && t < 1 && u > 0 && u < 1) s.v.push ([t, [s.a[0] + dx * t, s.a[1] + dy * t]]);
    });
  });
  var sz = [], el = {}; function Be (a, b) { (sz[a] = sz[a] || []); if (sz[a].indexOf (b) < 0) sz[a].push (b); }
  S.forEach (function (s) { s.v.sort (function (a, b) { return a[0] - b[0]; }); var e = -1; s.v.forEach (function (v) { var p = Pt (v[1][0], v[1][1]); if (e >= 0 && e !== p) { Be (e, p); Be (p, e); } e = p; }); });
  // zsákutcák le, különben a kerületbe ki-be futó vonal kerülne
  var sor = []; sz.forEach (function (l, i) { if (l && l.length === 1) sor.push (i); }); while (sor.length) { var i = sor.pop (); if (!sz[i] || sz[i].length !== 1) continue; var j = sz[i][0]; sz[i] = []; sz[j] = sz[j].filter (function (x) { return x !== i; }); if (sz[j].length === 1) sor.push (j); }
  sz.forEach (function (l, a) { if (l) l.sort (function (x, y) { return Math.atan2 (pont[x][1] - pont[a][1], pont[x][0] - pont[a][0]) - Math.atan2 (pont[y][1] - pont[a][1], pont[y][0] - pont[a][0]); }); });
  var lap = []; sz.forEach (function (l, a) { (l || []).forEach (function (b) { if (el[a + '|' + b]) return; var g = [], p = a, q = b, or = 0; do { el[p + '|' + q] = 1; g.push (pont[p]); var m = sz[q], k = m.indexOf (p), r = m[(k + m.length - 1) % m.length]; p = q; q = r; } while ((p !== a || q !== b) && ++or < 100000); var t = AvTer (g); if (t > (kicsi || 5)) lap.push ({ p: g, ter: t }); }); });
  return lap.sort (function (x, y) { return x.ter - y.ter; });
}
function GdHrszE (s) { return /^\(?\s*0?\d{1,6}(\s*\/\s*\d{1,5}){0,2}(\s*\/\s*[A-Z])?\s*\)?$/.test (s); }
function GdHrszTiszta (s) { return String (s || '').replace (/hrsz\.?:?/i, '').replace (/\s+/g, ''); }
function GdTelkek () {
  if (gdAll.lapok) return gdAll.lapok; var sz = [], hr = [], fel = [];
  GdElemek ().forEach (function (e) { var r = GdSzer (e); if (r === 'ki') return; if (r === 'telek' && e.t === 'v') { e.p.forEach (function (p, i) { var q = e.p[i + 1] || (e.zart ? e.p[0] : null); if (q) sz.push ([p, q]); }); } if (e.t === 's') { var m = /(?:hrsz\.?:?\s*)?(\(?\s*0?\d{1,6}(?:\s*\/\s*\d{1,5}){1,2}\s*\)?)$/i.exec (e.s); if (GdHrszE (e.s)) (/hrsz|helyrajz/i.test (e.lay) || /\//.test (e.s) ? hr : fel).push (e); else if (m) hr.push ({ x: e.x, y: e.y, s: m[1] }); } });
  var l = sz.length ? GdLapok (sz) : []; l.forEach (function (t) { t.tb = Doboz (t.p, 0); t.hrsz = ''; });
  // perjel nélküli szám csak akkor helyrajzi szám, ha a telekbe nem jutott perjeles (lehet házszám is)
  [hr, fel].forEach (function (k) { var uj = {}; k.forEach (function (e) { for (var i = 0; i < l.length; i++) { var t = l[i]; if (e.x >= t.tb[0] && e.x <= t.tb[2] && e.y >= t.tb[1] && e.y <= t.tb[3] && BelulVan ([e.x, e.y], t.p)) { if (!t.hrsz) (uj[i] = uj[i] || []).push (e); break; } } }); Object.keys (uj).forEach (function (i) { var m = uj[i].sort (function (a, b) { return (b.m || 1) - (a.m || 1); })[0]; l[i].hrsz = m.s.replace (/\s+/g, ''); }); });
  return gdAll.lapok = l;
}
// A mentett belső ponthoz tartozó telek; ha még nincs, az adatlap helyrajzi száma, végül a modell telkével egyező méretű
function GdTelek () {
  var st = Gd (), l = GdTelkek (), t = null; if (!l.length) return null; if (st.mag) return l.filter (function (x) { return BelulVan (st.mag, x.p); })[0] || null;
  var h = GdHrszTiszta (A ('hrsz')); if (h) t = l.filter (function (x) { return GdHrszTiszta (x.hrsz) === h; })[0];
  if (!t && terepAdat && GdModellTelek ()) { var mt = SokTer (GdModellTelek ()), j = l.filter (function (x) { return Math.abs (x.ter - mt) < 0.01 * mt && GdIlleszt (x.p, GdModellTelek ()).elt < 0.3; }); if (j.length === 1) t = j[0]; }
  return t;
}
function GdModellTelek () { if (!terepAdat) return null; AvAlap (); return terepAdat.av.mtelek || null; }
function GdValaszt (p) { var t = GdTelkek ().filter (function (x) { return BelulVan (p, x.p); })[0]; if (!t) return false; var st = Gd (); st.mag = p; delete st.kereso; st.jova = false; st.oldal = null; GdFriss (); return true; }

// --- Illesztés: modell = R(−fi) · (EOV − E) + M -------------------------------------------------------------------------------
function GdBe (p) { var t = Gd ().tr, c = Math.cos (t.fi), s = Math.sin (t.fi), x = p[0] - t.E[0], y = p[1] - t.E[1]; return [t.M[0] + x * c + y * s, t.M[1] - x * s + y * c]; }
function GdKi (p) { var t = Gd ().tr, c = Math.cos (t.fi), s = Math.sin (t.fi), x = p[0] - t.M[0], y = p[1] - t.M[1]; return [t.E[0] + x * c - y * s, t.E[1] + x * s + y * c]; }
// Két sokszög legjobb egybevágó illesztése: minden hasonló hosszú élpárból egy próba, a legjobb után legkisebb négyzetek
function GdIlleszt (E, M) {
  E = AvTisztit (AvTer (E) > 0 ? E : E.slice ().reverse ()); M = AvTisztit (AvTer (M) > 0 ? M : M.slice ().reverse ()); var legj = { elt: Infinity };
  function Hat (p, g) { return Math.min.apply (null, g.map (function (a, i) { return SzakaszTav (p, a, g[(i + 1) % g.length]); })); }
  function Pr (tr) { var c = Math.cos (tr.fi), s = Math.sin (tr.fi), F1 = E.map (function (p) { var x = p[0] - tr.E[0], y = p[1] - tr.E[1]; return [tr.M[0] + x * c + y * s, tr.M[1] - x * s + y * c]; }), d = F1.map (function (p) { return Hat (p, M); }).concat (M.map (function (p) { return Hat (p, F1); })); tr.elt = Math.max.apply (null, d); tr.atl = d.reduce (function (a, x) { return a + x; }, 0) / d.length; tr.F = F1; return tr; }
  E.forEach (function (a, i) { var b = E[(i + 1) % E.length], h = Tav (a, b); if (h < 3) return; M.forEach (function (c, j) { var d = M[(j + 1) % M.length], g = Tav (c, d); if (Math.abs (g - h) > 0.4) return; var t = Pr ({ fi: Math.atan2 (b[1] - a[1], b[0] - a[0]) - Math.atan2 (d[1] - c[1], d[0] - c[0]), E: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], M: [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2] }); if (t.elt < legj.elt) legj = t; }); });
  if (legj.elt < 1) { var par = []; legj.F.forEach (function (p, i) { var m = M.map (function (q) { return [Tav (p, q), q]; }).sort (function (a, b) { return a[0] - b[0]; })[0]; if (m[0] < 0.5) par.push ([E[i], m[1]]); }); if (par.length > 1) { var u = GdKozos (par); u = Pr (u); if (u.elt <= legj.elt) legj = u; } }
  return legj;
}
function GdKozos (par) { var n = par.length, a = [0, 0], b = [0, 0]; par.forEach (function (p) { a[0] += p[0][0] / n; a[1] += p[0][1] / n; b[0] += p[1][0] / n; b[1] += p[1][1] / n; }); var s = 0, c = 0; par.forEach (function (p) { var x = p[1][0] - b[0], y = p[1][1] - b[1], X = p[0][0] - a[0], Y = p[0][1] - a[1]; c += x * X + y * Y; s += x * Y - y * X; }); return { fi: Math.atan2 (s, c), E: a, M: b }; }
function GdFriss () {
  TtFriss (); ehAll.kep = {};
  var st = Gd (), t = GdTelek (), mt = GdModellTelek (); gdAll.ill = null; gdAll.kep = null; if (!t) { st.telek = null; return; }
  st.telek = AvSorrend (AvTisztit (t.p), 0); st.ter = t.ter; st.utcai = EhElek (st.telek).filter (function (x) { return x.ut; }).map (function (x) { return [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2]; }); st.hrsz = t.hrsz || (st.kereso ? st.kereso.telek.hrsz : ''); if (!st.mag) st.mag = AvBelso ({ p: t.p, ly: [] });
  // szomszédok: amelyik teleknek van közös, legalább 0,5 m-es határa vagy sarka a telekkel
  st.szomszed = GdTelkek ().filter (function (x) { return x !== t && x.ter > 5 && x.tb[0] < t.tb[2] + 0.1 && x.tb[2] > t.tb[0] - 0.1 && x.tb[1] < t.tb[3] + 0.1 && x.tb[3] > t.tb[1] - 0.1 && x.p.some (function (p) { return t.p.some (function (q, i) { return SzakaszTav (p, q, t.p[(i + 1) % t.p.length]) < 0.05; }); }); }).map (function (x) { return x.hrsz; }).filter (function (x, i, l) { return x && l.indexOf (x) === i; });
  if (st.jova && st.tr) return;
  var il = mt ? GdIlleszt (st.telek, mt) : null; gdAll.ill = il; var mod = st.mod || (il && il.elt < 0.5 ? 'modell' : 'uj');
  if (mod === 'modell' && il && isFinite (il.elt)) { st.tr = { fi: il.fi, E: il.E, M: il.M, elt: il.elt, mod: 'modell' }; return; }
  // új terv: a választott (alapból a leghosszabb) telekoldal vízszintes vagy függőleges, amelyik közelebb van; a telek befoglalójának bal alsó sarka az origó
  var n = st.telek.length, o = st.oldal, h = 0; if (o == null || !st.telek[o]) st.telek.forEach (function (p, i) { var d = Tav (p, st.telek[(i + 1) % n]); if (d > h) { h = d; o = i; } });
  var a = st.telek[o], b = st.telek[(o + 1) % n], fi = Math.atan2 (b[1] - a[1], b[0] - a[0]), ne = Math.PI / 2; fi -= Math.round (fi / ne) * ne; fi += (st.negyed || 0) * ne;
  st.tr = { fi: fi, E: a.slice (0, 2), M: [0, 0], mod: 'uj', oldal: o }; var bx = Doboz (st.telek.map (GdBe), 0), ker = [Math.round (-bx[0] * 1000) / 1000, Math.round (-bx[1] * 1000) / 1000]; st.tr.M = ker;
}
// A jóváhagyott geodézia a többi automatikus terv alapja: innen jön a telekhatár, az EOV és az északi irány
function GdJo () { var st = (doc || {}).geod; return !!(st && st.jova && st.tr && st.telek); }
function GdAlkalmaz (a) { if (!GdJo ()) return; a.telek = AvSorrend (Gd ().telek.map (GdBe), 0); terepAdat.eszak = Math.PI / 2 - Gd ().tr.fi; }
function GdJova (be) { var st = Gd (); st.jova = be; if (terepAdat) { delete terepAdat.av; if (!be && terepAdat.eszak0 !== undefined) terepAdat.eszak = terepAdat.eszak0; } avAll.er = {}; avAll.uzenet = {}; Valtozas (true); }
// EOV → WGS84 (fok); az EPSG:23700 vetülete, 7 → 3 paraméteres átszámítással, kb. 1 m pontos: kereséshez elég
function GdWgs (p) {
  var a = 6378160, e2 = 1 - Math.pow (1 - 1 / 298.247167427, 2), e = Math.sqrt (e2), f0 = 47.14439372222222 * Math.PI / 180, l0 = 19.04857177777778 * Math.PI / 180, k0 = 0.99993, s0 = Math.sin (f0), c = Math.sqrt (1 + e2 * Math.pow (Math.cos (f0), 4) / (1 - e2)), p0 = Math.asin (s0 / c);
  function Q (f) { return Math.log (Math.tan (Math.PI / 4 + f / 2)); } var K = Q (p0) - c * (Q (f0) - e / 2 * Math.log ((1 + e * s0) / (1 - e * s0))), kR = a * k0 * Math.sqrt (1 - e2) / (1 - e2 * s0 * s0), x = p[0] - 650000, y = p[1] - 200000;
  var pp = 2 * (Math.atan (Math.exp (y / kR)) - Math.PI / 4), lp = x / kR, fp = Math.asin (Math.cos (p0) * Math.sin (pp) + Math.sin (p0) * Math.cos (pp) * Math.cos (lp)), lam = Math.asin (Math.cos (pp) * Math.sin (lp) / Math.cos (fp)), C0 = (K - Q (fp)) / c, f = fp;
  for (var i = 0; i < 12; i++) { var s = Math.sin (f); f -= (C0 + Q (f) - e / 2 * Math.log ((1 + e * s) / (1 - e * s))) * (1 - e2 * s * s) * Math.cos (f) / (1 - e2); } var l = lam / c + l0;
  var N = a / Math.sqrt (1 - e2 * Math.pow (Math.sin (f), 2)), X = N * Math.cos (f) * Math.cos (l) + 52.17, Y = N * Math.cos (f) * Math.sin (l) - 71.82, Z = N * (1 - e2) * Math.sin (f) - 14.9, A1 = 6378137, E2 = 0.00669437999014, r = Math.sqrt (X * X + Y * Y), F1 = Math.atan2 (Z, r * (1 - E2)); for (i = 0; i < 6; i++) { var N1 = A1 / Math.sqrt (1 - E2 * Math.pow (Math.sin (F1), 2)); F1 = Math.atan2 (Z + E2 * N1 * Math.sin (F1), r); }
  return [F1 * 180 / Math.PI, Math.atan2 (Y, X) * 180 / Math.PI];
}

// --- Fájlok ---------------------------------------------------------------------------------------------------------------------
function GdVizsgal (o) { // EOV-ban van-e; a felcserélt tengely és a mm-es rajz a leggyakoribb hiba
  var x = [], y = []; o.el.forEach (function (e) { var p = e.t === 'v' ? e.p[0] : [e.x, e.y]; x.push (p[0]); y.push (p[1]); }); if (!x.length) return 'A fájlban nincs beolvasható rajzelem.'; x.sort (function (a, b) { return a - b; }); y.sort (function (a, b) { return a - b; }); var X = x[x.length >> 1], Y = y[y.length >> 1];
  function J (a, b) { return a > 400000 && a < 960000 && b > 40000 && b < 370000; } if (J (X, Y)) return ''; if (J (Y, X)) return 'A fájlban a két EOV-tengely fel van cserélve (az X áll elöl), ezért a rajz tükrözött. Kérj olyat, amelyben a vízszintes tengely az EOV Y.'; if (J (X / 1000, Y / 1000)) return 'A fájl milliméterben van. Méterben mentett EOV-rajz kell.';
  return 'A rajz nem EOV-ban van (a közepe ' + F (X, 0) + ' ; ' + F (Y, 0) + '). Az EOV Y 400 000 – 960 000, az X 40 000 – 370 000 közé esik.';
}
function GdTolt (ut, tip) {
  if (!window.MLE.DxfBe) return Promise.reject (new Error ('A bővítmény régebbi, frissítsd.'));
  return window.MLE.DxfBe (ut).then (function (v) { if (!v || v[0] === '#') { if (v === '#megse') return null; throw new Error (GD_HIBA[v] || 'A fájl nem olvasható.'); } var j = v.indexOf ('\n'), u = v.substr (0, j), o = GdOlvas (GdDekod (v.substr (j + 1))), baj = GdVizsgal (o); if (baj) throw new Error (baj); o.el.forEach (function (e) { e.tip = tip; }); gdAll.adat[u] = o; gdAll.lapok = null; gdAll.kep = null; return u; });
}
function GdHozza (tip) {
  gdAll.uzenet = gdAll.jo = ''; gdAll.fut = true; SzerkRajz ();
  return Szunet ().then (function () { return GdTolt ('', tip); }).then (function (u) { gdAll.fut = false; if (u) { var st = Gd (); if (!st.fajlok.some (function (f) { return f.ut === u; })) st.fajlok.push ({ ut: u, nev: u.replace (/^.*[\\\/]/, ''), tip: tip }); GdFriss (); Valtozas (true); } else SzerkRajz (); }).catch (function (e) { gdAll.fut = false; gdAll.uzenet = e.message; SzerkRajz (); });
}
function GdUjra () { // a korábban megadott fájlok újraolvasása
  var st = Gd (), l = st.fajlok.slice (), hiba = []; gdAll.proba = true; if (!l.length) return Promise.resolve (); gdAll.fut = true; gdAll.uzenet = ''; SzerkRajz ();
  return l.reduce (function (p, f) { return p.then (Szunet).then (function () { return GdTolt (f.ut, f.tip); }).catch (function (e) { hiba.push (f.nev + ': ' + e.message); }); }, Promise.resolve ()).then (function () { gdAll.fut = false; gdAll.uzenet = hiba.join (' '); if (!hiba.length) GdFriss (); SzerkRajz (); });
}

// --- Rajz: képernyőre és munkalapra ugyanaz --------------------------------------------------------------------------------------
function GdKozmuSzin (lay, alap) { var k = GD_KOZMU.filter (function (x) { return x[0].test (lay); })[0]; return k ? k[1] : alap; }
// A beolvasott elemek a b kivágatban, szerepük szerinti színnel; szur (elem, szerep): melyik kell
function GdElemRajz (r, b, kepre, szur) {
  var st = Gd (), mm = r.mm, T = st.tr ? GdBe : function (p) { return [p[0], p[1]]; };
  function Vag (p, q) { var t0 = 0, t1 = 1, dx = q[0] - p[0], dy = q[1] - p[1], jo = [[-dx, p[0] - b[0]], [dx, b[2] - p[0]], [-dy, p[1] - b[1]], [dy, b[3] - p[1]]].every (function (k) { if (Math.abs (k[0]) < 1e-12) return k[1] >= 0; var t = k[1] / k[0]; if (k[0] < 0) t0 = Math.max (t0, t); else t1 = Math.min (t1, t); return t0 <= t1; }); return jo ? [t0, t1, [p[0] + dx * t0, p[1] + dy * t0], [p[0] + dx * t1, p[1] + dy * t1]] : null; }
  GdElemek ().forEach (function (e) {
    var s = GdSzer (e); if (s === 'ki' || szur && !szur (e, s)) return; var sz = s === 'kozmu' ? GdKozmuSzin (e.lay, GD_SZIN.kozmu) : GD_SZIN[s];
    if (e.t === 'v') { var p = e.p.map (T), n = p.length, l = null; if (e.zart) p.push (p[0]), n++; for (var i = 0; i < n - 1; i++) { var v = Vag (p[i], p[i + 1]); if (!v) { if (l) { r.Vo (l, GD_MM[s], { sz: sz }); l = null; } continue; } if (!l || v[0] > 0) { if (l) r.Vo (l, GD_MM[s], { sz: sz }); l = [v[2]]; } l.push (v[3]); if (v[1] < 1) { r.Vo (l, GD_MM[s], { sz: sz }); l = null; } } if (l) r.Vo (l, GD_MM[s], { sz: sz }); }
    else { var q = T ([e.x, e.y]); if (q[0] < b[0] || q[0] > b[2] || q[1] < b[1] || q[1] > b[3]) return; if (e.t === 'p') { if (!e.blk) { var d = 0.5 * mm; r.Vo ([[q[0] - d, q[1]], [q[0] + d, q[1]]], 0.1, { sz: sz }); r.Vo ([[q[0], q[1] - d], [q[0], q[1] + d]], 0.1, { sz: sz }); } } else { var f = (e.r - (st.tr ? st.tr.fi : 0)) * 180 / Math.PI; f = ((f + 180) % 360 + 360) % 360 - 180; r.Sz (q[0] - Math.sin (f * Math.PI / 180) * e.m / 2, q[1] + Math.cos (f * Math.PI / 180) * e.m / 2, e.s, Math.max (kepre ? 0.1 : 1, Math.min (kepre ? 4 : 3, e.m / mm)), { sz: sz, h: e.ig || 'b', r: Math.round (f * 100) / 100 }); } }
  });
}
function GdRajz (lep, kepre) {
  var st = Gd (), r = AvTabla (lep), mm = r.mm, korny = st.korny == null ? 50 : Number (st.korny), T = st.tr ? GdBe : function (p) { return [p[0], p[1]]; }, tl = st.telek ? st.telek.map (T) : null, el = GdElemek (), b;
  if (tl) b = Doboz (tl, korny); else { var mp = []; el.forEach (function (e) { if (GdSzer (e) !== 'ki') (e.t === 'v' ? e.p : [[e.x, e.y]]).forEach (function (p) { mp.push (p); }); }); b = [Infinity, Infinity, -Infinity, -Infinity]; mp.forEach (function (p) { b = [Math.min (b[0], p[0]), Math.min (b[1], p[1]), Math.max (b[2], p[0]), Math.max (b[3], p[1])]; }); b = [b[0] - 5, b[1] - 5, b[2] + 5, b[3] + 5]; if (!isFinite (b[0])) b = [0, 0, 10, 10]; }
  if (kepre) { GdTelkek ().forEach (function (t) { var g = t.p.map (T), tb = Doboz (g, 0); if (tb[0] > b[2] || tb[2] < b[0] || tb[1] > b[3] || tb[3] < b[1]) return; r.Folt ([g.map (function (p) { return [Math.max (b[0], Math.min (b[2], p[0])), Math.max (b[1], Math.min (b[3], p[1]))]; })], t.hrsz && t.hrsz[0] === '(' ? [238, 238, 238] : [250, 248, 240]); }); if (tl) r.Folt ([tl], [205, 226, 200]); }
  GdElemRajz (r, b, kepre, null);
  TtRajz (r, b, kepre);
  if (tl) { r.Zart (tl, 0.5); if (kepre) { tl.forEach (function (p, i) { r.Kor (p, 0.5, 0.18, { tele: 1 }); r.Cimke (p, 'T' + (i + 1), 2.4, AvIranyKi (tl, i), { f: 1 }); }); } }
  AvEszak (r, b[2] - 12 * mm, b[3] - 12 * mm, Math.PI / 2 - (st.tr && tl ? st.tr.fi : 0));
  r.Resz (b); r.b = b; return r;
}
function GdKep () {
  if (gdAll.kep) return gdAll.kep; var r = GdRajz (500, true), x = r.reszek[0], W = x.x1 - x.x0, m = Math.min (40, 2200 / Math.max (W, x.y1 - x.y0)), mm = W / 330; // a feliratok a képernyőn legyenek olvashatók
  var c = TrKirajzol (x, m, mm); return gdAll.kep = { src: c.toDataURL ('image/png'), b: r.b };
}
function GdRajzol () {
  if (!window.MLE.TerepRajz) return Promise.reject (new Error ('A bővítmény régebbi, frissítsd.')); var st = Gd (), r = GdRajz (Number (st.lep) || 500, false); r.Sz (r.b[0], r.b[3] + 5 * r.mm, 'Geodézia' + (st.hrsz ? ', hrsz. ' + st.hrsz : ''), 4, { h: 'b', f: 1 }); r.Sz (r.b[0], r.b[3] + 1.8 * r.mm, st.fajlok.map (function (f) { return f.nev; }).join (', ') + '; EOV-ból elforgatva ' + F (st.tr.fi * 180 / Math.PI, 4) + '°', 1.8, { h: 'b' });
  if (r.v.length + r.t.length > 30000) return Promise.reject (new Error ('A kivágatban ' + (r.v.length + r.t.length) + ' elem van, ez túl sok. Csökkentsd a környezetet, vagy kapcsold ki a fölösleges fóliákat.'));
  return window.MLE.TerepRajz (projekt + '\n' + JSON.stringify ({ nev: 'Geodézia', ref: 'GD', lep: r.lep, k: r.k, v: r.v, t: r.t, lap: st.lap || '', zar: 1 })).then (function (v) {
    if (!v || v[0] === '#') { var h = (v || '').split ('|'); throw new Error ((TR_RAJZHIBA[h[0]] || 'A rajz nem készült el.') + (h[1] ? ' (hibakód: ' + h[1] + ')' : '')); } v = JSON.parse (v); st.lap = v.lap; Valtozas (true); gdAll.jo = (v.uj ? 'Elkészült a zárolt „Geodézia” munkalap' : 'A „Geodézia” munkalap frissült') + ': ' + v.db + ' elem.' + (v.hiba ? ' ' + v.hiba + ' elem nem jött létre (hibakód: ' + v.kod + ').' : ''); SzerkRajz ();
  });
}

// --- Visszaírás EOV-ba: R12 DXF, a beolvasott elemek eredeti koordinátán, mellettük a terv PHN_ kezdetű fóliákon --------------------
function GdTerv () { // a modellből rajzolt tartalom, modellkoordinátában: [fólia, szín, gyűrűk vagy pontok]
  if (!terepAdat) return []; var a = AvAlap (), ki = [], l = []; try { l = AvSzintek (); } catch (e) { l = []; } var st = AvAll ('terulet'); l.forEach (function (s) { s.szerep = (st.szint || {})[s.sz] || s.auto; });
  function Be (nev, szin, gy) { if (gy.length) ki.push ({ lay: nev, szin: szin, gy: gy }); } function Gy (k) { return [].concat.apply ([], k.map (function (x) { return [x.p].concat (x.ly || []); })); }
  if (a.hely) Be ('PHN_EPITESI_HELY', 30, [a.hely]);
  if (l.length) { var lg = AvLoggias (a, l), f = l.filter (function (s) { return s.szerep === 'felett'; }); Be ('PHN_BEEPITETT_TERULET', 1, Gy (lg.fel)); if (f[0]) Be ('PHN_EPULET_FOLDSZINT', 3, Gy (f[0].kont)); l.filter (function (s) { return s.szerep === 'alatt'; }).forEach (function (s) { Be ('PHN_TEREPSZINT_ALATT', 8, Gy (s.kont)); }); f.slice (1).forEach (function (s, i) { Be ('PHN_SZINT_' + (i + 1), 9, Gy (s.kont)); }); }
  AvFeluletek ().forEach (function (x) { if (x.szerep !== 'nem') Be (x.szerep === 'zold' ? 'PHN_ZOLDFELULET' : 'PHN_BURKOLAT', x.szerep === 'zold' ? 94 : 252, [].concat.apply ([], x.l.map (function (e) { return [e.p].concat (e.ly || []); }))); });
  TtKesz ().forEach (function (o) { if (!o.T.baj) ki.push ({ lay: o.a.jova ? 'PHN_TETOIDOM' : 'PHN_TETOIDOM_BECSULT', szin: o.a.jova ? 12 : 252, gy: [], v: o.T.von.concat (o.T.P.map (function (p, i) { return [p, o.T.P[(i + 1) % o.T.P.length]]; })) }); });
  var kz = AvKituzKontur (AvAll ('kituzes').mi === 'fal' ? 'fal' : 'alap'), n = 0, pt = []; kz.forEach (function (k) { [k.p].concat (k.ly).forEach (function (g) { g.forEach (function (p) { pt.push ({ p: p, s: String (++n) }); }); }); }); if (pt.length) ki.push ({ lay: 'PHN_KITUZES', szin: 6, pt: pt }); return ki;
}
function GdDxf () {
  var o = [], neve = {}, fogl = {}; function C (k, v) { o.push (String (k), String (v)); } function S (s) { return String (s).replace (/[^\x20-\x7e]/g, function (c) { return '\\U+' + ('000' + c.charCodeAt (0).toString (16).toUpperCase ()).slice (-4); }); } function N (x) { var s = String (Math.round (x * 1e6) / 1e6); return /[.e]/.test (s) ? s : s + '.0'; }
  // az R12 fólianévben csak betű, szám, _ - $ állhat, legfeljebb 31 jel
  function L (n) { if (neve[n]) return neve[n]; var s = n.normalize ('NFD').replace (/[\u0300-\u036f]/g, '').toUpperCase ().replace (/[^A-Z0-9_$-]+/g, '_').substr (0, 31) || '0', t = s, i = 1; while (fogl[t]) t = s.substr (0, 27) + '_' + (++i); fogl[t] = 1; return neve[n] = t; }
  fogl['0'] = 1; neve['0'] = '0'; var el = GdElemek ().filter (function (e) { return GdSzer (e) !== 'ki'; }), terv = GdTerv (), lay = {}; el.forEach (function (e) { if (!lay[e.lay]) { var f = Gd ().fajlok.map (function (x) { return ((gdAll.adat[x.ut] || {}).lay || {})[e.lay]; }).filter (Boolean)[0]; lay[e.lay] = f && f.szin > 0 && f.szin < 256 ? f.szin : 7; } }); terv.forEach (function (t) { fogl[t.lay] = 1; neve['\u0001' + t.lay] = t.lay; lay['\u0001' + t.lay] = t.szin; });
  var b = [Infinity, Infinity, -Infinity, -Infinity]; function K (p) { b = [Math.min (b[0], p[0]), Math.min (b[1], p[1]), Math.max (b[2], p[0]), Math.max (b[3], p[1])]; }
  var fej = o; o = [];
  function Poli (p, zart, ln) { p.forEach (K); if (p.length === 2 && !zart) { C (0, 'LINE'); C (8, ln); C (10, N (p[0][0])); C (20, N (p[0][1])); C (30, N (p[0][2] || 0)); C (11, N (p[1][0])); C (21, N (p[1][1])); C (31, N (p[1][2] || 0)); return; } var z0 = p[0][2] || 0, d3 = p.some (function (q) { return Math.abs ((q[2] || 0) - z0) > 1e-6; }); C (0, 'POLYLINE'); C (8, ln); C (66, 1); C (10, '0.0'); C (20, '0.0'); C (30, d3 ? '0.0' : N (z0)); C (70, (zart ? 1 : 0) + (d3 ? 8 : 0)); p.forEach (function (q) { C (0, 'VERTEX'); C (8, ln); C (10, N (q[0])); C (20, N (q[1])); C (30, N (q[2] || 0)); if (d3) C (70, 32); }); C (0, 'SEQEND'); C (8, ln); }
  function Szov (x, y, z, s, m, r, ig, ln) { K ([x, y]); C (0, 'TEXT'); C (8, ln); C (10, N (x)); C (20, N (y)); C (30, N (z || 0)); C (40, N (m)); C (1, S (s)); C (50, N (r * 180 / Math.PI)); if (ig === 'k' || ig === 'j') { C (72, ig === 'k' ? 1 : 2); C (11, N (x)); C (21, N (y)); C (31, N (z || 0)); } }
  el.forEach (function (e) { var ln = L (e.lay); if (e.t === 'v') Poli (e.p, e.zart, ln); else if (e.t === 's') Szov (e.x, e.y, e.z, e.s, e.m, e.r, e.ig, ln); else if (!e.blk) { K ([e.x, e.y]); C (0, 'POINT'); C (8, ln); C (10, N (e.x)); C (20, N (e.y)); C (30, N (e.z || 0)); } });
  terv.forEach (function (t) { (t.v || []).forEach (function (v) { Poli ([GdKi (v[0]), GdKi (v[1])], false, t.lay); }); (t.gy || []).forEach (function (g) { if (g.length > 2) Poli (g.map (function (p) { return GdKi (p); }), true, t.lay); }); (t.pt || []).forEach (function (q) { var p = GdKi (q.p); K (p); C (0, 'POINT'); C (8, t.lay); C (10, N (p[0])); C (20, N (p[1])); C (30, '0.0'); Szov (p[0] + 0.3, p[1] + 0.3, 0, q.s, 0.6, 0, 'b', t.lay); }); });
  var test = o; o = fej; if (!isFinite (b[0])) b = [0, 0, 1, 1];
  C (0, 'SECTION'); C (2, 'HEADER'); C (9, '$ACADVER'); C (1, 'AC1009'); C (9, '$INSBASE'); C (10, '0.0'); C (20, '0.0'); C (30, '0.0'); C (9, '$EXTMIN'); C (10, N (b[0])); C (20, N (b[1])); C (30, '0.0'); C (9, '$EXTMAX'); C (10, N (b[2])); C (20, N (b[3])); C (30, '0.0'); C (0, 'ENDSEC');
  C (0, 'SECTION'); C (2, 'TABLES'); C (0, 'TABLE'); C (2, 'LTYPE'); C (70, 1); C (0, 'LTYPE'); C (2, 'CONTINUOUS'); C (70, 64); C (3, 'Solid line'); C (72, 65); C (73, 0); C (40, '0.0'); C (0, 'ENDTAB'); var ln2 = Object.keys (lay); C (0, 'TABLE'); C (2, 'LAYER'); C (70, ln2.length + 1); if (ln2.indexOf ('0') < 0) { C (0, 'LAYER'); C (2, '0'); C (70, 0); C (62, 7); C (6, 'CONTINUOUS'); } ln2.forEach (function (n) { C (0, 'LAYER'); C (2, L (n)); C (70, 0); C (62, lay[n]); C (6, 'CONTINUOUS'); }); C (0, 'ENDTAB'); C (0, 'ENDSEC');
  C (0, 'SECTION'); C (2, 'ENTITIES'); var veg = ['0', 'ENDSEC', '0', 'EOF', '']; return { s: o.concat (test, veg).join ('\r\n'), el: el.length, terv: terv.map (function (t) { return t.lay; }) };
}
function GdExport () {
  if (!GdElemek ().length) return Promise.reject (new Error ('Előbb olvasd be újra a geodéziai fájlt.')); var d = GdDxf ();
  return window.MLE.FajlMentes (FajlNev ('Helyszinrajz_EOV', 'dxf') + '\n' + btoa (d.s)).then (function (h) { if (h === '#megse') { gdAll.jo = ''; return; } if (h) throw new Error (Hiba (h)); gdAll.jo = 'A DXF elkészült EOV-ban: ' + d.el + ' eredeti elem' + (d.terv.length ? ', a tervből: ' + d.terv.filter (function (x, i, l) { return l.indexOf (x) === i; }).join (', ') : '. A tervből semmi: a modell nem volt beolvasva') + '.'; SzerkRajz (); });
}
// Helyrajzi szám közvetlenül a Lechner nyilvános keresőjéből; a kérés EOV-ban megy, belépés nem kell
function GdHrsz () {
  if (!window.MLE.HrszKeres) return Promise.reject (new Error ('A bővítmény régebbi, frissítsd.')); var st = Gd ();
  function Kerdez (g) { return window.MLE.HrszKeres (encodeURIComponent (JSON.stringify (g)).replace (/[!'()*]/g, function (c) { return '%' + c.charCodeAt (0).toString (16); })).then (function (v) { if (!v || v[0] === '#') throw new Error ('A Lechner helyrajziszám-keresője most nem érhető el.'); var j; try { j = JSON.parse (v); } catch (e) { j = null; } if (!j || !j.success) throw new Error ('A Lechner keresője hibát jelzett' + (j && (j.message || j.error) ? ': ' + (j.message || j.error) : '.')); return j.data || []; }); }
  function K (p) { return [Math.round (p[0] * 100) / 100, Math.round (p[1] * 100) / 100]; }
  // a telek határvonala 1 m-rel kifelé tolva: amit metsz, az szomszéd. Oldalanként egy kérés: a kereső a háromnál több pontú vonalat és a sokszöget visszautasítja
  var t = st.telek, n = t.length, gy = n > 24 ? null : t.map (function (p, i) { var a = AvIranyKi (t, i); return K ([p[0] + Math.cos (a) * 1, p[1] + Math.sin (a) * 1]); }); if (!gy) { var b = Doboz (t, 1); gy = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map (K); }
  var hiba = 0; function Kornyek () { return gy.reduce (function (p, a, i) { return p.then (function (o) { return Kerdez ({ type: 'LineString', coordinates: [a, gy[(i + 1) % gy.length]] }).then (function (k) { return o.concat (k); }, function () { hiba++; return o; }).then (function (k) { return Szunet ().then (function () { return k; }); }); }); }, Promise.resolve ([])); }
  return Kerdez ({ type: 'Point', coordinates: K (st.mag) }).then (function (l) { if (!l.length) throw new Error ('A kereső nem talált telket ezen a ponton.'); return Kornyek ().then (function (k) { st.kereso = { hiany: hiba > 0, telek: l[0], szomszed: k.map (function (x) { return x.hrsz; }).filter (function (h, i, m) { return h !== l[0].hrsz && m.indexOf (h) === i; }) }; if (!st.hrsz) st.hrsz = l[0].hrsz; Valtozas (true); }); });
}

// --- Nézet --------------------------------------------------------------------------------------------------------------------------
function GdSzerk () {
  var st = Gd (), h = '<div class="lapfej"><h1>Geodézia</h1><div class="jog">' + JogHtml ('A földmérő DXF-je EOV-ban, elforgatva a terv vízszintes–függőleges rendszerébe. A fájl nem kerül az Archicadbe, fólia nem keletkezik. 281/2024. (IX. 30.) 1. melléklet 3.2.1., 3.4.1.') + '</div></div>', van = GdElemek ().length > 0;
  if (gdAll.fut) return h + '<p>A fájl olvasása…</p>'; if (gdAll.jo) h += '<div class="uzi">' + Esc (gdAll.jo) + '</div>'; if (gdAll.uzenet) h += '<div class="uzi figy">' + Esc (gdAll.uzenet) + '</div>';
  h += '<div class="gsor"><button class="' + (st.fajlok.length ? '' : 'fo') + '" data-m="gdbe" data-s="geod">Geodézia, DXF…</button><button data-m="gdbe" data-s="kozmu" title="Az e-közmű tervezéstámogatásából letöltött DXF">E-közmű, DXF…</button>' + (st.fajlok.length ? '<button data-m="gdujra">Fájlok újraolvasása</button>' : '') + '</div>';
  if (st.fajlok.length) h += '<table class="t">' + st.fajlok.map (function (f, i) { var a = gdAll.adat[f.ut], ki = a ? Object.keys (a.kimaradt).map (function (k) { return k + ': ' + a.kimaradt[k]; }).join (', ') : ''; return '<tr><td title="' + Esc (f.ut) + '">' + Esc (f.nev) + ' <span class="halv">' + (f.tip === 'kozmu' ? 'e-közmű' : 'geodézia') + '</span></td><td class="j">' + (a ? a.el.length + ' elem' + (ki ? ' <span class="halv">kimaradt ' + Esc (ki) + '</span>' : '') : '<span class="halv">nincs beolvasva</span>') + '</td><td class="j"><button data-m="gdle" data-i="' + i + '">Eltávolítás</button></td></tr>'; }).join ('') + '</table>';
  else return h + '<p class="halv">Kérj a földmérőtől szöveges DXF-et EOV-ban, a telekhatárral, a szomszéd telkekkel és a helyrajzi számokkal. Az e-közmű állomány ugyanígy, DXF-ben tölthető le a tervezéstámogatásból.</p>';
  if (!van) return h;
  var t = GdTelek (), l = GdTelkek (), tr = st.tr;
  h += '<h2>1. Telek</h2>' + (l.length ? '' : '<div class="uzi figy">A telekhatár fólián nincs zárt telek. Állítsd be lent, melyik fólia a telekhatár.</div>') + (t ? '<p><b>' + (st.hrsz ? 'hrsz. ' + Esc (st.hrsz) : 'Helyrajzi szám nincs a rajzon') + '</b>, ' + F (st.ter) + ' m²' + ((st.szomszed || []).length ? '. Szomszédok: ' + Esc (st.szomszed.join (', ')) : '') + '</p>' : l.length ? '<p>Kattints a telekre a térképen.</p>' : '');
  if (t) {
    var ah = GdHrszTiszta (A ('hrsz')); if (ah && st.hrsz && GdHrszTiszta (st.hrsz) !== ah) h += '<div class="uzi figy">Az Adatlapon ' + Esc (A ('hrsz')) + ' a helyrajzi szám. Jó telket választottál?</div>';
    if (st.kereso) { var kh = GdHrszTiszta (st.kereso.telek.hrsz), egy = st.hrsz && GdHrszTiszta (st.hrsz) === kh; h += '<div class="uzi' + (st.hrsz && !egy ? ' figy' : '') + '">Lechner kereső: ' + Esc (st.kereso.telek.telepules + ', ' + String (st.kereso.telek.fekves).toLowerCase () + ', hrsz. ' + st.kereso.telek.hrsz) + (st.hrsz ? egy ? ', egyezik a rajzzal.' : ', a rajzon ' + Esc (st.hrsz) + ' áll!' : '') + (st.kereso.szomszed.length ? ' Szomszédok: ' + Esc (st.kereso.szomszed.join (', ')) : '') + (st.kereso.hiany ? ' A szomszédok listája hiányos, mert a kereső nem minden oldalra válaszolt.' : '') + '</div>'; }
    h += '<div class="gsor"><button data-m="gdhrsz" title="A Lechner nyilvános helyrajziszám-keresője, a telek EOV-koordinátájával">Helyrajzi szám ellenőrzése</button><button data-m="gdgoogle" data-s="map">Google Térkép</button><button data-m="gdgoogle" data-s="pano">Utcakép</button></div>';
  }
  h += '<div class="gsor"><label>Környezet a telek körül <input data-gd="korny" value="' + (st.korny == null ? 50 : st.korny) + '" style="width:50px"> m</label><span class="halv">Másik telekhez kattints rá a térképen.</span></div><img id="gdTerkep" alt="Geodéziai alaptérkép" style="width:100%;border:1px solid var(--vonal);cursor:pointer" src="' + GdKep ().src + '">';
  if (t && tr) {
    var mt = GdModellTelek (), il = gdAll.ill; h += '<h2>2. Illesztés a tervhez</h2>';
    if (st.jova) h += '<div class="uzi">Jóváhagyva. A telekhatár, az EOV és az északi irány a többi automatikus tervben innen jön.</div>';
    h += '<div class="gsor"><span>Hova kerüljön</span><span class="vag">' + [['uj', 'Origóhoz, új terv'], ['modell', 'A modell telkére']].map (function (x) { return '<button data-m="gdmod" data-s="' + x[0] + '" class="' + (tr.mod === x[0] ? 'akt' : '') + '"' + (st.jova || x[0] === 'modell' && !mt ? ' disabled' : '') + '>' + x[1] + '</button>'; }).join ('') + '</span>' + (mt ? '' : '<span class="halv">' + (terepAdat ? 'A modellben nincs telekhatár.' : 'A modell nincs beolvasva.') + '</span>') + (terepAdat ? '' : '<button data-m="gdmodell">Modell beolvasása</button>') + '</div>';
    if (tr.mod === 'uj') h += '<div class="gsor"><label>Vízszintes vagy függőleges legyen <select data-gd="oldal" style="width:auto"' + (st.jova ? ' disabled' : '') + '>' + st.telek.map (function (p, i) { var q = st.telek[(i + 1) % st.telek.length]; return '<option value="' + i + '"' + (i === tr.oldal ? ' selected' : '') + '>T' + (i + 1) + '–T' + ((i + 1) % st.telek.length + 1) + ', ' + F (Tav (p, q)) + ' m</option>'; }).join ('') + '</select></label><button data-m="gdfordit"' + (st.jova ? ' disabled' : '') + '>Forgatás 90°-kal</button></div>';
    h += '<table class="t"><tr><td>Elforgatás az EOV-hoz képest</td><td class="j">' + F (tr.fi * 180 / Math.PI, 4) + '°</td></tr>' + (function () { var o = GdKi ([0, 0]); return '<tr><td>A modell origója EOV-ban</td><td class="j">Y ' + F (o[0], 3) + ' &nbsp; X ' + F (o[1], 3) + '</td></tr>'; }) () + (tr.mod === 'modell' ? '<tr><td>Legnagyobb eltérés a modell telekhatárától</td><td class="j">' + F (tr.elt * 100, 1) + ' cm</td></tr>' : '<tr><td>A telek befoglalójának bal alsó sarka</td><td class="j">0,00 ; 0,00</td></tr>') + '</table>';
    if (tr.mod === 'modell' && tr.elt > 0.05) h += '<div class="uzi figy">A modell telekhatára nem pontosan egyezik a geodéziával. Jóváhagyás után a geodéziai határ számít.</div>'; if (tr.mod === 'uj' && il && il.elt >= 0.5 && isFinite (il.elt)) h += '<div class="uzi figy">A modellben más alakú telekhatár van (' + F (il.elt) + ' m eltérés).</div>';
    h += '<div class="gsor">' + (st.jova ? '<button data-m="gdjova" data-s="">Jóváhagyás visszavonása</button>' : '<button class="fo" data-m="gdjova" data-s="1">Telek és illesztés jóváhagyása</button>') + '</div>';
    h += '<h2>3. Rajz és visszaírás</h2><div class="gsor"><label>Méretarány <select data-gd="lep" style="width:auto">' + [200, 250, 500, 1000].map (function (x) { return '<option' + (x === (Number (st.lep) || 500) ? ' selected' : '') + ' value="' + x + '">1:' + x + '</option>'; }).join ('') + '</select></label><button data-m="gdrajz" title="Külön, zárolt munkalapra, a terv koordinátáin">' + (st.lap ? 'Munkalap frissítése' : 'Munkalap az Archicadbe') + '</button><button data-m="gdexport" title="Az eredeti elemek a beolvasott koordinátán, a terv körvonalai visszaforgatva">Helyszínrajz EOV-ban, DXF…</button></div>' + (terepAdat ? '' : '<p class="halv">A DXF-be a terv is bekerül, ha előbb beolvasod a modellt.</p>');
  }
  var f = {}; GdElemek ().forEach (function (e) { var x = f[e.lay] = f[e.lay] || { n: 0, s: '', r: GdSzer (e) }; x.n++; if (!x.s && e.t === 's') x.s = e.s; });
  h += '<h2>Fóliák</h2><table class="t"><tr><th>Fólia a fájlban</th><th class="j">Elem</th><th>Szerep</th></tr>' + Object.keys (f).sort ().map (function (k) { return '<tr><td>' + Esc (k) + (f[k].s ? ' <span class="halv">„' + Esc (f[k].s.substr (0, 30)) + '”</span>' : '') + '</td><td class="j">' + f[k].n + '</td><td><select data-gd="szerep" data-k="' + Esc (k) + '" style="width:auto">' + GD_SZEREP.map (function (s) { return '<option value="' + s[0] + '"' + (f[k].r === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join ('') + '</select></td></tr>'; }).join ('') + '</table>';
  return h;
}
function GdBeir (e) {
  var st = Gd (), k = e.dataset.gd, v = e.value.trim (); if (k === 'szerep') { st.szerep[e.dataset.k] = v; gdAll.lapok = null; } else if (k === 'korny') { var n = Szam (v); st.korny = isFinite (n) ? Math.max (0, Math.min (1000, n)) : 50; } else if (k === 'oldal') st.oldal = Number (v); else st[k] = v;
  GdFriss (); Valtozas (true);
}
function GdHivas (szov, fn) { gdAll.uzenet = gdAll.jo = ''; Allapot (szov); return Szunet ().then (fn).then (function () { Allapot (gdAll.jo || ''); }).catch (function (e) { gdAll.uzenet = e.message; Allapot (e.message, true); SzerkRajz (); }); }
function GdModellBe () { gdAll.jo = ''; return TrIndit ().then (function () { if (terepAdat) GdFriss (); else gdAll.uzenet = trAll.uzenet; if (akt === 'geod') SzerkRajz (); }); }
document.addEventListener ('click', function (ev) {
  if (ev.target.id !== 'gdTerkep' || !gdAll.kep) return; var r = ev.target.getBoundingClientRect (), b = gdAll.kep.b, p = [b[0] + (ev.clientX - r.left) / r.width * (b[2] - b[0]), b[3] - (ev.clientY - r.top) / r.height * (b[3] - b[1])], st = Gd ();
  if (st.jova) { Allapot ('Előbb vond vissza a jóváhagyást.', true); return; } if (st.telek && st.tr) p = GdKi (p); if (GdValaszt (p)) Valtozas (true); else Allapot ('Ezen a ponton nincs zárt telek.', true);
});
