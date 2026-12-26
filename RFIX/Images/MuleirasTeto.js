// Környező épületek: tetőidom a geodéziai körvonalból szerkesztve, abból fehér 3D tömeg.
// A tetősíkok azonos hajlásúak, az eresz egy magasságban van: az élgerinc, a vápa és a gerinc a körvonal „egyenes váza”.
// doc.geod.epul = { 'Y|X' (súlypont, m): { tip, parkany, hajlas, forg, orom: [él…], talaj, jova } }
var TT_TIP = [['', 'Nincs megadva'], ['lapos', 'Lapostető'], ['nyereg', 'Nyeregtető'], ['konty', 'Kontytető'], ['fel', 'Félnyeregtető'], ['nem', 'Nem épület']], ttAll = { lista: null, kep: null };

// --- Egyenes váz: a P sokszög (az óramutató járásával ellentétes) élei befelé tolódnak; w[i] = 0 oromfal, 1 eresz. Vissza: élek [[p, q]…] vagy null
function TtVaz (P0, w, mag) {
  // helyi koordinátán, élenként pár század ezreléknyi elforgatással: így nem esik egybe két esemény (párhuzamos falak, azonos gerinc)
  var O = P0[0], P = P0.map (function (p) { return [p[0] - O[0], p[1] - O[1]]; });
  var n = P.length, D = [], N = [], C = [], ki = []; for (var i = 0; i < n; i++) { var a = P[i], b = P[(i + 1) % n], h = Tav (a, b); if (h < 1e-6) return null; var de = (((i * 7919 + 13 + (mag || 0) * (i + 5) * 11) % 31) / 15 - 1) * 2e-5 + 1e-6 * (i % 7), f = Math.atan2 (b[1] - a[1], b[0] - a[0]) + de, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; D[i] = [Math.cos (f), Math.sin (f)]; N[i] = [-D[i][1], D[i][0]]; C[i] = N[i][0] * mx + N[i][1] * my; }
  P = P.map (function (p, i) { var a = (i + n - 1) % n, d = N[a][0] * N[i][1] - N[a][1] * N[i][0]; return Math.abs (d) < 1e-3 ? p : [(C[a] * N[i][1] - C[i] * N[a][1]) / d, (N[a][0] * C[i] - N[i][0] * C[a]) / d]; });
  function Seb (a, b) { var d = N[a][0] * N[b][1] - N[a][1] * N[b][0]; if (Math.abs (d) > 1e-11) return [(w[a] * N[b][1] - w[b] * N[a][1]) / d, (N[a][0] * w[b] - N[b][0] * w[a]) / d]; if (N[a][0] * N[b][0] + N[a][1] * N[b][1] > 0) { var m = Math.max (w[a], w[b]); return [N[a][0] * m, N[a][1] * m]; } return [0, 0]; }
  function Uj (a, b, p, t) { return { a: a, b: b, p: p, t: t, v: Seb (a, b), re: D[a][0] * D[b][1] - D[a][1] * D[b][0] < -1e-11 && D[a][0] * D[b][0] + D[a][1] * D[b][1] > -0.99999 || D[a][0] * D[b][1] - D[a][1] * D[b][0] < -1e-3 }; }
  function Hol (q, t) { return [q.p[0] + q.v[0] * (t - q.t), q.p[1] + q.v[1] * (t - q.t)]; } function Iv (q, p) { if (Tav (q.p, p) > 2e-4) ki.push ([q.p, p]); }
  var sor = [{ t: 0, l: P.map (function (p, i) { return Uj ((i + n - 1) % n, i, p, 0); }) }], db = 0;
  while (sor.length) {
    var G = sor.pop (), l = G.l, t = G.t; if (++db > 40 * n + 200) return null; if (l.length < 2) continue; if (l.length === 2) { Iv (l[0], Hol (l[0], t)); Iv (l[1], Hol (l[1], t)); var p0 = Hol (l[0], t), p1 = Hol (l[1], t); if (Tav (p0, p1) > 2e-4) ki.push ([p0, p1]); continue; }
    var m = l.length, H = l.map (function (q) { return Hol (q, t); }), legj = Infinity, es = null;
    for (var k = 0; k < m; k++) { var k2 = (k + 1) % m, e = l[k].b, d = D[e], len = (H[k2][0] - H[k][0]) * d[0] + (H[k2][1] - H[k][1]) * d[1], se = (l[k2].v[0] - l[k].v[0]) * d[0] + (l[k2].v[1] - l[k].v[1]) * d[1], dt = se < -1e-12 ? Math.max (0, -len / se) : len < -1e-6 ? 0 : Infinity; if (dt < legj) { legj = dt; es = { el: k }; } }
    l.forEach (function (q, k) {
      if (!q.re) return; for (var j = 0; j < m; j++) { var e = l[j].b, j2 = (j + 1) % m; if (e === q.a || e === q.b || j === k || j2 === k) continue; var s = N[e][0] * H[k][0] + N[e][1] * H[k][1] - C[e] - w[e] * t, r = N[e][0] * q.v[0] + N[e][1] * q.v[1] - w[e]; if (r > -1e-9 || s < -1e-7) continue; var dt = Math.max (0, -s / r); if (dt >= legj) continue; var p = Hol (q, t + dt), a = Hol (l[j], t + dt), b = Hol (l[j2], t + dt), u = (p[0] - a[0]) * D[e][0] + (p[1] - a[1]) * D[e][1], hh = (b[0] - a[0]) * D[e][0] + (b[1] - a[1]) * D[e][1]; if (u < -1e-7 || u > hh + 1e-7) continue; legj = dt; es = { cs: k, j: j, e: e, p: p }; }
    });
    if (!es || !isFinite (legj)) return null; t += legj;
    if (es.el != null) { var x = es.el, y = (x + 1) % m, pp = Hol (l[x], t), pq = Hol (l[y], t), P2 = [(pp[0] + pq[0]) / 2, (pp[1] + pq[1]) / 2]; Iv (l[x], P2); Iv (l[y], P2); var u = Uj (l[x].a, l[y].b, P2, t), ujl = l.filter (function (q, i) { return i !== x && i !== y; }); ujl.splice (y === 0 ? ujl.length : x, 0, u); sor.push ({ t: t, l: ujl }); }
    else { var q = l[es.cs]; Iv (q, es.p); function Szel (tol, ig) { var o = []; for (var i = tol; ; i = (i + 1) % m) { o.push (l[i]); if (i === ig) break; } return o; } sor.push ({ t: t, l: [Uj (es.e, q.b, es.p, t)].concat (Szel ((es.cs + 1) % m, es.j)) }); sor.push ({ t: t, l: [Uj (q.a, es.e, es.p, t)].concat (Szel ((es.j + 1) % m, (es.cs + m - 1) % m)) }); }
  }
  // a kiinduló sarkok az eredeti helyükre, vissza a saját koordinátára
  return ki.map (function (v) { return v.map (function (p) { for (var i = 0; i < n; i++) if (Tav (p, P[i]) < 0.003) return P0[i]; return [p[0] + O[0], p[1] + O[1]]; }); }).filter (function (v) { return Tav (v[0], v[1]) > 1e-3; });
}
// Az oromfalas élek: mindkét sarka kiálló, a két szomszéd él szembefut; a rövidebbek előbb, szomszédos él nem lehet mindkettő oromfal
function TtOrom (P, forg) {
  var n = P.length; function V (i) { var a = P[i % n], b = P[(i + 1) % n], h = Tav (a, b); return [(b[0] - a[0]) / h, (b[1] - a[1]) / h, h]; } var j = [], ki = {};
  for (var i = 0; i < n; i++) { var a = V (i + n - 1), b = V (i), c = V (i + 1); if (a[0] * b[1] - a[1] * b[0] > 0.3 && b[0] * c[1] - b[1] * c[0] > 0.3 && a[0] * c[0] + a[1] * c[1] < -0.8) { var d = V (i + n - 2), f = V (i + 2), szarny = d[0] * a[1] - d[1] * a[0] < -0.3 || c[0] * f[1] - c[1] * f[0] < -0.3; j.push ([b[2], i, szarny ? Infinity : Math.max (a[2], c[2])]); } } // kiugró szárny vége: oromfal akkor is, ha a szárny rövid
  j.sort (function (a, b) { return a[0] - b[0]; }); if (n === 4 && forg) j.reverse (); j.forEach (function (x) { if ((n > 4 && x[0] > x[2]) || ki[(x[1] + 1) % n] || ki[(x[1] + n - 1) % n]) return; ki[x[1]] = 1; }); return Object.keys (ki).map (Number);
}
// Tető a körvonalra: { sik: [{ p: [[x, y, z]…], el }], von: a tető élei, mag: gerinc az eresz fölött, orom } vagy { baj }
function TtTeto (kor, b) { var T; for (var i = 0; i < 5; i++) { T = TtTeto1 (kor, b, i); if (!T.baj) break; } return T; }
function TtTeto1 (kor, b, mag0) {
  var P = AvTisztit (AvTer (kor) > 0 ? kor.map (function (p) { return [p[0], p[1]]; }) : kor.map (function (p) { return [p[0], p[1]]; }).reverse ()), n = P.length, tg = Math.tan ((b.hajlas || 35) * Math.PI / 180), ter = AvTer (P);
  if (n < 3) return { baj: 'Hibás körvonal.' }; function Tavz (i, p) { var a = P[i], c = P[(i + 1) % n], h = Tav (a, c); return ((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0])) / h; }
  if (b.tip === 'lapos') return { P: P, sik: [{ p: P.map (function (p) { return [p[0], p[1], 0]; }), el: -1 }], von: [], mag: 0, orom: [] };
  if (b.tip === 'fel') { var s = P.map (function (p, i) { return [Tav (p, P[(i + 1) % n]), i]; }).sort (function (a, c) { return c[0] - a[0]; }), e = s[Math.min (n - 1, b.forg || 0)][1], mz = Math.min.apply (null, P.map (function (p) { return Tavz (e, p); })), z = P.map (function (p) { return (Tavz (e, p) - mz) * tg; }); return { P: P, sik: [{ p: P.map (function (p, i) { return [p[0], p[1], z[i]]; }), el: e }], von: [], mag: Math.max.apply (null, z), orom: [], also: e }; }
  var orom = b.tip === 'nyereg' ? (b.orom || TtOrom (P, b.forg)).filter (function (i) { return i < n; }) : [], w = P.map (function (p, i) { return orom.indexOf (i) >= 0 ? 0 : 1; }); if (orom.length > n - 2) return { baj: 'Túl sok az oromfal.' };
  var v = TtVaz (P, w, mag0); if (!v) return { baj: 'Ebből a körvonalból nem szerkeszthető tető.' };
  var szak = P.map (function (p, i) { return [p, P[(i + 1) % n]]; }).concat (v), lap = GdLapok (szak, 0.004, 0.002), ossz = 0, sik = [], jo = true, mag = 0;
  lap.forEach (function (f) { // a lap ahhoz az ereszhez tartozik, amelyen oldala van
    ossz += f.ter; var el = -1; f.p.forEach (function (p, i) { var q = f.p[(i + 1) % f.p.length], c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (el >= 0 || Tav (p, q) < 0.02) return; for (var j = 0; j < n; j++) if (w[j] && Math.abs (Tavz (j, p)) < 0.006 && Math.abs (Tavz (j, q)) < 0.006 && SzakaszTav (c, P[j], P[(j + 1) % n]) < 0.006) { el = j; break; } });
    if (el < 0) { if (f.ter > 0.05) jo = false; return; } sik.push ({ el: el, p: f.p.map (function (p) { var z = Math.max (0, Tavz (el, p) * tg); if (z < 0.004) z = 0; mag = Math.max (mag, z); return [p[0], p[1], z]; }) });
  });
  // ellenőrzés: a síkok hézag nélkül kiadják az alapterületet, és a közös pontokban egy magasságban találkoznak
  var pont = {}; sik.forEach (function (s) { s.p.forEach (function (p) { var k = Math.round (p[0] * 50) + '|' + Math.round (p[1] * 50); if (pont[k] == null) pont[k] = p[2]; else if (Math.abs (pont[k] - p[2]) > 0.05 * Math.max (1, tg)) jo = false; }); });
  if (!jo || Math.abs (ossz - ter) > 0.003 * ter) return { baj: 'Ebből a körvonalból nem szerkeszthető tető.' };
  return { P: P, sik: sik, von: v, mag: mag, orom: orom };
}
// Zárt test: { cs: [[x, y, z]…], lap: [[csúcs…]…] kívülről nézve az óramutató járásával ellentétesen }
function TtTest (T, alj, eresz) {
  // 1,5 cm-en belül egy csúcs: a síkok közös pontja így biztosan ugyanaz
  var cs = [], lap = []; function K (x, y, z) { for (var i = 0; i < cs.length; i++) if (Math.abs (cs[i][0] - x) < 0.015 && Math.abs (cs[i][1] - y) < 0.015 && Math.abs (cs[i][2] - z) < 0.03) return i; cs.push ([x, y, z].map (function (v) { return Math.round (v * 1e5) / 1e5; })); return cs.length - 1; } function Be (l) { l = l.filter (function (v, i) { return v !== l[(i + l.length - 1) % l.length]; }); if (l.length > 2) lap.push (l); }
  var n = T.P.length, csucs = {}; T.sik.forEach (function (s) { s.p.forEach (function (p) { csucs[Math.round (p[0] * 200) + '|' + Math.round (p[1] * 200) + '|' + Math.round (p[2] * 50)] = p; }); Be (s.p.map (function (p) { return K (p[0], p[1], eresz + p[2]); })); });
  Be (T.P.map (function (p) { return K (p[0], p[1], alj); }).reverse ());
  T.P.forEach (function (a, i) { var b = T.P[(i + 1) % n], h = Tav (a, b), l = [], volt = {}; Object.keys (csucs).forEach (function (k) { var p = csucs[k]; if (SzakaszTav (p, a, b) > 0.006) return; var u = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / h, x = K (p[0], p[1], eresz + p[2]); if (volt[x]) return; volt[x] = 1; l.push ([u, x]); }); l.sort (function (x, y) { return y[0] - x[0]; }); Be ([K (a[0], a[1], alj), K (b[0], b[1], alj)].concat (l.map (function (x) { return x[1]; }))); });
  var el = {}, zart = true; lap.forEach (function (f) { f.forEach (function (v, i) { var k = v + '|' + f[(i + 1) % f.length]; if (el[k]) zart = false; el[k] = 1; }); }); Object.keys (el).forEach (function (k) { var q = k.split ('|'); if (!el[q[1] + '|' + q[0]]) zart = false; }); return { cs: cs, lap: lap, zart: zart };
}

// --- Az épületek listája --------------------------------------------------------------------------------------------------------
function TtLista () {
  if (ttAll.lista) return ttAll.lista; var st = Gd (), sz = [], korny = st.korny == null ? 50 : Number (st.korny), tb = st.telek ? Doboz (st.telek, korny) : null;
  GdElemek ().forEach (function (e) { if (e.t !== 'v' || GdSzer (e) !== 'epulet') return; e.p.forEach (function (p, i) { var q = e.p[i + 1] || (e.zart ? e.p[0] : null); if (q) sz.push ([p, q]); }); });
  var l = (sz.length ? GdLapok (sz) : []).map (function (x) { var m = AvBelso ({ p: x.p, ly: [] }), t = GdTelkek ().filter (function (y) { return BelulVan (m, y.p); })[0], k = Kozep (x.p); return { p: x.p, ter: x.ter, mag: m, k: k, az: Math.round (k[0]) + '|' + Math.round (k[1]), hrsz: t ? t.hrsz : '', sajat: !!(t && st.telek && BelulVan (m, st.telek)) }; }).filter (function (x) { return !tb || x.p.some (function (p) { return p[0] >= tb[0] && p[0] <= tb[2] && p[1] >= tb[1] && p[1] <= tb[3]; }); });
  // bal felülről soronként számozva, a terv állásában
  l.forEach (function (x) { x.m = st.tr ? GdBe (x.k) : x.k; }); l.sort (function (a, b) { return Math.round ((b.m[1] - a.m[1]) / 15) || a.m[0] - b.m[0]; }); l.forEach (function (x, i) { x.n = 'É' + (i + 1); }); return ttAll.lista = l;
}
function TtAdat (x) { var o = Gd ().epul || {}; return o[x.az] || {}; }
function TtBecsles (x) { var n = AvTisztit (x.p).length; return { tip: x.ter < 25 ? 'lapos' : x.ter > 600 ? 'lapos' : n > 12 ? 'konty' : 'nyereg', parkany: x.ter < 25 ? 2.5 : 3.5, hajlas: 35 }; }
// A terep a talajnál, ±0,00-hoz mérve: a legközelebbi magassági pontok átlaga; ha nincs, 0
function TtTalaj (x) { var a = TtAdat (x), b = AvBalti (); if (a.talaj != null && a.talaj !== '') return Number (a.talaj); if (!isFinite (b)) return 0; var l = ttAll.mag = ttAll.mag || [].concat.apply ([], GdElemek ().map (function (e) { return e.t === 'v' ? e.p.filter (function (p) { return p[2] > 60; }) : e.z > 60 ? [[e.x, e.y, e.z]] : []; })), k = l.map (function (p) { return [Tav (p, x.k), p[2]]; }).filter (function (p) { return p[0] < 40; }).sort (function (u, v) { return u[0] - v[0]; }).slice (0, 3); return k.length ? Math.round ((k.reduce (function (s, p) { return s + p[1]; }, 0) / k.length - b) * 100) / 100 : 0; }
function TtKesz () { // a megadott tetejű épületek a terv rendszerében
  return TtLista ().map (function (x) { var a = TtAdat (x); if (!a.tip || a.tip === 'nem') return null; var T = TtTeto (x.p.map (function (p) { return Gd ().tr ? GdBe (p) : p; }), a); return { x: x, a: a, T: T }; }).filter (Boolean);
}
// Rajz a geodéziai alaprajzra: kerület, gerinc és élek, lejtésnyíl, felirat; az ellenőrizetlen szaggatott
function TtRajz (r, b, kepre) {
  var mm = r.mm; TtKesz ().forEach (function (o) {
    var T = o.T; if (T.baj || !T.P.some (function (p) { return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]; })) return; var sz = o.a.jova ? [30, 30, 30] : [120, 120, 120]; r.Zart (T.P, 0.3, { sz: sz }); T.von.forEach (function (v) { r.Vo (v, 0.15, { sz: sz, szagg: !o.a.jova }); });
    T.sik.forEach (function (s) { if (s.el < 0 || o.a.tip === 'lapos') return; var a = T.P[s.el], c = T.P[(s.el + 1) % T.P.length], h = Tav (a, c), nx = (c[1] - a[1]) / h, ny = -(c[0] - a[0]) / h, k = AvBelso ({ p: s.p, ly: [] }); if (SokTer (s.p) < 60 * mm * mm) return; var L = 2.2 * mm, v = [k[0] + nx * L, k[1] + ny * L], u = [k[0] - nx * L, k[1] - ny * L]; r.Vo ([u, v], 0.1, { sz: sz }); r.Vo ([[v[0] - (nx + ny * 0.5) * 0.9 * mm, v[1] - (ny - nx * 0.5) * 0.9 * mm], v, [v[0] - (nx - ny * 0.5) * 0.9 * mm, v[1] - (ny + nx * 0.5) * 0.9 * mm]], 0.1, { sz: sz }); });
    var q = AvBelso ({ p: T.P, ly: [] }), t = { lapos: 'lapostető', nyereg: 'nyeregtető', konty: 'kontytető', fel: 'félnyeregtető' }[o.a.tip] + (o.a.tip === 'lapos' ? '' : ' ' + F (o.a.hajlas || 35, 0) + '°'); if (!kepre && SokTer (T.P) > 250 * mm * mm) r.Sz (q[0], q[1], t + (o.a.jova ? '' : ' (becsült)'), 1.5, { hat: 1, sz: sz });
  });
}
function TtFriss () { ttAll = { lista: null, kep: null }; gdAll.kep = null; }
function TtBeir (az, k, v) { var st = Gd (), o = st.epul = st.epul || {}, a = o[az] = o[az] || {}; if (k === 'jova') a.jova = v; else { if (k === 'tip') { a.tip = v; delete a.orom; delete a.forg; if (!a.parkany) a.parkany = 3.5; if (!a.hajlas) a.hajlas = 35; } else { var n = Szam (v); if (k === 'talaj' && String (v).trim () === '') delete a.talaj; else if (isFinite (n)) a[k] = k === 'hajlas' ? Math.max (3, Math.min (75, n)) : k === 'parkany' ? Math.max (1, Math.min (100, n)) : n; } } ttAll.kep = gdAll.kep = null; Valtozas (true); }
function TtKep () {
  if (ttAll.kep) return ttAll.kep; var r = GdRajz (500, true), l = TtLista (), W = r.b[2] - r.b[0]; r.mm = W / 330; l.forEach (function (x) { var p = Gd ().tr ? GdBe (x.mag) : x.mag, a = TtAdat (x); r.t.push ({ x: p[0], y: p[1] + 2.4 * r.mm, s: x.n, mm: 2.8, h: 'k', sz: a.jova ? [30, 110, 60] : a.tip ? [170, 100, 0] : [180, 30, 30], f: 1, hat: 1, r: 0 }); });
  var x0 = { k: r.k, v: r.v, t: r.t, x0: r.b[0], y0: r.b[1], x1: r.b[2], y1: r.b[3] }, c = TrKirajzol (x0, Math.min (40, 2200 / Math.max (W, r.b[3] - r.b[1])), r.mm); return ttAll.kep = { src: c.toDataURL ('image/png'), b: r.b };
}
// --- 3D tömegek -------------------------------------------------------------------------------------------------------------------
function TtModell () {
  if (!window.MLE.Tomegek) return Promise.reject (new Error ('A bővítmény régebbi, frissítsd.')); if (!GdJo ()) return Promise.reject (new Error ('Előbb hagyd jóvá a telket és az illesztést a Geodézia nézetben.')); var l = TtKesz (), jo = [], rossz = [];
  l.forEach (function (o) { if (o.T.baj) { rossz.push (o.x.n); return; } var z = TtTalaj (o.x), t = TtTest (o.T, z - 1, z + Number (o.a.parkany || 3.5)); if (t.zart) jo.push ({ cs: t.cs, lap: t.lap }); else rossz.push (o.x.n); }); if (!jo.length) return Promise.reject (new Error ('Nincs olyan épület, amelynek a teteje meg van adva.'));
  return window.MLE.Tomegek (projekt + '\n' + JSON.stringify ({ l: jo })).then (function (v) { if (!v || v[0] === '#') { var h = (v || '').split ('|'); throw new Error (({ '#masik_projekt': 'Közben másik projekt nyílt meg.', '#reteg': 'A Morph eszköz alapbeállítású fóliája rejtett vagy zárolt. Kapcsold be, vagy állíts be másikat.', '#valtas': 'Az alaprajz nem nyitható meg, semmi nem készült.' }[h[0]] || 'A tömegek nem készültek el, a modell nem változott.') + (h[1] ? ' (hibakód: ' + h[1] + ')' : '')); } v = JSON.parse (v); gdAll.jo = v.db + ' épülettömeg a modellben' + (v.torolt ? ', az előző ' + v.torolt + ' helyett' : '') + '. Fólia: ' + v.reteg + '.' + (v.hiba ? ' ' + v.hiba + ' nem jött létre (hibakód: ' + v.kod + ').' : '') + (rossz.length ? ' Kimaradt: ' + rossz.join (', ') + '.' : ''); SzerkRajz (); });
}
// --- Nézet --------------------------------------------------------------------------------------------------------------------------
function TtSzerk () {
  var h = '<div class="lapfej"><h1>Környező épületek</h1><div class="jog">' + JogHtml ('Tetőidom a geodéziai körvonalból szerkesztve, abból egyszerű fehér tömeg. A körvonal a földmérőé, a tető fajtáját, a párkánymagasságot és a hajlást te adod meg. 281/2024. (IX. 30.) 1. melléklet 3.2.1.') + '</div></div>'; if (gdAll.fut) return h + '<p>A fájl olvasása…</p>';
  if (gdAll.jo) h += '<div class="uzi">' + Esc (gdAll.jo) + '</div>'; if (gdAll.uzenet) h += '<div class="uzi figy">' + Esc (gdAll.uzenet) + '</div>'; if (!GdElemek ().length) return h + '<p>Előbb olvasd be a geodéziát a Geodézia nézetben.</p>'; var l = TtLista (); if (!l.length) return h + '<p>A megadott környezetben nincs zárt épületkörvonal. A Geodézia nézetben állítsd be, melyik fólia a meglévő épület, és mekkora a környezet.</p>';
  var van = l.filter (function (x) { var a = TtAdat (x); return a.tip && a.tip !== 'nem'; }), nem = van.filter (function (x) { return !TtAdat (x).jova; }).length, ures = l.filter (function (x) { return !TtAdat (x).tip; }).length;
  h += '<div class="gsor">' + (ures ? '<button data-m="ttbecsles" title="Az alaprajz és a méret alapján javasol; mindet ellenőrizni kell">Javaslat a hiányzókra (' + ures + ')</button>' : '') + '<button class="' + (van.length && GdJo () ? 'fo' : '') + '" data-m="ttmodell"' + (van.length && GdJo () ? '' : ' disabled') + ' title="Morph tömegek a Morph eszköz alapbeállítású fóliájára; frissítéskor csak a sajátjait cseréli">3D tömegek a modellbe</button></div>';
  if (!GdJo ()) h += '<p class="halv">A 3D-hez előbb hagyd jóvá a telket és az illesztést a Geodézia nézetben.</p>'; if (nem) h += '<div class="uzi figy">' + nem + ' épület teteje még nincs ellenőrizve; ezek a rajzon szaggatottak, „becsült” felirattal.</div>';
  h += '<img id="ttTerkep" alt="Környező épületek tetőidoma" style="width:100%;border:1px solid var(--vonal);cursor:pointer" src="' + TtKep ().src + '"><p class="halv">Nyeregtetőnél a fal vonalára kattintva az oromfal és az eresz cserélhető. A tetőidom a Geodézia munkalapra és az EOV DXF-be is bekerül.</p>';
  h += '<table class="t"><tr><th></th><th>Hrsz.</th><th class="j">Terület</th><th>Tető</th><th class="j">Párkány</th><th class="j">Hajlás</th><th class="j">Talaj</th><th class="j">Gerinc</th><th>Ellenőrizve</th></tr>' + l.map (function (x) {
    var a = TtAdat (x), jo = a.tip && a.tip !== 'nem', T = jo ? TtTeto (x.p, a) : null; function Be (k, v, w) { return '<input data-tt="' + k + '" data-k="' + x.az + '" value="' + Esc (String (v == null ? '' : v).replace ('.', ',')) + '" style="width:' + (w || 46) + 'px">'; }
    return '<tr><td><b>' + x.n + '</b></td><td>' + Esc (x.hrsz || '–') + (x.sajat ? ' <span class="halv">saját telek</span>' : '') + '</td><td class="j">' + F (x.ter, 0) + ' m²</td><td><select data-tt="tip" data-k="' + x.az + '" style="width:auto">' + TT_TIP.map (function (t) { return '<option value="' + t[0] + '"' + ((a.tip || '') === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join ('') + '</select>' + (a.tip === 'fel' || a.tip === 'nyereg' && T && T.P && T.P.length === 4 ? ' <button data-m="ttforg" data-k="' + x.az + '" title="Gerinc, illetve lejtés elfordítása">↻</button>' : '') + (T && T.baj ? '<br><span class="valassz">' + Esc (T.baj) + '</span>' : '') + '</td>' + (jo ? '<td class="j">' + Be ('parkany', a.parkany) + ' m</td><td class="j">' + (a.tip === 'lapos' ? '–' : Be ('hajlas', a.hajlas) + '°') + '</td><td class="j">' + Be ('talaj', TtTalaj (x)) + '</td><td class="j">' + (T.baj ? '–' : '+' + F (Number (a.parkany) + T.mag) + ' m') + '</td><td><input type="checkbox" data-tt="jova" data-k="' + x.az + '"' + (a.jova ? ' checked' : '') + '></td>' : '<td colspan="5"></td>') + '</tr>';
  }).join ('') + '</table><p class="halv">Párkány és gerinc a talajtól, a talaj a ±0,00-tól mérve; ha a felmérésben van magassági pont, onnan jön. A tető minden síkja azonos hajlású, eresztúlnyúlás nélkül.</p>'; return h;
}
function TtJavaslat () { var st = Gd (), o = st.epul = st.epul || {}; TtLista ().forEach (function (x) { if (!(o[x.az] || {}).tip) o[x.az] = TtBecsles (x); }); ttAll.kep = gdAll.kep = null; Valtozas (true); }
document.addEventListener ('click', function (ev) {
  if (ev.target.id !== 'ttTerkep' || !ttAll.kep) return; var r = ev.target.getBoundingClientRect (), b = ttAll.kep.b, p = [b[0] + (ev.clientX - r.left) / r.width * (b[2] - b[0]), b[3] - (ev.clientY - r.top) / r.height * (b[3] - b[1])], legj = Math.max (0.4, (b[2] - b[0]) / 120), jo = null;
  TtKesz ().forEach (function (o) { if (o.a.tip !== 'nyereg' || o.T.baj && !o.T.P) return; o.T.P.forEach (function (a, i) { var d = SzakaszTav (p, a, o.T.P[(i + 1) % o.T.P.length]); if (d < legj) { legj = d; jo = [o, i]; } }); }); if (!jo) return;
  var o = jo[0], l = o.T.orom.slice (), i = l.indexOf (jo[1]), regi = o.a.orom; if (i >= 0) l.splice (i, 1); else l.push (jo[1]); o.a.orom = l; if (TtTeto (o.T.P, o.a).baj) { if (regi) o.a.orom = regi; else delete o.a.orom; Allapot ('Így nem szerkeszthető tető.', true); return; } o.a.jova = false; ttAll.kep = gdAll.kep = null; Valtozas (true);
});
