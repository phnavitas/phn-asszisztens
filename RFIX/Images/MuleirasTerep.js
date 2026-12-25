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
  var c = h * h;
  for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
    var x = bb[0] + (i + 0.5) * h, y = bb[1] + (j + 0.5) * h, k = j * nx + i, e = Felso (me, x, y); if (e == null) continue;
    r.ez[k] = e; r.ter += c; r.z0 = Math.min (r.z0, e); r.z1 = Math.max (r.z1, e);
    var a = Itt (alap, x, y);
    if (a.length) { var az = Math.min.apply (null, a.map (function (s) { return s.z0; })); r.kat[k] = 2; r.epTer += c; if (e > az) r.epKi += (e - az) * c; else r.epFel += (az - e) * c; r.pz[k] = az; continue; }
    // födémen lévő föld (tetőkert, ültetőláda) nem a terep: ilyenkor a födém alatti tervezett felület számít
    var lap = Itt (belso, x, y).filter (function (s) { return s.z0 > e + 0.3; }), t = null, fent = false;
    te.map (function (m) { return m.z (x, y); }).concat (Itt (burk, x, y).map (function (s) { return Math.abs (s.z1 - e) < 4 ? s.z1 : null; })).forEach (function (v) {
      if (v == null) return; if (lap.some (function (s) { return s.z1 <= v + 0.05; })) { fent = true; return; } if (t == null || v > t) t = v;
    });
    if (fent) r.fodemen += c;
    if (t == null) {
      r.kat[k] = 3; r.hiany += c;
      // terasz, földszinti lemez tervezett terep nélkül: a fölötte lévő első födém aljáig kérdéses a feltöltés
      var fo = belso.length ? Itt (belso, x, y).filter (function (s) { return s.z0 > e; }).sort (function (a, b) { return a.z0 - b.z0; })[0] : null; if (fo && fo.z0 < e + 4) { r.hianyFod += c; r.hianyM3 += (fo.z0 - e) * c; }
      continue;
    }
    var d = t - e; r.kat[k] = 1; r.pz[k] = t; r.z0 = Math.min (r.z0, t); r.z1 = Math.max (r.z1, t);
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
// Alaprajz: színezés, szintvonalak, magassági pontok; m = képpont méterenként, a keret 3 m
function TrAbra (r, m) {
  var ke = 3, b = r.bb, W = b[2] - b[0] + 2 * ke, H = b[3] - b[1] + 2 * ke, v = TrVaszon (W * m, H * m), c = v[0], g = v[1], bet = Math.max (9, m * 0.62);
  function X (x) { return (x - b[0] + ke) * m; } function Y (y) { return (b[3] + ke - y) * m; }
  var kep = document.createElement ('canvas'); kep.width = r.nx; kep.height = r.ny; var kg = kep.getContext ('2d'), id = kg.createImageData (r.nx, r.ny);
  var sz = TR_OSZT.map (function (o) { return [1, 3, 5].map (function (i) { return parseInt (o[2].substr (i, 2), 16); }); });
  for (var j = 0; j < r.ny; j++) for (var i = 0; i < r.nx; i++) {
    var k = j * r.nx + i, q = ((r.ny - 1 - j) * r.nx + i) * 4, s = null; if (isNaN (r.ez[k])) continue;
    if (r.kat[k] === 2) s = [205, 205, 205]; else if (r.kat[k] === 3) s = (i + j) % 6 < 2 ? [214, 206, 160] : [250, 246, 225];
    else { var d = r.pz[k] - r.ez[k]; for (var o = 0; o < TR_OSZT.length; o++) if (d >= TR_OSZT[o][0] && d < TR_OSZT[o][1]) { s = sz[o]; break; } }
    if (s) { id.data[q] = s[0]; id.data[q + 1] = s[1]; id.data[q + 2] = s[2]; id.data[q + 3] = 255; }
  }
  kg.putImageData (id, 0, 0); g.imageSmoothingEnabled = false; g.drawImage (kep, X (b[0]), Y (b[1] + r.ny * r.h), r.nx * r.h * m, r.ny * r.h * m);
  // szintvonalak: meglévő szaggatott barna, tervezett folytonos fekete
  var lep = TrLepes (r), nul = TrNulla () || 0, felirat = [];
  [[r.ez, '#8a5a2b', [m * 0.5, m * 0.35], false], [r.pz, '#111111', [], true]].forEach (function (t) {
    for (var z = Math.ceil ((r.z0 - nul) / lep) * lep + nul; z <= r.z1; z += lep) {
      var egesz = Math.abs ((z - nul) - Math.round (z - nul)) < 1e-6; g.strokeStyle = t[1]; g.lineWidth = Math.max (0.7, m * (egesz ? 0.1 : 0.05)); g.setLineDash (t[2]);
      TrSzintvonal (r, t[0], z + 1e-5, t[3]).forEach (function (l) {
        g.beginPath (); l.forEach (function (p, n) { if (n) g.lineTo (X (p[0]), Y (p[1])); else g.moveTo (X (p[0]), Y (p[1])); }); g.stroke ();
        if (VonalHossz (l) > 6) felirat.push ([l, z, t[1]]);
      });
    }
  });
  g.setLineDash ([]);
  // feliratok a leghosszabbakkal kezdve, egymást nem takarva
  var foglalt = []; g.font = bet + 'px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  function Szabad (x, y, w, h) { if (foglalt.some (function (f) { return Math.abs (f[0] - x) < (f[2] + w) / 2 && Math.abs (f[1] - y) < (f[3] + h) / 2; })) return false; foglalt.push ([x, y, w, h]); return true; }
  function Ir (t, x, y, szin, vast) { g.font = (vast ? 'bold ' : '') + bet + 'px Arial, sans-serif'; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = bet * 0.28; g.strokeText (t, x, y); g.fillStyle = szin; g.fillText (t, x, y); }
  // magassági pontok 10 m-enként: fent a tervezett, alatta a meglévő szint
  var tav = Math.max (5, Math.round (Math.sqrt ((b[2] - b[0]) * (b[3] - b[1]) / 40) / 5) * 5);
  for (var y = b[1] + tav / 2; y < b[3]; y += tav) for (var x = b[0] + tav / 2; x < b[2]; x += tav) {
    var kk = Math.floor ((y - b[1]) / r.h) * r.nx + Math.floor ((x - b[0]) / r.h); if (isNaN (r.ez[kk]) || r.kat[kk] !== 1) continue;
    var px = X (x), py = Y (y); if (!Szabad (px, py, bet * 3.4, bet * 3)) continue;
    g.strokeStyle = '#111'; g.lineWidth = Math.max (0.7, m * 0.05); g.beginPath (); g.moveTo (px - bet * 0.3, py); g.lineTo (px + bet * 0.3, py); g.moveTo (px, py - bet * 0.3); g.lineTo (px, py + bet * 0.3); g.stroke ();
    Ir (TrJel (r.pz[kk]), px, py - bet * 0.95, '#111', true); Ir (TrJel (r.ez[kk]), px, py + bet * 0.95, '#8a5a2b');
  }
  felirat.sort (function (p, q) { return VonalHossz (q[0]) - VonalHossz (p[0]); }).slice (0, 60).forEach (function (f) { var p = f[0][Math.floor (f[0].length / 2)], t = TrJel (f[1]); if (Szabad (X (p[0]), Y (p[1]), bet * 3, bet * 1.3)) Ir (t, X (p[0]), Y (p[1]), f[2]); });
  // metszetek helye
  TrMetszetVonal (r).forEach (function (q) {
    var a = q[1][0], e = q[1][1], viz = a[1] === e[1]; g.strokeStyle = '#c2185b'; g.lineWidth = Math.max (1, m * 0.09); g.setLineDash ([m * 1.6, m * 0.4, m * 0.2, m * 0.4]); g.beginPath (); g.moveTo (X (a[0]), Y (a[1])); g.lineTo (X (e[0]), Y (e[1])); g.stroke (); g.setLineDash ([]);
    [[a, -1], [e, 1]].forEach (function (w) { g.font = 'bold ' + bet * 1.6 + 'px Arial, sans-serif'; g.fillStyle = '#c2185b'; g.fillText (q[0], X (w[0][0]) + (viz ? w[1] * m * 1.4 : 0), Y (w[0][1]) - (viz ? 0 : w[1] * m * 1.4)); });
  });
  // lépték
  var lh = W > 60 ? 10 : 5, lx = ke * m, ly = (H - 0.9) * m; g.fillStyle = '#111'; g.fillRect (lx, ly, lh * m, m * 0.18); g.font = bet + 'px Arial, sans-serif'; g.fillText ('0', lx, ly - bet * 0.7); g.fillText (lh + ' m', lx + lh * m, ly - bet * 0.7);
  return c;
}
// Terepmetszet: 1:1 arányban, barna szaggatott a meglévő, fekete a tervezett; piros a bevágás, kék a feltöltés
function TrMetszet (r, q, m) {
  var a = q[1][0], e = q[1][1], L = Tav (a, e), n = Math.ceil (L / (r.h * 0.7)), l = [], lo = Infinity, hi = -Infinity;
  for (var i = 0; i <= n; i++) { var t = i / n, x = a[0] + (e[0] - a[0]) * t, y = a[1] + (e[1] - a[1]) * t, ix = Math.min (r.nx - 1, Math.floor ((x - r.bb[0]) / r.h)), iy = Math.min (r.ny - 1, Math.floor ((y - r.bb[1]) / r.h)), k = iy * r.nx + ix; l.push ([t * L, r.ez[k], r.pz[k], r.kat[k]]); [r.ez[k], r.pz[k]].forEach (function (z) { if (!isNaN (z)) { lo = Math.min (lo, z); hi = Math.max (hi, z); } }); }
  if (!(hi > -Infinity)) return null;
  lo = Math.floor (lo) - 0.5; hi = Math.ceil (hi) + 0.5; var bal = 4, v = TrVaszon ((L + bal + 2) * m, (hi - lo + 2) * m), g = v[1], bet = Math.max (9, m * 0.62);
  function X (s) { return (s + bal) * m; } function Y (z) { return (hi - z + 1.3) * m; }
  g.font = bet + 'px Arial, sans-serif'; g.textBaseline = 'middle';
  for (var z = Math.ceil (lo - (TrNulla () || 0)) + (TrNulla () || 0); z <= hi; z++) { g.strokeStyle = '#ddd'; g.lineWidth = 1; g.beginPath (); g.moveTo (X (0), Y (z)); g.lineTo (X (L), Y (z)); g.stroke (); g.fillStyle = '#555'; g.textAlign = 'right'; g.fillText (TrJel (z), X (0) - m * 0.4, Y (z)); }
  l.forEach (function (p, i) { if (!i || isNaN (p[1]) || isNaN (p[2]) || p[3] === 3) return; var d = p[2] - p[1]; g.fillStyle = p[3] === 2 ? '#cfcfcf' : d < 0 ? '#e3a297' : '#9dc1dd'; g.fillRect (X (l[i - 1][0]), Math.min (Y (p[1]), Y (p[2])), X (p[0]) - X (l[i - 1][0]) + 0.6, Math.abs (Y (p[1]) - Y (p[2]))); });
  [[1, '#8a5a2b', [m * 0.5, m * 0.3]], [2, '#111', []]].forEach (function (s) { g.strokeStyle = s[1]; g.lineWidth = Math.max (1, m * 0.09); g.setLineDash (s[2]); g.beginPath (); var toll = false; l.forEach (function (p) { if (isNaN (p[s[0]])) { toll = false; return; } if (toll) g.lineTo (X (p[0]), Y (p[s[0]])); else g.moveTo (X (p[0]), Y (p[s[0]])); toll = true; }); g.stroke (); });
  g.setLineDash ([]); g.fillStyle = '#c2185b'; g.textAlign = 'left'; g.font = 'bold ' + bet * 1.4 + 'px Arial, sans-serif'; g.fillText (q[0] + '–' + q[0] + ' terepmetszet', X (0), m * 0.8);
  return v[0];
}

// --- Eredmény -------------------------------------------------------------------------------------------------------------------------
// A mentett eredmény a doc.tereprend.er: számok és képek, így a műleírás a modell újraolvasása nélkül is elkészül
function TrKesz () {
  var r = TrSzamol (); if (r.baj) return r;
  var f = TrSzamol (0.7), st = doc.tereprend = doc.tereprend || {}, m = Math.min (24, 1900 / (r.bb[2] - r.bb[0] + 6), 1900 / (r.bb[3] - r.bb[1] + 6)), e = {};
  ['ter', 'be', 'fel', 'terBe', 'terFel', 'ter02', 'ter05', 'epTer', 'epKi', 'epFel', 'hiany', 'hianyFod', 'hianyM3', 'fodemen'].forEach (function (k) { e[k] = Math.round (r[k] * 10) / 10; });
  e.elt = Math.max (Math.abs (f.be - r.be), Math.abs (f.fel - r.fel), Math.abs (f.epKi - r.epKi)); e.maxBe = r.maxBe ? r.maxBe.d : 0; e.maxFel = r.maxFel ? r.maxFel.d : 0;
  e.lep = TrLepes (r); e.W = r.bb[2] - r.bb[0] + 6; e.H = r.bb[3] - r.bb[1] + 6; e.ideje = new Date ().toISOString (); e.nulla = TrNulla ();
  function Kep (c, s) { return { src: c.toDataURL ('image/png'), w: c.width, h: c.height, m: s }; }
  e.kep = Kep (TrAbra (r, m), m); e.metszet = TrMetszetVonal (r).map (function (q) { var c = TrMetszet (r, q, Math.min (24, 1900 / (Tav (q[1][0], q[1][1]) + 6))); if (!c) return null; var k = Kep (c, 0); k.L = Tav (q[1][0], q[1][1]) + 6; return k; }).filter (Boolean);
  st.er = e; return e;
}
function TrM3 (v) { return F (Math.round (v), 0) + ' m³'; } function TrM2 (v) { return F (Math.round (v), 0) + ' m²'; }
function TrSorok (e) {
  var l = [['Vizsgált terület', TrM2 (e.ter)], ['Bevágás a terepen', TrM3 (e.be) + ' (' + TrM2 (e.terBe) + ', legfeljebb ' + F (-e.maxBe) + ' m)'], ['Feltöltés a terepen', TrM3 (e.fel) + ' (' + TrM2 (e.terFel) + ', legfeljebb ' + F (e.maxFel) + ' m)']];
  if (e.epTer > 1) l.push (['Földkiemelés az épület alatt', TrM3 (e.epKi) + ' (' + TrM2 (e.epTer) + ')']); if (e.epFel > 1) l.push (['Feltöltés az épület alatt', TrM3 (e.epFel)]);
  var ki = e.be + e.epKi, be = e.fel + e.epFel; l.push (['Kitermelt föld összesen', TrM3 (ki)], ['Szükséges feltöltés összesen', TrM3 (be)], [ki >= be ? 'Elszállítandó, tömör térfogatban' : 'Pótlandó, tömör térfogatban', TrM3 (Math.abs (ki - be))]);
  l.push (['0,20 m-nél nagyobb változás', TrM2 (e.ter02)], ['0,50 m-nél nagyobb változás', TrM2 (e.ter05)]);
  return l;
}
function TrMegj (e) {
  var l = ['A térfogatok tömör (bolygatatlan) földre értendők, lazulás nélkül.', 'Az épület alatti kiemelés az alaplemez aljáig, függőleges fallal számolva; a munkagödör rézsűje, az alapok és a szerelőbeton nincs benne.', 'A burkolatok tervezett felső síkjáig számol, a rétegrend alatti tükör kiemelése nincs benne.'];
  if (e.hiany > 0.01 * e.ter) l.push (TrM2 (e.hiany) + ' területen nincs tervezett terep a modellben, ez kimaradt a számításból (az ábrán sárga sávos).' + (e.hianyFod > 5 ? ' Ebből ' + TrM2 (e.hianyFod) + ' fölött terasz vagy földszinti lemez van: ha alatta feltöltés készül, az további kb. ' + TrM3 (e.hianyM3) + '.' : ''));
  return l;
}
// A műleírás fejezete
function TrBlokkok () {
  var e = (doc.tereprend || {}).er, b = []; if (!e) return [P (Hanyzik ('futtasd a Projekt / Tereprendezés számítást'))];
  var ki = e.be + e.epKi, be = e.fel + e.epFel;
  b.push (P ('A tereprendezés a meglévő és a tervezett terep háromdimenziós modelljének összevetésével készült. A telek terepén ' + TrM3 (e.be) + ' bevágás és ' + TrM3 (e.fel) + ' feltöltés szükséges' + (e.epTer > 1 ? ', az épület alatt ' + TrM3 (e.epKi) + ' földkiemelés' : '') + '. A legnagyobb bevágás ' + F (-e.maxBe) + ' m, a legnagyobb feltöltés ' + F (e.maxFel) + ' m. ' + (ki > be ? 'A helyben fel nem használt föld ' + TrM3 (ki - be) + '.' : 'A hiányzó föld ' + TrM3 (be - ki) + ', ezt pótolni kell.')));
  b.push ({ t: 'kep', src: e.kep.src, w: e.kep.w, h: e.kep.h, s: 'Tereprendezés: piros a bevágás, kék a feltöltés, szürke az épület. Szaggatott vonal a meglévő, folytonos a tervezett szintvonal ' + F (e.lep) + ' m-enként.' });
  b.push (T (null, TrSorok (e), [52, 48], ['f']));
  e.metszet.forEach (function (k, i) { b.push ({ t: 'kep', src: k.src, w: k.w, h: k.h, s: ['A–A', 'B–B'][i] + ' terepmetszet' }); });
  return b.concat (TrMegj (e).map (function (x) { return P (x); }));
}

// --- Felület ------------------------------------------------------------------------------------------------------------------------------
var TR_LISTAK = [['terepmind', 'terep'], ['zonak', 'zónák'], ['fodemek', 'födémek'], ['szintkotak', 'szintkóták']];
function TrIndit () {
  if (!window.MLE.GeometriaResz) return Promise.resolve ();
  var futas = ++trAll.futas, uj = {}, i = 0; trAll.fut = true; trAll.uzenet = ''; trAll.halad = ''; if (akt === 'tereprend') SzerkRajz ();
  function Halad (s) { trAll.halad = s; if ($ ('trHalad')) $ ('trHalad').textContent = s; }
  function Adag (k, cim, tol) { return futas !== trAll.futas ? Promise.resolve () : window.MLE.GeometriaResz (k + '|' + tol).then (function (j) { j = JSON.parse (j); uj[k] = (uj[k] || []).concat (j.elemek); Halad (cim + (j.kov < 0 ? '' : ' ' + j.kov + ' / ' + j.ossz)); return Szunet ().then (function () { return j.kov < 0 ? null : Adag (k, cim, j.kov); }); }); }
  function Kov () { if (futas !== trAll.futas || i >= TR_LISTAK.length) return Promise.resolve (); var x = TR_LISTAK[i++]; return Adag (x[0], x[1], 0).then (Kov); }
  return Kov ().then (function () { if (futas !== trAll.futas) return; uj.terepmind = uj.terepmind.filter (function (t) { return t.p3 && t.p3.length > 2; }); terepAdat = uj; Halad ('számolás'); return Szunet ().then (Szunet).then (function () { if (futas === trAll.futas) TrUjra (); }); })
    .catch (function () { if (futas === trAll.futas) { terepAdat = null; trAll.uzenet = 'A terep adatai nem olvashatók a modellből.'; } }).then (function () { if (futas !== trAll.futas) return; trAll.fut = false; if (akt === 'tereprend') SzerkRajz (); });
}
// Szerep vagy metszethely változása után; a mentett eredmény csak jó számításnál cserélődik
function TrUjra () { trAll.uzenet = ''; if (!terepAdat) return; if (!terepAdat.terepmind.length) { trAll.uzenet = 'Nincs terepháló a modellben.'; return; } var e = TrKesz (); if (e.baj) trAll.uzenet = e.baj + ' Állítsd be a fóliák szerepét.'; MemoTorol (); Valtozas (); }
function TrSzerk () {
  var st = doc.tereprend || {}, e = st.er, h = '<div class="lapfej"><h1>Tereprendezés</h1><div class="jog">' + JogHtml ('A meglévő és a tervezett 3D terep összevetése. TÉKA 63. § (1)–(3), (7). A modellt nem módosítja. Segédlet, a tervező felelősségét nem váltja ki.') + '</div></div>';
  if (trAll.fut) return h + '<p>A modell olvasása: <span id="trHalad">' + Esc (trAll.halad) + '</span></p><p class="halv">Közben dolgozhatsz az Archicadben.</p>';
  if (trAll.uzenet) h += '<div class="uzi figy">' + Esc (trAll.uzenet) + '</div>';
  h += '<div class="gsor"><button class="' + (terepAdat ? '' : 'fo') + '" data-m="trujra">' + (e || terepAdat ? 'Újraszámolás a modellből' : 'Számítás indítása') + '</button>' + (e ? '<button class="fo" data-m="trpdf">Tereprendezési terv, PDF…</button><button data-m="trfej">' + (Benne ('tereprendezes') ? 'Fejezet megnyitása' : 'Beteszem a műleírásba') + '</button><button data-m="trasvany" title="A „Kitermelt föld mennyisége” mezőbe írja">Kitermelt föld átírása az ásványi nyersanyaghoz</button><span class="halv">' + new Date (e.ideje).toLocaleString ('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</span>' : '') + '</div>';
  if (terepAdat && terepAdat.terepmind.length) {
    h += '<h2>Melyik fólia melyik terep?</h2><table class="t"><tr><th>Fólia</th><th class="j">Hálók</th><th class="j">Terület</th><th class="j">Szintek</th><th>Szerep</th></tr>' + TrForrasok ().map (function (x) {
      return '<tr><td>' + Esc (x.lay) + (x.h.fo ? '' : ' <span class="valassz">másolat, ' + F (Math.sqrt (x.h.dx * x.h.dx + x.h.dy * x.h.dy), 0) + ' m-rel arrébb; a tervre tolva</span>') + (x.rejtett ? ' <span class="halv">(rejtett fólia)</span>' : '') + '</td><td class="j">' + x.l.length + '</td><td class="j">' + TrM2 (x.ter) + '</td><td class="j">' + TrJel (x.z0) + ' … ' + TrJel (x.z1) + '</td><td><span class="vag">' + Object.keys (TR_SZEREP).map (function (s) { return '<button data-m="trszerep" data-k="' + Esc (x.k) + '" data-s="' + s + '" class="' + (x.szerep === s ? 'akt' : '') + '">' + TR_SZEREP[s] + '</button>'; }).join ('') + '</span></td></tr>';
    }).join ('') + '</table><p class="halv">Több egymás fölötti háló közül a legfelső számít. A számítás a meglévő terep területére terjed ki. A tervezett terephez a kültéri burkolatok födémei is hozzátartoznak.</p>';
  }
  if (e) {
    h += '<h2>Földtömeg</h2><table class="t">' + TrSorok (e).map (function (s) { return '<tr><td>' + Esc (s[0]) + '</td><td class="j">' + Esc (s[1]) + '</td></tr>'; }).join ('') + '</table><ul class="halv">' + TrMegj (e).map (function (x) { return '<li>' + Esc (x) + '</li>'; }).join ('') + '<li>Sűrűbb ráccsal újraszámolva az eltérés legfeljebb ' + F (e.elt, 0) + ' m³.</li></ul>';
    h += '<h2>Alaprajz</h2><div class="gsor">' + TR_OSZT.map (function (o, i) { return '<span class="halv"><span style="display:inline-block;width:14px;height:10px;border:1px solid #999;background:' + o[2] + '"></span> ' + TrOsztNev (i) + '</span>'; }).join ('') + '</div><img alt="Tereprendezési alaprajz" style="width:100%;border:1px solid var(--vonal)" src="' + e.kep.src + '">';
    h += '<h2>Terepmetszetek</h2>' + (terepAdat ? '<div class="gsor"><label>A–A helye <input type="range" min="2" max="98" data-tr="m1" value="' + (st.m1 != null ? st.m1 : 50) + '"></label><label>B–B helye <input type="range" min="2" max="98" data-tr="m2" value="' + (st.m2 != null ? st.m2 : 50) + '"></label></div>' : '') + e.metszet.map (function (k) { return '<img alt="Terepmetszet" style="width:100%;border:1px solid var(--vonal);margin-bottom:8px" src="' + k.src + '">'; }).join ('');
  }
  return h;
}
function TrOsztNev (i) { var o = TR_OSZT[i]; return i === 0 ? '2 m-nél mélyebb bevágás' : i === TR_OSZT.length - 1 ? '2 m fölötti feltöltés' : i === 4 ? '±0,20 m-en belül' : i < 4 ? '−' + F (-o[0]) + ' … −' + F (-o[1]) + ' m' : '+' + F (o[0]) + ' … +' + F (o[1]) + ' m'; }
// Külön A3-as terv, valódi méretarányban
function TrPdf () {
  var e = doc.tereprend.er; if (!e) return Promise.reject (new Error ('nincs'));
  return Konyvtar ('pdfmake.js').then (function () { return Konyvtar ('vfs_fonts.js'); }).then (PdfBetu).then (function (betu) {
    var MM = 72 / 25.4, LEP = [50, 100, 200, 250, 500, 1000, 2000, 5000], d = PdfAlap (betu, 'Tereprendezési terv', []), nul = A ('nullaszint');
    function Lep (w, h, W, H) { return LEP.filter (function (x) { return W * 1000 / x <= w && H * 1000 / x <= h; })[0] || 10000; }
    // az adatok az ábra mellé vagy alá kerülnek, amelyikkel nagyobb a méretarány
    var mell = Lep (285, 240, e.W, e.H), alul = Lep (388, 200, e.W, e.H), alatta = alul < mell, lep = Math.min (mell, alul);
    function Sor (l) { return { table: { widths: [14, 'auto'], body: l }, layout: { hLineWidth: function () { return 0; }, vLineWidth: function () { return 0; }, paddingTop: function () { return 1.2; }, paddingBottom: function () { return 1.2; } } }; }
    function Sz (t) { return { text: t, fontSize: 7.5 }; } function Vn (szin, szagg) { return { canvas: [{ type: 'line', x1: 0, y1: 5, x2: 14, y2: 5, lineWidth: 1, lineColor: szin, dash: szagg ? { length: 3 } : undefined }] }; }
    var osz = TR_OSZT.map (function (o, i) { return [{ text: ' ', fontSize: 5, fillColor: o[2] }, Sz (TrOsztNev (i))]; }).concat ([[{ text: ' ', fontSize: 5, fillColor: '#cdcdcd' }, Sz ('Épület')]], e.hiany > 1 ? [[{ text: ' ', fontSize: 5, fillColor: '#efe6b4' }, Sz ('Nincs tervezett terep')]] : [], [[Vn ('#8a5a2b', true), Sz ('Meglévő szintvonal, ' + F (e.lep) + ' m-enként')], [Vn ('#111111'), Sz ('Tervezett szintvonal')], [Sz (' +'), Sz ('Pontoknál fent a tervezett, lent a meglévő szint')]]);
    var fel = Math.ceil (osz.length / 2), jelm = [{ text: 'Jelmagyarázat', bold: true, fontSize: 10, margin: [0, 0, 0, 3] }, alatta ? { columns: [Sor (osz.slice (0, fel)), Sor (osz.slice (fel))], columnGap: 8 } : Sor (osz)];
    var proj = [{ text: A ('targy') || A ('tevekenyseg') || '', bold: true, fontSize: 10 }, { text: [A ('cim'), A ('hrsz') ? 'hrsz. ' + A ('hrsz') : ''].filter (Boolean).join (', '), fontSize: 9, margin: [0, 2, 0, 2] }, { text: 'Építtető: ' + (A ('epitteto') || '–'), fontSize: 9 }, { text: 'Kelt: ' + Kelt (), fontSize: 9, margin: [0, 0, 0, 8] }];
    var tomeg = [{ text: 'Földtömeg', bold: true, fontSize: 10, margin: [0, 0, 0, 3] }, { table: { widths: ['auto', '*'], body: TrSorok (e).map (function (s) { return [{ text: s[0], fontSize: 7.5 }, { text: s[1], fontSize: 7.5, alignment: 'right' }]; }) }, layout: { hLineWidth: function () { return 0.4; }, vLineWidth: function () { return 0; }, hLineColor: function () { return '#cccccc'; }, paddingTop: function () { return 1; }, paddingBottom: function () { return 1; } } }];
    var megj = [{ ul: TrMegj (e), fontSize: 7, color: '#555555' }], fej = { columns: [{ width: 'auto', text: 'Tereprendezési terv', fontSize: 17, bold: true, color: doc.stilus.szin }, { width: '*', text: 'M = 1:' + lep + (nul ? '     ±0,00 = ' + nul : ''), fontSize: 10, margin: [14, 7, 0, 0] }], margin: [0, 0, 0, 5] }, abra = { image: e.kep.src, width: e.W * 1000 / lep * MM };
    d.pageSize = 'A3'; d.pageOrientation = 'landscape'; d.pageMargins = [15 * MM, 12 * MM, 15 * MM, 12 * MM]; delete d.header; delete d.footer; d.defaultStyle.lineHeight = 1.05;
    d.content = alatta ? [fej, abra, { columns: [{ width: '*', stack: proj.concat (megj) }, { width: '*', stack: tomeg }, { width: '*', stack: jelm }], columnGap: 9 * MM, margin: [0, 6, 0, 0] }]
      : [{ columns: [{ width: '*', stack: [fej, abra] }, { width: 88 * MM, stack: proj.concat (tomeg, [{ text: ' ', fontSize: 6 }], jelm, [{ text: ' ', fontSize: 6 }], megj) }], columnGap: 8 * MM }];
    var ml = e.metszet.length ? Lep (388, 115, Math.max.apply (null, e.metszet.map (function (k) { return k.L; })), Math.max.apply (null, e.metszet.map (function (k) { return k.L * k.h / k.w; }))) : 0;
    e.metszet.forEach (function (k, i) { if (!i) d.content.push ({ text: 'Terepmetszetek     M = 1:' + ml, fontSize: 12, bold: true, color: doc.stilus.szin, pageBreak: 'before', margin: [0, 0, 0, 8] }); d.content.push ({ image: k.src, width: k.L * 1000 / ml * MM, margin: [0, 0, 0, 14] }); });
    return pdfMake.createPdf (d).getBase64 ();
  });
}
