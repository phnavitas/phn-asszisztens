// Geodézia: DXF beolvasása EOV-ban, telek azonosítása, illesztés a modell vízszintes–függőleges rendszerébe, visszaírás EOV-ba.
// A fájl nem kerül az Archicadbe: itt olvassuk, a rajza külön, zárolt munkalapra megy, saját fólia nélkül.
// doc.geod = { fajlok: [{ ut, nev, tip }], szerep: { fólia: szerep }, mag: [Y, X] a telek egy belső pontja, telek: [[Y, X]…], hrsz, szomszed: [hrsz…],
//   mod: 'uj' | 'modell', oldal, tr: { fi, E: [Y, X], M: [x, y] }, jova, korny, lep, lap }
var GD_SZEREP = [['telek', 'Telekhatár'], ['epulet', 'Meglévő épület'], ['terep', 'Terep, magasság'], ['ut', 'Út, járda'], ['fa', 'Fa, növény'], ['kozmu', 'Közmű'], ['felirat', 'Felirat, hrsz.'], ['egyeb', 'Egyéb'], ['ki', 'Nem kell']];
var GD_SZIN = { telek: [17, 17, 17], epulet: [90, 90, 90], terep: [150, 110, 60], ut: [120, 120, 120], fa: [60, 130, 60], kozmu: [40, 80, 170], felirat: [60, 60, 60], egyeb: [150, 150, 150] }, GD_MM = { telek: 0.35, epulet: 0.25, terep: 0.1, ut: 0.13, fa: 0.13, kozmu: 0.18, felirat: 0.13, egyeb: 0.1 };
var GD_KOZMU = [[/csat|szenny|csapad|elvez|elv[ií]z|v[ií]znyel|^cs|^ve(\b|_|\d)/i, [130, 80, 30], 'Csatorna'], [/v[ií]z(?!.*(szenny|csapad))|^vi(\b|_|\d)/i, [30, 110, 200], 'Víz'], [/g[áa]z(?!das)|^ga(\b|_|\d)|^sz\d/i, [200, 150, 0], 'Gáz'], [/elektro|villam|áram|aram|erős|eros|^el(\b|_|\d)|^va(\b|_|\d)/i, [200, 40, 40], 'Elektromos'], [/h[ií]r|t[áa]vk|telefon|optik|^hi(\b|_|\d)|^tk/i, [40, 150, 70], 'Hírközlés'], [/t[áa]vh|h[őo]v|^th/i, [150, 50, 150], 'Távhő']];
// az e-közmű rétegkódja (azonosító_szolgáltató_verzió_KÓD_dátum) → a GD_KOZMU sorszáma; sz = szénhidrogén, ve = vízelvezetés (324/2013. Korm. rendelet)
var GD_EK = { ve: 0, vi: 1, sz: 2, el: 3, hi: 4, th: 5 };
var GD_HIBA = { '#nem_dxf': 'DXF vagy DWG olvasható.', '#dwg_nincs': 'A DWG olvasásához a „dwg2dxf” mappa is kell a PHN_Asszisztens.apx mellé. A letöltött csomagban van, másold oda.', '#dwg_hiba': 'Ez a DWG nem olvasható. Mentsd el DXF-be, vagy kérj DXF-et a geodétától.', '#fajl_nincs': 'A fájl nincs a megadott helyen. Válaszd ki újra.', '#nagy': 'A fájl 80 MB-nál nagyobb.', '#fajl_olvasas': 'A fájl nem olvasható.' };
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
  var ki = [], kimaradt = {}, db = 0; function Alap (o) { var j = ki.length; Ker (o, null, '', 0); var x = null; o.e.forEach (function (q) { if (q[0] === 1001) x = q[1].trim () === 'EKOZMU' ? {} : null; else if (q[0] === 1000 && x) { var m = /^(\w+)="?(.*?)"?$/.exec (q[1].trim ()); if (m) x[m[1]] = m[2]; if (!o.xd) o.xd = x; } }); if (o.xd) for (; j < ki.length; j++) ki[j].xd = o.xd; }
  // m: a blokk helyzete { a, b, c, d, x, y }; a fóliát a 0 fóliás elem a beillesztésből örökli
  function Alkalmaz (p, m) { return m ? [m.a * p[0] + m.b * p[1] + m.x, m.c * p[0] + m.d * p[1] + m.y, p[2]] : p; }
  function Iv (cx, cy, r, a0, a1, f, ex) { var h = a1 - a0; while (h <= 1e-9) h += 2 * Math.PI; var lep = Math.min (Math.PI / 12, 2 * Math.acos (Math.max (0, 1 - 0.002 / Math.max (r, 0.003)))), q = Math.max (2, Math.ceil (h / lep)), l = []; for (var j = 0; j <= q; j++) { var a = a0 + h * j / q; l.push ([cx + r * Math.cos (a), cy + r * Math.sin (a), f]); } return ex < 0 ? l.map (function (p) { return [-p[0], p[1], p[2]]; }) : l; }
  function Bulge (p, q, b) { // a két pont közti ív belső pontjai
    if (Math.abs (b) < 1e-9) return []; var h = Tav (p, q); if (h < 1e-9) return []; var fi = 4 * Math.atan (b), r = h / 2 / Math.sin (fi / 2), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, d = r * Math.cos (fi / 2), cx = mx - (q[1] - p[1]) / h * d, cy = my + (q[0] - p[0]) / h * d, a0 = Math.atan2 (p[1] - cy, p[0] - cx), R = Math.abs (r), lep = Math.min (Math.PI / 12, 2 * Math.acos (Math.max (0, 1 - 0.002 / Math.max (R, 0.003)))), m = Math.ceil (Math.abs (fi) / lep), l = [];
    for (var j = 1; j < m; j++) { var a = a0 + fi * j / m; l.push ([cx + R * Math.cos (a), cy + R * Math.sin (a), p[2]]); } return l;
  }
  function Vonal (l, fo, m, zart) { if (l.length < 2 || !l.every (function (p) { return isFinite (p[0]) && isFinite (p[1]); })) return; ki.push ({ t: 'v', lay: fo, p: l.map (function (p) { return Alkalmaz (p, m); }), zart: !!zart }); }
  function Felir (x, y, z, s, mag, r, fo, m, ig) { s = s.trim (); if (!s || !isFinite (x)) return; var p = Alkalmaz ([x, y, z], m), f = m ? Math.atan2 (m.c, m.a) : 0, sk = m ? Math.sqrt (Math.abs (m.a * m.d - m.b * m.c)) : 1; s.split ('\n').forEach (function (q, j) { if (q.trim ()) ki.push ({ t: 's', lay: fo, x: p[0] + Math.sin (r + f) * j * mag * sk * 1.6, y: p[1] - Math.cos (r + f) * j * mag * sk * 1.6, z: z, s: q.trim (), m: mag * sk, r: r + f, ig: ig }); }); }
  // kitöltés: csak a határvonala (az e-közmű biztonsági övezetei így jönnek)
  function Sraff (e, fo, m) {
    var i = 0, n0 = ki.length; while (i < e.length && e[i][0] !== 91) i++; for (i++; i < e.length && e[i][0] !== 75; ) {
      if (e[i][0] !== 92) { i++; continue; } var fl = parseInt (e[i][1], 10), l = [], b = []; i++;
      if (fl & 2) { for (; i < e.length && e[i][0] !== 97 && e[i][0] !== 92 && e[i][0] !== 75; i++) { var v = parseFloat (e[i][1]); if (e[i][0] === 10) { l.push ([v, 0, 0]); b.push (0); } else if (e[i][0] === 20 && l.length) l[l.length - 1][1] = v; else if (e[i][0] === 42 && b.length) b[b.length - 1] = v; } var o = []; l.forEach (function (p, j) { o.push (p); o = o.concat (Bulge (p, l[(j + 1) % l.length], b[j])); }); l = o; }
      else { var g = null, el2 = []; for (; i < e.length && e[i][0] !== 97 && e[i][0] !== 92 && e[i][0] !== 75; i++) { if (e[i][0] === 72) el2.push (g = { t: parseInt (e[i][1], 10) }); else if (g) g[e[i][0]] = parseFloat (e[i][1]); } el2.forEach (function (g) { if (g.t === 1) l.push ([g[10], g[20], 0], [g[11], g[21], 0]); else if (g.t === 2) { var a = g[50] * Math.PI / 180, c = g[51] * Math.PI / 180, iv = g[73] ? Iv (g[10], g[20], g[40], a, c, 0, 1) : Iv (g[10], g[20], g[40], -c, -a, 0, 1).reverse (); l = l.concat (iv); } }); }
      if (l.length > 2) Vonal (l, fo, m, true);
    } for (; n0 < ki.length; n0++) ki[n0].hatch = 1;
  }
  // nyilas felirat: a szöveg és a pont, amelyre mutat (ny)
  function Mutato (e, fo, m) {
    var s = null, x, y, mag = 1, dx = 1, dy = 0, ny = null, hol = ''; e.forEach (function (q) { var v = q[1], f = parseFloat (v); if (q[0] === 300 && /^CONTEXT/.test (v.trim ())) hol = 'c'; else if (q[0] === 302) hol = 'l'; else if (q[0] === 304) { if (/^LEADER_LINE/.test (v.trim ())) hol = 'v'; else if (s == null) s = v; } else if (q[0] === 305 || q[0] === 303 || q[0] === 301) hol = q[0] === 305 ? 'l' : ''; else if (hol === 'c') { if (q[0] === 41) mag = f; else if (q[0] === 12) x = f; else if (q[0] === 22) y = f; else if (q[0] === 13) dx = f; else if (q[0] === 23) dy = f; } else if (hol === 'v' && !ny && q[0] === 10) ny = [f]; else if (hol === 'v' && ny && ny.length < 2 && q[0] === 20) ny.push (f); });
    if (s == null || !isFinite (x)) return; var n0 = ki.length; Felir (x, y - mag, 0, GdMText (s), mag, Math.atan2 (dy, dx), fo, m, 'b'); if (!ny || ny.length < 2) return; for (; n0 < ki.length; n0++) ki[n0].ny = Alkalmaz (ny, m); Vonal ([[ny[0], ny[1], 0], [x, y, 0]], fo, m, false);
  }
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
    else if (t === 'HATCH') Sraff (e, fo, m);
    else if (t === 'MULTILEADER' || t === 'MLEADER') Mutato (e, fo, m);
    else if (t !== 'VIEWPORT' && t !== 'ATTDEF') kimaradt[t] = (kimaradt[t] || 0) + 1;
  }
  el.forEach (Alap); ki.forEach (function (e) { if ((lay[e.lay] || {}).ki) e.ki = 1; });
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
// A rétegnévből: az AutoCAD-sablonok (M-…, GEOD_…), a földhivatali kiadás és az e-közmű nevei. ki: a fájlban kikapcsolt réteg
function GdTipp (lay, tip, ki) {
  if (tip === 'kozmu' || GdEk (lay)) return 'kozmu'; var s = lay.toLowerCase ();
  if (ki || /defpoint|pecs[ée]t|keret|c[íi]mkoord|kapcsol[óo]jel|min[őo]s[ée]gi oszt|termőföld-min/.test (s)) return 'ki'; if (/szintv|^sz_?\d|r[ée]zs[űu]/.test (s)) return 'terep';
  if (/hrsz|helyrajz|felirat|meg[íi]r[áa]s|név|nev$|házsz|hazsz|szöveg|szoveg|text/.test (s)) return 'felirat'; if (/^b[cd]\d\d|telek|telk|földrész|foldresz|fr_?hat|birtok|parcel|jogi.*hat|^hat[áa]r|kitűz.*hat|telekh|ingatlan.*hat/.test (s)) return 'telek';
  if (/terasz|tartoz[ée]k|lépcs|lepcs|t[áa]mfal|ker[íi]t[ée]s|korl[áa]t|r[áa]mpa|ereszvonal|[ée]p[íi]tm[ée]ny|utcab[úu]tor/.test (s)) return 'egyeb'; if (/fals[íi]k|épület|epulet|^ca\d\d|^ép|^ep|lakóh|\bház|\bhaz|(^|[^a-zá-ű])(eresz|tető|teto)/.test (s)) return 'epulet';
  if (/víz(?!szint)|viz(?!szint)|csat|gáz(?!das)|gaz(?!das)|elektr|villany|akna|közm|kozm|telefon|távk|tavk|hírk|hirk|vezet/.test (s)) return 'kozmu';
  if (/magas|terep|domb|pont|kóta|kota|fel[üu]let 3d/.test (s)) return 'terep'; if (/^fa|fák|fak|növ|nov|bokor|sövény|zöld|zold|erd/.test (s)) return 'fa'; if (/út|^ut|_ut(_|$)|jár|jarda|burkol|térk|terko|szeg|park|aszf|forgalom|kresz/.test (s)) return 'ut'; return 'egyeb';
}
function GdEk (lay) { var m = /^\d+_\d+_\d+_(ve|vi|sz|el|hi|th)\d+_\d+/.exec (lay); return m ? m[1] : ''; }
function GdSzak (lay) { var k = GdEk (lay); if (k) return GD_EK[k]; for (var i = 0; i < GD_KOZMU.length; i++) if (GD_KOZMU[i][0].test (lay)) return i; return -1; }
function GdFolNev (lay) { return GdEk (lay) ? GD_KOZMU[GdSzak (lay)][2] + ': ' + ((/\(([^)]*)\)/.exec (lay) || [])[1] || lay).toLowerCase () + ' [' + (/^\d+_(\d+)/.exec (lay) || [])[1] + ']' : lay; }
function GdSzer (e) { return Gd ().szerep[e.lay] || GdTipp (e.lay, e.tip, e.ki); }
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
  GdElemek ().forEach (function (e) { var r = GdSzer (e); if (r === 'ki') return; if (r === 'telek' && e.t === 'v') { e.p.forEach (function (p, i) { var q = e.p[i + 1] || (e.zart ? e.p[0] : null); if (q) sz.push ([p, q]); }); } if (e.t === 's') { var m = /(?:^|hrsz\.?:?\s*)(\(?\s*0?\d{1,6}(?:\s*\/\s*\d{1,5}){1,2}\s*\)?)$/i.exec (e.s); if (GdHrszE (e.s)) (/hrsz|helyrajz/i.test (e.lay) || /\//.test (e.s) ? hr : fel).push (e); else if (m) hr.push ({ x: e.x, y: e.y, s: m[1] }); } });
  var l = sz.length ? GdLapok (sz) : []; l.forEach (function (t) { t.tb = Doboz (t.p, 0); t.hrsz = ''; });
  // perjel nélküli szám csak akkor helyrajzi szám, ha a telekbe nem jutott perjeles (lehet házszám is)
  [hr, fel].forEach (function (k) { var uj = {}; k.forEach (function (e) { for (var i = 0; i < l.length; i++) { var t = l[i]; if (e.x >= t.tb[0] && e.x <= t.tb[2] && e.y >= t.tb[1] && e.y <= t.tb[3] && BelulVan ([e.x, e.y], t.p)) { if (!t.hrsz) (uj[i] = uj[i] || []).push (e); break; } } }); Object.keys (uj).forEach (function (i) { var m = uj[i].sort (function (a, b) { return (b.m || 1) - (a.m || 1); })[0]; l[i].hrsz = m.s.replace (/\s+/g, ''); }); });
  // a telekben fekvő külön telkek (garázssor) területe nem tartozik hozzá
  l.forEach (function (t) { t.br = t.ter; }); l.forEach (function (t, i) { var q = AvBelso ({ p: t.p, ly: [] }); t.m = q; for (var j = i + 1; j < l.length; j++) { var u = l[j]; if (q[0] > u.tb[0] && q[0] < u.tb[2] && q[1] > u.tb[1] && q[1] < u.tb[3] && BelulVan (q, u.p)) { u.ter -= t.br; break; } } });
  // közterület az is, amelyre utcanév vagy „közút” van írva, ha a helyrajzi száma nincs is zárójelben
  GdElemek ().forEach (function (e) { if (e.t !== 's' || !/\S (utca|út|tér|köz|sétány|körút|sor|dűlő)$|^közút$/i.test (e.s)) return; var t = l.filter (function (t) { return e.x >= t.tb[0] && e.x <= t.tb[2] && e.y >= t.tb[1] && e.y <= t.tb[3] && BelulVan ([e.x, e.y], t.p); })[0]; if (t) t.ut = 1; });
  return gdAll.lapok = l;
}
// A saját telek egy vagy több földrészlet: st.mag az első, st.tobb a többi belső pontja
function GdPontok () { var st = Gd (); return st.mag ? [st.mag].concat (st.tobb || []) : []; }
function GdSajat () { var l = GdTelkek (), ki = []; GdPontok ().forEach (function (p) { var t = l.filter (function (x) { return BelulVan (p, x.p); })[0]; if (t && ki.indexOf (t) < 0) ki.push (t); }); return ki; }
function GdHrszSor (l) { return l.map (function (x) { return x.hrsz; }).filter (Boolean).sort (function (a, b) { return a.localeCompare (b, 'hu', { numeric: true }); }).join (', '); }
function GdEgyesit (l) {
  if (!l.length) return null; if (l.length === 1) return l[0]; var u = TkUnio (l.map (function (x) { return { p: x.p }; })); if (!u.length) return null; var ter = l.reduce (function (s, x) { return s + x.ter; }, 0);
  // a megszűnő határ vége a külső határon: ha 3 cm-en belül egyenesben van, nem sarokpont
  var g = u[0].slice (), i = 0; while (i < g.length && g.length > 3) { var a = g[(i + g.length - 1) % g.length], c = g[(i + 1) % g.length]; if (SzakaszTav (g[i], a, c) < 0.03 && l.filter (function (x) { return x.p.some (function (p) { return Tav (p, g[i]) < 0.002; }); }).length > 1) g.splice (i, 1); else i++; } u[0] = g;
  return { p: u[0], tb: Doboz (u[0], 0), ter: ter, hrsz: GdHrszSor (l), db: l.length, kulon: u.slice (1).some (function (g) { return !BelulVan (g[0], u[0]) && !BelulVan (AvBelso ({ p: g, ly: [] }), u[0]); }) };
}
// „2119/123, 124” → 2119/123, 2119/124
function GdHrszLista (s) { var elo = ''; return String (s || '').split (/[,;]|\s+és\s+/).map (GdHrszTiszta).filter (Boolean).map (function (h) { var m = /^(\d+)\//.exec (h); if (m) elo = m[1]; else if (elo && /^\d+$/.test (h)) h = elo + '/' + h; return h; }); }
// Szomszédos földrészletek, amelyek együtt a modell telkét adják (telekegyesítés); mag: ezt a telket biztosan tartalmazza
function GdOsszevon (mt, mag) {
  var cel = SokTer (mt), l = GdTelkek ().filter (function (x) { return x.ter > 1 && x.ter < cel * 1.01 && !EhUtE (x); }), el = {}, sz = l.map (function () { return []; }), volt = {}, sor = [], jo = [], db = 0; function K (p) { return p[0].toFixed (3) + '|' + p[1].toFixed (3); }
  l.forEach (function (x, i) { x.p.forEach (function (p, j) { el[K (p) + '>' + K (x.p[(j + 1) % x.p.length])] = i; }); }); l.forEach (function (x, i) { x.p.forEach (function (p, j) { var k = el[K (x.p[(j + 1) % x.p.length]) + '>' + K (p)]; if (k != null && k !== i && sz[i].indexOf (k) < 0) sz[i].push (k); }); });
  var ind = mag && l.indexOf (mag) >= 0 ? [l.indexOf (mag)] : l.map (function (x, i) { return i; }); ind.forEach (function (i) { sor.push ([i]); volt[i] = 1; });
  while (sor.length && ++db < 30000) { var h = sor.shift (), t = h.reduce (function (s, i) { return s + l[i].ter; }, 0); if (Math.abs (t - cel) < 0.008 * cel) jo.push (h); if (h.length > 9) continue; h.forEach (function (i) { sz[i].forEach (function (k) { if (h.indexOf (k) >= 0 || t + l[k].ter > cel * 1.008) return; var u = h.concat ([k]).sort (function (a, b) { return a - b; }), n = u.join (','); if (volt[n]) return; volt[n] = 1; sor.push (u); }); }); }
  var legj = null; jo.slice (0, 60).forEach (function (h) { var q = h.map (function (i) { return l[i]; }), u = GdEgyesit (q); if (!u || u.kulon) return; var e = GdIlleszt (u.p, mt).elt; if (e < 1 && (!legj || e < legj.elt)) legj = { l: q, elt: e }; }); return legj;
}
// Ha még nincs kiválasztva: az adatlap helyrajzi számai, végül a modell telkével egyező méretű telek vagy telkek
function GdKeres () {
  var l = GdTelkek (), h = GdHrszLista (A ('hrsz')), t = h.map (function (x) { return l.filter (function (y) { return GdHrszTiszta (y.hrsz) === x; })[0]; }).filter (Boolean), mt = GdModellTelek (); if (!t.length) { var sz = {}; GdElemek ().forEach (function (e) { var m = e.t === 's' && /(\d{1,6}(?:\/\d{1,5})?)\.?\s*hrsz/i.exec (e.s); if (m) sz[m[1]] = 1; }); var ks = Object.keys (sz); if (ks.length === 1) t = l.filter (function (y) { return GdHrszTiszta (y.hrsz) === ks[0]; }).slice (0, 1); } if (!mt) return t; var c = SokTer (mt), o = t.length ? GdEgyesit (t) : null; if (o && Math.abs (o.ter - c) < 0.01 * c) return t;
  var j = l.filter (function (x) { return Math.abs (x.ter - c) < 0.01 * c && GdIlleszt (x.p, mt).elt < 0.5; }); if (j.length === 1) return j; var q = GdOsszevon (mt, t[0]) || (t.length ? GdOsszevon (mt, null) : null); return q ? q.l : t;
}
function GdTelek () { return GdPontok ().length ? GdEgyesit (GdSajat ()) : null; }
function GdModellTelek () { if (!terepAdat) return null; AvAlap (); return terepAdat.av.mtelek || null; }
function GdKijelol (l) { var st = Gd (); st.mag = l.length ? l[0].m : null; st.tobb = l.slice (1).map (function (x) { return x.m; }); if (!st.mag) delete st.mag; if (!st.tobb.length) delete st.tobb; delete st.kereso; st.oldal = null; }
function GdValaszt (p) {
  var t = GdTelkek ().filter (function (x) { return BelulVan (p, x.p); })[0], st = Gd (), l = GdSajat (); if (!t) return false;
  if (st.egyesit && l.length) { var i = l.indexOf (t); if (i >= 0) { if (l.length > 1) l.splice (i, 1); } else l.push (t); } else l = [t]; GdKijelol (l); st.jova = false; delete st.auto; GdFriss (true); return true;
}

// --- Illesztés: modell = R(−fi) · (EOV − E) + M -------------------------------------------------------------------------------
function GdBe (p) { var t = Gd ().tr, c = Math.cos (t.fi), s = Math.sin (t.fi), x = p[0] - t.E[0], y = p[1] - t.E[1]; return [t.M[0] + x * c + y * s, t.M[1] - x * s + y * c]; }
// Más nézetben (pl. észak fent) rajzol: a fn idejére a tr illesztés él; a modellhez tartozó számítások előtte lefutnak
function GdNezet (tr, fn) { var st = Gd (), regi = st.tr, volt = gdAll.valos; if (terepAdat) AvAlap (); gdAll.valos = volt || { tr: regi }; st.tr = tr || null; try { return fn (); } finally { st.tr = regi; gdAll.valos = volt; } }
function GdKiT (t, p) { var c = Math.cos (t.fi), s = Math.sin (t.fi), x = p[0] - t.M[0], y = p[1] - t.M[1]; return [t.E[0] + x * c - y * s, t.E[1] + x * s + y * c]; }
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
function GdFriss (tart) { // tart: a térkép nézete marad (több földrészlet kijelölése közben)
  if (!tart) gdAll.nezet = null;
  TtFriss (); ehAll.kep = {};
  var st = Gd (), mt = GdModellTelek (); if (!GdPontok ().length || st.auto && !st.jova && mt && !(gdAll.ill && gdAll.ill.elt < 0.5)) { var tl = GdKeres (); if (tl.length) { GdKijelol (tl); st.auto = 1; if (tl.length > 1) st.egyesit = 1; } }
  var t = GdTelek (), own = GdSajat (); gdAll.ill = null; gdAll.kep = null; if (!t) { st.telek = null; return; }
  st.telek = AvSorrend (AvTisztit (t.p), 0); st.ter = t.ter; st.utcai = EhElek (st.telek).filter (function (x) { return x.ut; }).map (function (x) { return [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2]; }); st.hrsz = t.hrsz || (st.kereso ? st.kereso.telek.hrsz : ''); st.db = t.db || 1; st.kulon = t.kulon ? 1 : 0;
  // szomszédok: amelyik teleknek van közös, legalább 0,5 m-es határa vagy sarka a telekkel
  st.szomszed = GdTelkek ().filter (function (x) { return own.indexOf (x) < 0 && x.ter > 5 && x.tb[0] < t.tb[2] + 0.1 && x.tb[2] > t.tb[0] - 0.1 && x.tb[1] < t.tb[3] + 0.1 && x.tb[3] > t.tb[1] - 0.1 && x.p.some (function (p) { return t.p.some (function (q, i) { return SzakaszTav (p, q, t.p[(i + 1) % t.p.length]) < 0.05; }); }); }).map (function (x) { return x.hrsz; }).filter (function (x, i, l) { return x && l.indexOf (x) === i; });
  var il = mt ? GdIlleszt (st.telek, mt) : null; gdAll.ill = il; if (st.jova && st.tr) return; var mod = st.mod || (il && il.elt < 0.5 ? 'modell' : 'uj');
  if (mod === 'modell' && il && isFinite (il.elt)) { st.tr = { fi: Math.atan2 (Math.sin (il.fi), Math.cos (il.fi)), E: il.E, M: il.M, elt: il.elt, mod: 'modell' }; return; }
  // új terv: a választott (alapból a leghosszabb) telekoldal vízszintes vagy függőleges, amelyik közelebb van; a telek befoglalójának bal alsó sarka az origó
  var n = st.telek.length, o = st.oldal, h = 0; if (o == null || !st.telek[o]) st.telek.forEach (function (p, i) { var d = Tav (p, st.telek[(i + 1) % n]); if (d > h) { h = d; o = i; } });
  var a = st.telek[o], b = st.telek[(o + 1) % n], fi = Math.atan2 (b[1] - a[1], b[0] - a[0]), ne = Math.PI / 2; fi -= Math.round (fi / ne) * ne; fi += (st.negyed || 0) * ne;
  st.tr = { fi: fi, E: a.slice (0, 2), M: [0, 0], mod: 'uj', oldal: o }; var bx = Doboz (st.telek.map (GdBe), 0), ker = [Math.round (-bx[0] * 1000) / 1000, Math.round (-bx[1] * 1000) / 1000]; st.tr.M = ker;
  if (isFinite (Szam (st.ax)) && isFinite (Szam (st.ay))) st.tr.M = [ker[0] + Szam (st.ax), ker[1] + Szam (st.ay)];
}
// A ház közepe a modellben, ha van; a legalsó szint födémeiből vagy zónáiból
function GdHaz () { if (!terepAdat) return null; var a = AvAlap (), l = a.alap.length ? a.alap : terepAdat.zonak.filter (function (z) { return z.p && z.p.length > 2; }); return l.length ? Kozep ([].concat.apply ([], l.map (function (s) { return s.p; }))) : null; }
// A geodézia szerinti telek nem a ház alatt van: { tav, jav: a modell telkére illeszthető }
function GdEltolt () {
  var st = (doc || {}).geod, h; if (!st || !st.telek || !st.tr || !terepAdat) return null; h = GdHaz (); if (!h) return null; var T = st.telek.map (GdBe); if (BelulVan (h, T)) return null;
  var mt = GdModellTelek (), il = mt ? GdIlleszt (st.telek, mt) : null; return { tav: KmHatTav (h, T), il: il, jav: !!(il && il.elt < 0.5) };
}
function GdEltoltSzerk () { // figyelmeztetés minden automatikus tervnél
  if (!GdJo ()) return ''; var e = GdEltolt (); if (!e) return ''; return '<div class="uzi figy"><b>A telek nem a ház alatt van, hanem ' + F (e.tav, 0) + ' m-re tőle.</b> ' + (e.jav ? 'A modell telekhatárára pontosan ráilleszthető, a legnagyobb eltérés ' + F (e.il.elt * 100, 0) + ' cm. ' : 'Amíg ez nincs rendben, a telekkel számoló rajzok nem készülnek el. ') + (e.jav ? '<button class="fo" data-m="gdjavit">Telek a ház alá</button>' : '<button data-m="gdnyit">Illesztés beállítása</button>') + '</div>';
}
// A modell koordinátáin tárolt kézi helyek az új illesztéssel nem érvényesek
function GdHelyTorol () { var a = doc.auto || {}; if (a.ephely) { a.ephely.jova = false; delete a.ephely.P; } if (a.kozmuv) { a.kozmuv.jova = false; Object.keys (a.kozmuv.cs || {}).forEach (function (k) { delete a.kozmuv.cs[k].p; }); } }
function GdJavit () { var st = Gd (); GdJova (false); st.mod = 'modell'; GdFriss (); if (!st.tr || st.tr.mod !== 'modell') { Allapot ('A telek nem illeszthető a modellre.', true); SzerkRajz (); return; } GdHelyTorol (); GdJova (true); TtFriss (); gdAll.jo = 'A telek a ház alá került.' + (Object.keys (st.epul || {}).length ? ' Ha a környező épületek tömegei már a modellben vannak, a „3D tömegek a modellbe” gomb ezeket is a helyükre teszi.' : ''); SzerkRajz (); }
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

// --- Bemért magasságok ------------------------------------------------------------------------------------------------------------
function GdMagSz (s) { var m = /^\s*(\d{2,4}[.,]\d{1,3})\s*m?\s*$/.exec (s), v = m ? parseFloat (m[1].replace (',', '.')) : NaN; return v > 60 && v < 1100 ? v : NaN; }
// Terepi pontok mBf-ben; a tetőn, tárgyon mért pont nem az. Ha a pontnak nincs magassága, a melléírt szám
function GdMagpont () {
  if (gdAll.mag && gdAll.mag.n === GdElemek ().length) return gdAll.mag.l; var l = [], racs = {}; function Be (x, y, z) { var k = Math.round (x * 10) + '|' + Math.round (y * 10); if (racs[k]) return; racs[k] = 1; l.push ([x, y, z]); }
  GdElemek ().forEach (function (e) { if (e.t === 'p' && e.z > 60 && !e.xd) { var a = Object.keys (e.at || {}).map (function (k) { return e.at[k]; }).join (' ').toLowerCase (); if (!/eresz|gerinc|attika|kémény|p[áa]rk[áa]ny|(^|[^ű] )tető/.test (a)) Be (e.x, e.y, e.z); } });
  if (l.length < 5) GdElemek ().forEach (function (e) { if (e.t === 's' && !e.ny && GdTipp (e.lay, e.tip) === 'terep') { var z = GdMagSz (e.s); if (isFinite (z)) Be (e.x, e.y, z); } }); if (l.length < 5) GdElemek ().forEach (function (e) { if (e.t === 'v' && GdTipp (e.lay, e.tip) === 'terep') e.p.forEach (function (p) { if (p[2] > 60) Be (p[0], p[1], p[2]); }); }); gdAll.mag = { n: GdElemek ().length, l: l }; return l;
}
// Tetőn mért pontok: { x, y, z, f: 'eresz' | 'gerinc' }
function GdTetopont () {
  var l = []; function Be (p, z, f) { if (!l.some (function (q) { return Tav ([q.x, q.y], p) < 0.05; })) l.push ({ x: p[0], y: p[1], z: z, f: f }); } function Faj (s) { return /eresz|p[áa]rk[áa]ny|attika/i.test (s) ? 'eresz' : /gerinc|tetőp|teteje/i.test (s) ? 'gerinc' : ''; }
  GdElemek ().forEach (function (e) { if (e.t !== 's') return; var m = /(\d{2,4}[.,]\d{1,3})\s*m?\s*$/.exec (e.s), f = m && Faj (e.s); if (f) Be (e.ny || [e.x, e.y], parseFloat (m[1].replace (',', '.')), f); }); GdElemek ().forEach (function (e) { if (e.t !== 'p' || !(e.z > 60) || !e.at) return; var f = ''; Object.keys (e.at).forEach (function (k) { var v = e.at[k].trim (); f = f || Faj (v) || (/^tető$/i.test (v) ? 'gerinc' : ''); }); if (f) Be ([e.x, e.y], e.z, f); }); return l;
}
// A modell meglévő terepe a bemért pontokhoz képest: { n, atl, max, p } vagy null
function GdTerepElt () {
  var st = Gd (), b = AvBalti (); if (!terepAdat || !st.tr || !isFinite (b) || !(terepAdat.terepmind || []).length) return null; var t = TrSzamol (), n = 0, s = 0, mx = 0, hol = null, nul = TrNulla () || 0; if (!t || t.baj) return null; GdMagpont ().forEach (function (q) { var p = GdBe (q); if (st.telek && !BelulVan (q, st.telek)) return; var o = t.pont (p[0], p[1]); if (!o || o.e == null) return; var d = b + o.e - nul - q[2]; n++; s += Math.abs (d); if (Math.abs (d) > Math.abs (mx)) { mx = d; hol = q; } }); return n > 4 ? { n: n, atl: s / n, max: mx, p: hol } : null;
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
function GdKozmuSzin (lay, alap) { var k = GdSzak (lay); return k >= 0 ? GD_KOZMU[k][1] : alap; }
// A beolvasott elemek a b kivágatban, szerepük szerinti színnel; szur (elem, szerep): melyik kell
// kiz: ezeken az alakzatokon belül a meglévő terep, burkolat és egyéb vonal nem látszik
function GdElemRajz (r, b, kepre, szur, kiz) {
  var st = Gd (), mm = r.mm, T = st.tr ? GdBe : function (p) { return [p[0], p[1]]; };
  function Vag (p, q) { var t0 = 0, t1 = 1, dx = q[0] - p[0], dy = q[1] - p[1], jo = [[-dx, p[0] - b[0]], [dx, b[2] - p[0]], [-dy, p[1] - b[1]], [dy, b[3] - p[1]]].every (function (k) { if (Math.abs (k[0]) < 1e-12) return k[1] >= 0; var t = k[1] / k[0]; if (k[0] < 0) t0 = Math.max (t0, t); else t1 = Math.min (t1, t); return t0 <= t1; }); return jo ? [t0, t1, [p[0] + dx * t0, p[1] + dy * t0], [p[0] + dx * t1, p[1] + dy * t1]] : null; }
  function Huz (p, n, s, vo) { var l = null; for (var i = 0; i < n - 1; i++) { var v = Vag (p[i], p[i + 1]); if (!v) { if (l) { r.Vo (l, GD_MM[s], vo); l = null; } continue; } if (!l || v[0] > 0) { if (l) r.Vo (l, GD_MM[s], vo); l = [v[2]]; } l.push (v[3]); if (v[1] < 1) { r.Vo (l, GD_MM[s], vo); l = null; } } if (l) r.Vo (l, GD_MM[s], vo); }
  function Kivul (p) { var o = []; p.slice (1).forEach (function (q, i) { var a = p[i], h = Tav (a, q), t = []; if (h < 1e-9) return; kiz.forEach (function (k) { TkSzakBenn (a, q, k).forEach (function (s) { t.push ([Tav (a, s[0]) / h, Tav (a, s[1]) / h]); }); }); t.sort (function (x, y) { return x[0] - y[0]; }); var u = 0; t.concat ([[1, 1]]).forEach (function (v) { if (v[0] > u + 1e-6) { var A1 = [a[0] + (q[0] - a[0]) * u, a[1] + (q[1] - a[1]) * u], B1 = [a[0] + (q[0] - a[0]) * v[0], a[1] + (q[1] - a[1]) * v[0]], g = o[o.length - 1]; if (g && Tav (g[g.length - 1], A1) < 1e-6) g.push (B1); else o.push ([A1, B1]); } u = Math.max (u, v[1]); }); }); return o; }
  var magf = []; // a sűrű magassági feliratokból annyi, amennyi elfér
  GdElemek ().forEach (function (e) {
    var s = GdSzer (e); if (s === 'ki' || !kepre && e.hatch && s === 'kozmu' || e.t === 'p' && !e.blk && !(Math.abs (e.z) > 1) || szur && !szur (e, s)) return; var sz = s === 'kozmu' ? GdKozmuSzin (e.lay, GD_SZIN.kozmu) : GD_SZIN[s];
    if (e.t === 'v') { var vo = { sz: sz, szagg: e.hatch && s === 'kozmu' ? 1 : 0 }, p = e.p.map (T), n = p.length, l = null; if (e.zart) p.push (p[0]), n++; if (kiz && kiz.length && /^(terep|ut|egyeb|fa)$/.test (s)) { var eb = Doboz (p, 0); if (eb[0] < b[2] && eb[2] > b[0] && eb[1] < b[3] && eb[3] > b[1]) { Kivul (p).forEach (function (g) { Huz (g, g.length, s, vo); }); return; } } Huz (p, n, s, vo); }
    else { var q = T ([e.x, e.y]); if (q[0] < b[0] || q[0] > b[2] || q[1] < b[1] || q[1] > b[3]) return; if (e.t === 'p') { if (!e.blk) { var d = 0.5 * mm; r.Vo ([[q[0] - d, q[1]], [q[0] + d, q[1]]], 0.1, { sz: sz }); r.Vo ([[q[0], q[1] - d], [q[0], q[1] + d]], 0.1, { sz: sz }); } } else { var f = (e.r - (st.tr ? st.tr.fi : 0)), szo = e.s; if (s === 'terep' && !kepre) { var mg = GdMagSz (szo); if (isFinite (mg)) { if (magf.some (function (w) { return Math.abs (w[0] - q[0]) < 11 * mm && Math.abs (w[1] - q[1]) < 4 * mm; })) return; magf.push (q); szo = F (mg); } } f = f * 180 / Math.PI; f = ((f + 180) % 360 + 360) % 360 - 180; r.Sz (q[0] - Math.sin (f * Math.PI / 180) * e.m / 2, q[1] + Math.cos (f * Math.PI / 180) * e.m / 2, szo, Math.max (kepre ? 0.1 : 1, Math.min (kepre ? 4 : 3, e.m / mm)), { sz: sz, h: e.ig || 'b', r: Math.round (f * 100) / 100 }); } }
  });
}
// hazak: a Környező épületek térképéhez; minden épület beleférjen, a közmű és a terepvonal ne takarjon
function GdRajz (lep, kepre, hazak, keret) {
  var st = Gd (), r = AvTabla (lep), mm = r.mm, korny = st.korny == null ? 50 : Number (st.korny), T = st.tr ? GdBe : function (p) { return [p[0], p[1]]; }, tl = st.telek ? st.telek.map (T) : null, el = GdElemek (), b;
  if (tl) b = Doboz (tl, korny); else { var mp = GdMagpont ().length > 20 ? GdMagpont ().map (T) : []; if (mp.length) { mp.sort (function (u, v) { return u[0] - v[0]; }); var q0 = Doboz (mp, 25); mp = [[q0[0], q0[1]], [q0[2], q0[3]]]; } else el.forEach (function (e) { if (GdSzer (e) !== 'ki') (e.t === 'v' ? e.p : [[e.x, e.y]]).forEach (function (p) { mp.push (p); }); }); b = [Infinity, Infinity, -Infinity, -Infinity]; mp.forEach (function (p) { b = [Math.min (b[0], p[0]), Math.min (b[1], p[1]), Math.max (b[2], p[0]), Math.max (b[3], p[1])]; }); b = [b[0] - 5, b[1] - 5, b[2] + 5, b[3] + 5]; if (!isFinite (b[0])) b = [0, 0, 10, 10]; }
  if (hazak) hazak.forEach (function (x) { var q = Doboz (x.p.map (T), 6); b = [Math.min (b[0], q[0]), Math.min (b[1], q[1]), Math.max (b[2], q[2]), Math.max (b[3], q[3])]; });
  if (keret) b = keret;
  if (kepre) { GdTelkek ().forEach (function (t) { var g = t.p.map (T), tb = Doboz (g, 0); if (tb[0] > b[2] || tb[2] < b[0] || tb[1] > b[3] || tb[3] < b[1]) return; var gv = TkVagPoli (g, b); if (gv.length > 2) r.Folt ([gv], t.ut || t.hrsz && t.hrsz[0] === '(' ? [238, 238, 238] : [250, 248, 240]); }); if (tl) r.Folt ([tl], [205, 226, 200]); }
  GdElemRajz (r, b, kepre, hazak ? function (e, s) { return s === 'telek' || s === 'epulet' || s === 'ut' && e.t === 'v'; } : null);
  TtRajz (r, b, kepre); var vtr = gdAll.valos ? gdAll.valos.tr : st.tr; if (kepre && terepAdat && vtr) AvAlap ().alap.forEach (function (s) { r.Zart (gdAll.valos ? s.p.map (function (p) { return T (GdKiT (vtr, p)); }) : s.p, 0.35, { szagg: 1, sz: [20, 80, 170] }); }); // a tervezett ház: látszik, hogy jó helyen van-e
  if (tl) { r.Zart (tl, 0.5); if (kepre) { tl.forEach (function (p, i) { r.Kor (p, 0.5, 0.18, { tele: 1 }); r.Cimke (p, 'T' + (i + 1), 2.4, AvIranyKi (tl, i), { f: 1 }); }); } }
  AvEszak (r, b[2] - 12 * mm, b[3] - 12 * mm, Math.PI / 2 - (st.tr && tl ? st.tr.fi : 0));
  r.Resz (b); r.b = b; return r;
}
function GdKep () {
  if (gdAll.kep) return gdAll.kep; var st = Gd (), r, nz = st.egyesit && !st.jova && st.telek ? gdAll.nezet : null, ntr = nz ? nz.tr : st.tr; r = nz ? GdNezet (nz.tr, function () { return GdRajz (500, true, null, nz.b); }) : GdRajz (500, true);
  if (st.egyesit && !st.jova && st.telek && !nz) gdAll.nezet = { tr: st.tr ? JSON.parse (JSON.stringify (st.tr)) : null, b: r.b }; var x = r.reszek[0], W = x.x1 - x.x0, m = Math.min (40, 2200 / Math.max (W, x.y1 - x.y0)), mm = W / 330; // a feliratok a képernyőn legyenek olvashatók
  var c = TrKirajzol (x, m, mm); return gdAll.kep = { src: c.toDataURL ('image/png'), b: r.b, tr: ntr ? JSON.parse (JSON.stringify (ntr)) : null };
}
function GdArany (b) { return 'aspect-ratio:' + (b[2] - b[0]).toFixed (2) + '/' + (b[3] - b[1]).toFixed (2) + ';'; }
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
  KmKesz ().forEach (function (o) { var v = o.v, g = KmAlak (o, a.telek), n = 'PHN_KOZMU_' + { szenny: 'SZENNYVIZ', csap: 'CSAPADEK', viz: 'VIZ', gaz: 'GAZ', villany: 'VILLANY', hir: 'HIRKOZLES', tavho: 'TAVHO' }[o.c.k]; ki.push ({ lay: n, szin: [34, 34, 5, 2, 1, 3, 200][KM_CS.indexOf (o.c)], gy: [g], v: [v.ut, v.ki].filter (function (x) { return x.length > 1; }), pt: [{ p: v.M, s: o.c.jel }] }); });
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
  return GdPontok ().reduce (function (p, m) { return p.then (function (o) { return Kerdez ({ type: 'Point', coordinates: K (m) }).then (function (l) { if (!l.length) throw new Error ('A kereső nem talált telket ezen a ponton.'); return Szunet ().then (function () { return o.concat ([l[0]]); }); }); }); }, Promise.resolve ([])).then (function (l) { return Kornyek ().then (function (k) { var sj = l.map (function (x) { return x.hrsz; }), fo = JSON.parse (JSON.stringify (l[0])); fo.hrsz = GdHrszSor (l); st.kereso = { hiany: hiba > 0, telek: fo, szomszed: k.map (function (x) { return x.hrsz; }).filter (function (h, i, m) { return sj.indexOf (h) < 0 && m.indexOf (h) === i; }) }; if (!st.hrsz) st.hrsz = fo.hrsz; Valtozas (true); }); });
}

// --- Nézet --------------------------------------------------------------------------------------------------------------------------
function GdSzerk () {
  var st = Gd (), h = '<div class="lapfej">' + Fejlec ('Geodézia', 'A földmérő DXF-je EOV-ban, elforgatva a terv rendszerébe. A fájl nem kerül az Archicadbe, fólia nem keletkezik. 281/2024. (IX. 30.) 1. melléklet 3.2.1., 3.4.1.') + '</div>', van = GdElemek ().length > 0;
  if (gdAll.fut) return h + '<p>A fájl olvasása…</p>'; if (gdAll.jo) h += '<div class="uzi">' + Esc (gdAll.jo) + '</div>'; if (gdAll.uzenet) h += '<div class="uzi figy">' + Esc (gdAll.uzenet) + '</div>';
  h += '<div class="gsor"><button class="' + (st.fajlok.length ? '' : 'fo') + '" data-m="gdbe" data-s="geod">Geodézia, DXF vagy DWG…</button><button data-m="gdbe" data-s="kozmu" title="Az e-közmű tervezéstámogatásából letöltött DXF">E-közmű, DXF…</button>' + (st.fajlok.length ? '<button data-m="gdujra">Fájlok újraolvasása</button>' : '') + '</div>';
  if (st.fajlok.length) h += '<table class="t">' + st.fajlok.map (function (f, i) { var a = gdAll.adat[f.ut], ki = a ? Object.keys (a.kimaradt).map (function (k) { return k + ': ' + a.kimaradt[k]; }).join (', ') : ''; return '<tr><td title="' + Esc (f.ut) + '">' + Esc (f.nev) + ' <span class="halv">' + (f.tip === 'kozmu' ? 'e-közmű' : 'geodézia') + '</span></td><td class="j">' + (a ? a.el.length + ' elem' + (ki ? ' <span class="halv">kimaradt ' + Esc (ki) + '</span>' : '') : '<span class="halv">nincs beolvasva</span>') + '</td><td class="j"><button data-m="gdle" data-i="' + i + '">Eltávolítás</button></td></tr>'; }).join ('') + '</table>';
  else return h + '<p class="halv">Kérj a földmérőtől DXF-et vagy DWG-t EOV-ban, a telekhatárral, a szomszéd telkekkel és a helyrajzi számokkal. Az e-közmű állomány ugyanígy, DXF-ben tölthető le a tervezéstámogatásból.</p>';
  if (!van) return h;
  var t = GdTelek (), l = GdTelkek (), tr = st.tr;
  h += '<h2>1. Telek</h2>' + (l.length ? '' : '<div class="uzi figy">A telekhatár fólián nincs zárt telek. Állítsd be lent, melyik fólia a telekhatár.</div>') + (t ? '<p><b>' + (st.hrsz ? 'hrsz. ' + Esc (st.hrsz) : 'Helyrajzi szám nincs a rajzon') + '</b>, ' + F (st.ter) + ' m²' + (st.db > 1 ? ', ' + st.db + ' földrészlet együtt' : '') + ((st.szomszed || []).length ? '. Szomszédok: ' + Esc (st.szomszed.join (', ')) : '') + '</p>' : l.length ? '<p>Kattints a telekre a térképen.</p>' : '');
  if (t) {
    if (st.kulon) h += '<div class="uzi figy">A kijelölt földrészletek nem érnek össze.</div>'; var ah = GdHrszLista (A ('hrsz')).sort ().join (), sh = GdHrszLista (st.hrsz).sort ().join (); if (ah && sh && sh !== ah) h += '<div class="uzi figy">Az Adatlapon ' + Esc (A ('hrsz')) + ' a helyrajzi szám, a kijelölt telek ' + Esc (st.hrsz) + '.</div>';
    if (st.kereso) { var kh = GdHrszTiszta (st.kereso.telek.hrsz), egy = st.hrsz && GdHrszTiszta (st.hrsz) === kh; h += '<div class="uzi' + (st.hrsz && !egy ? ' figy' : '') + '">Lechner kereső: ' + Esc (st.kereso.telek.telepules + ', ' + String (st.kereso.telek.fekves).toLowerCase () + ', hrsz. ' + st.kereso.telek.hrsz) + (st.hrsz ? egy ? ', egyezik a rajzzal.' : ', a rajzon ' + Esc (st.hrsz) + ' áll!' : '') + (st.kereso.szomszed.length ? ' Szomszédok: ' + Esc (st.kereso.szomszed.join (', ')) : '') + (st.kereso.hiany ? ' A szomszédok listája hiányos, mert a kereső nem minden oldalra válaszolt.' : '') + '</div>'; }
    h += '<div class="gsor"><button data-m="gdhrsz" title="A Lechner nyilvános helyrajziszám-keresője, a telek EOV-koordinátájával">Helyrajzi szám ellenőrzése</button><button data-m="gdgoogle" data-s="map">Google Térkép</button><button data-m="gdgoogle" data-s="pano">Utcakép</button></div>';
  }
  h += '<div class="gsor"><label>Környezet a telek körül <input data-gd="korny" value="' + (st.korny == null ? 50 : st.korny) + '" style="width:50px"> m</label><label title="Telekegyesítéshez: a kattintás hozzáadja vagy elveszi a földrészletet"><input type="checkbox" data-gd="egyesit"' + (st.egyesit ? ' checked' : '') + '> Több földrészlet együtt</label><span class="halv">' + (st.egyesit ? 'A kattintás hozzáad vagy elvesz.' : 'Másik telekhez kattints rá a térképen.') + (st.egyesit && !st.jova && gdAll.nezet ? ' A nézet közben nem mozdul. </span><button data-m="gdnezet">Nézet igazítása a telekhez</button><span class="halv">' : '') + (terepAdat ? ' Kék szaggatott: a tervezett ház.' : '') + '</span></div><img id="gdTerkep" alt="Geodéziai alaptérkép" style="' + (GdKep (), GdArany (gdAll.kep.b)) + 'width:100%;border:1px solid var(--vonal);cursor:pointer" src="' + GdKep ().src + '">';
  if (t && tr) {
    var mt = GdModellTelek (), il = gdAll.ill; h += '<h2>2. Illesztés a tervhez</h2>' + (trAll.fut ? '<div class="uzi">A modell olvasása: <span id="trHalad">' + Esc (trAll.halad) + '</span>. Utána derül ki, hol áll a ház.</div>' : '') + GdEltoltSzerk (); var hol = GdEltolt (), var2 = trAll.fut || !terepAdat && !trAll.uzenet;
    if (st.jova) h += '<div class="uzi">Jóváhagyva. A telekhatár, az EOV és az északi irány a többi automatikus tervben innen jön.</div>';
    h += '<div class="gsor"><span>Hova kerüljön</span><span class="vag">' + [['modell', 'A modell telkére'], ['uj', 'Origóhoz vagy megadott pontra']].map (function (x) { return '<button data-m="gdmod" data-s="' + x[0] + '" class="' + (tr.mod === x[0] ? 'akt' : '') + '"' + (st.jova || x[0] === 'modell' && !mt ? ' disabled' : '') + '>' + x[1] + '</button>'; }).join ('') + '</span>' + (mt ? '' : '<span class="halv">' + (terepAdat ? 'A modellben nincs telekhatár.' : 'A modell nincs beolvasva.') + '</span>') + (terepAdat ? '' : '<button data-m="gdmodell">Modell beolvasása</button>') + '</div>';
    if (tr.mod === 'uj') h += '<div class="gsor"><label>Vízszintes vagy függőleges legyen <select data-gd="oldal" style="width:auto"' + (st.jova ? ' disabled' : '') + '>' + st.telek.map (function (p, i) { var q = st.telek[(i + 1) % st.telek.length]; return '<option value="' + i + '"' + (i === tr.oldal ? ' selected' : '') + '>T' + (i + 1) + '–T' + ((i + 1) % st.telek.length + 1) + ', ' + F (Tav (p, q)) + ' m</option>'; }).join ('') + '</select></label><button data-m="gdfordit"' + (st.jova ? ' disabled' : '') + '>Forgatás 90°-kal</button><label>A bal alsó sarok a modellben x <input data-gd="ax" value="' + Esc (st.ax || '') + '" placeholder="0,00" style="width:70px"' + (st.jova ? ' disabled' : '') + '></label><label>y <input data-gd="ay" value="' + Esc (st.ay || '') + '" placeholder="0,00" style="width:70px"' + (st.jova ? ' disabled' : '') + '></label></div>';
    h += '<table class="t"><tr><td>Elforgatás az EOV-hoz képest</td><td class="j">' + F (tr.fi * 180 / Math.PI, 4) + '°</td></tr>' + (function () { var o = GdKi ([0, 0]); return '<tr><td>A modell origója EOV-ban</td><td class="j">Y ' + F (o[0], 3) + ' &nbsp; X ' + F (o[1], 3) + '</td></tr>'; }) () + (tr.mod === 'modell' ? '<tr><td>Legnagyobb eltérés a modell telekhatárától</td><td class="j">' + F (tr.elt * 100, 1) + ' cm</td></tr>' : '<tr><td>A telek befoglalójának bal alsó sarka</td><td class="j">' + (function () { var bx = Doboz (st.telek.map (GdBe), 0); return F (bx[0]) + ' ; ' + F (bx[1]); }) () + '</td></tr>') + '</table>';
    if (tr.mod === 'modell' && tr.elt > 0.05) h += '<div class="uzi figy">A modell telekhatára nem pontosan egyezik a geodéziával. Jóváhagyás után a geodéziai határ számít.</div>'; if (tr.mod === 'uj' && il && il.elt >= 0.5 && isFinite (il.elt)) h += '<div class="uzi figy">A modellben más alakú telekhatár van (' + F (il.elt) + ' m eltérés).</div>';
    var te = tr.mod === 'modell' ? GdTerepElt () : null; if (te) h += '<div class="uzi' + (te.atl > 0.15 || Math.abs (te.max) > 0.5 ? ' figy' : '') + '">A modell meglévő terepe ' + te.n + ' bemért pontnál átlagosan ' + F (te.atl * 100, 0) + ' cm-re van a felméréstől, a legnagyobb eltérés ' + (te.max > 0 ? '+' : '−') + F (Math.abs (te.max) * 100, 0) + ' cm (EOV ' + F (te.p[0], 1) + ' ; ' + F (te.p[1], 1) + ').</div>';
    h += '<div class="gsor">' + (st.jova ? '<button data-m="gdjova" data-s="">Jóváhagyás visszavonása</button>' : '<button class="fo" data-m="gdjova" data-s="1"' + (hol || var2 ? ' disabled' : '') + '>Telek és illesztés jóváhagyása</button>' + (hol ? '<span class="valassz">A házad ' + F (hol.tav, 0) + ' m-re van ettől a helytől. ' + (hol.jav ? 'Válaszd a „Modell telkére” helyet.' : mt ? 'A modell telkének alakja eltér ettől: jelölj ki másik telket, vagy add meg a bal alsó sarok helyét.' : 'A modellben nem találok telekhatárt: válaszd ki lent a fóliáját, vagy add meg a bal alsó sarok helyét.') + '</span>' : '')) + '</div>';
    h += '<h2>3. Rajz és visszaírás</h2><div class="gsor"><label>Méretarány <select data-gd="lep" style="width:auto">' + [200, 250, 500, 1000].map (function (x) { return '<option' + (x === (Number (st.lep) || 500) ? ' selected' : '') + ' value="' + x + '">1:' + x + '</option>'; }).join ('') + '</select></label><button data-m="gdrajz" title="Külön, zárolt munkalapra, a terv koordinátáin">' + (st.lap ? 'Munkalap frissítése' : 'Munkalap az Archicadbe') + '</button><button data-m="gdexport" title="Az eredeti elemek a beolvasott koordinátán, a terv körvonalai visszaforgatva">Helyszínrajz EOV-ban, DXF…</button></div>' + (terepAdat ? '' : '<p class="halv">A DXF-be a terv is bekerül, ha előbb beolvasod a modellt.</p>');
  }
  var f = {}; GdElemek ().forEach (function (e) { var x = f[e.lay] = f[e.lay] || { n: 0, s: '', r: GdSzer (e), k: e.ki }; x.n++; if (!x.s && e.t === 's') x.s = e.s; });
  h += '<h2>Fóliák</h2>'; if (terepAdat) h += AvFoliaSzerk ();
  var gk = Object.keys (f), gm = gk.filter (function (k) { return f[k].r === 'ki'; }).length; h += Nyilo ('gdfol', 'A geodézia fóliái', gk.length + ' fólia' + (gm ? ', ebből ' + gm + ' nem számít' : ''), '<table class="t"><tr><th>Fólia a fájlban</th><th class="j">Elem</th><th>Szerep</th></tr>' + Object.keys (f).sort ().map (function (k) { return '<tr><td title="' + Esc (k) + '">' + Esc (GdFolNev (k)) + (f[k].k ? ' <span class="halv">kikapcsolt</span>' : '') + (f[k].s ? ' <span class="halv">„' + Esc (f[k].s.substr (0, 30)) + '”</span>' : '') + '</td><td class="j">' + f[k].n + '</td><td><select data-gd="szerep" data-k="' + Esc (k) + '" style="width:auto">' + GD_SZEREP.map (function (s) { return '<option value="' + s[0] + '"' + (f[k].r === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join ('') + '</select></td></tr>'; }).join ('') + '</table>', !l.length);
  return h;
}
function GdBeir (e) {
  var st = Gd (), k = e.dataset.gd, v = e.value.trim (); if (k === 'egyesit') { st.egyesit = e.checked ? 1 : 0; if (!st.egyesit && st.tobb && !st.jova) GdKijelol (GdSajat ().slice (0, 1)); } else if (k === 'szerep') { st.szerep[e.dataset.k] = v; gdAll.lapok = null; } else if (k === 'korny') { var n = Szam (v); st.korny = isFinite (n) ? Math.max (0, Math.min (1000, n)) : 50; } else if (k === 'oldal') st.oldal = Number (v); else st[k] = v; if (/^(ax|ay)$/.test (k) && !st.mod) st.mod = 'uj';
  GdFriss (); Valtozas (true);
}
function GdHivas (szov, fn) { gdAll.uzenet = gdAll.jo = ''; Allapot (szov); return Szunet ().then (fn).then (function () { Allapot (gdAll.jo || ''); }).catch (function (e) { gdAll.uzenet = e.message; Allapot (e.message, true); SzerkRajz (); }); }
function GdModellBe () { gdAll.jo = ''; return TrIndit ().then (function () { if (terepAdat) GdFriss (); else gdAll.uzenet = trAll.uzenet; if (akt === 'geod' || akt === 'kornyezo') SzerkRajz (); }); }
// A modell magától beolvasódik, ha a geodézia már megvan: nélküle nem derül ki, hova kerüljön a telek
function GdModellKell () { if (!terepAdat && !trAll.fut && !trAll.uzenet && !gdAll.fut && GdElemek ().length && window.MLE.GeometriaResz) setTimeout (function () { if (!terepAdat && !trAll.fut) GdModellBe (); }, 0); }
document.addEventListener ('click', function (ev) {
  if (ev.target.id !== 'gdTerkep' || !gdAll.kep) return; var r = ev.target.getBoundingClientRect (), b = gdAll.kep.b, p = [b[0] + (ev.clientX - r.left) / r.width * (b[2] - b[0]), b[3] - (ev.clientY - r.top) / r.height * (b[3] - b[1])], st = Gd ();
  if (st.jova) { Allapot ('Előbb vond vissza a jóváhagyást.', true); return; } if (gdAll.kep.tr) p = GdKiT (gdAll.kep.tr, p); if (GdValaszt (p)) Valtozas (true); else Allapot ('Ezen a ponton nincs zárt telek.', true);
});
