// PHN Asszisztens – tereprendezés: a meglévő és a tervezett terep összevetése. Csak olvas, a modellt nem módosítja.
// Menete: szerepek (melyik fólia melyik terep) → háromszögelés → rács → földtömeg, szintvonal, metszet → ábra, PDF, fejezet.
var terepAdat = null, trAll = { futas: 0, fut: false, halad: '', uzenet: '' };
var TR_SZEREP = { meglevo: 'Meglévő', terv: 'Tervezett', nem: 'Nem számít' };
var TR_OSZT = [[-1e9, -2, '#8f1d1d'], [-2, -1, '#c94b3b'], [-1, -0.5, '#e58a6f'], [-0.5, -0.2, '#f5c9b5'], [-0.2, 0.2, '#efefea'], [0.2, 0.5, '#c3dcee'], [0.5, 1, '#84b6dc'], [1, 2, '#3f86bf'], [2, 1e9, '#16507f']];

// --- Háromszögelés (Delaunay, Bowyer–Watson), utána a kontúrok és a törésvonalak éleit kényszerítjük be. ---------------------
function TrHaromszog (pont) {
  var n = pont.length, b = [Infinity, Infinity, -Infinity, -Infinity], ki = [];
  // egészen kicsi, mindig ugyanakkora eltolás: az egy körre vagy egy egyenesre eső pontok így nem okoznak hibát
  var p = pont.map (function (q, i) { var x = q[0] + Math.sin (i * 12.9898) * 1e-5, y = q[1] + Math.cos (i * 78.233) * 1e-5; b = [Math.min (b[0], x), Math.min (b[1], y), Math.max (b[2], x), Math.max (b[3], y)]; return [x, y]; });
  if (n < 3) return ki;
  var m = Math.max (b[2] - b[0], b[3] - b[1], 1) * 1000, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  p.push ([cx - m, cy - m], [cx + m, cy - m], [cx, cy + m]);
  function Kor (i, j, k) {
    var ox = p[i][0], oy = p[i][1], bx = p[j][0] - ox, by = p[j][1] - oy, dx = p[k][0] - ox, dy = p[k][1] - oy, d = 2 * (bx * dy - by * dx); if (Math.abs (d) < 1e-14) return null;
    var u = (dy * (bx * bx + by * by) - by * (dx * dx + dy * dy)) / d, v = (bx * (dx * dx + dy * dy) - dx * (bx * bx + by * by)) / d;
    return { a: i, b: j, c: k, x: ox + u, y: oy + v, r: u * u + v * v };
  }
  var sorr = pont.map (function (q, i) { return i; }).sort (function (i, j) { return p[i][0] - p[j][0]; }), nyitott = [Kor (n, n + 1, n + 2)];
  // x szerint haladva: amelyik kör már teljesen balra van, kész
  sorr.forEach (function (i) {
    var x = p[i][0], y = p[i][1], el = {}, marad = [];
    nyitott.forEach (function (t) {
      var dx = x - t.x, dy = y - t.y;
      if (dx > 0 && dx * dx > t.r) { ki.push (t); return; }
      if (dx * dx + dy * dy > t.r) { marad.push (t); return; }
      [[t.a, t.b], [t.b, t.c], [t.c, t.a]].forEach (function (e) { var k = e[0] < e[1] ? e[0] + '|' + e[1] : e[1] + '|' + e[0]; if (el[k]) el[k] = 0; else if (el[k] !== 0) el[k] = e; });
    });
    Object.keys (el).forEach (function (k) { if (el[k]) { var t = Kor (el[k][0], el[k][1], i); if (t) marad.push (t); } });
    nyitott = marad;
  });
  return ki.concat (nyitott).filter (function (t) { return t.a < n && t.b < n && t.c < n; }).map (function (t) { return [t.a, t.b, t.c]; });
}
// Kötött élek: ahol egy kontúr vagy törésvonal éle hiányzik, az azt keresztező éleket megfordítjuk (Sloan), a többi él Delaunay marad
function TrKotott (p, har, elek) {
  var T = har.map (function (t) { return t.slice (); }), E = {}, kot = {};
  function K (a, b) { return a < b ? a + '|' + b : b + '|' + a; }
  function Be (i) { var t = T[i]; for (var j = 0; j < 3; j++) { var k = K (t[j], t[(j + 1) % 3]); (E[k] = E[k] || []).push (i); } }
  function Ki (i) { var t = T[i]; for (var j = 0; j < 3; j++) { var k = K (t[j], t[(j + 1) % 3]); E[k] = E[k].filter (function (x) { return x !== i; }); if (!E[k].length) delete E[k]; } }
  function O (a, b, c) { return (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]); }
  function Metszi (a, b, c, d) { return a !== c && a !== d && b !== c && b !== d && O (a, b, c) * O (a, b, d) < 0 && O (c, d, a) * O (c, d, b) < 0; }
  function Csucs (i, a, b) { return T[i].filter (function (x) { return x !== a && x !== b; })[0]; }
  // az a–b él helyett a két szemközti csúcs éle, ha a négyszög domború
  function Fordit (a, b) { var l = E[K (a, b)]; if (!l || l.length !== 2) return null; var i = l[0], j = l[1], c = Csucs (i, a, b), d = Csucs (j, a, b); if (!Metszi (a, b, c, d)) return null; Ki (i); Ki (j); T[i] = [c, d, a]; T[j] = [c, d, b]; Be (i); Be (j); return [c, d]; }
  T.forEach (function (t, i) { Be (i); });
  elek.forEach (function (e) {
    var a = e[0], b = e[1]; if (a === b) return; kot[K (a, b)] = 1; if (E[K (a, b)]) return;
    var sor = Object.keys (E).map (function (k) { return k.split ('|').map (Number); }).filter (function (q) { return Metszi (a, b, q[0], q[1]); }), kor = 0;
    while (sor.length && kor++ < 20000) { var q = sor.shift (); if (kot[K (q[0], q[1])]) continue; var u = Fordit (q[0], q[1]); if (!u) sor.push (q); else if (Metszi (a, b, u[0], u[1])) sor.push (u); }
  });
  for (var menet = 0, valt = true; valt && menet < 12; menet++) {
    valt = false;
    Object.keys (E).forEach (function (k) {
      var l = E[k]; if (kot[k] || !l || l.length !== 2) return;
      var q = k.split ('|').map (Number), a = q[0], b = q[1], c = Csucs (l[0], a, b), d = Csucs (l[1], a, b);
      function Szog (x) { var ux = p[a][0] - p[x][0], uy = p[a][1] - p[x][1], vx = p[b][0] - p[x][0], vy = p[b][1] - p[x][1]; return Math.atan2 (Math.abs (ux * vy - uy * vx), ux * vx + uy * vy); }
      if (Szog (c) + Szog (d) > Math.PI + 1e-7 && Fordit (a, b)) valt = true;
    });
  }
  return T;
}
// Egy terepháló felülete: { z (x, y) } magasság a pontban, a hálón kívül null
function TrFelulet (t, dx, dy) {
  var p = [], van = {}, elek = [];
  function Pt (q) { var k = Math.round (q[0] * 1000) + '|' + Math.round (q[1] * 1000); if (van[k] == null) { van[k] = p.length; p.push ([q[0] + dx, q[1] + dy, q[2]]); } return van[k]; }
  function Vonal (k, zart) { var ix = k.map (Pt); for (var i = 0; i < ix.length - (zart ? 0 : 1); i++) elek.push ([ix[i], ix[(i + 1) % ix.length]]); }
  Vonal (t.p3, true); (t.ly3 || []).forEach (function (k) { Vonal (k, true); }); (t.gl || []).forEach (function (k) { Vonal (k, false); });
  // az élre eső pontoknál az él kettéválik
  var reszek = []; elek.forEach (function (e) {
    var a = p[e[0]], b = p[e[1]], h = Tav (a, b); if (h < 1e-6) return;
    var kz = []; p.forEach (function (q, i) { if (i !== e[0] && i !== e[1] && SzakaszTav (q, a, b) < 0.002) kz.push ([Tav (a, q), i]); });
    var sor = [e[0]].concat (kz.sort (function (x, y) { return x[0] - y[0]; }).map (function (x) { return x[1]; }), [e[1]]); for (var i = 1; i < sor.length; i++) reszek.push ([sor[i - 1], sor[i]]);
  });
  function El (k) { return k.map (function (q) { return [q[0] + dx, q[1] + dy]; }); }
  var e = { p: El (t.p3), ly: (t.ly3 || []).map (El) }, bb = Doboz (e.p, 0), cel = Math.max (0.5, Math.sqrt ((bb[2] - bb[0]) * (bb[3] - bb[1]) / 2500)), racs = {}, osszes = [];
  TrKotott (p, TrHaromszog (p), reszek).forEach (function (h) {
    var a = p[h[0]], b = p[h[1]], c = p[h[2]], kz = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]; if (!Benn (kz, e)) return;
    var d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs (d) < 1e-9) return;
    var q = [a, b, c, d]; osszes.push (q);
    for (var x = Math.floor (Math.min (a[0], b[0], c[0]) / cel); x <= Math.floor (Math.max (a[0], b[0], c[0]) / cel); x++) for (var y = Math.floor (Math.min (a[1], b[1], c[1]) / cel); y <= Math.floor (Math.max (a[1], b[1], c[1]) / cel); y++) (racs[x + '|' + y] = racs[x + '|' + y] || []).push (q);
  });
  return { bb: bb, e: e, har: osszes, z: function (x, y) {
    if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) return null;
    var l = racs[Math.floor (x / cel) + '|' + Math.floor (y / cel)] || [];
    for (var i = 0; i < l.length; i++) { var a = l[i][0], b = l[i][1], c = l[i][2], d = l[i][3], u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return u * a[2] + v * b[2] + (1 - u - v) * c[2]; }
    return null;
  } };
}

// --- Szerepek: melyik fólia a meglévő és melyik a tervezett terep -----------------------------------------------------------
// A tervtől távol lerajzolt másolat (például a meglévő állapot 300 m-rel arrébb) külön helyszín; az eltolást az azonos elemek adják.
function TrHelyszinek () {
  var A = terepAdat; if (A.hely) return A.hely;
  var cs = [];
  A.terepmind.forEach (function (t) {
    t.bb = Doboz (t.p3, 20); var ossze = cs.filter (function (c) { return c.some (function (u) { return t.bb[0] <= u.bb[2] && t.bb[2] >= u.bb[0] && t.bb[1] <= u.bb[3] && t.bb[3] >= u.bb[1]; }); });
    cs = cs.filter (function (c) { return ossze.indexOf (c) < 0; }); cs.push ([t].concat (ossze.reduce (function (x, c) { return x.concat (c); }, [])));
  });
  // a terv helyszíne az, ahol a legtöbb födém van
  var suly = cs.map (function (c) { return A.fodemek.filter (function (f) { var k = f.p && f.p.length > 2 && Kozep (f.p); return k && c.some (function (t) { return k[0] > t.bb[0] && k[0] < t.bb[2] && k[1] > t.bb[1] && k[1] < t.bb[3]; }); }).length; });
  var fo = suly.indexOf (Math.max.apply (null, suly)); if (fo < 0) return A.hely = [];
  return A.hely = cs.map (function (c, i) {
    if (i === fo) return { l: c, fo: true, dx: 0, dy: 0 };
    var sz = {}, legj = '';
    c.forEach (function (t) { cs[fo].forEach (function (u) { if (t.p3.length !== u.p3.length || Math.abs (SokTer (t.p3) - SokTer (u.p3)) > 0.01 * SokTer (u.p3)) return; var k = [u.bb[0] - t.bb[0], u.bb[1] - t.bb[1]].map (function (v) { return Math.round (v * 20) / 20; }).join ('|'); sz[k] = (sz[k] || 0) + 1; if (!legj || sz[k] > sz[legj]) legj = k; }); });
    var e = sz[legj] >= 2 ? legj.split ('|').map (Number) : null;
    return { l: c, fo: false, dx: e ? e[0] : 0, dy: e ? e[1] : 0, talalt: !!e };
  });
}
function TrForrasok () {
  var o = {}, masik = false, st = doc.tereprend || {};
  TrHelyszinek ().forEach (function (h, i) {
    if (h.talalt) masik = true; if (!h.fo && !h.talalt) return;
    h.l.forEach (function (t) { var k = (h.fo ? '' : 'mas|') + t.lay; var x = o[k] = o[k] || { k: k, lay: t.lay, h: h, l: [], ter: 0, z0: Infinity, z1: -Infinity, rejtett: 0 }; x.l.push (t); x.ter += SokTer (t.p3); if (!t.lat) x.rejtett++; t.p3.forEach (function (q) { x.z0 = Math.min (x.z0, q[2]); x.z1 = Math.max (x.z1, q[2]); }); });
  });
  var l = Object.keys (o).map (function (k) { return o[k]; }), uj = l.some (function (x) { return x.h.fo && /új|tervez|rendez/i.test (x.lay); });
  l.forEach (function (x) {
    var n = x.lay, a = 'nem';
    if (!x.h.fo) a = /terep|felsz[ií]n|domborzat/i.test (n) ? 'meglevo' : 'nem';
    else if (/meglév|eredeti|geod|felmér/i.test (n)) a = 'meglevo';
    else if (/új|tervez|rendez|(^|[^a-záéíóöőúüű])út|járda|burkol/i.test (n)) a = 'terv';
    else if (/terep|felsz[ií]n|domborzat/i.test (n)) a = masik || !uj ? 'terv' : 'meglevo';
    x.auto = a; x.szerep = (st.szerep || {})[x.k] || a;
  });
  return l.sort (function (a, b) { return (a.h.fo ? 1 : 0) - (b.h.fo ? 1 : 0) || b.ter - a.ter; });
}

// --- Számítás ------------------------------------------------------------------------------------------------------------------
function TrKulteri (lay) { return /kültér|site|járda|burkol|park|udvar|(^|[^a-záéíóöőúüű])út([^a-záéíóöőúüű]|$)/i.test (lay || '') && !/padló|tető/i.test (lay || ''); }
function TrSzamol (suru) {
  var A = terepAdat, f = TrForrasok (), me = [], te = [];
  f.forEach (function (x) { if (x.szerep === 'nem') return; x.l.forEach (function (t) { t.fel = t.fel || {}; var k = x.h.dx + '|' + x.h.dy; (x.szerep === 'meglevo' ? me : te).push (t.fel[k] = t.fel[k] || TrFelulet (t, x.h.dx, x.h.dy)); }); });
  if (!me.length || !te.length) return { baj: !me.length ? 'Nincs kijelölve meglévő terep.' : 'Nincs kijelölve tervezett terep.' };
  var bb = [Infinity, Infinity, -Infinity, -Infinity]; me.forEach (function (m) { bb = [Math.min (bb[0], m.bb[0]), Math.min (bb[1], m.bb[1]), Math.max (bb[2], m.bb[2]), Math.max (bb[3], m.bb[3])]; });
  var W = bb[2] - bb[0], H = bb[3] - bb[1], h = Math.max (0.1, Math.sqrt (W * H / 60000)) * (suru || 1), nx = Math.ceil (W / h), ny = Math.ceil (H / h), n = nx * ny;
  var lent = A.zonak.length ? Math.min.apply (null, A.zonak.map (function (z) { return z.z; })) : null, belso = A.fodemek.filter (function (s) { return s.p && s.p.length > 2 && !TrKulteri (s.lay); }), alap = [];
  if (lent == null && belso.length) lent = Math.min.apply (null, belso.map (function (s) { return s.z1; }));
  if (lent != null) alap = belso.filter (function (s) { return s.z1 <= lent + 0.35; });
  var burk = A.fodemek.filter (function (s) { return s.p && s.p.length > 2 && TrKulteri (s.lay); });
  belso.concat (burk).forEach (function (s) { s.tb = Doboz (s.p, 0); });
  function Itt (l, x, y) { return l.filter (function (s) { return x >= s.tb[0] && x <= s.tb[2] && y >= s.tb[1] && y <= s.tb[3] && Benn ([x, y], s); }); }
  function Felso (l, x, y) { var z = null, v; for (var i = 0; i < l.length; i++) { v = l[i].z (x, y); if (v != null && (z == null || v > z)) z = v; } return z; }
  var r = { bb: bb, h: h, nx: nx, ny: ny, ez: new Float32Array (n).fill (NaN), pz: new Float32Array (n).fill (NaN), kat: new Uint8Array (n),
    ter: 0, be: 0, fel: 0, terBe: 0, terFel: 0, ter02: 0, ter05: 0, epTer: 0, epKi: 0, epFel: 0, hiany: 0, hianyFod: 0, hianyM3: 0, fodemen: 0, maxBe: null, maxFel: null, z0: Infinity, z1: -Infinity };
  var c = h * h, k;
  r.alap = alap; r.meglevo = me.map (function (m) { return m.e; }); r.terv = te.map (function (m) { return m.e; }).concat (burk);
  r.terasz = 0; r.terTerasz = 0; r.teraszok = []; r.szerk = belso.concat (burk, A.falak || []);
  // egy pont: e meglévő, p tervezett szint; k: 1 terep, 2 épület, 3 nincs tervezett terep, 4 terasz alatti feltöltés
  r.pont = function (x, y) {
    var e = Felso (me, x, y); if (e == null) return null;
    var a = Itt (alap, x, y); if (a.length) return { e: e, p: Math.min.apply (null, a.map (function (s) { return s.z0; })), k: 2 };
    // födémen lévő föld (tetőkert, ültetőláda) nem a terep: ilyenkor a födém alatti tervezett felület számít
    var b = Itt (belso, x, y), lap = b.filter (function (s) { return s.z0 > e + 0.3; }), t = null, fent = false;
    te.map (function (m) { return m.z (x, y); }).concat (Itt (burk, x, y).map (function (s) { return Math.abs (s.z1 - e) < 4 ? s.z1 : null; })).forEach (function (v) {
      if (v == null) return; if (lap.some (function (s) { return s.z1 <= v + 0.05; })) { fent = true; return; } if (t == null || v > t) t = v;
    });
    if (t != null) return { e: e, p: t, k: 1, fent: fent };
    var fo = b.filter (function (s) { return s.z0 > e; }).sort (function (a, b) { return a.z0 - b.z0; })[0]; if (fo && fo.z0 >= e + 4) fo = null;
    return fo && r.teraszok.indexOf (fo) >= 0 ? { e: e, p: fo.z0, k: 4, fent: fent } : { e: e, p: NaN, k: 3, fent: fent, fo: fo };
  };
  var pt = new Array (n);
  for (k = 0; k < n; k++) pt[k] = r.pont (bb[0] + (k % nx + 0.5) * h, bb[1] + (Math.floor (k / nx) + 0.5) * h);
  // terasz tervezett terep nélkül: ha a szintje a mellette lévő tervezett terepével egyezik, földön fekszik, alatta feltöltés van; a magasan lévő erkély nem ilyen
  if ((doc.tereprend || {}).terasz !== 'ures') {
    var szom = [], tav = Math.ceil (0.6 / h);
    for (k = 0; k < n; k++) { var q = pt[k]; if (!q || !q.fo) continue; var ix = k % nx, iy = (k - ix) / nx, sz = szom.filter (function (w) { return w.fo === q.fo; })[0]; if (!sz) szom.push (sz = { fo: q.fo, n: 0, jo: 0 });
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach (function (d) { for (var u = 1; u <= tav; u++) { var X = ix + d[0] * u, Y = iy + d[1] * u; if (X < 0 || Y < 0 || X >= nx || Y >= ny) return; var w = pt[Y * nx + X]; if (w && w.k === 1) { sz.n++; if (Math.abs (w.p - q.fo.z1) < 0.4) sz.jo++; return; } } }); }
    r.teraszok = szom.filter (function (w) { return w.n > 2 && w.jo >= 0.3 * w.n; }).map (function (w) { return w.fo; });
    for (k = 0; k < n; k++) if (pt[k] && pt[k].fo && r.teraszok.indexOf (pt[k].fo) >= 0) pt[k] = { e: pt[k].e, p: pt[k].fo.z0, k: 4, fent: pt[k].fent };
  }
  for (k = 0; k < n; k++) {
    var o = pt[k]; if (!o) continue; var e = o.e, t = o.p;
    r.ez[k] = e; r.kat[k] = o.k; r.pz[k] = t; r.ter += c; r.z0 = Math.min (r.z0, e); r.z1 = Math.max (r.z1, e); if (o.fent) r.fodemen += c;
    if (o.k === 2) { r.epTer += c; if (e > t) r.epKi += (e - t) * c; else r.epFel += (t - e) * c; continue; }
    if (o.k === 3) { r.hiany += c; if (o.fo) { r.hianyFod += c; r.hianyM3 += (o.fo.z0 - e) * c; } continue; }
    var d = t - e, x = bb[0] + (k % nx + 0.5) * h, y = bb[1] + (Math.floor (k / nx) + 0.5) * h; r.z0 = Math.min (r.z0, t); r.z1 = Math.max (r.z1, t);
    if (o.k === 4) { r.terasz += d * c; r.terTerasz += c; }
    if (d < 0) { r.be -= d * c; if (d < -0.02) r.terBe += c; if (!r.maxBe || d < r.maxBe.d) r.maxBe = { d: d, x: x, y: y }; } else { r.fel += d * c; if (d > 0.02) r.terFel += c; if (!r.maxFel || d > r.maxFel.d) r.maxFel = { d: d, x: x, y: y }; }
    if (Math.abs (d) > 0.2) r.ter02 += c; if (Math.abs (d) > 0.5) r.ter05 += c;
  }
  if (!r.ter) return { baj: 'A meglévő terepen nincs mérhető terület.' };
  return r;
}
// Szintvonal a rácson: szakaszok [[x,y],[x,y]], a vonalak összefűzve
function TrSzintvonal (r, t, z, kihagy) {
  var sz = {}, vonalak = [], x0 = r.bb[0] + r.h / 2, y0 = r.bb[1] + r.h / 2, el = [];
  function E (k1, k2) { return k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1; }
  function P (k1, k2) { var a = t[k1], b = t[k2], f = (z - a) / (b - a), i1 = k1 % r.nx, j1 = (k1 - i1) / r.nx, i2 = k2 % r.nx, j2 = (k2 - i2) / r.nx; return [x0 + (i1 + (i2 - i1) * f) * r.h, y0 + (j1 + (j2 - j1) * f) * r.h]; }
  for (var j = 0; j < r.ny - 1; j++) for (var i = 0; i < r.nx - 1; i++) {
    var k = j * r.nx + i, s = [k, k + 1, k + 1 + r.nx, k + r.nx]; if (s.some (function (q) { return isNaN (t[q]) || (kihagy && r.kat[q] === 2); })) continue;
    var m = []; for (var q = 0; q < 4; q++) { var a = s[q], b = s[(q + 1) % 4]; if ((t[a] >= z) !== (t[b] >= z)) m.push ([E (a, b), a, b]); }
    for (q = 0; q + 1 < m.length; q += 2) el.push ([m[q], m[q + 1]]);
  }
  el.forEach (function (e, n) { e.forEach (function (m) { (sz[m[0]] = sz[m[0]] || []).push (n); }); });
  var volt = {};
  el.forEach (function (e, n) {
    if (volt[n]) return; volt[n] = 1; var v = [P (e[0][1], e[0][2]), P (e[1][1], e[1][2])];
    [1, 0].forEach (function (irany) { var kulcs = e[irany][0]; for (;;) { var kov = sz[kulcs].filter (function (q) { return !volt[q]; })[0]; if (kov == null) break; volt[kov] = 1; var mk = el[kov][0][0] === kulcs ? el[kov][1] : el[kov][0]; kulcs = mk[0]; if (irany) v.push (P (mk[1], mk[2])); else v.unshift (P (mk[1], mk[2])); } });
    vonalak.push (v);
  });
  return vonalak.filter (function (v) { return VonalHossz (v) > r.h * 4; });
}

// --- Ábrák --------------------------------------------------------------------------------------------------------------------------
function TrNulla () { var A = terepAdat; if (A.nulla === undefined) { var regi = geo; geo = A; try { A.nulla = KotaNulla (); } finally { geo = regi; } } return A.nulla; }
function TrJel (z, t) { var v = Math.round ((z - (TrNulla () || 0)) * 100) / 100; return (v > 0 ? '+' : v < 0 ? '−' : '±') + F (Math.abs (v), t == null ? 2 : t); }
function TrLepes (r) { var d = r.z1 - r.z0; return d > 15 ? 1 : d > 3 ? 0.5 : d > 1.2 ? 0.25 : 0.1; }
function TrVaszon (w, h) { var c = document.createElement ('canvas'); c.width = Math.round (w); c.height = Math.round (h); var g = c.getContext ('2d'); g.fillStyle = '#fff'; g.fillRect (0, 0, c.width, c.height); g.lineJoin = 'round'; return [c, g]; }
// Két metszetvonal: a terület hossz- és keresztirányában, a doc.tereprend.m1, m2 helyén (0–100%)
function TrMetszetVonal (r) {
  var st = doc.tereprend || {}, b = r.bb, W = b[2] - b[0], H = b[3] - b[1], hossz = W >= H, a = (st.m1 != null ? st.m1 : 50) / 100, c = (st.m2 != null ? st.m2 : 50) / 100;
  function Viz (t) { return [[b[0], b[1] + H * t], [b[2], b[1] + H * t]]; } function Fugg (t) { return [[b[0] + W * t, b[1]], [b[0] + W * t, b[3]]]; }
  return hossz ? [['A', Viz (a)], ['B', Fugg (c)]] : [['A', Fugg (a)], ['B', Viz (c)]];
}
// Szelvény: 5 cm-enként, az ugrásoknál (épület széle, támfal, rézsű nélküli lépcső) a pontos helyen törve, hogy a függőleges él függőleges legyen
function TrSzelveny (r, a, c) {
  var L = Tav (a, c), db = Math.ceil (L / Math.max (0.05, L / 3000)), l = [];
  function Q (s) { var o = r.pont (a[0] + (c[0] - a[0]) * s / L, a[1] + (c[1] - a[1]) * s / L); return o ? [s, o.e, o.p, o.k] : [s, NaN, NaN, 0]; }
  function Mas (p, q) { return p[3] !== q[3] || Math.abs (p[1] - q[1]) > 0.12 || Math.abs (p[2] - q[2]) > 0.12; }
  for (var i = 0; i <= db; i++) { var u = Q (Math.min (L - 1e-4, Math.max (1e-4, i / db * L))), e = l[l.length - 1]; if (e && Mas (e, u)) { var p = e, q = u; for (var j = 0; j < 9; j++) { var m = Q ((p[0] + q[0]) / 2); if (Mas (p, m)) q = m; else p = m; } var s = (p[0] + q[0]) / 2; l.push ([s, p[1], p[2], p[3]], [s, q[1], q[2], q[3]]); } l.push (u); }
  // fél méternél rövidebb, magában álló terepdarabka nem metszet
  for (var k = 0; k < l.length;) { if (!l[k][3]) { k++; continue; } var v = k; while (v + 1 < l.length && l[v + 1][3]) v++; if (l[v][0] - l[k][0] < 0.5) for (var w = k; w <= v; w++) l[w] = [l[w][0], NaN, NaN, 0]; k = v + 1; }
  return l;
}
// A szelvénybe eső födémek és falak: [s0, s1, z0, z1]
function TrElmetszett (r, a, c) {
  var L = Tav (a, c), ki = [];
  r.szerk.forEach (function (e) {
    if (!e.p || e.p.length < 3 || e.z0 == null || e.z1 == null) return; var sz = [0, L];
    [e.p].concat (e.ly || []).forEach (function (g) { g.forEach (function (p, i) { var q = g[(i + 1) % g.length], d1 = (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]), d2 = (c[0] - a[0]) * (q[1] - a[1]) - (c[1] - a[1]) * (q[0] - a[0]); if (d1 > 0 === d2 > 0) return; var f = d1 / (d1 - d2), x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, s = ((x - a[0]) * (c[0] - a[0]) + (y - a[1]) * (c[1] - a[1])) / L; if (s > 0 && s < L) sz.push (s); }); });
    sz.sort (function (p, q) { return p - q; });
    for (var i = 1; i < sz.length; i++) { if (sz[i] - sz[i - 1] < 0.01) continue; var m = (sz[i] + sz[i - 1]) / 2 / L; if (Benn ([a[0] + (c[0] - a[0]) * m, a[1] + (c[1] - a[1]) * m], e)) ki.push ([sz[i - 1], sz[i], e.z0, e.z1]); }
  });
  return ki;
}
// Téglalapok [s0, s1, z0, z1] egyesítése: átfedés nélküli foltok és a közös kontúr élei; a 2 cm-nél kisebb hézag eltűnik
function TrEgyesit (l) {
  function Ter (a) { var k = []; a.sort (function (p, q) { return p - q; }).forEach (function (v) { if (!k.length || v - k[k.length - 1] > 0.02) k.push (v); }); return k; }
  function Hely (k, v) { var b = 0; for (var i = 1; i < k.length; i++) if (k[i] <= v + 1e-9) b = i; return b; }
  l = l.filter (function (q) { return q[1] - q[0] > 0.02 && q[3] - q[2] > 0.02; });
  var xs = Ter ([].concat.apply ([], l.map (function (q) { return [q[0], q[1]]; }))), zs = Ter ([].concat.apply ([], l.map (function (q) { return [q[2], q[3]]; }))), nx = xs.length - 1, nz = zs.length - 1, t = {}, folt = [], el = [], i, j, v;
  l.forEach (function (q) { for (var i = Hely (xs, q[0]); i < Hely (xs, q[1]); i++) for (var j = Hely (zs, q[2]); j < Hely (zs, q[3]); j++) t[i + '|' + j] = true; });
  function B (i, j) { return !!t[i + '|' + j]; }
  for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) if (B (i, j)) { v = i; while (B (i + 1, j)) i++; folt.push ([xs[v], xs[i + 1], zs[j], zs[j + 1]]); }
  for (j = 0; j <= nz; j++) for (i = 0; i < nx; i++) if (B (i, j) !== B (i, j - 1)) { v = i; while (i + 1 < nx && B (i + 1, j) !== B (i + 1, j - 1)) i++; el.push ([xs[v], zs[j], xs[i + 1], zs[j]]); }
  for (i = 0; i <= nx; i++) for (j = 0; j < nz; j++) if (B (i, j) !== B (i - 1, j)) { v = j; while (j + 1 < nz && B (i, j + 1) !== B (i - 1, j + 1)) j++; el.push ([xs[i], zs[v], xs[i], zs[j + 1]]); }
  return { folt: folt, el: el };
}
function TrKesz () {
  var r = TrSzamol (); if (r.baj) return r;
  var f = TrSzamol (0.7), st = doc.tereprend = doc.tereprend || {}, e = {};
  ['ter', 'be', 'fel', 'terBe', 'terFel', 'ter02', 'ter05', 'epTer', 'epKi', 'epFel', 'hiany', 'hianyFod', 'hianyM3', 'fodemen', 'terasz', 'terTerasz'].forEach (function (k) { e[k] = Math.round (r[k] * 10) / 10; });
  e.elt = Math.max (Math.abs (f.be - r.be), Math.abs (f.fel - r.fel), Math.abs (f.epKi - r.epKi)); e.maxBe = r.maxBe ? r.maxBe.d : 0; e.maxFel = r.maxFel ? r.maxFel.d : 0;
  e.lep = TrLepes (r); e.ideje = new Date ().toISOString (); e.nulla = TrNulla ();
  function Kep (c, s) { return { src: c.toDataURL ('image/png'), w: c.width, h: c.height, m: s }; }
  e.stilus = TrStilus ();
  var a = TrRajzLap (r, e), mm = a.lep / 1000, al = a.reszek[0], m; e.W = al.x1 - al.x0; e.H = al.y1 - al.y0; e.leptek = a.lep; m = Math.min (40, 3000 / e.W, 3000 / e.H); e.kep = Kep (TrKirajzol (al, m, mm), m);
  e.metszet = a.reszek.slice (1, -1).map (function (x) { var k = Kep (TrKirajzol (x, Math.min (40, 3000 / (x.x1 - x.x0)), mm), 0); k.L = x.x1 - x.x0; k.H = x.y1 - x.y0; return k; });
  st.er = e; return e;
}
// Az ábra a kért méretarányban; ha csak a papírlap adott, a legnagyobb méretarány, amellyel egy lapra kifér (lásd AvSzamolLap)
function TrRajzLap (r, e) {
  var p = AvPapir ('tereprend'), l = AvLapMeret (p), W = r.bb[2] - r.bb[0], H = r.bb[3] - r.bb[1]; if (Number (p.lep) || !l) return TrRajzAdat (r, e, Number (p.lep) || 0);
  var elso = null; for (var i = 0; i < AV_LEPTEK.length; i++) { var x = AV_LEPTEK[i]; if (x > 500 && elso) break; if (W * 1000 / x + 2 * TR_KERET > l[0] - 30 || H * 1000 / x + 2 * TR_KERET > l[1] - 2 * l[2]) continue; var a = TrRajzAdat (r, e, x), o = TrTordel ({ leptek: x, W: a.reszek[0].x1 - a.reszek[0].x0, H: a.reszek[0].y1 - a.reszek[0].y0, metszet: a.reszek.slice (1, -1).map (function (q) { return { L: q.x1 - q.x0, H: q.y1 - q.y0 }; }) }, l); if (o.baj) continue; if (o.oldalak.length === 1) return a; elso = elso || a; }
  return elso || TrRajzAdat (r, e, AV_LEPTEK[AV_LEPTEK.length - 1]);
}
// Az alaprajz és a metszetek lapokra osztva. mod: az adatok a rajz mellett, alatta (alul) vagy külön lapon (kulon)
function TrTordel (e, kert) {
  var P = 1000 / e.leptek, sorok = [{ L: e.W, H: e.H }].concat (e.metszet).map (function (k, i) { return { i: i, szel: k.L * P, mag: (k.H || k.L * k.h / k.w) * P + 0.5 }; });
  function Probal (l) {
    var aw = l[0] - 30, ah = l[1] - 2 * l[2] - 1.5, o = [{ s: [], szel: 0, mag: 8 }], baj = '', mod = '', hol = -1;
    sorok.forEach (function (s) { var q = o[o.length - 1]; if ((s.szel > aw || s.mag + 8 > ah) && !baj) baj = AvNemFer (s.szel, s.mag + 8, e.leptek); if (q.s.length && q.mag + s.mag > ah) o.push (q = { s: [], szel: 0, mag: 8 }); q.s.push (s.i); q.szel = Math.max (q.szel, s.szel); q.mag += s.mag; });
    o.forEach (function (q, i) { if (!mod && q.szel + 96 <= aw && ah > 220) { mod = 'mell'; hol = i; } }); if (!mod) o.forEach (function (q, i) { if (!mod && aw >= 260 && q.mag + 75 <= ah - 1.5) { mod = 'alul'; hol = i; } });
    if (!mod) { mod = 'kulon'; hol = o.length; o.push ({ s: [], szel: 0, mag: 8 }); }
    return { lap: l, oldalak: o, baj: baj, mod: mod, hol: hol, oszl: mod === 'mell' ? Math.max (88, Math.min (l[0] > 420 ? 130 : 88, aw - o[hol].szel - 12)) : 0 };
  }
  if (kert) return Probal (kert); var mind = AV_LAPSOR.map (function (k) { return Probal (AV_LAPOK[k]); }), jo = mind.filter (function (x) { return !x.baj; });
  return jo.filter (function (x) { return x.oldalak.length === 1; })[0] || jo[0] || mind[mind.length - 1];
}
function TrM3 (v) { return F (Math.round (v), 0) + ' m³'; } function TrM2 (v) { return F (Math.round (v), 0) + ' m²'; }
function TrSorok (e) {
  var l = [['Vizsgált terület', TrM2 (e.ter)], ['Bevágás a terepen', TrM3 (e.be) + ' (' + TrM2 (e.terBe) + ', legfeljebb ' + F (-e.maxBe) + ' m)'], ['Feltöltés a terepen', TrM3 (e.fel) + ' (' + TrM2 (e.terFel) + ', legfeljebb ' + F (e.maxFel) + ' m)']];
  if (e.terTerasz > 1) l.push (['   ebből terasz alatt', TrM3 (e.terasz) + ' (' + TrM2 (e.terTerasz) + ')']); if (e.epTer > 1) l.push (['Földkiemelés az épület alatt', TrM3 (e.epKi) + ' (' + TrM2 (e.epTer) + ')']); if (e.epFel > 1) l.push (['Feltöltés az épület alatt', TrM3 (e.epFel)]);
  var ki = e.be + e.epKi, be = e.fel + e.epFel; l.push (['Kitermelt föld összesen', TrM3 (ki)], ['Szükséges feltöltés összesen', TrM3 (be)], [ki >= be ? 'Elszállítandó, tömör térfogatban' : 'Pótlandó, tömör térfogatban', TrM3 (Math.abs (ki - be))]);
  l.push (['0,20 m-nél nagyobb változás', TrM2 (e.ter02)], ['0,50 m-nél nagyobb változás', TrM2 (e.ter05)]);
  return l;
}
function TrMegj (e) {
  var l = ['A térfogatok tömör (bolygatatlan) földre értendők, lazulás nélkül.', 'Az épület alatti kiemelés az alaplemez aljáig, függőleges fallal számolva; a munkagödör rézsűje, az alapok és a szerelőbeton nincs benne.', 'A burkolatok tervezett felső síkjáig számol, a rétegrend alatti tükör kiemelése nincs benne.'];
  if (e.epTer > 1) l.push ('Az alaprajz méretei méterben: a belső lánc a tervezett terep 30 cm-nél nagyobb szintugrásait, a középső az alaplemez töréseit, a külső a teljes méretét mutatja.');
  if (e.terTerasz > 1) l.push ('A terasz alatti feltöltés feltételezett: a modellben nincs alatta terep, de a terasz egy szinten van a mellette lévő tervezett tereppel.');
  if (e.hiany > 0.01 * e.ter) l.push (TrM2 (e.hiany) + ' területen nincs tervezett terep a modellben, ez kimaradt a számításból (az ábrán külön jelölve).' + (e.hianyFod > 5 ? ' Ebből ' + TrM2 (e.hianyFod) + ' fölött terasz vagy földszinti lemez van: ha alatta feltöltés készül, az további kb. ' + TrM3 (e.hianyM3) + '.' : ''));
  return l;
}
// A műleírás fejezete
function TrBlokkok () {
  var e = (doc.tereprend || {}).er, b = []; if (!e) return [P (Hanyzik ('futtasd az Automatikus tervek / Tereprendezés számítást'))];
  var ki = e.be + e.epKi, be = e.fel + e.epFel;
  b.push (P ('A tereprendezés a meglévő és a tervezett terep háromdimenziós modelljének összevetésével készült. A telek terepén ' + TrM3 (e.be) + ' bevágás és ' + TrM3 (e.fel) + ' feltöltés szükséges' + (e.epTer > 1 ? ', az épület alatt ' + TrM3 (e.epKi) + ' földkiemelés' : '') + '. A legnagyobb bevágás ' + F (-e.maxBe) + ' m, a legnagyobb feltöltés ' + F (e.maxFel) + ' m. ' + (ki > be ? 'A helyben fel nem használt föld ' + TrM3 (ki - be) + '.' : 'A hiányzó föld ' + TrM3 (be - ki) + ', ezt pótolni kell.')));
  b.push ({ t: 'kep', src: e.kep.src, w: e.kep.w, h: e.kep.h, s: (e.stilus === 'muszaki' ? 'Tereprendezés: a sűrű vonalkázás bevágás, a ritka feltöltés, 0,20 m-nél nagyobb változásnál.' : 'Tereprendezés: piros a bevágás, kék a feltöltés, szürke az épület.') + ' Szaggatott vonal a meglévő, folytonos a tervezett szintvonal ' + F (e.lep) + ' m-enként.' });
  b.push (T (null, TrSorok (e), [52, 48], ['f']));
  e.metszet.forEach (function (k, i) { b.push ({ t: 'kep', src: k.src, w: k.w, h: k.h, s: ['A–A', 'B–B'][i] + ' terepmetszet' }); });
  return b.concat (TrMegj (e).map (function (x) { return P (x); }));
}

// --- Felület ------------------------------------------------------------------------------------------------------------------------------
var TR_METSZJEL = 'Halvány szürke: elmetszett födém és fal, a nyílások jelölése nélkül. Szaggatott: meglévő terep. Folytonos: tervezett terep, vékonyabban az épület alatt a kiemelés alsó síkja.';
var TR_LISTAK = [['terepmind', 'terep'], ['zonak', 'zónák'], ['fodemek', 'födémek'], ['falak', 'falak'], ['hatarok', 'telekhatár'], ['szintkotak', 'szintkóták']];
function TrLatszik () { return akt === 'tereprend' || akt === 'geod' || akt === 'kornyezo' || !!AV_TERV[akt]; }
function TrIndit () {
  if (!window.MLE.GeometriaResz) return Promise.resolve ();
  var futas = ++trAll.futas, uj = {}, i = 0; trAll.fut = true; trAll.uzenet = ''; trAll.halad = ''; if (TrLatszik ()) SzerkRajz ();
  function Halad (s) { trAll.halad = s; if ($ ('trHalad')) $ ('trHalad').textContent = s; }
  function Adag (k, cim, tol) { return futas !== trAll.futas ? Promise.resolve () : window.MLE.GeometriaResz (k + '|' + tol + '|mind').then (function (j) { j = JSON.parse (j); uj[k] = (uj[k] || []).concat (j.elemek); if (j.eszak != null) uj.eszak = j.eszak; Halad (cim + (j.kov < 0 ? '' : ' ' + j.kov + ' / ' + j.ossz)); return Szunet ().then (function () { return j.kov < 0 ? null : Adag (k, cim, j.kov); }); }); }
  function Kov () { if (futas !== trAll.futas || i >= TR_LISTAK.length) return Promise.resolve (); var x = TR_LISTAK[i++]; return Adag (x[0], x[1], 0).then (Kov); }
  return Kov ().then (function () { if (futas !== trAll.futas) return; uj.terepmind = uj.terepmind.filter (function (t) { return t.p3 && t.p3.length > 2; }); trAll.nyers = uj; terepAdat = AvFoliaSzur (uj); Halad ('számolás'); return Szunet ().then (Szunet).then (function () { if (futas === trAll.futas) AV_TERV[akt] ? AvUjra (akt) : akt === 'geod' || akt === 'kornyezo' ? null : TrUjra (); }); })
    .catch (function () { if (futas === trAll.futas) { terepAdat = null; trAll.uzenet = 'A terep adatai nem olvashatók a modellből.'; } }).then (function () { if (futas !== trAll.futas) return; trAll.fut = false; if (TrLatszik ()) SzerkRajz (); });
}
// Szerep vagy metszethely változása után; a mentett eredmény csak jó számításnál cserélődik
function TrUjra () { trAll.uzenet = ''; trAll.rajz = ''; if (!terepAdat) return; if (!terepAdat.terepmind.length) { trAll.uzenet = 'Nincs terepháló a modellben.'; return; } var e = TrKesz (); if (e.baj) trAll.uzenet = e.baj + ' Állítsd be a fóliák szerepét.'; MemoTorol (); Valtozas (); }
function TrSzerk () {
  var st = doc.tereprend || {}, e = st.er, h = '<div class="lapfej">' + Fejlec ('Tereprendezés', 'A meglévő és a tervezett 3D terep összevetése. TÉKA 63. § (1)–(3), (7).', RAJZTUDNI) + '</div>';
  if (trAll.fut) return h + '<p>A modell olvasása: <span id="trHalad">' + Esc (trAll.halad) + '</span></p><p class="halv">Közben dolgozhatsz az Archicadben.</p>';
  if (trAll.rajz) h += '<div class="uzi">' + Esc (trAll.rajz) + '</div>';
  if (trAll.uzenet) h += '<div class="uzi figy">' + Esc (trAll.uzenet) + '</div>';
  h += '<div class="gsor">' + (e ? '<button class="fo" data-m="trpdf">Tereprendezési terv, PDF…</button><button data-m="trrajz" title="Külön munkalapra rajzol, a modellhez nem nyúl. Frissítéskor csak a saját elemeit cseréli.">' + (st.lap ? 'Rajz frissítése az Archicadben' : 'Rajz az Archicadbe') + '</button><button data-m="trfej">' + (Benne ('tereprendezes') ? 'Fejezet megnyitása' : 'Beteszem a műleírásba') + '</button><button data-m="trasvany" title="A „Kitermelt föld mennyisége” mezőbe írja">Kitermelt föld a műleírásba</button>' : '') + '<button class="' + (terepAdat ? '' : 'fo') + '" data-m="trujra">' + (e || terepAdat ? 'Újraszámolás' : 'Számítás indítása') + '</button>' + (e ? '<span class="halv">' + new Date (e.ideje).toLocaleString ('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</span>' : '') + '</div>';
  if (e && e.leptek) { var po = TrTordel (e, AvLapMeret (AvPapir ('tereprend'))); h += AvLapFolia ('tereprend', { lep: e.leptek, lap: po.lap, oldal: po.oldalak.length, baj: po.baj }); } else if (e || terepAdat) h += AvLapFolia ('tereprend', null);
  if (terepAdat && terepAdat.terepmind.length) {
    var FR = TrForrasok (), Nk = function (s) { return FR.filter (function (x) { return x.szerep === s; }).length; };
    h += Nyilo ('trfol', 'Fóliák szerepe', Object.keys (TR_SZEREP).filter (Nk).map (function (s) { return Nk (s) + ' ' + TR_SZEREP[s].toLowerCase (); }).join (', '), '<table class="t"><tr><th>Fólia</th><th class="j">Hálók</th><th class="j">Terület</th><th class="j">Szintek</th><th>Szerep</th></tr>' + FR.map (function (x) {
      return '<tr><td>' + Esc (x.lay) + (x.h.fo ? '' : ' <span class="valassz">másolat, ' + F (Math.sqrt (x.h.dx * x.h.dx + x.h.dy * x.h.dy), 0) + ' m-rel arrébb; a tervre tolva</span>') + (x.rejtett ? ' <span class="halv">(rejtett fólia)</span>' : '') + '</td><td class="j">' + x.l.length + '</td><td class="j">' + TrM2 (x.ter) + '</td><td class="j">' + TrJel (x.z0) + ' … ' + TrJel (x.z1) + '</td><td><span class="vag">' + Object.keys (TR_SZEREP).map (function (s) { return '<button data-m="trszerep" data-k="' + Esc (x.k) + '" data-s="' + s + '" class="' + (x.szerep === s ? 'akt' : '') + '">' + TR_SZEREP[s] + '</button>'; }).join ('') + '</span></td></tr>';
    }).join ('') + '</table><p class="halv">Több egymás fölötti háló közül a legfelső számít. A számítás a meglévő terep területére terjed ki. A tervezett terephez a kültéri burkolatok födémei is hozzátartoznak.</p>', !e);
  }
  if (e) {
    h += '<h2>Földtömeg</h2><table class="t">' + TrSorok (e).map (function (s) { return '<tr><td>' + Esc (s[0]) + '</td><td class="j">' + Esc (s[1]) + '</td></tr>'; }).join ('') + '</table><ul class="halv">' + TrMegj (e).map (function (x) { return '<li>' + Esc (x) + '</li>'; }).join ('') + '<li>Sűrűbb ráccsal újraszámolva az eltérés legfeljebb ' + F (e.elt, 0) + ' m³.</li></ul>';
    if (e.terTerasz > 1 || st.terasz === 'ures') h += '<div class="gsor"><span>Terasz alatt</span><span class="vag">' + [['fel', 'Feltöltés'], ['ures', 'Nincs feltöltés']].map (function (x) { return '<button data-m="trterasz" data-s="' + x[0] + '" class="' + ((st.terasz === 'ures' ? 'ures' : 'fel') === x[0] ? 'akt' : '') + '">' + x[1] + '</button>'; }).join ('') + '</span></div>';
    h += '<h2>Alaprajz</h2><div class="gsor"><span class="vag">' + [['muszaki', 'Műszaki'], ['szines', 'Színes']].map (function (x) { return '<button data-m="trstilus" data-s="' + x[0] + '" class="' + (TrStilus () === x[0] ? 'akt' : '') + '">' + x[1] + '</button>'; }).join ('') + '</span>' + (e.stilus === 'muszaki' ? '<span class="halv">Sűrű vonalkázás: bevágás. Ritka: feltöltés (0,20 m-nél nagyobb változás). A pontoknál: tervezett, (meglévő), ▲ feltöltés vagy ▼ bevágás.</span>' : TR_OSZT.map (function (o, i) { return '<span class="halv"><span style="display:inline-block;width:14px;height:10px;border:1px solid #999;background:' + o[2] + '"></span> ' + TrOsztNev (i) + '</span>'; }).join ('')) + '</div><img alt="Tereprendezési alaprajz" style="width:100%;border:1px solid var(--vonal)" src="' + e.kep.src + '">';
    h += '<h2>Terepmetszetek</h2><p class="halv">' + TR_METSZJEL + '</p>' + (terepAdat ? '<div class="gsor"><label>A–A helye <input type="range" min="2" max="98" data-tr="m1" value="' + (st.m1 != null ? st.m1 : 50) + '"></label><label>B–B helye <input type="range" min="2" max="98" data-tr="m2" value="' + (st.m2 != null ? st.m2 : 50) + '"></label></div>' : '') + e.metszet.map (function (k) { return '<img alt="Terepmetszet" style="width:100%;border:1px solid var(--vonal);margin-bottom:8px" src="' + k.src + '">'; }).join ('');
  }
  return h;
}
function TrOsztNev (i) { var o = TR_OSZT[i]; return i === 0 ? '2 m-nél mélyebb bevágás' : i === TR_OSZT.length - 1 ? '2 m fölötti feltöltés' : i === 4 ? '±0,20 m-en belül' : i < 4 ? '−' + F (-o[0]) + ' … −' + F (-o[1]) + ' m' : '+' + F (o[0]) + ' … +' + F (o[1]) + ' m'; }
// Tereprendezési terv valódi méretarányban, a kért vagy a legkisebb elég nagy lapra
function TrPdf () {
  var e = doc.tereprend.er; if (!e) return Promise.reject (new Error ('nincs')); if (!e.leptek) return Promise.reject (new Error ('Előbb számold újra a modellből.'));
  return Konyvtar ('pdfmake.js').then (function () { return Konyvtar ('vfs_fonts.js'); }).then (PdfBetu).then (function (betu) {
    var MM = 72 / 25.4, d = PdfAlap (betu, 'Tereprendezési terv', []), nul = A ('nullaszint');
    var o = TrTordel (e, AvLapMeret (AvPapir ('tereprend'))), lep = e.leptek, P = 1000 / lep, lap = o.lap, db = o.oldalak.length, alatta = o.mod !== 'mell'; if (o.baj) throw new Error (o.baj);
    function Sor (l) { return { table: { widths: [14, 'auto'], body: l }, layout: { hLineWidth: function () { return 0; }, vLineWidth: function () { return 0; }, paddingTop: function () { return 1.2; }, paddingBottom: function () { return 1.2; } } }; }
    function Sz (t) { return { text: t, fontSize: 7.5 }; } function Vn (szin, szagg) { return { canvas: [{ type: 'line', x1: 0, y1: 5, x2: 14, y2: 5, lineWidth: 1, lineColor: szin, dash: szagg ? { length: 3 } : undefined }] }; }
    function Vk (o) { var l = [{ type: 'rect', x: 0, y: 1, w: 14, h: 8, lineWidth: o === 3 ? 1.2 : 0.6, lineColor: o === 4 ? '#969696' : '#111111', dash: o === 4 ? { length: 2 } : undefined }], koz = o === 1 ? 2.6 : 4.6; if (o < 3) TrVonalka ([[[0, 1], [14, 1], [14, 9], [0, 9]]], o === 1 ? -1 : 1, koz).forEach (function (p) { l.push ({ type: 'line', x1: p[0][0], y1: p[0][1], x2: p[1][0], y2: p[1][1], lineWidth: 0.4 }); }); return { canvas: l }; }
    var osz = e.stilus === 'muszaki' ? [[Vk (1), Sz ('Bevágás, 0,20 m-nél nagyobb')], [Vk (2), Sz ('Feltöltés, 0,20 m-nél nagyobb')], [Vk (3), Sz ('Épület (alaplemez kontúrja)')]].concat (e.hiany > 1 ? [[Vk (4), Sz ('Nincs tervezett terep')]] : [], [[Vn ('#696969', true), Sz ('Meglévő szintvonal, ' + F (e.lep) + ' m-enként')], [Vn ('#111111'), Sz ('Tervezett szintvonal')], [Sz (' +'), Sz ('Pontoknál: tervezett, (meglévő), alatta a feltöltés vagy bevágás mértéke')]]) : TR_OSZT.map (function (o, i) { return [{ text: ' ', fontSize: 5, fillColor: o[2] }, Sz (TrOsztNev (i))]; }).concat ([[{ text: ' ', fontSize: 5, fillColor: '#cdcdcd' }, Sz ('Épület')]], e.hiany > 1 ? [[{ text: ' ', fontSize: 5, fillColor: '#efe6b4' }, Sz ('Nincs tervezett terep')]] : [], [[Vn ('#8a5a2b', true), Sz ('Meglévő szintvonal, ' + F (e.lep) + ' m-enként')], [Vn ('#111111'), Sz ('Tervezett szintvonal')], [Sz (' +'), Sz ('Pontoknál fent a tervezett, lent a meglévő szint')]]);
    var fel = Math.ceil (osz.length / 2), jelm = [{ text: 'Jelmagyarázat', bold: true, fontSize: 10, margin: [0, 0, 0, 3] }, alatta ? { columns: [Sor (osz.slice (0, fel)), Sor (osz.slice (fel))], columnGap: 8 } : Sor (osz)];
    var proj = [{ text: A ('targy') || A ('tevekenyseg') || '', bold: true, fontSize: 10 }, { text: [A ('cim'), A ('hrsz') ? 'hrsz. ' + A ('hrsz') : ''].filter (Boolean).join (', '), fontSize: 9, margin: [0, 2, 0, 2] }, { text: 'Építtető: ' + (A ('epitteto') || '–'), fontSize: 9 }, { text: 'Kelt: ' + Kelt (), fontSize: 9, margin: [0, 0, 0, 8] }];
    var tomeg = [{ text: 'Földtömeg', bold: true, fontSize: 10, margin: [0, 0, 0, 3] }, { table: { widths: ['auto', '*'], body: TrSorok (e).map (function (s) { return [{ text: s[0], fontSize: 7.5 }, { text: s[1], fontSize: 7.5, alignment: 'right' }]; }) }, layout: { hLineWidth: function () { return 0.4; }, vLineWidth: function () { return 0; }, hLineColor: function () { return '#cccccc'; }, paddingTop: function () { return 1; }, paddingBottom: function () { return 1; } } }];
    var megj = [{ ul: TrMegj (e).concat (e.metszet.length ? ['Metszetek. ' + TR_METSZJEL] : []), fontSize: 7, color: '#555555' }], kepek = [{ image: e.kep.src, width: e.W * P * MM }].concat (e.metszet.map (function (k) { return { image: k.src, width: k.L * P * MM }; }));
    function Fej (i) { return { columns: [{ width: 'auto', text: 'Tereprendezési terv', fontSize: 17, bold: true, color: doc.stilus.szin }, { width: '*', text: 'M = 1:' + lep + (nul ? '     ±0,00 = ' + nul : '') + (db > 1 ? '     ' + (i + 1) + '/' + db + '. lap' : ''), fontSize: 10, margin: [14, 7, 0, 0] }], margin: [0, 0, 0, 2] }; }
    d.pageSize = { width: lap[0] * MM, height: lap[1] * MM }; d.pageMargins = [15 * MM, lap[2] * MM, 15 * MM, lap[2] * MM]; delete d.header; delete d.footer; d.defaultStyle.lineHeight = 1.05;
    var harom = lap[0] >= 290;
    d.content = o.oldalak.map (function (q, i) {
      var rajz = [Fej (i)].concat (q.s.map (function (k) { return kepek[k]; })), n;
      if (i !== o.hol) n = { stack: rajz };
      else if (!alatta) n = { columns: [{ width: '*', stack: rajz }, { width: o.oszl * MM, stack: proj.concat (tomeg, [{ text: ' ', fontSize: 6 }], jelm, [{ text: ' ', fontSize: 6 }], megj) }], columnGap: 8 * MM };
      else n = { stack: rajz.concat ([{ columns: harom ? [{ width: '*', stack: proj.concat (megj) }, { width: '*', stack: tomeg }, { width: '*', stack: jelm }] : [{ width: '*', stack: proj.concat (megj) }, { width: '*', stack: tomeg.concat ([{ text: ' ', fontSize: 6 }], jelm) }], columnGap: 9 * MM, margin: [0, 6, 0, 0] }]) };
      if (i) n.pageBreak = 'before'; return n;
    });
    return pdfMake.createPdf (d).getBase64 ();
  });
}

// --- Rajz az Archicadbe ----------------------------------------------------------------------------------------------------------------
function TrSzinRgb (h) { return [1, 3, 5].map (function (i) { return parseInt (h.substr (i, 2), 16); }); }
// Vonal egyszerűsítése (Douglas–Peucker): a kihagyott pontok legfeljebb tur távolságra esnek az új vonaltól
function TrRitkit (l, tur) {
  if (l.length < 3) return l.slice ();
  var tart = {}, verem = [[0, l.length - 1]]; tart[0] = tart[l.length - 1] = 1;
  while (verem.length) { var q = verem.pop (), m = -1, legt = tur; for (var i = q[0] + 1; i < q[1]; i++) { var d = SzakaszTav (l[i], l[q[0]], l[q[1]]); if (d > legt) { legt = d; m = i; } } if (m > 0) { tart[m] = 1; verem.push ([q[0], m], [m, q[1]]); } }
  return l.filter (function (p, i) { return tart[i]; });
}
// A rács osztályaiból hézag és átfedés nélküli sokszögek. A szomszédos felületek közös határát egyszer
// egyszerűsítjük, ezért mindkét oldalon ugyanaz a vonal. Vissza: [{ o: osztály, g: [külső, lyuk, ...] }]
function TrFoltok (r, oszt) {
  var W = r.nx, H = r.ny, n = W * H, c = new Int8Array (n).fill (-1), k, legkisebb = Math.max (4, Math.ceil (0.5 / (r.h * r.h)));
  for (k = 0; k < n; k++) { if (isNaN (r.ez[k])) continue; if (r.kat[k] === 2) c[k] = 20; else if (r.kat[k] === 3) c[k] = 21; else if (oszt) c[k] = oszt (r.pz[k] - r.ez[k]); else { var d = r.pz[k] - r.ez[k]; for (var o = 0; o < TR_OSZT.length; o++) if (d >= TR_OSZT[o][0] && d < TR_OSZT[o][1]) { c[k] = o; break; } } }
  function Szom (q) { var x = q % W, l = []; if (x > 0) l.push (q - 1); if (x < W - 1) l.push (q + 1); if (q >= W) l.push (q - W); if (q < n - W) l.push (q + W); return l; }
  function Reszek () {
    var id = new Int32Array (n).fill (-1), l = [];
    for (var q = 0; q < n; q++) { if (c[q] < 0 || id[q] >= 0) continue; var sor = [q], ny = 0; id[q] = l.length; while (ny < sor.length) Szom (sor[ny++]).forEach (function (s) { if (id[s] < 0 && c[s] === c[q]) { id[s] = l.length; sor.push (s); } }); l.push (sor); }
    return [id, l];
  }
  // fél négyzetméternél kisebb foltok a leghosszabb közös határú szomszédba olvadnak; különálló kis folt kimarad
  for (var menet = 0; menet < 4; menet++) {
    var kicsi = Reszek ()[1].filter (function (l) { return l.length < legkisebb; }).sort (function (a, b) { return a.length - b.length; }); if (!kicsi.length) break;
    kicsi.forEach (function (l) { var sz = {}, sajat = c[l[0]], legj = -1; l.forEach (function (q) { Szom (q).forEach (function (s) { if (c[s] !== sajat && c[s] >= 0) { sz[c[s]] = (sz[c[s]] || 0) + 1; if (legj < 0 || sz[c[s]] > sz[legj]) legj = c[s]; } }); }); l.forEach (function (q) { c[q] = legj; }); });
  }
  var R = Reszek (), id = R[0], db = R[1].length; if (!db) return [];
  function C (x, y) { return x < 0 || y < 0 || x >= W || y >= H ? -1 : id[y * W + x]; }
  // a cellák határélei, bal kézre a folttal; kettős csúcsban balra fordulunk, így a sarkosan érintkező foltok külön maradnak
  var elek = []; for (k = 0; k < db; k++) elek.push ({});
  function El (i, x0, y0, x1, y1) { var a = x0 + '|' + y0; (elek[i][a] = elek[i][a] || []).push ([x0, y0, x1, y1]); }
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var i = C (x, y); if (i < 0) continue; if (C (x, y - 1) !== i) El (i, x, y, x + 1, y); if (C (x + 1, y) !== i) El (i, x + 1, y, x + 1, y + 1); if (C (x, y + 1) !== i) El (i, x + 1, y + 1, x, y + 1); if (C (x - 1, y) !== i) El (i, x, y + 1, x, y); }
  function Csomo (p) { var q = [C (p[0] - 1, p[1] - 1), C (p[0], p[1] - 1), C (p[0] - 1, p[1]), C (p[0], p[1])], kul = q.filter (function (v, j) { return q.indexOf (v) === j; }).length; return kul > 2 || (kul === 2 && q[0] === q[3] && q[1] === q[2]); }
  function Kis (a, b) { return a[0] - b[0] || a[1] - b[1]; }
  var pontos = {}, tar = {}, tur = 1.05;
  // két csomópont közötti határ; mindig ugyanabból az irányból egyszerűsítve
  function Lanc (l) {
    var e = Kis (l[0], l[l.length - 1]) || Kis (l[1], l[l.length - 2]), ford = e > 0, m = ford ? l.slice ().reverse () : l, kulcs = m[0].join () + ';' + m[1].join () + ';' + m[m.length - 1].join () + ';' + m[m.length - 2].join ();
    var s = tar[kulcs]; if (!s) { if (Kis (m[0], m[m.length - 1]) === 0) { var t = 0, legt = -1; m.forEach (function (p, j) { var v = Tav (p, m[0]); if (v > legt + 1e-9) { legt = v; t = j; } }); s = TrRitkit (m.slice (0, t + 1), pontos[kulcs] ? 0.01 : tur).concat (TrRitkit (m.slice (t), pontos[kulcs] ? 0.01 : tur).slice (1)); } else s = TrRitkit (m, pontos[kulcs] ? 0.01 : tur); tar[kulcs] = s; }
    return { k: kulcs, p: ford ? s.slice ().reverse () : s };
  }
  var gyuruk = [];
  elek.forEach (function (E, i) {
    Object.keys (E).forEach (function (a) {
      while (E[a].length) {
        var e = E[a].pop (), l = [[e[0], e[1]]], kezd = a;
        for (;;) { l.push ([e[2], e[3]]); var kk = e[2] + '|' + e[3]; if (kk === kezd && !E[kk].length) break; var jo = E[kk], j = 0; if (!jo.length) break; if (jo.length > 1) { var dx = e[2] - e[0], dy = e[3] - e[1]; j = jo.findIndex (function (f) { return f[2] - f[0] === -dy && f[3] - f[1] === dx; }); if (j < 0) j = 0; } else if (kk === kezd) { var fx = l[1][0] - l[0][0], fy = l[1][1] - l[0][1]; if (fx === -(e[3] - e[1]) && fy === e[2] - e[0]) break; } e = jo.splice (j, 1)[0]; }
        l.pop (); gyuruk.push ({ i: i, l: l });
      }
    });
  });
  function Epit () {
    tar = {};
    gyuruk.forEach (function (g) {
      var l = g.l, cs = []; l.forEach (function (p, j) { if (Csomo (p)) cs.push (j); });
      if (!cs.length) { var m = 0; l.forEach (function (p, j) { if (Kis (p, l[m]) < 0) m = j; }); cs = [m]; }
      g.k = []; g.p = [];
      cs.forEach (function (a, q) { var b = cs[(q + 1) % cs.length], r2 = [], j = a; do { r2.push (l[j]); j = (j + 1) % l.length; } while (j !== b); r2.push (l[b]); var s = Lanc (r2); g.k.push (s.k); g.p = g.p.concat (s.p.slice (0, -1)); });
    });
  }
  function Metszi (a, b, c2, d2) { function O (p, q, s) { return (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]); } return O (a, b, c2) * O (a, b, d2) < 0 && O (c2, d2, a) * O (c2, d2, b) < 0; }
  // ha az egyszerűsítéstől egy sokszög önmagát metszené vagy elfajulna, a határai a pontos cellahatáron maradnak
  for (menet = 0; menet < 8; menet++) {
    Epit (); var baj = false;
    var foltok = {}; gyuruk.forEach (function (g) { (foltok[g.i] = foltok[g.i] || []).push (g); });
    Object.keys (foltok).forEach (function (f) {
      var el = []; foltok[f].forEach (function (g) { g.p.forEach (function (p, j) { el.push ([p, g.p[(j + 1) % g.p.length]]); }); });
      var rossz = foltok[f].some (function (g) { return g.p.length < 3; });
      for (var a = 0; a < el.length && !rossz; a++) for (var b = a + 1; b < el.length; b++) if (Metszi (el[a][0], el[a][1], el[b][0], el[b][1])) { rossz = true; break; }
      if (rossz) foltok[f].forEach (function (g) { g.k.forEach (function (q) { if (!pontos[q]) { pontos[q] = 1; baj = true; } }); });
    });
    if (!baj) break;
  }
  function Vil (p) { return [Math.round ((r.bb[0] + p[0] * r.h) * 1e4) / 1e4, Math.round ((r.bb[1] + p[1] * r.h) * 1e4) / 1e4]; }
  function ETer (l) { var s = 0; l.forEach (function (p, j) { var q = l[(j + 1) % l.length]; s += p[0] * q[1] - q[0] * p[1]; }); return s / 2; }
  var ki = {}; gyuruk.forEach (function (g) { var f = ki[g.i] = ki[g.i] || { o: c[R[1][g.i][0]], g: [] }, l = g.p.map (Vil); if (ETer (g.l) > 0) f.g.unshift (l); else if (g.p.length > 2) f.g.push (l); });
  return Object.keys (ki).map (function (i2) { return ki[i2]; });
}
// Vonalkázás egy (lyukas) sokszögben: irany 1 = emelkedő, −1 = ereszkedő 45°; koz = merőleges távolság m-ben.
// A vonalak közös rácsra esnek, így a szomszédos foltokban is egy vonalban vannak.
function TrVonalka (g, irany, koz) {
  var q = Math.SQRT1_2, el = [], lo = Infinity, hi = -Infinity, ki = [];
  function Be (p) { return [q * (p[0] + irany * p[1]), q * (p[1] - irany * p[0])]; } function Vissza (u, w) { return [q * (u - irany * w), q * (irany * u + w)]; }
  g.forEach (function (l) { l.forEach (function (p, i) { var a = Be (p), b = Be (l[(i + 1) % l.length]); el.push ([a, b]); lo = Math.min (lo, a[1]); hi = Math.max (hi, a[1]); }); });
  for (var n = Math.ceil (lo / koz); n * koz < hi; n++) {
    var w = n * koz + 1e-7, m = []; el.forEach (function (e) { var a = e[0], b = e[1]; if ((a[1] > w) !== (b[1] > w)) m.push (a[0] + (b[0] - a[0]) * (w - a[1]) / (b[1] - a[1])); });
    m.sort (function (a, b) { return a - b; }); for (var i = 0; i + 1 < m.length; i += 2) if (m[i + 1] - m[i] > koz * 0.15) ki.push ([Vissza (m[i], w), Vissza (m[i + 1], w)]);
  }
  return ki;
}
// A munkalap egy részének képe; m = képpont méterenként, mm = 1 papír-mm méterben
function TrKirajzol (x, m, mm) {
  var v = TrVaszon ((x.x1 - x.x0) * m, (x.y1 - x.y0) * m), g = v[1], pm = mm * m; function X (p) { return [(p[0] - x.x0) * m, (x.y1 - p[1]) * m]; }
  if (x.hatter) x.hatter (g, X);
  x.k.forEach (function (f) { g.beginPath (); f.g.forEach (function (l) { l.forEach (function (p, i) { var q = X (p); if (i) g.lineTo (q[0], q[1]); else g.moveTo (q[0], q[1]); }); g.closePath (); }); g.fillStyle = 'rgb(' + f.sz.join () + ')'; g.fill ('evenodd'); });
  x.v.forEach (function (l) { g.beginPath (); l.p.forEach (function (p, i) { var q = X (p); if (i) g.lineTo (q[0], q[1]); else g.moveTo (q[0], q[1]); }); g.strokeStyle = 'rgb(' + l.sz.join () + ')'; g.lineWidth = Math.max (0.6, l.mm * pm); g.setLineDash (l.szagg ? [1.6 * pm, 0.9 * pm] : []); g.stroke (); });
  g.setLineDash ([]); g.textBaseline = 'middle';
  x.t.forEach (function (t) {
    var q = X ([t.x, t.y]), me = t.mm * pm * 1.35; g.font = (t.f && !t.b ? 'bold ' : '') + me + 'px ' + (t.b ? '"Bebas Neue", ' : '') + 'Arial, sans-serif'; g.textAlign = t.h === 'k' ? 'center' : t.h === 'j' ? 'right' : 'left';
    if (t.r) { g.save (); g.translate (q[0], q[1]); g.rotate (-t.r * Math.PI / 180); q = [0, 0]; }
    if (t.hat) { var w = g.measureText (t.s).width; g.fillStyle = '#fff'; g.fillRect (q[0] - (t.h === 'k' ? w / 2 : 0) - pm * 0.3, q[1] - me * 0.55, w + pm * 0.6, me * 1.1); }
    g.fillStyle = 'rgb(' + t.sz.join () + ')'; g.fillText (t.s, q[0], q[1]); if (t.r) g.restore ();
  });
  return v[0];
}
function TrStilus () { return (doc.tereprend || {}).stilus === 'szines' ? 'szines' : 'muszaki'; }
var TR_KERET = 18.5; // a méretláncok és a metszetjelek sávja az ábra körül, mm a papíron
function TrLeptek (W, H) { return [100, 200, 250, 500, 1000, 2000, 5000].filter (function (x) { return W * 1000 / x + 2 * TR_KERET <= 388 && H * 1000 / x + 2 * TR_KERET <= 205; })[0] || 10000; }
// Sokszögek egyesített határának töréspontjai: ahol a pont körüli belső szög nem 180 fok
function TrToresek (l) {
  var j = [], el = [], ki = []; l = l.map (function (e) { return { p: e.p, ly: e.ly, tb: Doboz (e.p, 0.1) }; });
  function Be (x, y) { return l.some (function (e) { return x >= e.tb[0] && x <= e.tb[2] && y >= e.tb[1] && y <= e.tb[3] && Benn ([x, y], e); }); }
  l.forEach (function (e, n) { [e.p].concat (e.ly || []).forEach (function (g) { g.forEach (function (p, i) { j.push (p); el.push ([p, g[(i + 1) % g.length], n]); }); }); });
  for (var a = 0; a < el.length; a++) for (var b = a + 1; b < el.length; b++) { if (el[a][2] === el[b][2]) continue; var p = el[a][0], q = el[a][1], u = el[b][0], w = el[b][1], d = (q[0] - p[0]) * (w[1] - u[1]) - (q[1] - p[1]) * (w[0] - u[0]); if (Math.abs (d) < 1e-6) continue; var f = ((u[0] - p[0]) * (w[1] - u[1]) - (u[1] - p[1]) * (w[0] - u[0])) / d, h = ((u[0] - p[0]) * (q[1] - p[1]) - (u[1] - p[1]) * (q[0] - p[0])) / d; if (f >= 0 && f <= 1 && h >= 0 && h <= 1) j.push ([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); }
  j.forEach (function (p) { if (ki.some (function (q) { return Tav (p, q) < 0.05; })) return; var n = 0; for (var i = 0; i < 180; i++) { var sz = (i + 0.5) * Math.PI / 90; if (Be (p[0] + 0.05 * Math.cos (sz), p[1] + 0.05 * Math.sin (sz))) n++; } if (n > 2 && Math.abs (n - 90) > 2 && n < 178) ki.push (p); });
  return ki;
}
// Sokszögek egyesített határa pontos szakaszokként
function TrHatar (l) {
  var el = [], ki = []; l = l.map (function (e) { return { p: e.p, ly: e.ly, tb: Doboz (e.p, 0.1) }; });
  function Be (x, y) { return l.some (function (e) { return x >= e.tb[0] && x <= e.tb[2] && y >= e.tb[1] && y <= e.tb[3] && Benn ([x, y], e); }); }
  l.forEach (function (e) { [e.p].concat (e.ly || []).forEach (function (g) { g.forEach (function (p, i) { var q = g[(i + 1) % g.length]; if (Tav (p, q) > 1e-3) el.push ([p, q]); }); }); });
  el.forEach (function (e) {
    var p = e[0], q = e[1], h = Tav (p, q), f = [0, 1], nx = -(q[1] - p[1]) / h * 0.02, ny = (q[0] - p[0]) / h * 0.02;
    var tb = [Math.min (p[0], q[0]) - 0.01, Math.min (p[1], q[1]) - 0.01, Math.max (p[0], q[0]) + 0.01, Math.max (p[1], q[1]) + 0.01];
    el.forEach (function (o) { var u = o[0], w = o[1]; if ((u[0] < tb[0] && w[0] < tb[0]) || (u[0] > tb[2] && w[0] > tb[2]) || (u[1] < tb[1] && w[1] < tb[1]) || (u[1] > tb[3] && w[1] > tb[3])) return; var d = (q[0] - p[0]) * (w[1] - u[1]) - (q[1] - p[1]) * (w[0] - u[0]); if (Math.abs (d) > 1e-9) { var a = ((u[0] - p[0]) * (w[1] - u[1]) - (u[1] - p[1]) * (w[0] - u[0])) / d, b = ((u[0] - p[0]) * (q[1] - p[1]) - (u[1] - p[1]) * (q[0] - p[0])) / d; if (a > 0 && a < 1 && b > -1e-6 && b < 1 + 1e-6) f.push (a); } [u, w].forEach (function (r) { if (SzakaszTav (r, p, q) < 0.002) f.push (Math.max (0, Math.min (1, Tav (p, r) / h))); }); });
    f.sort (function (a, b) { return a - b; }); for (var i = 1; i < f.length; i++) { if ((f[i] - f[i - 1]) * h < 0.002) continue; var m = (f[i] + f[i - 1]) / 2, x = p[0] + (q[0] - p[0]) * m, y = p[1] + (q[1] - p[1]) * m; if (Be (x + nx, y + ny) !== Be (x - nx, y - ny)) ki.push ([[p[0] + (q[0] - p[0]) * f[i - 1], p[1] + (q[1] - p[1]) * f[i - 1]], [p[0] + (q[0] - p[0]) * f[i], p[1] + (q[1] - p[1]) * f[i]]]); }
  });
  return ki;
}
// Az épület fő iránya: a leghosszabb összegzett élirány, 90 fokon belül
function TrIrany (l) {
  var o = {}, jo = 0; l.forEach (function (e) { e.p.forEach (function (p, i) { var q = e.p[(i + 1) % e.p.length], h = Tav (p, q); if (h < 0.05) return; var sz = Math.atan2 (q[1] - p[1], q[0] - p[0]) * 180 / Math.PI, k = ((Math.round (sz * 10) / 10) % 90 + 90) % 90; if (k > 45) k -= 90; k = Math.round (k * 10) / 10; o[k] = (o[k] || 0) + h; }); });
  Object.keys (o).forEach (function (k) { if (o[k] > (o[jo] || 0)) jo = Number (k); }); return jo * Math.PI / 180;
}
// Méretláncok az ábra négy oldalán: belül a tereplépcsők, középen az épület törései, kívül a teljes méret. Vissza: { v: vonalak, t: szövegek }
function TrMeretek (r, mm) {
  var ki = { v: [], t: [] }, ir = TrIrany (r.alap), co = Math.cos (ir), si = Math.sin (ir);
  function Be (p) { return [p[0] * co + p[1] * si, -p[0] * si + p[1] * co]; } function Vi (p) { return [p[0] * co - p[1] * si, p[0] * si + p[1] * co]; }
  var kor = Doboz ([].concat.apply ([], r.meglevo.map (function (e) { return e.p.map (Be); })), 0), ep = TrToresek (r.alap).map (Be), eel = [].concat.apply ([], r.alap.map (function (e) { return e.p.map (function (p, i) { return [Be (p), Be (e.p[(i + 1) % e.p.length])]; }); }));
  // tereplépcső: a tervezett felületek töréspontja, amely körül legalább 30 cm a szintkülönbség
  var te = TrToresek (r.terv.filter (function (e) { return e.p.some (function (p) { return p[0] > r.bb[0] && p[0] < r.bb[2] && p[1] > r.bb[1] && p[1] < r.bb[3]; }); })).filter (function (p) {
    var a = Infinity, f = -Infinity; for (var i = 0; i < 16; i++) { var o = r.pont (p[0] + 0.45 * Math.cos (i * Math.PI / 8), p[1] + 0.45 * Math.sin (i * Math.PI / 8)); if (o && (o.k === 1 || o.k === 4)) { a = Math.min (a, o.p); f = Math.max (f, o.p); } } return f - a >= 0.3;
  }).map (Be);
  // a papíron 3,5 mm-nél közelebbi tereplépcsők (támfal két síkja, szegély) egy pontnak számítanak
  var koz = 3.5 * mm;
  // takarás: az oldal felé induló sugár nem érinthet épületet
  function Lathato (p, t, elo) { var m = 1 - t; return !eel.some (function (e) { var a = e[0], b = e[1]; if (Math.abs (a[m] - b[m]) < 1e-6) return false; return [-0.02, 0.02].every (function (d) { var u = p[m] + d; if ((a[m] > u) === (b[m] > u)) return false; return elo * (a[t] + (b[t] - a[t]) * (u - a[m]) / (b[m] - a[m]) - p[t]) > 0.03; }); }); }
  function Vo (p, m, sz) { ki.v.push ({ p: p.map (Vi), sz: sz || [60, 60, 60], mm: m, szagg: 0 }); }
  function Lanc (l, t, elo, tav, teljes, min) {
    tav -= r.elol || 0;
    // t: a kifelé mutató tengely (0: bal-jobb, 1: lent-fent), m: a mérés tengelye
    var m = 1 - t, s = (elo > 0 ? kor[2 + t] : kor[t]) + elo * tav * mm, k = [], utolso = -Infinity; function P (u, w) { return m ? [w, u] : [u, w]; }
    l.map (function (p) { return p[m]; }).sort (function (a, b) { return a - b; }).forEach (function (u) { if (!k.length || u - k[k.length - 1] > (min || 0.05)) k.push (u); else if (k.length > 1 && min) utolso = u; }); if (k.length < 2) return; if (utolso > k[k.length - 1] + 0.05) { if (k.length > 2) k[k.length - 1] = utolso; else k.push (utolso); }
    if (teljes) { if (k.length < 3) return; k = [k[0], k[k.length - 1]]; }
    Vo ([P (k[0] - mm, s), P (k[k.length - 1] + mm, s)], 0.1); var elozo = -Infinity, fent = false;
    k.forEach (function (u, i) {
      Vo ([P (u, s - 1.1 * mm), P (u, s + 1.1 * mm)], 0.1); Vo ([P (u - 0.7 * mm, s - 0.7 * mm), P (u + 0.7 * mm, s + 0.7 * mm)], 0.25);
      if (!i) return; var h = u - k[i - 1], sz = F (h), w = sz.length * 1.05 * mm, x = (u + k[i - 1]) / 2; fent = x - w / 2 < elozo && !fent ? true : false; if (!fent) elozo = x + w / 2 + 0.2 * mm;
      var q = Vi (P (x, s + (m ? -1 : 1) * (fent ? -1.35 : 1.35) * mm)); ki.t.push ({ x: q[0], y: q[1], s: sz, mm: 1.6, h: 'k', sz: [17, 17, 17], f: 0, hat: 1, r: Math.round ((ir * 180 / Math.PI + (m ? 90 : 0)) * 100) / 100 });
    });
  }
  [[1, 1], [1, -1], [0, 1], [0, -1]].forEach (function (o) {
    var t = o[0], elo = o[1]; function Kozel (p) { return elo > 0 ? kor[2 + t] - p[t] : p[t] - kor[t]; }
    // egy pont csak a közelebbi oldalon kap méretet, ha mindkettőről látszik
    function Valogat (l) { return l.filter (function (p) { return Lathato (p, t, elo) && (!Lathato (p, t, -elo) || Kozel (p) <= (kor[2 + t] - kor[t]) / 2); }); }
    Lanc (Valogat (te), t, elo, 3.5, false, koz); Lanc (Valogat (ep), t, elo, 8, false, r.epKoz); if (ep.length) Lanc (ep, t, elo, 12.5, true);
  });
  ki.te = te.length; ki.ep = ep.length; return ki;
}
// A munkalap teljes tartalma: az alaprajz a modell helyén, alatta a metszetek, jobbra a jelmagyarázat és a földtömeg
function TrRajzAdat (r, e, kert) {
  var b = r.bb, lep = kert || TrLeptek (b[2] - b[0], b[3] - b[1]), mm = lep / 1000, meret = TrMeretek (r, mm), kr = [b[0] - TR_KERET * mm, b[1] - TR_KERET * mm, b[2] + TR_KERET * mm, b[3] + TR_KERET * mm], k = [], v = [], t = [], FEK = [17, 17, 17], BAR = [138, 90, 43], PIR = [194, 24, 91], SZU = [205, 205, 205], SAR = [245, 238, 205], musz = TrStilus () === 'muszaki', reszek = [], nul = TrNulla () || 0, zl = TrLepes (r);
  function Sz (x, y, s, m, h, szin, f, hat) { t.push ({ x: x, y: y, s: s, mm: m, h: h || 'b', sz: szin || FEK, f: f ? 1 : 0, hat: hat ? 1 : 0 }); }
  function Vo (p, szin, m, szagg) { v.push ({ p: p, sz: szin, mm: m, szagg: szagg ? 1 : 0 }); }
  function Szin (o) { return o === 20 ? SZU : o === 21 ? SAR : TrSzinRgb (TR_OSZT[o][2]); }
  if (musz) { BAR = [105, 105, 105]; PIR = FEK; }
  // vonalkázás: bevágás balról jobbra emelkedő, feltöltés ritkább, ellenkező irányú vonalakkal
  function Vonalka (g, o, koz) { TrVonalka (g, o === 1 ? 1 : -1, (koz || (o === 1 ? 2 : 3.5)) * mm).forEach (function (p) { Vo (p, FEK, 0.1); }); }
  function Kontur (g, szin, m, szagg) { g.forEach (function (l) { Vo (l.concat ([l[0]]), szin, m, szagg); }); }
  function Resz (x0, y0, x1, y1) { var r0 = reszek.length ? reszek[reszek.length - 1] : { nk: 0, nv: 0, nt: 0 }; reszek.push ({ k: k.slice (r0.nk), v: v.slice (r0.nv), t: t.slice (r0.nt), nk: k.length, nv: v.length, nt: t.length, x0: x0, y0: y0, x1: x1, y1: y1 }); }
  var epulet = null;
  if (!musz) TrFoltok (r).forEach (function (f) { if (f.g.length) k.push ({ sz: Szin (f.o), g: f.g }); });
  else TrFoltok (r, function (d) { return d < -0.2 ? 1 : d > 0.2 ? 2 : 0; }).forEach (function (f) {
    if (!f.g.length || !f.o) return;
    if (f.o === 20) { if (!epulet || SokTer (f.g[0]) > SokTer (epulet)) epulet = f.g[0]; } else if (f.o === 21) Kontur (f.g, [150, 150, 150], 0.1, true); else { Vonalka (f.g, f.o); Kontur (f.g, FEK, 0.18); }
  });
  if (musz) TrHatar (r.alap).forEach (function (p) { Vo (p, FEK, 0.35); });
  var foglalt = []; function Szabad (x, y, w, h) { if (foglalt.some (function (f) { return Math.abs (f[0] - x) < (f[2] + w) / 2 && Math.abs (f[1] - y) < (f[3] + h) / 2; })) return false; foglalt.push ([x, y, w, h]); return true; }
  if (epulet) { var ek = Kozep (epulet), sik = {}, al = null; for (var qi = 0; qi < r.kat.length; qi++) if (r.kat[qi] === 2) { var sk = r.pz[qi].toFixed (2); sik[sk] = (sik[sk] || 0) + 1; if (al == null || sik[sk] > sik[al]) al = sk; } if (Szabad (ek[0], ek[1], 40 * mm, 9 * mm)) { Sz (ek[0], ek[1] + 2 * mm, 'Épület', 3, 'k', FEK, true, true); Sz (ek[0], ek[1] - 2.2 * mm, 'kiemelés jellemző alsó síkja ' + TrJel (Number (al)), 1.8, 'k', FEK, false, true); } }
  // magassági pontok
  var tav = Math.max (5, Math.round (Math.sqrt ((b[2] - b[0]) * (b[3] - b[1]) / 40) / 5) * 5), x, y;
  for (y = b[1] + tav / 2; y < b[3]; y += tav) for (x = b[0] + tav / 2; x < b[2]; x += tav) {
    var q = Math.floor ((y - b[1]) / r.h) * r.nx + Math.floor ((x - b[0]) / r.h); if (isNaN (r.ez[q]) || r.kat[q] !== 1 || !Szabad (x, y, 9 * mm, musz ? 11 * mm : 8 * mm)) continue;
    Vo ([[x - 0.8 * mm, y], [x + 0.8 * mm, y]], FEK, 0.13); Vo ([[x, y - 0.8 * mm], [x, y + 0.8 * mm]], FEK, 0.13); Sz (x, y + 2.3 * mm, TrJel (r.pz[q]), 1.8, 'k', FEK, true, true); Sz (x, y - 2.3 * mm, musz ? '(' + TrJel (r.ez[q]) + ')' : TrJel (r.ez[q]), 1.8, 'k', musz ? FEK : BAR, false, true); if (musz) { var kd = Math.round ((r.pz[q] - r.ez[q]) * 100) / 100; if (Math.abs (kd) >= 0.05) Sz (x, y - 4.8 * mm, (kd > 0 ? '▲ ' : '▼ ') + F (Math.abs (kd)), 1.6, 'k', FEK, false, true); }
  }
  // szintvonalak
  var fel = [];
  [[r.ez, BAR, true, false], [r.pz, FEK, false, true]].forEach (function (a) {
    for (var z = Math.ceil ((r.z0 - nul) / zl) * zl + nul; z <= r.z1; z += zl) { var egesz = Math.abs ((z - nul) - Math.round (z - nul)) < 1e-6; TrSzintvonal (r, a[0], z + 1e-5, a[3]).forEach (function (l) { l = TrRitkit (l, 0.04); if (l.length < 2) return; Vo (l, a[1], musz && !a[2] ? (egesz ? 0.35 : 0.2) : egesz ? 0.25 : 0.13, a[2]); if (VonalHossz (l) > 6) fel.push ([l, z, a[1]]); }); }
  });
  fel.sort (function (p, w) { return VonalHossz (w[0]) - VonalHossz (p[0]); }).slice (0, 60).forEach (function (f) { var p = f[0][Math.floor (f[0].length / 2)]; if (f[0].length === 2) p = [(f[0][0][0] + f[0][1][0]) / 2, (f[0][0][1] + f[0][1][1]) / 2]; if (Szabad (p[0], p[1], 8 * mm, 3.5 * mm)) Sz (p[0], p[1], TrJel (f[1]), 1.6, 'k', f[2], false, true); });
  // metszetvonalak és a metszetek az alaprajz alatt
  meret.v.forEach (function (l) { v.push (l); l.p.forEach (function (p) { kr = [Math.min (kr[0], p[0] - 4 * mm), Math.min (kr[1], p[1] - 4 * mm), Math.max (kr[2], p[0] + 4 * mm), Math.max (kr[3], p[1] + 4 * mm)]; }); }); t = t.concat (meret.t);
  var also = kr[1] - 6 * mm, metsz = [];
  TrMetszetVonal (r).forEach (function (m) {
    var a = m[1][0], c = m[1][1], viz = a[1] === c[1], n = 14.5 * mm; Vo (viz ? [[a[0] - n, a[1]], [c[0] + n, c[1]]] : [[a[0], a[1] - n], [c[0], c[1] + n]], PIR, 0.25, true);
    [[a, -1], [c, 1]].forEach (function (w) { Sz (w[0][0] + (viz ? w[1] * 16.3 * mm : 0), w[0][1] + (viz ? 0 : w[1] * 16.3 * mm), m[0], 3.5, 'k', PIR, true); });
    var L = Tav (a, c), l = TrSzelveny (r, a, c), lo = Infinity, hi = -Infinity;
    l.forEach (function (p) { [p[1], p[2]].forEach (function (z) { if (!isNaN (z)) { lo = Math.min (lo, z); hi = Math.max (hi, z); } }); });
    if (!(hi > -Infinity)) return;
    metsz.push ([a, c, m, L, l, lo, hi]);
  });
  Resz (kr[0], kr[1], kr[2], kr[3]);
  metsz.forEach (function (me) {
    var a = me[0], c = me[1], m = me[2], L = me[3], l = me[4], lo = me[5], hi = me[6], fent = also;
    var z0 = Math.ceil (lo - nul - 1) + nul, z1 = Math.ceil (hi - nul + 0.6) + nul, X = b[0], Y0 = also - 8 * mm - (z1 - z0); function Y (z) { return Y0 + z - z0; }
    Sz (X, also - 3 * mm, m[0] + '–' + m[0] + ' terepmetszet', 3, 'b', PIR, true);
    for (var z = z0; z <= z1 + 1e-6; z++) { Vo ([[X, Y (z)], [X + L, Y (z)]], [190, 190, 190], 0.1); Sz (X - 1.5 * mm, Y (z), TrJel (z), 1.6, 'j', FEK); }
    // elmetszett födémek, falak: halvány folt és egyetlen közös, vékony kontúr; fent a metszet széléig, ott nyitva
    var tet = z1 - 0.2, sze = TrEgyesit (TrElmetszett (r, a, c).map (function (q) { return [q[0], q[1], Math.max (q[2], z0), Math.min (q[3], tet)]; }));
    sze.folt.forEach (function (q) { k.push ({ sz: [240, 240, 240], g: [[[X + q[0], Y (q[2])], [X + q[1], Y (q[2])], [X + q[1], Y (q[3])], [X + q[0], Y (q[3])]]] }); });
    sze.el.forEach (function (q) { if (q[1] === q[3] && Math.abs (q[1] - tet) < 0.02) return; Vo ([[X + q[0], Y (q[1])], [X + q[2], Y (q[3])]], [150, 150, 150], 0.1); });
    // összefüggő szakaszok azonos színnel: épület, bevágás, feltöltés
    var akt2 = null; function Zar () { if (akt2 && akt2.f.length > 1) { var fe = TrRitkit (akt2.f, 0.02), al = TrRitkit (akt2.a, 0.02).reverse (), po = fe.concat (al).filter (function (p, j, w) { var u = w[(j + 1) % w.length]; return Tav (p, u) > 1e-3; }); if (po.length > 2 && SokTer (po) > 0.02) musz ? akt2.o === 2 ? 0 : Vonalka ([po], akt2.o < 0 ? 1 : 2, 1.5) : k.push ({ sz: akt2.o === 2 ? SZU : akt2.o < 0 ? [227, 162, 151] : [157, 193, 221], g: [po] }); } akt2 = null; }
    l.forEach (function (p) { var o = isNaN (p[1]) || isNaN (p[2]) || p[3] === 3 ? 0 : p[3] === 2 ? 2 : p[2] - p[1] < -0.02 ? -1 : p[2] - p[1] > 0.02 ? 1 : 0; if (akt2 && akt2.o !== o) Zar (); if (!o) return; if (!akt2) akt2 = { o: o, f: [], a: [] }; akt2.f.push ([X + p[0], Y (Math.max (p[1], p[2]))]); akt2.a.push ([X + p[0], Y (Math.min (p[1], p[2]))]); }); Zar ();
    [[1, BAR, true], [2, FEK, false]].forEach (function (w) { var sz = []; function Le () { if (sz.length > 1) Vo (TrRitkit (sz, 0.01), w[1], ep ? 0.13 : 0.25, w[2]); sz = []; } var ep = false; l.forEach (function (p) { if (isNaN (p[w[0]])) { Le (); return; } var u = w[0] === 2 && p[3] === 2, pt = [X + p[0], Y (p[w[0]])]; if (u !== ep) { var e = sz[sz.length - 1]; if (u) { Le (); ep = u; if (e) sz.push (e); } else { sz.push (pt); Le (); ep = u; } } sz.push (pt); }); Le (); });
    // a feltöltés és a bevágás széle, ahol a tervezett terep véget ér
    l.forEach (function (p, i) { var q = l[i + 1]; if (!q || isNaN (p[2]) === isNaN (q[2])) return; var w = isNaN (p[2]) ? q : p; if (!isNaN (w[1]) && Math.abs (w[2] - w[1]) > 0.05) Vo ([[X + w[0], Y (w[1])], [X + w[0], Y (w[2])]], FEK, 0.25); });
    Resz (X - 12 * mm, Y0 - 2 * mm, X + L + 2 * mm, fent + 1 * mm); also = Y0 - 10 * mm;
  });
  // cím, jelmagyarázat, földtömeg
  var jx = kr[2] + 10 * mm, jy = b[3], S = 4.2 * mm; Sz (b[0], kr[3] + 6 * mm, 'Tereprendezési terv', 5, 'b', FEK, true); Sz (b[0] + 75 * mm, kr[3] + 6 * mm, 'M = 1:' + lep + (A ('nullaszint') ? '     ±0,00 = ' + A ('nullaszint') : ''), 2.5);
  Sz (jx, jy, 'Jelmagyarázat', 3, 'b', FEK, true); jy -= 6 * mm;
  function Jel (szin, s) { k.push ({ sz: szin, g: [[[jx, jy - 1.4 * mm], [jx + 7 * mm, jy - 1.4 * mm], [jx + 7 * mm, jy + 1.4 * mm], [jx, jy + 1.4 * mm]]] }); Sz (jx + 9 * mm, jy, s, 2); jy -= S; }
  function JelV (szin, szagg, s) { Vo ([[jx, jy], [jx + 7 * mm, jy]], szin, 0.25, szagg); Sz (jx + 9 * mm, jy, s, 2); jy -= S; }
  function JelS (o, s) { var g = [[[jx, jy - 1.4 * mm], [jx + 7 * mm, jy - 1.4 * mm], [jx + 7 * mm, jy + 1.4 * mm], [jx, jy + 1.4 * mm]]]; if (o < 3) Vonalka (g, o, 1.2); Kontur (g, o === 4 ? [150, 150, 150] : FEK, o === 3 ? 0.35 : o === 4 ? 0.1 : 0.18, o === 4); Sz (jx + 9 * mm, jy, s, 2); jy -= S; }
  if (musz) { JelS (1, 'Bevágás, 0,20 m-nél nagyobb'); JelS (2, 'Feltöltés, 0,20 m-nél nagyobb'); if (r.epTer > 1) JelS (3, 'Épület (alaplemez kontúrja)'); if (r.hiany > 1) JelS (4, 'Nincs tervezett terep a modellben'); }
  else { TR_OSZT.forEach (function (o, i) { Jel (TrSzinRgb (o[2]), TrOsztNev (i)); }); if (r.epTer > 1) Jel (SZU, 'Épület'); if (r.hiany > 1) Jel (SAR, 'Nincs tervezett terep'); }
  JelV (BAR, true, 'Meglévő terep, szintvonal ' + F (zl) + ' m-enként'); JelV (FEK, false, 'Tervezett terep'); Sz (jx, jy, musz ? 'Pontoknál: tervezett, (meglévő), ▲ feltöltés vagy ▼ bevágás' : 'Pontoknál fent a tervezett, lent a meglévő szint', 2); jy -= 9 * mm;
  Sz (jx, jy, 'Földtömeg', 3, 'b', FEK, true); jy -= 6 * mm;
  TrSorok (e).forEach (function (s) { Sz (jx, jy, s[0], 2); Sz (jx + 110 * mm, jy, s[1], 2, 'j'); Vo ([[jx, jy - S / 2], [jx + 110 * mm, jy - S / 2]], [190, 190, 190], 0.1); jy -= S; }); jy -= 3 * mm;
  TrMegj (e).forEach (function (s) { var sor = ''; s.split (' ').forEach (function (w) { if ((sor + ' ' + w).length > 82) { Sz (jx, jy, sor, 1.6, 'b', [85, 85, 85]); jy -= 2.8 * mm; sor = w; } else sor = sor ? sor + ' ' + w : w; }); Sz (jx, jy, sor, 1.6, 'b', [85, 85, 85]); jy -= 4 * mm; });
  Resz (0, 0, 0, 0);
  return { nev: 'Tereprendezés', lep: lep, k: k, v: v, t: t, reszek: reszek };
}
var TR_RAJZHIBA = { '#masik_projekt': 'Közben másik projekt nyílt meg, a rajz nem készült el.', '#lap': 'A munkalap nem hozható létre. Csapatmunkában foglald le a munkalapok létrehozásának jogát, vagy küldés/fogadás után próbáld újra.', '#valtas': 'A munkalap nem nyitható meg, ezért semmi nem íródott.', '#rajz': 'A rajz nem készült el, a munkalap tartalma nem változott.', '#attributum': 'A projektben nincs tömör kitöltés vagy folytonos vonaltípus.', '#hibas': 'A rajz adatai hibásak.' };
function TrRajzol () {
  if (!window.MLE.TerepRajz) return Promise.reject (new Error ('A bővítmény régebbi, frissítsd.'));
  return (terepAdat ? Promise.resolve () : TrIndit ()).then (function () {
    var r = terepAdat && TrSzamol (), st = doc.tereprend || {}; if (!r || r.baj || !st.er) throw new Error (r && r.baj || trAll.uzenet || 'A terep nem olvasható.');
    var a = TrRajzAdat (r, st.er, st.er.leptek); delete a.reszek; a.lap = st.lap || '';
    return window.MLE.TerepRajz (projekt + '\n' + JSON.stringify (a));
  }).then (function (v) {
    if (!v || v[0] === '#') { var h = (v || '').split ('|'); throw new Error ((TR_RAJZHIBA[h[0]] || 'A rajz nem készült el.') + (h[1] ? ' (hibakód: ' + h[1] + ')' : '')); }
    v = JSON.parse (v); doc.tereprend.lap = v.lap; Valtozas (true);
    trAll.rajz = (v.uj ? 'Elkészült a „Tereprendezés” munkalap' : 'A „Tereprendezés” munkalap frissült') + ': ' + v.db + ' elem' + (v.reteg ? ', fólia: ' + v.reteg : '') + '.' + (v.hiba ? ' ' + v.hiba + ' elem nem jött létre (hibakód: ' + v.kod + ').' : ''); if (akt === 'tereprend') SzerkRajz ();
  });
}
