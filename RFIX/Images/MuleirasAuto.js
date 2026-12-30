// PHN Asszisztens – automatikus tervek: kitűzés, terület és beépítés, földkiemelés. Csak olvas, a rajz külön munkalapra kerül.
// Közös menet: modelladat (terepAdat) → AV_TERV[id].szamol () → vektoros rajz → kép, PDF-lap, munkalap. A tereprendezés a MuleirasTerep.js-ben van.
var avAll = { uzenet: {}, rajz: {}, er: {} }; // er: az eredmény a képekkel; nem kerül a mentett fájlba, megnyitáskor újraszámol
var AV_TERV = {}; // azonosító → { cim, ref, fajl, leiras, szamol, beall }
var AV_FEK = [17, 17, 17], AV_SZU = [150, 150, 150];
function AvAll (id) { doc.auto = doc.auto || {}; return doc.auto[id] = doc.auto[id] || {}; }

// --- Geometria --------------------------------------------------------------------------------------------------------------
function AvTer (l) { var t = 0; l.forEach (function (p, i) { var q = l[(i + 1) % l.length]; t += p[0] * q[1] - q[0] * p[1]; }); return t / 2; }
// Felesleges pontok nélkül: a szomszédokat összekötő egyenestől 5 mm-nél közelebbi és a 2 cm-nél sűrűbb pontok kimaradnak
function AvTisztit (l) {
  var k = l.filter (function (p, i) { return Tav (p, l[(i + l.length - 1) % l.length]) > 0.02; }), valt = true;
  while (valt && k.length > 3) { valt = false; for (var i = 0; i < k.length; i++) { if (SzakaszTav (k[i], k[(i + k.length - 1) % k.length], k[(i + 1) % k.length]) < 0.005) { k.splice (i, 1); valt = true; break; } } }
  return k;
}
// Alakzatok ({ p, ly }) egyesítésének zárt határai: [{ p, ter }], a külső pozitív, a lyuk negatív területű
function AvGyuruk (l) {
  var sz = TrHatar (l), be = l.map (function (e) { return { p: e.p, ly: e.ly, tb: Doboz (e.p, 0.1) }; }), kezd = {}, ki = [];
  function Be (x, y) { return be.some (function (e) { return x >= e.tb[0] && x <= e.tb[2] && y >= e.tb[1] && y <= e.tb[3] && Benn ([x, y], e); }); }
  function K (p) { return Math.round (p[0] * 200) + '|' + Math.round (p[1] * 200); }
  // irányítás: a belső mindig balra; a kétszer szereplő szakasz csak egyszer kell
  var volt = {}; sz = sz.map (function (s) { var p = s[0], q = s[1], h = Tav (p, q), x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2; return Be (x - (q[1] - p[1]) / h * 0.02, y + (q[0] - p[0]) / h * 0.02) ? s : [q, p]; }).filter (function (s) { var k = K (s[0]) + '>' + K (s[1]); if (volt[k] || K (s[0]) === K (s[1])) return false; return volt[k] = true; });
  sz.forEach (function (s, i) { var k = K (s[0]); (kezd[k] = kezd[k] || []).push (i); });
  function Kov (q) { // a kerekítés miatt a szomszédos rácspontokban is keres
    var a = Math.round (q[0] * 200), b = Math.round (q[1] * 200), l = []; for (var i = -1; i < 2; i++) for (var j = -1; j < 2; j++) l = l.concat (kezd[(a + i) + '|' + (b + j)] || []); return l;
  }
  var hasznalt = {};
  sz.forEach (function (s, i) {
    if (hasznalt[i]) return; var g = [s[0]], most = i;
    for (var kor = 0; kor < sz.length + 5; kor++) {
      hasznalt[most] = 1; var a = sz[most][0], b = sz[most][1]; if (Tav (b, g[0]) < 0.012 && g.length > 2) break;
      g.push (b); var ir = Math.atan2 (b[1] - a[1], b[0] - a[0]), jo = null, legj = -9;
      Kov (b).forEach (function (n) { if (hasznalt[n]) return; var u = sz[n], f = Math.atan2 (u[1][1] - u[0][1], u[1][0] - u[0][0]) - ir; while (f > Math.PI) f -= 2 * Math.PI; while (f <= -Math.PI + 1e-9) f += 2 * Math.PI; if (f > legj) { legj = f; jo = n; } });
      if (jo == null) break; most = jo;
    }
    g = AvTisztit (g); if (g.length > 2) ki.push ({ p: g, ter: AvTer (g) });
  });
  return ki.sort (function (a, b) { return Math.abs (b.ter) - Math.abs (a.ter); });
}
// Külső körvonalak, a keskeny belső hézagok (fal és helyiség között) nélkül; a valódi udvar lyuk marad
function AvKorvonal (l, udvar) {
  var g = AvGyuruk (l), kul = g.filter (function (x) { return x.ter > 1; }).map (function (x) { return { p: x.p, ly: [], ter: x.ter }; });
  if (udvar) g.forEach (function (x) { if (x.ter > -udvar) return; var k = kul.filter (function (u) { return BelulVan (x.p[0], u.p); })[0]; if (k) { k.ly.push (x.p); k.ter += x.ter; } });
  // egy másik körvonalon belüli darab nem külön épület
  return kul.filter (function (u) { return !kul.some (function (v) { return v !== u && v.ter > u.ter && BelulVan (Kozep (u.p), v.p) && u.p.every (function (p) { return BelulVan (p, v.p) || v.p.some (function (q, i) { return SzakaszTav (p, q, v.p[(i + 1) % v.p.length]) < 0.02; }); }); }); });
}
// A falak téglalapként jönnek, ezért két fal külső sarkában egy falvastagságnyi négyzet hiányzik: domború – homorú – domború
// sarokhármas, mindkét oldala falvastagságnyi. Ilyenkor a két külső sík metszéspontja a valódi sarok. A körvonal belseje balra van.
function AvSarok (k, vtg) {
  k = k.slice (); function Ker (a, b, c) { return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); } function Vast (h) { return vtg.some (function (v) { return h > v - 0.06 && h < v + 0.13; }); }
  var bal = AvTer (k) > 0 ? 1 : -1; if (!vtg.length) return k; if (bal < 0) return k; // udvarnál a hiány a belső oldalon nem látszik
  for (var i = 0; i < k.length && k.length > 5;) {
    var n = k.length, p = k[(i + n - 1) % n], a = k[i], b = k[(i + 1) % n], c = k[(i + 2) % n], q = k[(i + 3) % n], h1 = Tav (a, b), h2 = Tav (b, c);
    if (h1 < 0.65 && h2 < 0.65 && Vast (h1) && Vast (h2) && Ker (p, a, b) > 0 && Ker (a, b, c) < 0 && Ker (b, c, q) > 0) {
      var ux = a[0] - p[0], uy = a[1] - p[1], wx = c[0] - q[0], wy = c[1] - q[1], d = ux * wy - uy * wx, hu = Math.sqrt (ux * ux + uy * uy), hw = Math.sqrt (wx * wx + wy * wy);
      if (Math.abs (d) > 0.5 * hu * hw) { var t = ((q[0] - a[0]) * wy - (q[1] - a[1]) * wx) / d, x = [a[0] + ux * t, a[1] + uy * t]; if (t > 0 && Tav (x, b) < 0.95) { k = k.filter (function (r) { return r !== a && r !== b && r !== c; }); k.splice (Math.min (i, k.length), 0, x); i = 0; continue; } }
    }
    i++;
  }
  return k;
}
// Egyenes falsíkból kiálló vagy abba bemélyedő apró maradék (0,15 m² alatt): ha előtte és utána ugyanaz az egyenes fut tovább, kimarad
function AvBukko (k) {
  k = k.slice (); for (var valt = true; valt && k.length > 5;) { valt = false; for (var i = 0; i < k.length && !valt; i++) for (var d = 2; d <= 5 && d < k.length - 2; d++) {
    var n = k.length, e = k[(i + n - 1) % n], a = k[i], b = k[(i + d) % n], u = k[(i + d + 1) % n], h = Tav (e, u), pt = []; if (h < 0.3 || Tav (a, b) > 1.2 || SzakaszTav (a, e, u) > 0.015 || SzakaszTav (b, e, u) > 0.015) continue;
    for (var j = 0; j <= d; j++) pt.push (k[(i + j) % n]); if (SokTer (pt) > 0.15) continue; k = k.filter (function (p) { return pt.indexOf (p) < 0; }); valt = true; break; } }
  return k;
}
// Sok, egymáshoz hézagosan illeszkedő alakzat (falak, helyiségek) közös körvonala. Rácson záródnak be a 16 cm-nél kisebb hézagok,
// utána minden él visszakerül a hozzá legközelebbi valódi síkra, így a sarkok a modell pontos sarkai. udvar: ennél nagyobb lyuk marad (m²)
// vekony: az ennél keskenyebb kiálló rész (erkélyelválasztó fal, pillérfal) nem tartozik a tömeghez (m)
function AvTomeg (l, udvar, vekony) {
  l = l.filter (function (e) { return e.p && e.p.length > 2; }); if (!l.length) return [];
  // a rács az épület fő irányában áll, különben a ferde sarkok letöredeznének
  var ir = terepAdat && terepAdat.av ? terepAdat.av.ir || 0 : 0; if (Math.abs (ir) < 0.001) return AvTomegRacs (l, udvar, vekony);
  var co = Math.cos (ir), si = Math.sin (ir); function Be (p) { return [p[0] * co + p[1] * si, -p[0] * si + p[1] * co]; } function Vi (p) { return [p[0] * co - p[1] * si, p[0] * si + p[1] * co]; }
  return AvTomegRacs (l.map (function (e) { return { p: e.p.map (Be), ly: (e.ly || []).map (function (g) { return g.map (Be); }), v: e.v }; }), udvar, vekony).map (function (k) { return { p: k.p.map (Vi), ly: k.ly.map (function (g) { return g.map (Vi); }), ter: k.ter }; });
}
function AvTomegRacs (l, udvar, vekony) {
  var b = Doboz ([].concat.apply ([], l.map (function (e) { return e.p; })), 0.4), h = Math.max (0.04, Math.sqrt ((b[2] - b[0]) * (b[3] - b[1]) / 1500000)), nx = Math.ceil ((b[2] - b[0]) / h), ny = Math.ceil ((b[3] - b[1]) / h), n = nx * ny, m = new Uint8Array (n), R0 = Math.max (1, Math.round (0.08 / h)), i, j, k;
  l.forEach (function (e) { var g = [e.p].concat (e.ly || []), bb = Doboz (e.p, 0), j1 = Math.min (ny - 1, Math.ceil ((bb[3] - b[1]) / h)); for (var j = Math.max (0, Math.floor ((bb[1] - b[1]) / h)); j <= j1; j++) { var y = b[1] + (j + 0.5) * h, x = []; g.forEach (function (q) { q.forEach (function (p, i) { var w = q[(i + 1) % q.length]; if ((p[1] > y) !== (w[1] > y)) x.push (p[0] + (w[0] - p[0]) * (y - p[1]) / (w[1] - p[1])); }); }); x.sort (function (u, v) { return u - v; }); for (var i = 0; i + 1 < x.length; i += 2) for (var c = Math.max (0, Math.ceil ((x[i] - b[0]) / h - 0.5)); c < nx && b[0] + (c + 0.5) * h <= x[i + 1]; c++) m[j * nx + c] = 1; } });
  function Hizlal (a, v, R1) { var R = R1 || R0, o = new Uint8Array (a), i, j, d; for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) if (a[j * nx + i] === v) for (d = -R; d <= R; d++) if (i + d >= 0 && i + d < nx) o[j * nx + i + d] = v; var o2 = new Uint8Array (o); for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) if (o[j * nx + i] === v) for (d = -R; d <= R; d++) if (j + d >= 0 && j + d < ny) o2[(j + d) * nx + i] = v; return o2; }
  var d1 = Hizlal (m, 1), be = new Uint8Array (n).fill (1), volt = new Uint8Array (n);
  for (k = 0; k < n; k++) { if (d1[k] || volt[k]) continue; var sor = [k], q = 0, kint = false; volt[k] = 1; while (q < sor.length) { var u = sor[q++], x = u % nx; if (!x || x === nx - 1 || u < nx || u >= n - nx) kint = true; [x > 0 ? u - 1 : -1, x < nx - 1 ? u + 1 : -1, u - nx, u + nx].forEach (function (w) { if (w >= 0 && w < n && !d1[w] && !volt[w]) { volt[w] = 1; sor.push (w); } }); } if (kint || (udvar && sor.length * h * h > udvar)) sor.forEach (function (w) { be[w] = 0; }); }
  be = Hizlal (be, 0); if (vekony) { var V = Math.max (1, Math.round (vekony / 2 / h)); be = Hizlal (Hizlal (be, 0, V), 1, V); } function C (x, y) { return x >= 0 && y >= 0 && x < nx && y < ny && be[y * nx + x]; }
  // határélek, a belső balra; sarkos érintkezésnél a legbalrább fordulás
  var el = {}, db = 0; function El (x0, y0, x1, y1) { var a = y0 * (nx + 1) + x0; (el[a] = el[a] || []).push ([x0, y0, x1, y1]); db++; }
  for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) if (C (i, j)) { if (!C (i, j - 1)) El (i, j, i + 1, j); if (!C (i + 1, j)) El (i + 1, j, i + 1, j + 1); if (!C (i, j + 1)) El (i + 1, j + 1, i, j + 1); if (!C (i - 1, j)) El (i, j + 1, i, j); }
  var gy = []; Object.keys (el).forEach (function (a) { while (el[a] && el[a].length) { var e = el[a].pop (), g = [[e[0], e[1]]], ex = e[0], ey = e[1]; for (;;) { if (e[2] === ex && e[3] === ey) break; g.push ([e[2], e[3]]); var kv = el[e[3] * (nx + 1) + e[2]]; if (!kv || !kv.length) break; var t = 0; if (kv.length > 1) { var dx = e[2] - e[0], dy = e[3] - e[1]; if (dx * (kv[1][3] - kv[1][1]) - dy * (kv[1][2] - kv[1][0]) > 0) t = 1; } e = kv.splice (t, 1)[0]; } if (g.length > 3) gy.push (g.map (function (p) { return [b[0] + p[0] * h, b[1] + p[1] * h]; })); } });
  // a modell élei, amelyekre a körvonal visszakerül
  var sik = []; l.forEach (function (e) { [e.p].concat (e.ly || []).forEach (function (g) { g.forEach (function (p, i) { var w = g[(i + 1) % g.length], t = Tav (p, w); if (t > 0.05) sik.push ([p, w, (w[0] - p[0]) / t, (w[1] - p[1]) / t, t]); }); }); });
  var vtg = []; l.forEach (function (e) { if (e.v > 0 && vtg.indexOf (e.v) < 0) vtg.push (e.v); });
  function Illeszt (g) {
    var t = 0, legt = -1; g.forEach (function (p, i) { var v = Tav (p, g[0]); if (v > legt) { legt = v; t = i; } }); var s = TrRitkit (g.slice (0, t + 1), h * 1.6).slice (0, -1).concat (TrRitkit (g.slice (t).concat ([g[0]]), h * 1.6).slice (0, -1)); if (s.length < 3) return s;
    s = s.filter (function (p, i) { return SzakaszTav (p, s[(i + s.length - 1) % s.length], s[(i + 1) % s.length]) > h * 0.8; }); if (s.length < 3) return s;
    var e = s.map (function (p, i) { // az élhez a legközelebbi, vele közel párhuzamos valódi sík
      var q = s[(i + 1) % s.length], t = Tav (p, q), ux = (q[0] - p[0]) / t, uy = (q[1] - p[1]) / t, k = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], jo = null, legj = Infinity, tur = Math.min (0.35, 0.03 + h * 1.6 / t);
      sik.forEach (function (v) { if (Math.abs (ux * v[3] - uy * v[2]) > tur) return; var d = Math.abs ((k[0] - v[0][0]) * v[3] - (k[1] - v[0][1]) * v[2]); if (d > 0.09) return; var a = (p[0] - v[0][0]) * v[2] + (p[1] - v[0][1]) * v[3], c = (q[0] - v[0][0]) * v[2] + (q[1] - v[0][1]) * v[3], fed = Math.min (v[4], Math.max (a, c)) - Math.max (0, Math.min (a, c)); if (fed < Math.min (t, v[4]) * 0.4) return; var j = d - Math.min (1, fed / t) * 0.03; if (j < legj) { legj = j; jo = v; } });
      return jo ? { p: jo[0], ux: jo[2], uy: jo[3], jo: true, t: t, veg: q } : { p: p, ux: ux, uy: uy, t: t, veg: q };
    }), ki = [];
    // a rács miatt letört sarok rövid, valódi síkhoz nem illő éle kimarad: a két szomszéd síkja metszi egymást
    var e2 = e.filter (function (x, i) { var a = e[(i + e.length - 1) % e.length], c = e[(i + 1) % e.length]; return x.jo || x.t > 0.45 || !a.jo || !c.jo || Math.abs (a.ux * c.uy - a.uy * c.ux) < 0.2; }); if (e2.length > 2) e = e2;
    function Vet (p, v) { var t = (p[0] - v.p[0]) * v.ux + (p[1] - v.p[1]) * v.uy; return [v.p[0] + v.ux * t, v.p[1] + v.uy * t]; }
    e.forEach (function (c, i) { var a = e[(i + e.length - 1) % e.length], p = a.veg, d = a.ux * c.uy - a.uy * c.ux; if (Math.abs (d) > 0.08) { var t = ((c.p[0] - a.p[0]) * c.uy - (c.p[1] - a.p[1]) * c.ux) / d, x = [a.p[0] + a.ux * t, a.p[1] + a.uy * t]; if (Tav (x, p) < 0.5) { ki.push (x); return; } } var q1 = Vet (p, a), q2 = Vet (p, c); ki.push (q1); if (Tav (q1, q2) > 0.02) ki.push (q2); });
    return AvTisztit (AvBukko (AvSarok (AvTisztit (ki), vtg)));
  }
  var kesz = gy.map (function (g) { return { g: g, ter: AvTer (g) }; }).filter (function (g) { return Math.abs (g.ter) > 1; }).map (function (g) { var p = Illeszt (g.g); return { p: p, ter: p.length > 2 ? AvTer (p) : 0, ly: [] }; }), kul = kesz.filter (function (g) { return g.ter > 1; }).sort (function (x, y) { return y.ter - x.ter; });
  kesz.forEach (function (g) { if (g.ter >= 0) return; var k = kul.filter (function (u) { return BelulVan (g.p[0], u.p); }).pop (); if (k) { k.ly.push (g.p); k.ter += g.ter; } });
  return kul;
}
// Szakaszok zárt sokszöggé fűzése (telekhatár külön vonalakból)
function AvFuz (szak) {
  var l = szak.map (function (s) { return s.slice (); }), ki = [];
  while (l.length) {
    var v = l.shift ().slice (), valt = true;
    while (valt && Tav (v[0], v[v.length - 1]) > 0.02) { valt = false; for (var i = 0; i < l.length; i++) { var s = l[i], veg = v[v.length - 1], a = Tav (s[0], veg) < 0.02 ? s : Tav (s[s.length - 1], veg) < 0.02 ? s.slice ().reverse () : null; if (!a) continue; v = v.concat (a.slice (1)); l.splice (i, 1); valt = true; break; } }
    if (v.length > 3 && Tav (v[0], v[v.length - 1]) <= 0.02) ki.push (v.slice (0, -1));
  }
  return ki;
}
// Az óramutató járása szerint, a bal felső saroktól
function AvSorrend (l, ir) {
  var k = AvTer (l) > 0 ? l.slice ().reverse () : l.slice (), co = Math.cos (ir || 0), si = Math.sin (ir || 0), b = Doboz (k.map (function (p) { return [p[0] * co + p[1] * si, -p[0] * si + p[1] * co]; }), 0), jo = 0, legj = Infinity;
  k.forEach (function (p, i) { var x = p[0] * co + p[1] * si, y = -p[0] * si + p[1] * co, d = (x - b[0]) * (x - b[0]) + (b[3] - y) * (b[3] - y); if (d < legj - 1e-9) { legj = d; jo = i; } });
  return k.slice (jo).concat (k.slice (0, jo));
}
function AvMetszi (p, q, u, w) { function O (a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); } return O (p, q, u) * O (p, q, w) < -1e-12 && O (u, w, p) * O (u, w, q) < -1e-12; }

// --- Modelladat ------------------------------------------------------------------------------------------------------------
// Az épület: a legalsó padlószint alatti lemezek (ugyanaz, mint a tereprendezésnél), a hozzá tartozó telek és építési hely
// --- Fóliák: a rejtett fólia elemei is számítanak, a felhasználó fóliánként ki- és bekapcsolhatja. doc.auto.fol = { ki: { fólia: 0 | 1 }, telek, hely }; minden rajzra közös, így a területek egyeznek
var AV_FOLKI = /bontand|régi|elavult|archív|archiv|másol|variáns|variáció|segéd|szerkeszt|teszt|próba|nem kell|töröl|(^|[^a-z])old([^a-z]|$)/i;
var AV_FOLLISTA = [['zonak', 'zóna'], ['falak', 'fal'], ['fodemek', 'födém'], ['terepmind', 'terepháló'], ['hatarok', 'határvonal']];
function AvFol () { var a = doc.auto = doc.auto || {}; return a.fol = a.fol || {}; }
function AvFolSzamit (lay, lat) { var k = (AvFol ().ki || {})[lay]; return k === 0 || k === 1 ? !!k : lat !== false || !AV_FOLKI.test (lay || ''); }
function AvFoliaSzur (ny) { // a nyers modellből a számító fóliák elemei; az eredményeket a hívó üríti
  var o = {}; Object.keys (ny).forEach (function (k) { o[k] = AV_FOLLISTA.some (function (x) { return x[0] === k; }) ? ny[k].filter (function (e) { return e.fol == null || AvFolSzamit (e.fol, e.lt); }) : ny[k]; }); return o;
}
function AvFoliak () { // [{ lay, lat, n: { zóna: 3 … }, szamit }]
  var o = {}; if (!trAll.nyers) return []; AV_FOLLISTA.forEach (function (x) { (trAll.nyers[x[0]] || []).forEach (function (e) { if (e.fol == null) return; if (x[0] === 'hatarok' && !/telek|beép|építési hely|zöldfel/i.test (e.fol)) return; var f = o[e.fol] = o[e.fol] || { lay: e.fol, lat: false, n: {} }; if (e.lt !== false) f.lat = true; f.n[x[1]] = (f.n[x[1]] || 0) + 1; }); });
  return Object.keys (o).sort ().map (function (k) { o[k].szamit = AvFolSzamit (k, o[k].lat); return o[k]; });
}
function AvFolHatar () { var o = {}; ((trAll.nyers || {}).hatarok || []).forEach (function (e) { var l = e.fol || e.lay; if (l && e.p && e.p.length > 3) o[l] = 1; }); return Object.keys (o).sort (); }
function AvFoliaSzerk () {
  var l = AvFoliak (), st = AvFol (); if (!l.length) return ''; var ki = l.filter (function (x) { return !x.szamit; }).length, rej = l.filter (function (x) { return x.szamit && !x.lat; }).length, hat = AvFolHatar ();
  function Val (k, cim) { return '<label>' + cim + ' <select data-avfol="' + k + '" style="width:auto"><option value="">Automatikus, név alapján</option>' + hat.map (function (x) { return '<option' + (st[k] === x ? ' selected' : '') + '>' + Esc (x) + '</option>'; }).join ('') + '</select></label>'; }
  return Nyilo ('avfol', 'A modell fóliái', (l.length - ki) + ' számít' + (rej ? ', ebből ' + rej + ' rejtett' : '') + (ki ? ', ' + ki + ' kikapcsolva' : ''), '<p class="halv">Az Archicadben rejtett fólia elemei is számítanak. A választás minden automatikus rajzra érvényes, az Archicad fóliáihoz nem nyúl.</p><div class="gsor">' + Val ('telek', 'Telekhatár') + Val ('hely', 'Építési hely') + (Object.keys (st.ki || {}).length || st.telek || st.hely ? '<button data-m="avfolalap">Alapértelmezés</button>' : '') + '</div><table class="t"><tr><th>Számít</th><th>Fólia</th><th>Mi van rajta</th></tr>' + l.map (function (x) { return '<tr><td><input type="checkbox" data-avfol="ki" data-k="' + Esc (x.lay) + '"' + (x.szamit ? ' checked' : '') + '></td><td>' + Esc (x.lay) + (x.lat ? '' : ' <span class="halv">rejtett</span>') + '</td><td class="halv">' + Object.keys (x.n).map (function (k) { return x.n[k] + ' ' + k; }).join (', ') + '</td></tr>'; }).join ('') + '</table>', false);
}
function AvFolUjra () { // a fóliaválasztás után: minden rajz újra, a modell ismételt beolvasása nélkül
  if (!trAll.nyers) return; (trAll.nyers.terepmind || []).forEach (function (t) { delete t.fel; }); terepAdat = AvFoliaSzur (trAll.nyers); avAll.er = {}; avAll.uzenet = {}; avAll.rajz = {}; if (Gd ().fajlok.length) GdFriss (); if (akt === 'tereprend') TrUjra (); Valtozas (true); SzerkRajz ();
}
document.addEventListener ('change', function (ev) { var d = ev.target.dataset, st; if (!d || !d.avfol) return; st = AvFol (); if (d.avfol === 'ki') (st.ki = st.ki || {})[d.k] = ev.target.checked ? 1 : 0; else if (ev.target.value) st[d.avfol] = ev.target.value; else delete st[d.avfol]; AvFolUjra (); });

function AvAlap () {
  var A0 = terepAdat; if (A0.av) return A0.av;
  var lent = A0.zonak.length ? Math.min.apply (null, A0.zonak.map (function (z) { return z.z; })) : null, belso = A0.fodemek.filter (function (s) { return s.p && s.p.length > 2 && !TrKulteri (s.lay); });
  if (lent == null && belso.length) lent = Math.min.apply (null, belso.map (function (s) { return s.z1; }));
  var alap = lent == null ? [] : belso.filter (function (s) { return s.z1 <= lent + 0.35; });
  var kp = alap.length ? Kozep ([].concat.apply ([], alap.map (function (s) { return s.p; }))) : null;
  function Zart (re, nem, kell) {
    var l = (kell && trAll.nyers || A0).hatarok || []; l = l.filter (function (x) { return kell ? x.lay === kell && x.p && x.p.length > 1 : re.test (x.lay || '') && !(nem && nem.test (x.lay || '')) && x.p && x.p.length > 1; }), z = [];
    l.forEach (function (x) { var n = x.p.length; if (x.tip === 'folt') z.push (x.p); else if (n > 3 && Tav (x.p[0], x.p[n - 1]) < 0.02) z.push (x.p.slice (0, -1)); });
    AvFuz (l.filter (function (x) { return x.tip !== 'folt' && !(x.p.length > 3 && Tav (x.p[0], x.p[x.p.length - 1]) < 0.02); }).map (function (x) { return x.p; })).forEach (function (p) { z.push (p); });
    // szintenként ismétlődő példányok közül egy; a legkisebb, amelyik az épület közepét tartalmazza
    return z.map (AvTisztit).filter (function (p) { return p.length > 2 && SokTer (p) > 20 && kp && BelulVan (kp, p); }).sort (function (a, b) { return SokTer (a) - SokTer (b); })[0] || null;
  }
  var a = { lent: lent, alap: alap, belso: belso, telek: Zart (/telek/i, /srafoz|felirat|méret/i, AvFol ().telek), hely: Zart (/beépíthet|építési hely/i, null, AvFol ().hely) }; a.ir = TrIrany (alap); if (a.telek) a.telek = AvSorrend (a.telek, 0);
  a.mtelek = a.telek; if (A0.eszak0 === undefined) A0.eszak0 = A0.eszak == null ? null : A0.eszak; a.mhely = a.hely; GdAlkalmaz (a); if (TkJovaE ()) a.hely = AvAll ('ephely').P; // jóváhagyott geodézia: onnan jön a telekhatár és az észak
  return A0.av = a;
}
function AvBalti () { var m = /(\d{2,4}(?:[.,]\d+)?)/.exec (A ('nullaszint') || ''); return m ? parseFloat (m[1].replace (',', '.')) : NaN; }
function AvMbf (z) { var b = AvBalti (); return isFinite (b) ? F (b + z - (TrNulla () || 0)) + ' mBf' : ''; }

// --- Rajztábla: ugyanabból a listából lesz a képernyőkép, a PDF és a munkalap -------------------------------------------------
function AvTabla (lep) {
  var r = { lep: lep, mm: lep / 1000, k: [], v: [], t: [], reszek: [], foglalt: [], akad: [] }, mm = r.mm;
  r.Sz = function (x, y, s, m, o) { o = o || {}; r.t.push ({ x: x, y: y, s: s, mm: m || 1.8, h: o.h || 'k', sz: o.sz || AV_FEK, f: o.f ? 1 : 0, hat: o.hat ? 1 : 0, r: o.r || 0 }); };
  r.Vo = function (p, m, o) { o = o || {}; r.v.push ({ p: p, sz: o.sz || AV_FEK, mm: m || 0.18, szagg: o.szagg ? 1 : 0 }); };
  r.Zart = function (l, m, o) { r.Vo (l.concat ([l[0]]), m, o); };
  r.Folt = function (g, sz) { r.k.push ({ sz: sz, g: g }); };
  r.Vonalka = function (g, ir, koz, m, o) { TrVonalka (g, ir, koz * mm).forEach (function (p) { r.Vo (p, m || 0.1, o); }); };
  r.Kor = function (p, su, m, o) { var l = [], n = o && o.n || 12; for (var i = 0; i < n; i++) l.push ([p[0] + su * mm * Math.cos (i * 2 * Math.PI / n), p[1] + su * mm * Math.sin (i * 2 * Math.PI / n)]); if (o && o.tele) r.Folt ([l], o.sz || AV_FEK); r.Zart (l, m || 0.18, o); };
  r.Szabad = function (x, y, w, h, proba) { if (r.foglalt.some (function (f) { return Math.abs (f[0] - x) < (f[2] + w) / 2 && Math.abs (f[1] - y) < (f[3] + h) / 2; })) return false; if (!proba) r.foglalt.push ([x, y, w, h]); return true; };
  // akadály: vonal, amelyet felirat nem takarhat
  r.Akadaly = function (l, zart) { for (var i = 0; i < l.length - (zart ? 0 : 1); i++) r.akad.push ([l[i], l[(i + 1) % l.length]]); };
  function Vonalon (x, y, w, h) { var a = [x - w / 2, y - h / 2], b = [x + w / 2, y - h / 2], c = [x + w / 2, y + h / 2], d = [x - w / 2, y + h / 2]; return r.akad.some (function (s) { var p = s[0], q = s[1]; if ((p[0] < a[0] && q[0] < a[0]) || (p[0] > c[0] && q[0] > c[0]) || (p[1] < a[1] && q[1] < a[1]) || (p[1] > c[1] && q[1] > c[1])) return false; return (p[0] > a[0] && p[0] < c[0] && p[1] > a[1] && p[1] < c[1]) || AvMetszi (p, q, a, c) || AvMetszi (p, q, b, d); }); }
  // felirat a pont mellett, az első szabad helyen; irany: a kedvelt irány szöge
  r.Cimke = function (p, s, m, irany, o) {
    var w = (s.length * m * 0.78 + 0.8) * mm, h = m * 1.5 * mm, jo = null, legj = null;
    [1.6, 2.6, 3.8, 5.2, 7, 9].some (function (d) { return [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2, 2.6, -2.6, 3.1].some (function (f) { var c = Math.cos (irany + f), z = Math.sin (irany + f), x = p[0] + c * (d * mm + w / 2), y = p[1] + z * (d * mm + h / 2); if (!legj) legj = [x, y, d]; if (r.Szabad (x, y, w, h, true) && !Vonalon (x, y, w, h)) { r.Szabad (x, y, w, h); jo = [x, y, d]; return true; } return false; }); });
    jo = jo || legj; if (jo[2] > 3) r.Vo ([p, jo], 0.07, { sz: AV_SZU }); o = o || {}; o.hat = true; r.Sz (jo[0], jo[1], s, m, o);
  };
  // méret két pont között, a szöveg a vonallal párhuzamosan, mindig alulról vagy jobbról olvasható
  r.Meret = function (a, b, s, o) {
    o = o || {}; var h = Tav (a, b); if (h < 1e-6) return; var ux = (b[0] - a[0]) / h, uy = (b[1] - a[1]) / h, sz = Math.atan2 (uy, ux) * 180 / Math.PI; if (sz > 90.01) sz -= 180; if (sz <= -89.99) sz += 180;
    r.Vo ([a, b], 0.1, { sz: [60, 60, 60] }); var tx = Math.cos (sz * Math.PI / 180), ty = Math.sin (sz * Math.PI / 180); // olvasási irány: a ferde jel balról jobbra emelkedik, mellette rövid merőleges határolóvonal
    [a, b].forEach (function (p) { r.Vo ([[p[0] + ty * 1.3 * mm, p[1] - tx * 1.3 * mm], [p[0] - ty * 1.3 * mm, p[1] + tx * 1.3 * mm]], 0.1, { sz: [60, 60, 60] }); r.Vo ([[p[0] - (tx - ty) * 0.7 * mm, p[1] - (ty + tx) * 0.7 * mm], [p[0] + (tx - ty) * 0.7 * mm, p[1] + (ty + tx) * 0.7 * mm]], 0.25); });
    var f = [0.5, 0.35, 0.65, 0.22, 0.78].filter (function (q) { return r.Szabad (a[0] + (b[0] - a[0]) * q - Math.sin (sz * Math.PI / 180) * 1.35 * mm, a[1] + (b[1] - a[1]) * q + Math.cos (sz * Math.PI / 180) * 1.35 * mm, (Math.abs (Math.cos (sz * Math.PI / 180)) * s.length * 1.2 + 2) * mm, (Math.abs (Math.sin (sz * Math.PI / 180)) * s.length * 1.2 + 2) * mm, true); })[0] || 0.5, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, ra = sz * Math.PI / 180, kint = h < (s.length * 1.1 + 1) * mm;
    x += -Math.sin (ra) * 1.35 * mm; y += Math.cos (ra) * 1.35 * mm; r.foglalt.push ([x, y, (Math.abs (Math.cos (ra)) * s.length * 1.2 + 2) * mm, (Math.abs (Math.sin (ra)) * s.length * 1.2 + 2) * mm]); r.Sz (x, y, s, kint ? 1.5 : 1.7, { hat: true, r: Math.round (sz * 100) / 100 });
  };
  // a rajz egy része kész: a benne lévő elemek és a kerete
  r.Resz = function (b, o) { var e = r.reszek[r.reszek.length - 1] || { nk: 0, nv: 0, nt: 0 }; o = o || {}; r.reszek.push ({ k: r.k.slice (e.nk), v: r.v.slice (e.nv), t: r.t.slice (e.nt), nk: r.k.length, nv: r.v.length, nt: r.t.length, x0: b[0], y0: b[1], x1: b[2], y1: b[3], sor: o.sor || 0, cs: o.cs || '' }); };
  return r;
}
// A keret kitolása, hogy a (ferde) méretláncok is beleférjenek
function AvKeret (kr, ml, mm, rahagy) { var R = rahagy || 4; ml.v.forEach (function (l) { l.p.forEach (function (p) { kr = [Math.min (kr[0], p[0] - R * mm), Math.min (kr[1], p[1] - R * mm), Math.max (kr[2], p[0] + R * mm), Math.max (kr[3], p[1] + R * mm)]; }); }); return kr; }
// Északjel; ir = az észak iránya a modell x tengelyétől, radián
function AvEszak (r, x, y, ir) {
  var mm = r.mm, u = [Math.cos (ir), Math.sin (ir)], n = [-u[1], u[0]]; function P (a, b) { return [x + (u[0] * a + n[0] * b) * mm, y + (u[1] * a + n[1] * b) * mm]; }
  r.Folt ([[P (5, 0), P (-4, 2.2), P (-2.4, 0)]], AV_FEK); r.Zart ([P (5, 0), P (-4, 2.2), P (-2.4, 0), P (-4, -2.2)], 0.18); var e = P (7.2, 0); r.Sz (e[0], e[1], 'É', 2.5, { f: 1 });
}
function AvLeptek (W, H, w, h) {
  if (avKeny && avKeny.lep) { if (avKeny.szur && (W * 1000 / avKeny.lep > avKeny.lap[0] - 30 || H * 1000 / avKeny.lep > avKeny.lap[1] - 2 * avKeny.lap[2])) throw AV_NEMFER; return avKeny.lep; }
  return [50, 100, 200, 250, 500, 1000, 2000, 5000].filter (function (x) { return W * 1000 / x <= w && H * 1000 / x <= h; })[0] || 10000;
}
// --- Méretarány és papírlap: doc.auto[id].papir = { lep, lap, allo, sz, m }; ami üres, azt a program választja -------------------------
var AV_LAPOK = { A4: [297, 210, 10], A3: [420, 297, 12], A3x: [594, 297, 10], A2: [594, 420, 12], A2x: [841, 297, 10], A1: [841, 594, 10], A0: [1189, 841, 12] }, AV_LAPSOR = ['A3', 'A3x', 'A2', 'A2x', 'A1', 'A0'], AV_LEPTEK = [50, 100, 200, 250, 500, 1000, 2000], AV_NEMFER = { nemfer: 1 }, avKeny = null;
function AvPapir (id) { return ((doc.auto || {})[id] || {}).papir || {}; }
function AvLapMeret (p) { // [szélesség, magasság, margó] mm-ben, vagy null, ha a program választ
  if (!p.lap) return null; if (p.lap !== 'egyedi') { var l = AV_LAPOK[p.lap]; return l ? p.allo ? [l[1], l[0], l[2]] : l : null; }
  function Hat (v, alap) { v = Math.round (Number (v)); return v > 0 ? Math.max (210, Math.min (3000, v)) : alap; } return [Hat (p.sz, 594), Hat (p.m, 297), 10];
}
function AvLapNev (l) { var k = Object.keys (AV_LAPOK).filter (function (n) { var q = AV_LAPOK[n]; return !/x/.test (n) && (q[0] === l[0] && q[1] === l[1] || q[1] === l[0] && q[0] === l[1]); })[0]; return (k ? k + (l[1] > l[0] ? ' álló, ' : ' fekvő, ') : '') + l[0] + ' × ' + l[1] + ' mm'; }
// Egy rajz helyigénye a papíron; ha a lapra nem fér, megmondja, mekkora lap kell hozzá
function AvNemFer (w, h, lep) { var n = AV_LAPSOR.concat ().filter (function (k) { var l = AV_LAPOK[k]; return w <= l[0] - 30 && h <= l[1] - 2 * l[2] - 1; })[0]; return 'A rajz 1:' + lep + ' méretarányban fejléccel ' + Math.ceil (w) + ' × ' + Math.ceil (h) + ' mm, a választott lapra nem fér rá. ' + (n ? 'Ehhez a méretarányhoz legalább ' + AvLapNev (AV_LAPOK[n]) + ' lap kell, vagy' : 'Ez a méretarány A0-ra sem fér rá,') + ' válassz kisebb méretarányt.'; }
// A terv számítása a kért méretarányban és lapra. Ha csak a lap adott, a legnagyobb méretarány, amellyel egy lapra kifér (1:500-ig);
// ha úgy nem megy, a legnagyobb, amellyel az egyes rajzok külön-külön ráférnek
function AvSzamolLap (id) {
  var p = AvPapir (id), l = AvLapMeret (p), T0 = AV_TERV[id];
  function Fut (lep, szur) { avKeny = { lep: lep, szur: szur, lap: l }; try { return T0.szamol (); } finally { avKeny = null; } }
  if (Number (p.lep) || !l) return Fut (Number (p.lep) || 0);
  var elso = null; for (var i = 0; i < AV_LEPTEK.length; i++) {
    var x = AV_LEPTEK[i], t; if (x > 500 && elso) break; try { t = Fut (x, true); } catch (e) { if (e !== AV_NEMFER) throw e; continue; } if (t.baj) return t;
    var o = AvTordel (AvMeretek (t), l); if (o.baj) continue; if (o.oldalak.length === 1) return t; elso = elso || t;
  }
  return elso || Fut (AV_LEPTEK[AV_LEPTEK.length - 1]);
}
function AvMeretek (t) { return { lep: t.r.lep, kepek: t.r.reszek.map (function (x) { return { L: x.x1 - x.x0, H: x.y1 - x.y0, sor: x.sor }; }), jelek: t.jelek, tablak: t.tablak, megj: t.megj }; }
function AvPapirBe (id, k, ert) {
  var a = AvAll (id), p = a.papir = a.papir || {}; if (k === 'mind') Object.keys (AV_TERV).concat (['tereprend']).forEach (function (x) { if (x === id) return; AvAll (x).papir = JSON.parse (JSON.stringify (p)); if (AV_TERV[x]) delete avAll.er[x]; });
  else if (ert === '' || ert == null) delete p[k]; else p[k] = ert;
  if (k === 'mind') { if (id !== 'tereprend' && terepAdat && (doc.tereprend || {}).er) TrUjra (); Valtozas (true); SzerkRajz (); Allapot ('A méretarány és a papírlap minden automatikus terven ugyanez.'); return; }
  if (!terepAdat && !(AV_TERV[id] || {}).onallo) { Valtozas (true); TrIndit (); return; } if (id === 'tereprend') TrUjra (); else AvUjra (id); SzerkRajz ();
}
// o = { lep, lap, oldal, baj } a kész tervről
function AvPapirSzerk (id, o) {
  var p = AvPapir (id); function Val (k, l) { return '<select data-ap="' + k + '" style="width:auto">' + l.map (function (x) { return '<option value="' + x[0] + '"' + (String (p[k] || '') === String (x[0]) ? ' selected' : '') + '>' + Esc (x[1]) + '</option>'; }).join ('') + '</select>'; }
  function Szam (k, alap) { return '<input data-ap="' + k + '" inputmode="numeric" value="' + Esc (String (p[k] || alap)) + '" style="width:60px">'; }
  return '<div class="gsor"><label>Méretarány ' + Val ('lep', [['', 'Automatikus']].concat (AV_LEPTEK.map (function (x) { return [x, '1:' + x]; }))) + '</label><label>Papírlap ' + Val ('lap', [['', 'Automatikus'], ['A4', 'A4'], ['A3', 'A3'], ['A2', 'A2'], ['A1', 'A1'], ['A0', 'A0'], ['A3x', '594 × 297'], ['A2x', '841 × 297'], ['egyedi', 'Egyedi…']]) + '</label>'
    + (p.lap === 'egyedi' ? '<label>' + Szam ('sz', 594) + ' × ' + Szam ('m', 297) + ' mm</label>' : p.lap ? '<span class="vag">' + [['', 'Fekvő'], ['1', 'Álló']].map (function (x) { return '<button data-m="avtaj" data-s="' + x[0] + '" class="' + (String (p.allo || '') === x[0] ? 'akt' : '') + '">' + x[1] + '</button>'; }).join ('') + '</span>' : '')
    + '<button data-m="avlapmind" title="Ezt a méretarányt és papírlapot állítja be az összes automatikus tervre">Ugyanez minden tervre</button>' + (o && !o.baj ? '<span class="halv">Most: 1:' + o.lep + ', ' + AvLapNev (o.lap) + (o.oldal > 1 ? ', ' + o.oldal + ' lap' : '') + '</span>' : '') + '</div>' + (o && o.baj ? '<div class="uzi figy">' + Esc (o.baj) + '</div>' : '');
}
// A jelmagyarázat jele: kis rajz 8 × 3 mm-es mezőben
function AvJel (r, x, y, j) {
  var mm = r.mm, g = [[[x, y - 1.5 * mm], [x + 8 * mm, y - 1.5 * mm], [x + 8 * mm, y + 1.5 * mm], [x, y + 1.5 * mm]]];
  if (j.t === 'vonal') r.Vo ([[x, y], [x + 8 * mm, y]], j.mm || 0.25, j); else if (j.t === 'pont') r.Kor ([x + 4 * mm, y], j.su || 0.7, 0.18, j); else if (j.t === 'szoveg') r.Sz (x + 4 * mm, y, j.s, 2, { f: 1 });
  else { if (j.sz) r.Folt (g, j.sz); if (j.v) r.Vonalka (g, j.v, j.koz || 1.6); if (j.keret !== 0) r.Zart (g[0], j.keret || 0.18, { szagg: j.szagg, sz: j.szagg ? AV_SZU : null }); }
}
// Cím, táblázatok, jelmagyarázat, megjegyzések a rajz mellé – csak a munkalapon; a PDF ugyanezt szövegként kapja
function AvKattKep (T0, st, e) { return e.kepek.map (function (k, i) { return '<div style="position:relative;margin:8px 0"><img class="avkatt" data-i="' + i + '" alt="' + Esc (T0.cim) + '" style="aspect-ratio:' + k.L.toFixed (2) + '/' + k.H.toFixed (2) + ';width:100%;display:block;border:1px solid var(--vonal);cursor:crosshair" src="' + k.src + '">' + T0.racs (st, e, k) + '</div>'; }).join (''); }
function AvTord (s, w) { var o = [], c = '', n = Math.max (4, Math.floor (w / 1.12)); String (s).split (' ').forEach (function (k) { if ((c + ' ' + k).length > n && c) { o.push (c); c = k; } else c = c ? c + ' ' + k : k; }); o.push (c); return o; }
function AvOldal (r, t, x, y) {
  var mm = r.mm, W = 120 * mm, S = 4.2 * mm;
  t.tablak.forEach (function (b) {
    r.Sz (x, y, b.cim, 3, { h: 'b', f: 1 }); y -= 5.5 * mm; var osz = b.sz || [60, 40], ossz = osz.reduce (function (a, c) { return a + c; }, 0), hx = [0]; osz.forEach (function (o) { hx.push (hx[hx.length - 1] + o / ossz * W); });
    function Sor (s, f) { s.forEach (function (c, i) { if (c === '') return; if (b.bal || i === 0 && !b.jobb0) AvTord (c, (hx[i + 1] - hx[i]) / mm).forEach (function (z, n) { r.Sz (x + hx[i], y - n * 2.9 * mm, z, 1.9, { h: 'b', f: f }); }); else if (i === 0 && !b.jobb0) r.Sz (x + hx[i], y, c, 1.9, { h: 'b', f: f }); else r.Sz (x + hx[i + 1], y, c, 1.9, { h: 'j', f: f }); }); r.Vo ([[x, y - S / 2], [x + W, y - S / 2]], 0.1, { sz: [190, 190, 190] }); y -= S; } function Sormag (s) { return b.bal ? (Math.max.apply (null, s.map (function (c, i) { return AvTord (c, (hx[i + 1] - hx[i]) / mm).length; })) - 1) * 2.9 * mm : 0; }
    if (b.fej) Sor (b.fej, 1); b.sorok.forEach (function (s) { var m = Sormag (s), y0 = y; Sor (s, s.f); y -= m; }); y -= 4 * mm;
  });
  if (t.jelek.length) { r.Sz (x, y, 'Jelmagyarázat', 3, { h: 'b', f: 1 }); y -= 5.5 * mm; t.jelek.forEach (function (j) { AvJel (r, x, y, j[0]); r.Sz (x + 10.5 * mm, y, j[1], 1.9, { h: 'b' }); y -= S; }); y -= 4 * mm; }
  t.megj.forEach (function (s) { var sor = ''; function Ki () { r.Sz (x, y, sor, 1.6, { h: 'b', sz: [85, 85, 85] }); y -= 2.8 * mm; } s.split (' ').forEach (function (w) { if ((sor + ' ' + w).length > 88) { Ki (); sor = w; } else sor = sor ? sor + ' ' + w : w; }); Ki (); y -= 1.2 * mm; });
}

// Egy rajz vonalasan a PDF-be: papír-milliméteres SVG, így bármekkora nagyításban éles marad
function AvSvg (x, mm) {
  var h = [], W = (x.x1 - x.x0) / mm, H = (x.y1 - x.y0) / mm, n = function (v) { return String (Math.round (v * 1000) / 1000); }, X = function (p) { return n ((p[0] - x.x0) / mm) + ' ' + n ((x.y1 - p[1]) / mm); }, sz = function (c) { return '#' + c.map (function (v) { return ('0' + Math.round (v).toString (16)).slice (-2); }).join (''); }, g = AvSvg.g = AvSvg.g || document.createElement ('canvas').getContext ('2d');
  x.k.forEach (function (f) { h.push ('<path fill="' + sz (f.sz) + '" fill-rule="evenodd" d="' + f.g.map (function (l) { return 'M' + l.map (X).join ('L') + 'Z'; }).join ('') + '"/>'); });
  var cs = null, d = []; function Ki () { if (d.length) h.push ('<path fill="none" stroke-linejoin="round" stroke="' + cs[0] + '" stroke-width="' + cs[1] + '"' + (cs[2] ? ' stroke-dasharray="1.6 0.9"' : '') + ' d="' + d.join ('') + '"/>'); d = []; } // az azonos vonalak egy úton
  x.v.forEach (function (l) { var s = [sz (l.sz), n (Math.max (0.05, l.mm)), l.szagg ? 1 : 0]; if (!cs || cs.join () !== s.join ()) { Ki (); cs = s; } d.push ('M' + l.p.map (X).join ('L')); }); Ki ();
  x.t.forEach (function (t) {
    var m = t.mm * 1.35, px = (t.x - x.x0) / mm, py = (x.y1 - t.y) / mm, w; g.font = (t.f ? 'bold ' : '') + '100px Arial, sans-serif'; w = g.measureText (t.s).width * m / 100; var e = t.h === 'k' ? w / 2 : t.h === 'j' ? w : 0;
    h.push ('<g transform="translate(' + n (px) + ',' + n (py) + ')' + (t.r ? ' rotate(' + n (-t.r) + ')' : '') + '">' + (t.hat ? '<rect fill="#ffffff" x="' + n (-e - 0.3) + '" y="' + n (-m * 0.55) + '" width="' + n (w + 0.6) + '" height="' + n (m * 1.1) + '"/>' : '') + '<text x="0" y="' + n (m * 0.35) + '" text-anchor="' + (t.h === 'k' ? 'middle' : t.h === 'j' ? 'end' : 'start') + '" font-size="' + n (m) + '"' + (t.b ? ' font-family="Bebas Neue"' : t.f ? ' font-weight="bold"' : '') + ' fill="' + sz (t.sz) + '">' + Esc (t.s) + '</text></g>'); });
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n (W) + ' ' + n (H) + '" width="' + n (W) + '" height="' + n (H) + '" font-family="@BETU@">' + h.join ('') + '</svg>';
}
function AvPdfKep (k, w, betu) { return k.svg ? { svg: k.svg.replace ('@BETU@', betu), width: w } : { image: k.src, width: w }; }

// --- Számítás és tárolás ----------------------------------------------------------------------------------------------------
function AvUjra (id) {
  avAll.uzenet[id] = ''; avAll.rajz[id] = ''; var on = AV_TERV[id].onallo; if (!terepAdat && !on) return; if (!on && GdJo () && GdEltolt ()) { delete avAll.er[id]; return; }
  var t; try { t = AvSzamolLap (id); } catch (e) { t = { baj: 'A számítás nem futott le: ' + e.message }; if (window.console) console.error (e); }
  if (t.baj) { avAll.uzenet[id] = t.baj; return; }
  function Kep (x, m) { x.hatter = t.r.hatter; var c = TrKirajzol (x, m, t.r.mm); return { src: c.toDataURL ('image/png'), svg: t.vektor ? AvSvg (x, t.r.mm) : null, w: c.width, h: c.height, L: x.x1 - x.x0, H: x.y1 - x.y0, sor: x.sor, x0: x.x0, y0: x.y0 }; }
  var jr = AvTabla (1000), jelek = t.jelek.map (function (j) { var x = AvTabla (1000); AvJel (x, 0, 0, j[0]); x.Resz ([-0.3, -2, 8.3, 2]); var c = TrKirajzol (x.reszek[0], 14, 1); return [c.toDataURL ('image/png'), j[1]]; });
  avAll.er[id] = { ideje: new Date ().toISOString (), lep: t.r.lep, kepek: t.r.reszek.map (function (x) { return Kep (x, Math.min (60, 3000 / Math.max (x.x1 - x.x0, x.y1 - x.y0))); }), jelek: jelek, tablak: t.tablak, megj: t.megj, adat: t.adat || {} };
  var o = AvTordel (avAll.er[id], AvLapMeret (AvPapir (id))); avAll.er[id].papir = { lep: t.r.lep, lap: o.lap, oldal: o.oldalak.length, baj: o.baj };
  MemoTorol (); Valtozas ();
}
function AvSorTabla (b) { if (b.bal) return '<table class="t">' + b.sorok.map (function (s) { return '<tr>' + s.map (function (c) { return '<td>' + Esc (c) + '</td>'; }).join ('') + '</tr>'; }).join ('') + '</table>'; return '<table class="t">' + (b.fej ? '<tr>' + b.fej.map (function (c, i) { return '<th' + (i || b.jobb0 ? ' class="j"' : '') + '>' + Esc (c) + '</th>'; }).join ('') + '</tr>' : '') + b.sorok.map (function (s) { return '<tr>' + s.map (function (c, i) { return '<td' + (i || b.jobb0 ? ' class="j"' : '') + '>' + (s.f ? '<b>' + Esc (c) + '</b>' : Esc (c)) + '</td>'; }).join ('') + '</tr>'; }).join ('') + '</table>'; }
function AvVag (k, l, most) { return '<span class="vag">' + l.map (function (x) { return '<button data-m="avall" data-k="' + k + '" data-s="' + x[0] + '" class="' + (String (most) === String (x[0]) ? 'akt' : '') + '">' + Esc (x[1]) + '</button>'; }).join ('') + '</span>'; }
function AvBe (k, ert, o) { o = o || {}; return '<input data-av="' + k + '" value="' + Esc (ert == null ? '' : String (ert)) + '" placeholder="' + Esc (o.ph || '') + '" style="width:' + (o.w || 90) + 'px">'; }
// Az egymás alatti rajzok a képernyőn is azonos léptékűek
function AvKepSzel (e, k) { var h = Math.max.apply (null, e.kepek.map (function (q) { return q.L; })); return Math.round (Math.max (25, k.L / h * 100) * 10) / 10; }
// A nézet lényege a rajz fölött, egy-két sorban: [[megnevezés, érték, kiegészítés]]
function AvTabl (e, re) { return e.tablak.filter (function (b) { return re.test (b.cim); })[0] || { sorok: [] }; }
var AV_MUT = {
  terulet: function (e) { return AvTabl (e, /mutató/i).sorok; }, helyrajz: function (e) { return AvTabl (e, /mutató/i).sorok; }, ephely: function (e) { return AvTabl (e, /^Építési hely/).sorok; }, kiemeles: function (e) { return AvTabl (e, /^Földmenny/).sorok; },
  zold: function (e) { return AvTabl (e, /^Megfelel/).sorok; }, idom: function (e) { return AvTabl (e, /^Beépített/).sorok.filter (function (s) { return s.f; }).concat (AvTabl (e, /^Szintenként/).sorok.filter (function (s) { return s.f; }).map (function (s) { return ['Szintterület, ' + String (s[0]).toLowerCase (), s[1], 'nettó ' + s[2]]; })); }
};
// Ami a rajz fölött már teljesen látszik, az alatta a képernyőn nem ismétlődik; a PDF-ben benne marad
var AV_MUTT = { terulet: /mutató/i, helyrajz: /mutató/i, ephely: /^Építési hely/, kiemeles: /^Földmenny/, zold: /^Megfelel/ };
function AvMutato (l) { return l.length ? '<div class="mut">' + l.map (function (s) { return '<span><i>' + Esc (s[0]) + '</i> <b>' + Esc (s[1]) + '</b>' + (s.slice (2).filter (Boolean).length ? ' ' + s.slice (2).filter (Boolean).map (function (x) { return '<i class="' + (/^nem /i.test (x) ? 'nem' : /^megfelel/i.test (x) ? 'jo' : '') + '">' + Esc (x) + '</i>'; }).join (', ') : '') + '</span>'; }).join ('') + '</div>' : ''; }
// Papír, méretarány és fóliák egy lenyílóban; a fejlécben a mostani állapot
function AvLapFolia (id, p) {
  var l = AvFoliak (), ki = l.filter (function (x) { return !x.szamit; }).length, rej = l.filter (function (x) { return x.szamit && !x.lat; }).length;
  return (p && p.baj ? '<div class="uzi figy">' + Esc (p.baj) + '</div>' : '') + Nyilo ('lap', 'Lap és fóliák', (p && !p.baj ? '1:' + p.lep + ' · ' + AvLapNev (p.lap) + (p.oldal > 1 ? ' · ' + p.oldal + ' lap' : '') : 'automatikus') + (l.length ? ' · ' + (l.length - ki) + ' fólia számít' + (rej ? ', ebből ' + rej + ' rejtett' : '') + (ki ? ', ' + ki + ' kikapcsolva' : '') : ''), AvPapirSzerk (id, p && !p.baj ? p : null) + AvFoliaSzerk (), false);
}
// A szerepek táblázatai lenyílóban, hogy a rajz azonnal látsszon
function AvBeallNyilo (id, T0, st, e) {
  var h = T0.beall (st, e), D = function (l, nev) { var o = {}; l.forEach (function (x) { o[x] = (o[x] || 0) + 1; }); return nev.filter (function (n) { return o[n[0]]; }).map (function (n) { return o[n[0]] + ' ' + n[1].toLowerCase (); }).join (', '); };
  if (id === 'terulet') return Nyilo ('szintek', 'Szintek szerepe', D (AvSzintek ().map (function (s) { return (st.szint || {})[s.sz] || s.auto; }), AV_SZINTSZEREP), h, false);
  if (id === 'zold' && AvAlap ().telek) return Nyilo ('zoldfol', 'Fóliák szerepe', D (AvFeluletek ().map (function (x) { return x.szerep; }), AV_FOLIASZEREP), h, false);
  if (id === 'ephely' && AvAlap ().telek) return Nyilo ('ephely', 'Beépítési mód és kertek', st.jova ? 'jóváhagyva' : 'jóváhagyásra vár', h, false);
  return h;
}
function AvSzerk (id) {
  var T0 = AV_TERV[id], st = AvAll (id), e = avAll.er[id], h = '<div class="lapfej">' + Fejlec (T0.cim, T0.leiras, RAJZTUDNI, T0.kesz ? T0.kesz (st, e) : null) + '</div>';
  if (trAll.fut) return h + '<p>A modell olvasása: <span id="trHalad">' + Esc (trAll.halad) + '</span></p><p class="halv">Közben dolgozhatsz az Archicadben.</p>';
  if (avAll.rajz[id]) h += '<div class="uzi">' + Esc (avAll.rajz[id]) + '</div>'; h += GdEltoltSzerk (); if (T0.fent) h += T0.fent (st, e);
  if (avAll.uzenet[id] || trAll.uzenet && !terepAdat) h += '<div class="uzi figy">' + Esc (avAll.uzenet[id] || trAll.uzenet) + '</div>';
  h += '<div class="gsor">' + (e ? '<button class="' + (id === 'ephely' && !st.jova ? '' : 'fo') + '" data-m="avpdf">Terv, PDF…</button><button data-m="avrajz" title="Külön munkalapra rajzol. Frissítéskor csak a saját elemeit cseréli.">' + (st.lap ? 'Rajz frissítése az Archicadben' : 'Rajz az Archicadbe') + '</button><button data-m="avlapra" title="A rajz és a táblázatok a lehető legkisebb tervlapra, a projekt mesterlapjával. Meglévő lapját frissíti, ha nincs, készít.">Tervlapra</button>' + (T0.gombok ? T0.gombok (st, e) : '') : '') + '<button class="' + (e ? '' : 'fo') + '" data-m="avujra">' + (e || terepAdat ? 'Újraszámolás' : 'Számítás indítása') + '</button>' + (e ? '<span class="halv">' + new Date (e.ideje).toLocaleString ('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</span>' : '') + '</div>';
  if (e || terepAdat) h += AvLapFolia (id, e && e.papir); if (e && AV_MUT[id]) h += AvMutato (AV_MUT[id] (e));
  if (e && T0.katt) h += AvKattKep (T0, st, e); if (terepAdat && T0.beall) h += AvBeallNyilo (id, T0, st, e);
  if (e) {
    if (!T0.katt) h += e.kepek.map (function (k) { return '<img alt="' + Esc (T0.cim) + '" style="width:' + (e.kepek.filter (function (q) { return q.sor === k.sor; }).length > 1 ? 49 : AvKepSzel (e, k)) + '%;vertical-align:top;border:1px solid var(--vonal);margin-bottom:8px" src="' + k.src + '">'; }).join (' ');
    h += '<div class="gsor">' + e.jelek.map (function (j) { return '<span class="halv"><img alt="" style="height:14px;vertical-align:middle" src="' + j[0] + '"> ' + Esc (j[1]) + '</span>'; }).join ('') + '</div>';
    h += '<div class="avtabl">' + e.tablak.filter (function (b) { return !(T0.katt && b.bal) && !(AV_MUTT[id] && AV_MUTT[id].test (b.cim)); }).map (function (b) { return '<div><h2>' + Esc (b.cim) + (b.sorok.length > 12 ? ' <span class="halv">· ' + b.sorok.filter (function (s) { return !s.f; }).length + ' sor</span>' : '') + '</h2>' + AvSorTabla (b) + '</div>'; }).join ('') + '</div><ul class="halv" style="margin:8px 0;padding-left:18px">' + e.megj.map (function (x) { return '<li>' + Esc (x) + '</li>'; }).join ('') + '</ul>';
  }
  return h;
}

// --- PDF: valódi méretarányban, a kért lapra; ha nincs megadva, a legkisebbre, amelyre egyben minden ráfér ----------------------------
// A rajzok sorai és az oldalsáv oszlopai lapokra osztva. Vissza: { lap, oldalak: [{ s: sorok, szel, mag, oszl }], baj }
function AvTordel (e, kert) {
  var MM = 72 / 25.4, P = 1000 / e.lep, cw = 92, sorok = {};
  e.kepek.forEach (function (k) { (sorok[k.sor] = sorok[k.sor] || []).push (k); }); sorok = Object.keys (sorok).sort (function (a, b) { return a - b; }).map (function (k) { return sorok[k]; });
  function Szel (s) { return s.reduce (function (a, k) { return a + k.L * P + 4; }, -4); } function Mag (s) { return Math.max.apply (null, s.map (function (k) { return k.H * P; })) + 1; }
  // az oldalsáv blokkjai becsült magassággal (mm)
  var bl = [[24, { stack: [{ text: A ('targy') || A ('tevekenyseg') || '', bold: true, fontSize: 10 }, { text: [A ('cim'), A ('hrsz') ? 'hrsz. ' + A ('hrsz') : ''].filter (Boolean).join (', '), fontSize: 9, margin: [0, 2, 0, 2] }, { text: 'Építtető: ' + (A ('epitteto') || '–'), fontSize: 9 }, { text: 'Kelt: ' + Kelt (), fontSize: 9, margin: [0, 0, 0, 8] }] }]];
  var vonal = { hLineWidth: function () { return 0.4; }, vLineWidth: function () { return 0; }, hLineColor: function () { return '#cccccc'; }, paddingTop: function () { return 1; }, paddingBottom: function () { return 1; }, paddingLeft: function () { return 2; }, paddingRight: function () { return 2; } };
  e.tablak.forEach (function (b) { bl.push ([0, null, b]); });
  function Tabla (b, sorok, n) {
    var osz = b.sz || [60, 40], ossz = osz.reduce (function (a, c) { return a + c; }, 0); function Cella (s, f) { return s.map (function (c, i) { return { text: c, fontSize: 7.5, bold: f, alignment: (i || b.jobb0) && !b.bal ? 'right' : 'left' }; }); }
    return { stack: [{ text: b.cim + (n ? ' (folytatás)' : ''), bold: true, fontSize: 10, margin: [0, 0, 0, 3] }, { table: { widths: osz.map (function (o) { return o / ossz * (cw * MM - osz.length * 4); }), body: (b.fej ? [Cella (b.fej, true)] : []).concat (sorok.map (function (s) { return Cella (s, !!s.f); })) }, layout: vonal, margin: [0, 0, 0, 8] }] };
  }
  function SorMag (b, s) { var osz = b.sz || [60, 40], ossz = osz.reduce (function (a, c) { return a + c; }, 0); var n = Math.max.apply (null, s.map (function (c, i) { return Math.ceil (String (c).length * 1.32 / (osz[i] / ossz * cw)); })); return 4.15 + (Math.max (1, n) - 1) * 3.25; }
  if (e.jelek.length) bl.push ([9 + e.jelek.length * 4.6, { stack: [{ text: 'Jelmagyarázat', bold: true, fontSize: 10, margin: [0, 0, 0, 3] }, { table: { widths: [26, '*'], body: e.jelek.map (function (j) { return [{ image: j[0], width: 24 }, { text: j[1], fontSize: 7.5, margin: [0, 1, 0, 0] }]; }) }, layout: { hLineWidth: function () { return 0; }, vLineWidth: function () { return 0; }, paddingTop: function () { return 0.5; }, paddingBottom: function () { return 0.5; } }, margin: [0, 0, 0, 8] }] }]);
  if (e.megj.length) bl.push ([4 + e.megj.reduce (function (a, s) { return a + Math.ceil (s.length / 82) * 3.1; }, 0), { ul: e.megj, fontSize: 7, color: '#555555' }]);
  function Oszt (h) {
    var o = [[]], m = 0; function Uj () { o.push ([]); m = 0; }
    bl.forEach (function (b) {
      if (!b[2]) { if (m && m + b[0] > h) Uj (); o[o.length - 1].push (b[1]); m += b[0]; return; }
      var t = b[2], n = 0, fejm = 9 + (t.fej ? 4.15 : 0), ossz = t.sorok.reduce (function (a, s) { return a + SorMag (t, s); }, fejm); if (m && m + ossz > h && (ossz < h * 0.5 || h - m < fejm + 35)) Uj ();
      do { var db = 0, x = m + fejm; while (n + db < t.sorok.length && x + SorMag (t, t.sorok[n + db]) <= h) x += SorMag (t, t.sorok[n + db++]); if (!db) { if (!m) db = 1; else { Uj (); continue; } } o[o.length - 1].push (Tabla (t, t.sorok.slice (n, n + db), n)); m = x; n += db; if (n < t.sorok.length) Uj (); } while (n < t.sorok.length);
    });
    return o;
  }
  function Probal (l) {
    var aw = l[0] - 30, ah = l[1] - 2 * l[2] - 1, o = [{ s: [], szel: 0, mag: 9 }], baj = '', oszl = Oszt (ah), i = 0;
    [].concat.apply ([], sorok.map (function (s) { return s.reduce (function (ki, k) { var u = ki[ki.length - 1]; if (u && Szel (u.concat ([k])) <= aw) u.push (k); else ki.push ([k]); return ki; }, []); })).forEach (function (s) { // a széles sor tördelve; a 100-as sorszámnál új oldal kezdődik
      var w = Szel (s), m = Mag (s), q = o[o.length - 1]; if ((w > aw || m + 9 > ah) && !baj) baj = AvNemFer (w, m + 9, e.lep);
      var resz = Math.floor ((s[0].sor || 0) / 100); if (q.s.length && (q.mag + m > ah || resz !== q.resz)) o.push (q = { s: [], szel: 0, mag: 9 }); q.resz = resz; q.s.push (s); q.szel = Math.max (q.szel, w); q.mag += m;
    });
    // kért lapon, ha az adatok a rajz mellé nem férnek, de alá igen (álló lap), alulra kerülnek
    if (kert && o.length === 1 && o[0].szel + oszl.length * (cw + 7) > aw) {
      var sz = ah - o[0].mag - 5, al = null; for (var m0 = 45; m0 <= sz; m0 += 8) { if (!bl.every (function (b) { return b[2] || b[0] <= m0; })) continue; al = Oszt (m0); if (al.length * (cw + 7) - 7 <= aw) break; }
      if (al && al.length * (cw + 7) - 7 <= aw) { o[0].oszl = []; o[0].alul = al; return { lap: l, oldalak: o, baj: baj, cw: cw }; }
    }
    o.forEach (function (q) { var n = Math.max (0, Math.floor ((aw - q.szel) / (cw + 7))); q.oszl = oszl.slice (i, i + n); i += n; });
    while (i < oszl.length) { var n = Math.max (1, Math.floor ((aw + 7) / (cw + 7))); o.push ({ s: [], szel: 0, mag: 9, oszl: oszl.slice (i, i + n) }); i += n; }
    return { lap: l, oldalak: o, baj: baj, cw: cw };
  }
  if (kert) return Probal (kert); var mind = AV_LAPSOR.map (function (k) { return Probal (AV_LAPOK[k]); }), jo = mind.filter (function (x) { return !x.baj; });
  return jo.filter (function (x) { return x.oldalak.length === 1; })[0] || jo[0] || mind[mind.length - 1];
}
function AvPdf (id) {
  var e = avAll.er[id], T0 = AV_TERV[id]; if (!e) return Promise.reject (new Error ('nincs')); if (e.papir.baj) return Promise.reject (new Error (e.papir.baj));
  return Konyvtar ('pdfmake.js').then (function () { return Konyvtar ('vfs_fonts.js'); }).then (PdfBetu).then (function (betu) {
    var MM = 72 / 25.4, P = 1000 / e.lep, d = PdfAlap (betu, T0.cim, []), nul = A ('nullaszint'), o = AvTordel (e, AvLapMeret (AvPapir (id))), lap = o.lap, db = o.oldalak.length;
    d.pageSize = { width: lap[0] * MM, height: lap[1] * MM }; d.pageMargins = [15 * MM, lap[2] * MM, 15 * MM, lap[2] * MM]; delete d.header; delete d.footer; d.defaultStyle.lineHeight = 1.05;
    d.content = o.oldalak.map (function (q, i) {
      var fej = { columns: [{ width: 'auto', text: T0.cim + (T0.fazis ? ' – ' + T0.fazis.toLowerCase () : ''), fontSize: 17, bold: true, color: doc.stilus.szin }, { width: '*', text: 'M = 1:' + e.lep + (nul ? '     ±0,00 = ' + nul : '') + (db > 1 ? '     ' + (i + 1) + '/' + db + '. lap' : ''), fontSize: 10, margin: [14, 7, 0, 0] }], margin: [0, 0, 0, 2] };
      var rajz = q.s.map (function (s) { return s.length === 1 ? AvPdfKep (s[0], s[0].L * P * MM, betu) : { columns: s.map (function (k) { return AvPdfKep (k, k.L * P * MM, betu); }), columnGap: 4 * MM }; }), sav = q.oszl.map (function (x) { return { width: o.cw * MM, stack: x }; });
      if (q.alul) rajz.push ({ columns: q.alul.map (function (x) { return { width: o.cw * MM, stack: x }; }), columnGap: 7 * MM, margin: [0, 4 * MM, 0, 0] });
      var n = rajz.length ? { columns: [{ width: '*', stack: [fej].concat (rajz) }].concat (sav), columnGap: 7 * MM } : { stack: [fej, { columns: sav, columnGap: 7 * MM }] }; if (i) n.pageBreak = 'before'; return n;
    });
    return pdfMake.createPdf (d).getBase64 ();
  });
}

// --- Rajz az Archicadbe ----------------------------------------------------------------------------------------------------------
function AvRajzol (id) {
  if (!window.MLE.TerepRajz) return Promise.reject (new Error ('A bővítmény régebbi, frissítsd.'));
  var T0 = AV_TERV[id], st = AvAll (id);
  return (terepAdat || T0.onallo ? Promise.resolve () : TrIndit ()).then (function () {
    if (!terepAdat && !T0.onallo) throw new Error (trAll.uzenet || 'A modell nem olvasható.'); var t = AvSzamolLap (id); if (t.baj) throw new Error (t.baj);
    var r = t.r, b = r.reszek[0], jx = -Infinity; r.reszek.forEach (function (x) { jx = Math.max (jx, x.x1); });
    r.Sz (b.x0 + 4 * r.mm, b.y1 + 6 * r.mm, T0.cim, 5, { h: 'b', f: 1 }); if (T0.fazis) r.Sz (b.x0 + 45 * r.mm, b.y1 + 6 * r.mm, T0.fazis.toLowerCase (), 3.5, { h: 'b' }); r.Sz (b.x0 + 90 * r.mm, b.y1 + 6 * r.mm, 'M = 1:' + r.lep + (A ('nullaszint') ? '     ±0,00 = ' + A ('nullaszint') : ''), 2.5, { h: 'b' });
    AvOldal (r, t, jx + 10 * r.mm, b.y1 - 4 * r.mm);
    return window.MLE.TerepRajz (projekt + '\n' + JSON.stringify ({ nev: T0.cim, ref: T0.ref, lep: r.lep, k: r.k, v: r.v, t: r.t, lap: st.lap || '' }));
  }).then (function (v) {
    if (!v || v[0] === '#') { var h = (v || '').split ('|'); throw new Error ((TR_RAJZHIBA[h[0]] || 'A rajz nem készült el.') + (h[1] ? ' (hibakód: ' + h[1] + ')' : '')); }
    v = JSON.parse (v); st.lap = v.lap; Valtozas (true);
    avAll.rajz[id] = (v.uj ? 'Elkészült a „' + T0.cim + '” munkalap' : 'A „' + T0.cim + '” munkalap frissült') + ': ' + v.db + ' elem.' + (v.hiba ? ' ' + v.hiba + ' elem nem jött létre (hibakód: ' + v.kod + ').' : ''); if (akt === id) SzerkRajz ();
  });
}

// --- Helyszínrajzi alap: telek, építési hely, épület ---------------------------------------------------------------------------
function AvIranyKi (l, i) { // a sarokpont kifelé mutató szögfelezője; l az óramutató járása szerint
  var p = l[i], a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length], u = Tav (p, a), w = Tav (p, b), x = (a[0] - p[0]) / u + (b[0] - p[0]) / w, y = (a[1] - p[1]) / u + (b[1] - p[1]) / w; if (Math.abs (x) + Math.abs (y) < 0.02) { x = (b[1] - a[1]); y = -(b[0] - a[0]); }
  var h = Math.sqrt (x * x + y * y), bent = BelulVan ([p[0] + x / h * 0.05, p[1] + y / h * 0.05], l); return Math.atan2 (bent ? -y : y, bent ? -x : x);
}
// Az épület és a telekoldalak távolsága: oldalanként a legkisebb, és ha ferde, a legtávolabbi vele szemben lévő sarok is
function AvTavolsagok (telek, epul) {
  var ki = [], pt = [].concat.apply ([], epul.map (function (e) { return e.p; }));
  telek.forEach (function (a, i) {
    var b = telek[(i + 1) % telek.length], h = Tav (a, b), l = []; if (h < 3) return; var ux = (b[0] - a[0]) / h, uy = (b[1] - a[1]) / h;
    pt.forEach (function (p, n) { var s = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy; if (s < -0.01 || s > h + 0.01) return; var t = [a[0] + ux * s, a[1] + uy * s], d = Tav (p, t), kz = [p[0] + (t[0] - p[0]) * 0.001, p[1] + (t[1] - p[1]) * 0.001]; if (epul.some (function (e) { return e.p.some (function (q, j) { return AvMetszi (kz, t, q, e.p[(j + 1) % e.p.length]); }) || BelulVan ([p[0] + (t[0] - p[0]) / d * 0.03, p[1] + (t[1] - p[1]) / d * 0.03], e.p); })) return; l.push ({ p: p, t: t, d: d, s: s, n: n, o: i }); });
    if (!l.length) return; l.sort (function (x, y) { return x.d - y.d; }); ki.push (l[0]);
    var masik = l.filter (function (x) { return Math.abs (x.s - l[0].s) > Math.max (4, h * 0.2) && x.d < l[0].d + 0.15 * Math.abs (x.s - l[0].s) + 0.3; }).sort (function (x, y) { return Math.abs (y.s - l[0].s) - Math.abs (x.s - l[0].s); })[0]; if (masik) ki.push (masik);
  });
  return ki;
}

// === Kitűzési terv ================================================================================================================
// Két pontból (telek sarka ↔ EOV) eltolás és elforgatás, nyújtás nélkül. Vissza: { f (p) → [Y, X], ir: elforgatás, elt: méteres ellentmondás } vagy { baj }
function AvEov (e, telek) {
  if (GdJo ()) return { ir: Gd ().tr.fi, elt: 0, geod: true, f: GdKi };
  if (!e || !telek) return null; var a = telek[Number (e.a) - 1], b = telek[Number (e.b) - 1], A1 = [Szam (e.ay), Szam (e.ax)], B1 = [Szam (e.by), Szam (e.bx)]; if (![A1[0], A1[1], B1[0], B1[1]].every (isFinite)) return null;
  if (!a || !b || a === b) return { baj: 'Két különböző telekpontot válassz.' };
  if ([A1, B1].some (function (q) { return q[0] < 400000 || q[0] > 960000 || q[1] < 40000 || q[1] > 370000; })) return { baj: 'Az EOV Y 400 000 – 960 000, az X 40 000 – 370 000 közé esik. Nem cserélted fel a kettőt?' };
  var hm = Tav (a, b), he = Tav (A1, B1), fi = Math.atan2 (B1[1] - A1[1], B1[0] - A1[0]) - Math.atan2 (b[1] - a[1], b[0] - a[0]), co = Math.cos (fi), si = Math.sin (fi), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], M = [(A1[0] + B1[0]) / 2, (A1[1] + B1[1]) / 2];
  if (Math.abs (hm - he) > 0.5) return { baj: 'A két pont távolsága a modellben ' + F (hm) + ' m, az EOV-koordinátákból ' + F (he) + ' m. Ellenőrizd a pontokat és a számokat.' };
  return { ir: fi, elt: Math.abs (hm - he), f: function (p) { var x = p[0] - m[0], y = p[1] - m[1]; return [M[0] + x * co - y * si, M[1] + x * si + y * co]; } };
}
// A kitűzendő körvonal: az alaplemez széle vagy a legalsó szint falainak külső síkja
function AvKituzKontur (mi) {
  var a = AvAlap (), l = a.alap; if (mi === 'fal') l = AvSzintAlak (Math.min.apply (null, terepAdat.zonak.map (function (z) { return z.sz; })));
  return (mi === 'fal' ? AvTomeg (l, 4, 0.5) : AvKorvonal (l, 4)).filter (function (k) { return k.ter > 3; }).map (function (k) { return { p: AvSorrend (k.p, a.ir), ly: k.ly.map (function (y) { return AvSorrend (y, a.ir); }), ter: k.ter }; }).sort (function (x, y) { return y.ter - x.ter; });
}
// Egy szint épülettömege: falak és belső helyiségek; terasz, erkély, loggia, kerítés, attika, mellvéd nem
var AV_KULSOZONA = /terasz|erkély|loggia|függőfolyos|tornác|zöldtető|kert|udvar|külső|gazon|növény/i;
function AvSzintAlak (sz, tav) {
  var A0 = terepAdat, k = AvAlap ().kontur = AvAlap ().kontur || AvKorvonal (AvAlap ().alap, 0); tav = tav || 0.6;
  // csak ami az alaplemez fölött vagy legfeljebb tav méterre mellette van: a kerítés, támfal, kinti parkoló nem az épület
  function Itt (e) { var p = Kozep (e.p); return !k.length || k.some (function (x) { return BelulVan (p, x.p) || x.p.some (function (q, i) { return SzakaszTav (p, q, x.p[(i + 1) % x.p.length]) < tav; }); }); }
  return A0.falak.filter (function (f) { return f.sz === sz && f.p && f.p.length > 2 && f.z1 - f.z0 > 1.5 && !/\.SITE|attika|kerít|zöldtető|támfal|mellvéd|városi/i.test (f.lay || ''); }).concat (A0.zonak.filter (function (z) { return z.sz === sz && z.p && z.p.length > 2 && !AV_KULSOZONA.test (z.nev || ''); })).filter (Itt);
}
AV_TERV.kituzes = { cim: 'Kitűzési terv', ref: 'KT', fajl: 'Kituzesi_terv', leiras: 'Az épület töréspontjai számozva, koordinátajegyzékkel, a telekhatártól mért távolságokkal.',
  szamol: function () {
    var a = AvAlap (), st = AvAll ('kituzes'), mi = st.mi === 'fal' ? 'fal' : 'alap', k = a.alap.length || mi === 'fal' ? AvKituzKontur (mi) : []; if (!k.length) return { baj: 'Nem találom az épület ' + (mi === 'fal' ? 'legalsó szinti falait' : 'alaplemezét') + ' a modellben.' };
    var tl = a.telek, minden = [].concat.apply ([], k.map (function (x) { return x.p; })).concat (tl || []), b = Doboz (minden, 0), KER = 19, lep = AvLeptek (b[2] - b[0] + 0, b[3] - b[1] + 0, 388 - 2 * KER, 262 - 2 * KER), r = AvTabla (lep), mm = r.mm, megj = [], jel = [[{ t: 'mezo', keret: 0.35 }, mi === 'fal' ? 'Épület: a legalsó szint falainak külső síkja' : 'Épület: az alaplemez széle'], [{ t: 'pont', tele: 1 }, 'Kitűzendő pont']], eov = AvEov (st.eov, tl);
    if (eov && eov.baj) { megj.push ('EOV-koordináta nincs: ' + eov.baj); avAll.eov = eov.baj; eov = null; } else avAll.eov = '';
    // telek, építési hely, épület
    if (a.hely) { r.Zart (a.hely, 0.18, { szagg: true, sz: AV_SZU }); jel.push ([{ t: 'vonal', szagg: 1, sz: AV_SZU, mm: 0.18 }, 'Építési hely']); }
    if (tl) { r.Zart (tl, 0.5); r.Akadaly (tl, true); jel.push ([{ t: 'vonal', mm: 0.5 }, 'Telekhatár'], [{ t: 'pont' }, 'Telek töréspontja (T)']); }
    k.forEach (function (x) { [x.p].concat (x.ly).forEach (function (g) { r.Zart (g, 0.35); r.Akadaly (g, true); }); r.Vonalka ([x.p].concat (x.ly), 1, 7, 0.07, { sz: [190, 190, 190] }); });
    // pontok számozása
    var pont = [], n = 0; k.forEach (function (x) { [x.p].concat (x.ly).forEach (function (g) { g.forEach (function (p, i) { pont.push ({ n: String (++n), p: p, g: g, i: i }); }); }); });
    pont.concat ((tl || []).map (function (p) { return { p: p }; })).forEach (function (q) { r.foglalt.push ([q.p[0], q.p[1], 1.8 * mm, 1.8 * mm]); });
    var tav = tl ? AvTavolsagok (tl, k) : []; tav.forEach (function (t) { r.Meret (t.p, t.t, F (t.d)); });
    pont.forEach (function (q) { r.Kor (q.p, 0.6, 0.13, { tele: 1 }); r.Cimke (q.p, q.n, 2.2, AvIranyKi (q.g, q.i), { f: 1 }); });
    (tl || []).forEach (function (p, i) { r.Kor (p, 0.9, 0.25); r.Cimke (p, 'T' + (i + 1), 2.2, AvIranyKi (tl, i), { f: 1 }); });
    // méretláncok a négy oldalon: az épület törései és a teljes méret
    var ml = TrMeretek ({ alap: k.map (function (x) { return { p: x.p, ly: x.ly }; }), meglevo: [{ p: tl || k[0].p }].concat (tl ? [] : k.slice (1)), terv: [], bb: b, pont: function () { return null; } }, mm); ml.v.forEach (function (v) { r.v.push (v); }); ml.t.forEach (function (t) { r.t.push (t); });
    var kr = AvKeret ([b[0] - KER * mm, b[1] - KER * mm, b[2] + KER * mm, b[3] + KER * mm], ml, mm), es = eov ? Math.PI / 2 - eov.ir : terepAdat.eszak; if (es != null && isFinite (es)) AvEszak (r, kr[2] - 9 * mm, kr[3] - 9 * mm, es);
    r.Resz (kr);
    // jegyzékek
    function K3 (v) { return F (v, 3).replace ('-', '−'); } var ko = [], koT = [];
    function Sor (nev, p) { var q = eov && eov.f (p); return eov ? [nev, K3 (q[0]), K3 (q[1]), K3 (p[0]), K3 (p[1])] : [nev, K3 (p[0]), K3 (p[1])]; }
    pont.forEach (function (q) { ko.push (Sor (q.n, q.p)); }); (tl || []).forEach (function (p, i) { koT.push (Sor ('T' + (i + 1), p)); });
    var fej = eov ? ['Pont', 'EOV Y', 'EOV X', 'modell x', 'modell y'] : ['Pont', 'modell x', 'modell y'], sz = eov ? [12, 24, 24, 20, 20] : [20, 40, 40], tablak = [{ cim: 'Épület, kitűzendő pontok (m)', fej: fej, sorok: ko, sz: sz }]; if (koT.length) tablak.push ({ cim: 'Telek töréspontjai (m)', fej: fej, sorok: koT, sz: sz });
    function Nev (p) { var q = pont.filter (function (x) { return Tav (x.p, p) < 1e-6; })[0]; return q ? q.n : ''; }
    if (tav.length) tablak.push ({ cim: 'Távolság a telekhatártól (m)', fej: ['Pont', 'telekoldal', 'távolság'], sorok: tav.map (function (t) { return [Nev (t.p), 'T' + (t.o + 1) + '–T' + ((t.o + 1) % tl.length + 1), F (t.d)]; }), sz: [25, 40, 35] });
    // ellenőrző átlók: a négy szélső sarok között
    var fo = k[0].p, co = Math.cos (a.ir), si = Math.sin (a.ir); function Szel (sx, sy) { var jo = null, m = -Infinity; fo.forEach (function (p) { var x = p[0] * co + p[1] * si, y = -p[0] * si + p[1] * co, v = sx * x + sy * y; if (v > m) { m = v; jo = p; } }); return jo; }
    var s1 = Szel (-1, 1), s2 = Szel (1, 1), s3 = Szel (1, -1), s4 = Szel (-1, -1), ell = [[s1, s3], [s2, s4], [s1, s2], [s2, s3], [s3, s4], [s4, s1]].filter (function (x) { return x[0] !== x[1]; }).map (function (x) { return [Nev (x[0]) + ' – ' + Nev (x[1]), F (Tav (x[0], x[1]), 3)]; }); tablak.push ({ cim: 'Ellenőrző méretek (m)', sorok: ell, sz: [60, 40] });
    var sik = {}, legn = null; a.alap.forEach (function (s) { var q = s.z0.toFixed (3); sik[q] = (sik[q] || 0) + SokTer (s.p); if (legn == null || sik[q] > sik[legn]) legn = q; });
    var szi = [['±0,00', TrNulla () == null ? '' : '', AvMbf (TrNulla () || 0)], ['Legalsó padlószint', TrJel (a.lent), AvMbf (a.lent)]]; if (legn != null) szi.push (['Alaplemez alsó síkja', TrJel (Number (legn)), AvMbf (Number (legn))]);
    Object.keys (sik).filter (function (q) { return q !== legn; }).map (Number).sort (function (x, y) { return y - x; }).forEach (function (q) { szi.push (['Mélyítés alsó síkja', TrJel (q), AvMbf (q)]); }); tablak.push ({ cim: 'Szintek', sorok: szi, sz: [50, 20, 30] });
    var ter = k.reduce (function (s, x) { return s + x.ter; }, 0);
    megj.push ('Méretek méterben. A pontok számozása a bal felső saroktól, az óramutató járása szerint halad.');
    megj.push (eov && eov.geod ? 'Az EOV-koordináták a jóváhagyott geodéziai fájlból (' + Gd ().fajlok.filter (function (f) { return f.tip !== 'kozmu'; }).map (function (f) { return f.nev; }).join (', ') + ').' : eov ? 'Az EOV-koordináták a T' + st.eov.a + ' és T' + st.eov.b + ' telekpontra illesztve; a két pont távolsága a modellben és az EOV-ban ' + F (eov.elt * 100, 1) + ' cm-rel tér el.' : 'A koordináták a modell saját rendszerében értendők. EOV-koordinátához a telek két töréspontjának EOV-értékét kell megadni.');
    if (!eov && es != null) megj.push ('Az északjel a projekt beállításából jön.');
    if (TrNulla () == null) megj.push ('A modell szintkótáiból a ±0,00 helye nem egyértelmű, a szintek a modell nullájához értendők.');
    if (!tl) megj.push ('A modellben nincs zárt telekhatár. Rajzold meg vonallánccal egy „telek” szót tartalmazó nevű fólián, és a telekhatártól mért távolságok is megjelennek.');
    if (a.hely) { var ki2 = pont.filter (function (q) { return !BelulVan (q.p, a.hely); }).map (function (q) { return { n: q.n, d: Math.min.apply (null, a.hely.map (function (h, i) { return SzakaszTav (q.p, h, a.hely[(i + 1) % a.hely.length]); })) }; }).filter (function (q) { return q.d > 0.05; }); if (ki2.length) megj.push ('Az építési helyen kívül eső pontok: ' + ki2.map (function (q) { return q.n + ' (' + F (q.d) + ' m)'; }).join (', ') + '.'); }
    megj.push ('A kitűzést földmérő végzi; a telekhatár jogi helyét az ingatlan-nyilvántartási térkép és a földmérés adja.');
    return { r: r, tablak: tablak, jelek: jel, megj: megj, adat: { ter: ter, db: pont.length } };
  },
  beall: function (st) {
    var a = AvAlap (), e = st.eov || {}, h = '<div class="gsor"><span>Kitűzendő</span>' + AvVag ('mi', [['alap', 'Alaplemez széle'], ['fal', 'Legalsó szint falsíkja']], st.mi === 'fal' ? 'fal' : 'alap') + '</div>';
    if (!a.telek) return h;
    function Val (k) { return '<select data-av="eov.' + k + '" style="width:auto"><option value="">T…</option>' + a.telek.map (function (p, i) { return '<option value="' + (i + 1) + '"' + (String (e[k]) === String (i + 1) ? ' selected' : '') + '>T' + (i + 1) + '</option>'; }).join ('') + '</select>'; }
    if (GdJo ()) return h + '<p class="halv">Az EOV-koordináták a jóváhagyott geodéziából jönnek (Geodézia nézet).</p>'; return h + '<h2>EOV-illesztés</h2><p class="halv">A telek két, egymástól távoli töréspontjának EOV-koordinátája a földmérőtől vagy az E-közmű / földhivatali térképről. Enélkül a jegyzék a modell saját koordinátáit adja.</p><div class="gsor">' + Val ('a') + ' Y ' + AvBe ('eov.ay', e.ay, { ph: '6xx xxx,xx', w: 110 }) + ' X ' + AvBe ('eov.ax', e.ax, { ph: '2xx xxx,xx', w: 110 }) + '</div><div class="gsor">' + Val ('b') + ' Y ' + AvBe ('eov.by', e.by, { ph: '6xx xxx,xx', w: 110 }) + ' X ' + AvBe ('eov.bx', e.bx, { ph: '2xx xxx,xx', w: 110 }) + '</div>' + (avAll.eov ? '<div class="uzi figy">' + Esc (avAll.eov) + '</div>' : '');
  } };

// Beállítás módosítása: „a.b” útvonal is lehet; utána újraszámol a már beolvasott modellből
function AvBeir (id, ut, ert) { var o = AvAll (AV_TERV[id].beallTerv || id), k = ut.split ('.').map (function (x) { return x.replace (/\u0001/g, '.'); }); while (k.length > 1) { var x = k.shift (); o = o[x] = o[x] || {}; } if (ert === '') delete o[k[0]]; else o[k[0]] = ert; Object.keys (AV_TERV).forEach (function (x) { if (x !== id && (AV_TERV[x].beallTerv || x) === (AV_TERV[id].beallTerv || id)) delete avAll.er[x]; }); if (terepAdat) { AvUjra (id); SzerkRajz (); } else TrIndit (); }

// === Terület és beépítés ==========================================================================================================
// TÉKA 5. § 145. (terepszint feletti), 146. (alatti beépített terület), 138. (szintterület), 149–150., 157. (zöldfelület), 10. § (1), 3. melléklet
function AvZoldSzaz (cm, eso, teljes120) { return teljes120 && cm >= 119.5 ? 100 : cm < 8 ? 0 : cm < 12 ? 20 : cm < 21 ? 25 : cm < 41 ? 30 + eso : cm < 61 ? 40 + eso : cm < 81 ? 55 + eso : 75 + eso; }
function AvSzintNev (sz) { var x = (modell.szintek || []).filter (function (q) { return q.i === sz; })[0]; return x && (x.n || x.nev) || sz + '. szint'; }
var AV_SZINTSZEREP = [['felett', 'Terepszint felett'], ['alatt', 'Terepszint alatt'], ['nem', 'Nem számít']];
function AvSzintek () {
  var A0 = terepAdat; if (A0.avSzint) return A0.avSzint;
  var t = A0.terepmind.length ? TrSzamol () : null, nul = TrNulla (), db = {}; if (t && t.baj) t = null; A0.zonak.forEach (function (z) { db[z.sz] = 1; });
  var l = Object.keys (db).map (Number).sort (function (a, b) { return a - b; }).map (function (sz) {
    var alak = AvSzintAlak (sz, sz === Number (Object.keys (db).sort (function (a, b) { return a - b; })[0]) ? 0.6 : 3), kont = AvTomeg (alak, 4, 0.5).filter (function (k) { return k.ter > 3; }), zz = A0.zonak.filter (function (z) { return z.sz === sz && z.p && z.p.length > 2; }), zk = {}, z0 = null; if (!kont.length) return null;
    zz.forEach (function (z) { zk[z.z] = (zk[z.z] || 0) + 1; if (z0 == null || zk[z.z] > zk[z0]) z0 = z.z; });
    var kul = {}; zz.filter (function (z) { return AV_KULSOZONA.test (z.nev || ''); }).forEach (function (z) { var n = (/terasz|erkély|loggia|zöldtető/i.exec (z.nev) || ['egyéb külső'])[0].toLowerCase (); kul[n] = (kul[n] || 0) + SokTer (z.p); });
    return { sz: sz, nev: AvSzintNev (sz), z: z0, kont: kont, ter: kont.reduce (function (a, k) { return a + k.ter; }, 0), netto: alak.filter (function (z) { return z.nev != null && z.mag != null; }).reduce (function (a, z) { return a + SokTer (z.p); }, 0), kul: kul };
  }).filter (Boolean);
  l.forEach (function (s, i) {
    var fent = l[i + 1] ? l[i + 1].z : s.z + 3, n = 0, mely = 0, ki = 0;
    s.kont.forEach (function (k) { k.p.forEach (function (p, j) { var q = k.p[(j + 1) % k.p.length], h = Tav (p, q), db2 = Math.max (1, Math.round (h)); for (var u = 0; u < db2; u++) { var f = (u + 0.5) / db2, x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, nx = (q[1] - p[1]) / h * 0.6, ny = -(q[0] - p[0]) / h * 0.6, o = t && t.pont (x + nx, y + ny), g = o && (o.k === 1 || o.k === 4) ? o.p : t ? null : nul; if (g == null) continue; n += h / db2; if (s.z < g - 0.7) mely += h / db2; if (fent - g > 1) ki += h / db2; } }); });
    s.mely = n ? mely / n : null; s.ki = n ? ki / n : null; s.auto = s.ki == null ? (nul != null && s.z < nul - 1 ? 'alatt' : 'felett') : s.ki >= 0.5 ? 'felett' : 'alatt';
  });
  // a legfelső olyan szint alatt, amelynek a kerülete kiemelkedik, minden felsőbb szint is terepszint feletti
  var elso = false; l.forEach (function (s) { if (elso) s.auto = 'felett'; if (s.auto === 'felett' && s.ki !== null && s.ki >= 0.95) elso = true; });
  return A0.avSzint = l;
}
var AV_FOLIASZEREP = [['zold', 'Zöld'], ['burk', 'Burkolt'], ['nem', 'Nem számít']];
function AvFeluletek () { // külső felületek fóliánként: kültéri födémek és a terv helyén lévő terephálók
  var A0 = terepAdat, st = AvAll ('terulet').folia || {}, o = {}, tr = {}; TrForrasok ().forEach (function (x) { if (x.h.fo && x.szerep !== 'meglevo') tr[x.lay] = x.l; });
  function Be (lay, e) { (o[lay] = o[lay] || { lay: lay, l: [] }).l.push (e); }
  A0.fodemek.forEach (function (f) { if (f.p && f.p.length > 2 && (TrKulteri (f.lay) || /zöld|terep|kert|gyep/i.test (f.lay || '') && !/födém|terepszint/i.test (f.lay || ''))) Be (f.lay, { p: f.p, ly: f.ly, z1: f.z1, z0: f.z0, fod: true }); });
  Object.keys (tr).forEach (function (k) { tr[k].forEach (function (t) { t.fel = t.fel || {}; var f = t.fel['0|0'] = t.fel['0|0'] || TrFelulet (t, 0, 0); Be (k, { p: f.e.p, ly: f.e.ly, f: f }); }); });
  return Object.keys (o).sort ().map (function (k) { var x = o[k]; x.auto = /városi|szomszéd/i.test (k) ? 'nem' : /zöldtető/i.test (k) ? 'zold' : /burkol|(^|[^a-záéíóöőúüű])út|járda|park|aszfalt|térk/i.test (k) ? 'burk' : /terep|kert|gyep|növény|zöld/i.test (k) ? 'zold' : 'nem'; x.szerep = st[k] || x.auto; x.ter = x.l.reduce (function (a, e) { return a + SokTer (e.p); }, 0); return x; });
}
// A terepszint alattinak vett szintek túlnyúló részéből az a terület, ahol a teteje 1,00 m-nél magasabban van a legközelebbi csatlakozó terepnél
function AvKiemelt (al, fel, l) {
  var alatt = l.filter (function (s) { return s.szerep === 'alatt'; }), t = terepAdat.terepmind.length ? TrSzamol () : null; ures = { ter: 0, foltok: [] }; if (!alatt.length || !t || t.baj) return ures;
  var fo = alatt[alatt.length - 1], kov = l[l.indexOf (fo) + 1], tet = kov ? kov.z : fo.z + 3, m = [], h = 0.2, db = 0;
  al.forEach (function (k) { k.p.forEach (function (p, i) { var q = k.p[(i + 1) % k.p.length], L = Tav (p, q), n = Math.max (1, Math.round (L / 0.5)); for (var u = 0; u < n; u++) { var f = (u + 0.5) / n, x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, o = t.pont (x + (q[1] - p[1]) / L * 0.6, y - (q[0] - p[0]) / L * 0.6); if (o && (o.k === 1 || o.k === 4)) m.push ([x, y, o.p]); } }); });
  if (!m.length) return ures;
  var b = Doboz ([].concat.apply ([], al.map (function (k) { return k.p; })), 0), nx = Math.ceil ((b[2] - b[0]) / h), ny = Math.ceil ((b[3] - b[1]) / h), r = { bb: b, h: h, nx: nx, ny: ny, ez: new Float32Array (nx * ny).fill (NaN), kat: new Uint8Array (nx * ny).fill (1), pz: new Float32Array (nx * ny).fill (1) };
  al.forEach (function (k) { for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) { var p = [b[0] + (i + 0.5) * h, b[1] + (j + 0.5) * h]; if (!Benn (p, k) || fel.some (function (f) { return Benn (p, f); })) continue; var d = Infinity, z = 0; m.forEach (function (q) { var e = Tav (p, q); if (e < d) { d = e; z = q[2]; } }); if (tet - z > 1) { db++; r.ez[j * nx + i] = 0; } } });
  return { ter: db * h * h, foltok: db ? TrFoltok (r, function () { return 1; }) : [] };
}
// A loggia zónája a korlátig tart; a hiányzó sáv a födém valódi széléig (legfeljebb 45 cm), élenként
function AvLoggiaSzel (z, fod) {
  var g = AvTer (z.p) > 0 ? z.p : z.p.slice ().reverse (), ki = [], sz = fod.filter (function (x) { return z.z > x.z1 - 0.3 && z.z < x.z1 + 0.6; });
  g.forEach (function (p, i) {
    var q = g[(i + 1) % g.length], h = Tav (p, q); if (h < 0.5) return; var ux = (q[0] - p[0]) / h, uy = (q[1] - p[1]) / h, v = 0;
    sz.forEach (function (x) { x.p.forEach (function (a, k) { var b = x.p[(k + 1) % x.p.length], t = Tav (a, b); if (t < 0.3 || Math.abs (ux * (b[1] - a[1]) - uy * (b[0] - a[0])) / t > 0.03) return; var d = (a[0] - p[0]) * uy - (a[1] - p[1]) * ux, s1 = (a[0] - p[0]) * ux + (a[1] - p[1]) * uy, s2 = (b[0] - p[0]) * ux + (b[1] - p[1]) * uy; if (d > v && d < 0.45 && Math.min (h, Math.max (s1, s2)) - Math.max (0, Math.min (s1, s2)) > 0.5 * h) v = d; }); });
    if (v > 0.01) ki.push ({ p: [p, q, [q[0] + uy * v, q[1] - ux * v], [p[0] + uy * v, p[1] - ux * v]] });
  });
  return ki;
}
// Az épülettömegből kiálló födémek (TÉKA 5. § 145. bc), bd)): erkély 2,00 m-ig, előtető és eresz 1,50 m-ig nem számít, az azon túli rész igen.
// Erkély: a födémen külső zóna van. A csatlakozó terephez 2,00 m-nél közelebbi (de 1,00 m fölé érő) födém teljesen beszámít.
function AvKiallo (a, fel, nul) {
  var h = 0.1, s = a.belso.filter (function (x) { return /szerk|\.STR/i.test (x.lay || '') && x.z1 > nul + 1; }), o = { erkBent: 0, erkTul: 0, eloBent: 0, eloTul: 0, alacsony: 0, foltok: [] }; if (!s.length) return o;
  var b = Doboz ([].concat.apply ([], s.map (function (x) { return x.p; })), 0.3), nx = Math.ceil ((b[2] - b[0]) / h), ny = Math.ceil ((b[3] - b[1]) / h), n = nx * ny, r = { bb: b, h: h, nx: nx, ny: ny, ez: new Float32Array (n).fill (NaN), kat: new Uint8Array (n).fill (1), pz: new Float32Array (n) }, kul = terepAdat.zonak.filter (function (z) { return z.p && z.p.length > 2 && AV_KULSOZONA.test (z.nev || ''); }), jel = new Uint8Array (n), tav = new Float32Array (n).fill (-1);
  kul.forEach (function (z) { z.tb = Doboz (z.p, 0.35); });
  s.forEach (function (x) {
    var bb = Doboz (x.p, 0), kz = kul.filter (function (z) { return z.z > x.z1 - 0.3 && z.z < x.z1 + 0.6; });
    for (var j = Math.max (0, Math.floor ((bb[1] - b[1]) / h)); j < ny && b[1] + j * h < bb[3]; j++) for (var i = Math.max (0, Math.floor ((bb[0] - b[0]) / h)); i < nx && b[0] + i * h < bb[2]; i++) {
      var k = j * nx + i, p = [b[0] + (i + 0.5) * h, b[1] + (j + 0.5) * h]; if (tav[k] === 0 || !Benn (p, x)) continue;
      if (tav[k] < 0) { if (fel.some (function (f) { return Benn (p, f); })) { tav[k] = 0; continue; } var d = Infinity; fel.forEach (function (f) { [f.p].concat (f.ly || []).forEach (function (l) { l.forEach (function (q, u) { d = Math.min (d, SzakaszTav (p, q, l[(u + 1) % l.length])); }); }); }); tav[k] = Math.max (0.001, d); }
      // zóna széle és a födém széle között korlát, burkolat lehet, ezért 35 cm tűrés
      jel[k] |= x.z0 < nul + 1.99 ? 4 : kz.some (function (z) { return p[0] >= z.tb[0] && p[0] <= z.tb[2] && p[1] >= z.tb[1] && p[1] <= z.tb[3] && (Benn (p, z) || z.p.some (function (q, u) { return SzakaszTav (p, q, z.p[(u + 1) % z.p.length]) < 0.35; })); }) ? 1 : 2;
    }
  });
  var c = h * h; for (var k = 0; k < n; k++) { if (tav[k] <= 0 || !jel[k]) continue; var d = tav[k], be; r.ez[k] = 0; if (jel[k] & 4) { o.alacsony += c; be = 1; } else if (jel[k] & 1) { be = d > 2; if (be) o.erkTul += c; else o.erkBent += c; } else { be = d > 1.5; if (be) o.eloTul += c; else o.eloBent += c; } r.pz[k] = be ? 2 : 1; }
  o.foltok = TrFoltok (r, function (v) { return Math.round (v); }); return o;
}
// Zöldfelület két rétegben. Talaj: a földszint körvonalán kívül, a felső szintek alatt is; 1 teljes értékű, 2 kiálló épületrész alatti,
// 3 építmény (mélygarázs) fölötti, 4 burkolt, 5 földszint, 6 ismeretlen. Tető: az épületen lévő zöldtetők, ugyanazon a helyszínrajzi rácson.
function AvZoldRacs (telek, fszt, felso, st) {
  var b = Doboz (telek, 0), W = b[2] - b[0], H = b[3] - b[1], h = Math.max (0.1, Math.sqrt (W * H / 300000)), nx = Math.ceil (W / h), ny = Math.ceil (H / h), n = nx * ny, nul = TrNulla (), a = AvAlap (), eso = st.viz === 'eso' ? 5 : 0, t120 = /^\s*(Ln|V)/i.test (A ('ovezet') || ''), k;
  if (nul == null) nul = a.lent;
  function Racs () { return { bb: b, h: h, nx: nx, ny: ny, ez: new Float32Array (n).fill (NaN), kat: new Uint8Array (n).fill (1), pz: new Float32Array (n).fill (0), szaz: new Uint8Array (n) }; }
  function Reteg () { return { m: new Float32Array (n).fill (-1e6), sz: new Uint8Array (n), v: new Float32Array (n), al: new Float32Array (n).fill (-1e6) }; }
  var r = Racs (), t = Racs (), T = Reteg (), F1 = Reteg (), ep = new Uint8Array (n), fole = new Uint8Array (n);
  // soronkénti kitöltés: a sokszög belsejébe eső cellák
  function Kitolt (e, fn) {
    var g = [e.p].concat (e.ly || []), bb = Doboz (e.p, 0), j0 = Math.max (0, Math.floor ((bb[1] - b[1]) / h)), j1 = Math.min (ny - 1, Math.ceil ((bb[3] - b[1]) / h));
    for (var j = j0; j <= j1; j++) { var y = b[1] + (j + 0.5) * h, m = []; g.forEach (function (l) { l.forEach (function (p, i) { var q = l[(i + 1) % l.length]; if ((p[1] > y) !== (q[1] > y)) m.push (p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])); }); }); m.sort (function (u, v) { return u - v; }); for (var i = 0; i + 1 < m.length; i += 2) for (var x = Math.max (0, Math.ceil ((m[i] - b[0]) / h - 0.5)); x < nx && b[0] + (x + 0.5) * h <= m[i + 1]; x++) fn (j * nx + x, b[0] + (x + 0.5) * h, y); }
  }
  Kitolt ({ p: telek }, function (k) { r.ez[k] = 0; }); fszt.forEach (function (e) { Kitolt (e, function (k) { ep[k] = 1; }); }); felso.forEach (function (e) { Kitolt (e, function (k) { fole[k] = 1; }); });
  AvFeluletek ().forEach (function (x) { if (x.szerep === 'nem') return; x.l.forEach (function (e) { Kitolt (e, function (k, X, Y) { var z = e.f ? e.f.z (X, Y) : e.z1, R; if (z == null) return; R = z > nul + 2 ? F1 : T; if (R === T && ep[k]) return; if (z > R.m[k]) { R.m[k] = z; R.sz[k] = x.szerep === 'zold' ? 1 : 2; R.v[k] = e.fod ? e.z1 - e.z0 : 0; } }); }); });
  a.belso.forEach (function (s) {
    if (/zöld|terep(?!szint)|kert|gyep/i.test (s.lay || '')) return; var burk = /padló|burkol/i.test (s.lay || '');
    Kitolt (s, function (k) { if (!ep[k] && burk && s.z1 < nul + 1.5 && s.z1 > T.m[k] - 0.02) { T.m[k] = Math.max (T.m[k], s.z1); T.sz[k] = 2; } if (s.z1 <= T.m[k] + 0.02 && s.z1 > T.al[k]) T.al[k] = s.z1; if (s.z1 <= F1.m[k] + 0.02 && s.z1 > F1.al[k]) F1.al[k] = s.z1; if (!ep[k] && s.z0 > T.m[k] + 1 && s.z0 > nul + 1) fole[k] = 1; });
  });
  function Szaz (R, k) { return AvZoldSzaz ((R.v[k] >= 0.08 ? R.v[k] : R.m[k] - R.al[k]) * 100 + 0.01, eso, t120); }
  var o = { teljes: 0, konzol: 0, burk: 0, epulet: 0, ism: 0, kicsi: 0, garazs: {}, teto: {}, telek: 0, besz: 0 }, c = h * h, foltok = [];
  for (k = 0; k < n; k++) {
    if (isNaN (r.ez[k])) continue; o.telek += c; var kl = ep[k] ? 5 : !T.sz[k] ? 6 : T.sz[k] === 2 ? 4 : 1, p = 100;
    if (kl === 1) { if (T.al[k] > -1e5) { p = Szaz (T, k); if (p < 100) kl = 3; } if (fole[k]) { p = Math.min (p, 30); if (kl === 1) kl = 2; } r.szaz[k] = p; } r.pz[k] = kl;
    if (F1.sz[k] === 1) { t.ez[k] = 0; t.pz[k] = 3; t.szaz[k] = Szaz (F1, k); }
  }
  var arany = SokTer (telek) / o.telek; c *= arany; // a rács kerekítését a telek pontos területére igazítjuk
  // összefüggő foltok; az építményen lévő zöld csak egybefüggő, legalább 10 m²-es felületként számít
  [[r, 'talaj'], [t, 'teto']].forEach (function (w) {
    var q = w[0], volt = new Uint8Array (n);
    function Bejar (k, egyezik, volt) { var sor = [k], i = 0; volt[k] = 1; while (i < sor.length) { var u = sor[i++], x = u % nx; [x > 0 ? u - 1 : -1, x < nx - 1 ? u + 1 : -1, u - nx, u + nx].forEach (function (v) { if (v >= 0 && v < n && !volt[v] && egyezik (v)) { volt[v] = 1; sor.push (v); } }); } return sor; }
    for (var k = 0; k < n; k++) { if (q.pz[k] !== 3 || isNaN (q.ez[k]) || volt[k]) continue; var sor = Bejar (k, function (v) { return q.pz[v] === 3; }, volt); if (sor.length * c < 10) { o.kicsi += sor.length * c; sor.forEach (function (v) { q.szaz[v] = 0; q.pz[v] = 7; }); } }
    volt = new Uint8Array (n);
    for (k = 0; k < n; k++) { var kl = q.pz[k]; if (isNaN (q.ez[k]) || kl < 1 || kl > 3 || volt[k]) continue; var s = q.szaz[k], l = Bejar (k, function (v) { return q.pz[v] === kl && q.szaz[v] === s; }, volt), ter = l.length * c, x = 0, y = 0; l.forEach (function (v) { x += v % nx; y += Math.floor (v / nx); }); x /= l.length; y /= l.length; var jo = l[0], d = Infinity; l.forEach (function (v) { var e = (v % nx - x) * (v % nx - x) + (Math.floor (v / nx) - y) * (Math.floor (v / nx) - y), sz = [30, 18, 10, 5].findIndex (function (z) { return [-z, z].every (function (z) { return q.pz[v + z] === kl && q.pz[v + z * nx] === kl; }); }); e += (sz < 0 ? 4 : sz) * 1e5; if (e < d) { d = e; jo = v; } }); foltok.push ({ hol: w[1], kl: kl, szaz: s, ter: ter, p: [b[0] + (jo % nx + 0.5) * h, b[1] + (Math.floor (jo / nx) + 0.5) * h] }); }
  });
  for (k = 0; k < n; k++) {
    if (!isNaN (r.ez[k])) { switch (r.pz[k]) { case 1: o.teljes += c; break; case 2: o.konzol += c; break; case 3: if (r.szaz[k]) o.garazs[r.szaz[k]] = (o.garazs[r.szaz[k]] || 0) + c; break; case 4: o.burk += c; break; case 5: o.epulet += c; break; case 6: o.ism += c; break; } if (r.pz[k] < 4) o.besz += c * r.szaz[k] / 100; }
    if (!isNaN (t.ez[k]) && t.szaz[k]) { o.teto[t.szaz[k]] = (o.teto[t.szaz[k]] || 0) + c; o.besz += c * t.szaz[k] / 100; }
  }
  r.o = o; r.teto = t; r.foltok = foltok.sort (function (x, y) { return (x.hol < y.hol ? -1 : x.hol > y.hol ? 1 : 0) || x.kl - y.kl || y.szaz - x.szaz || y.ter - x.ter; }); return r;
}
var AV_ZSZIN = { 1: [176, 208, 158], 2: [214, 228, 190], 3: [205, 226, 214], 4: [226, 222, 215], 6: [255, 246, 204], 7: [236, 240, 230] };
// A két réteg rajza a helyszínrajzon; T: az eltolás függvénye
function AvZoldRajz (r, z, fszt, felso, telek, T) {
  function Tg (g) { return g.map (T); }
  TrFoltok (z, function (d) { return Math.round (d); }).forEach (function (f) { if (!f.g.length || !f.o || f.o === 5) return; var g = Tg (f.g); r.Folt (g, AV_ZSZIN[f.o]); if (f.o === 3) r.Vonalka (g, 1, 1.4, 0.07, { sz: [110, 150, 120] }); if (f.o === 4) r.Vonalka (g, -1, 2.4, 0.05, { sz: [185, 180, 170] }); });
  fszt.forEach (function (x) { var g = Tg ([x.p].concat (x.ly)); r.Folt (g, [246, 246, 246]); });
  TrFoltok (z.teto, function (d) { return Math.round (d); }).forEach (function (f) { if (!f.g.length || !f.o) return; var g = Tg (f.g); r.Folt (g, AV_ZSZIN[f.o]); if (f.o === 3) r.Vonalka (g, 1, 1.4, 0.07, { sz: [70, 120, 85] }); g.forEach (function (q) { r.Zart (q, 0.13, { sz: [70, 120, 85] }); }); });
  felso.forEach (function (x) { Tg ([x.p].concat (x.ly)).forEach (function (q) { r.Zart (q, 0.13, { szagg: true, sz: [90, 90, 90] }); }); });
  fszt.forEach (function (x) { Tg ([x.p].concat (x.ly)).forEach (function (q) { r.Zart (q, 0.35); }); }); r.Zart (T (telek), 0.5);
}
function AvZoldSorok (o) {
  var zs = [['Teljes értékű zöldfelület', F (o.teljes), '100 %', F (o.teljes)]]; if (o.konzol > 0.5) zs.push (['Kiálló épületrész alatt', F (o.konzol), '30 %', F (o.konzol * 0.3)]);
  [['garazs', 'Mélygarázs fölött'], ['teto', 'Zöldtető az épületen']].forEach (function (w) { Object.keys (o[w[0]]).map (Number).sort (function (x, y) { return y - x; }).forEach (function (p) { var v = o[w[0]][p]; if (v >= 0.5) zs.push ([w[1], F (v), p + ' %', F (v * p / 100)]); }); });
  var zo = ['Beszámítható zöldfelület', '', '', F (o.besz)]; zo.f = 1; zs.push (zo, ['Burkolt felület', F (o.burk), '', ''], ['Épület a földszinten', F (o.epulet), '', '']); if (o.ism > 1) zs.push (['Nincs felület a modellben', F (o.ism), '', '']); return zs;
}
function AvZoldMegj (o, st, telek) {
  var m = ['A talajon a földszint körvonalán kívüli felület számít, a felső szintek alatti rész is (30 %-kal); ehhez jönnek az épületen lévő zöldtetők. A rácsos számítás pontossága néhány m².', 'Az építményen lévő zöld százaléka a termőréteg vastagságából, ' + (st.viz === 'eso' ? 'esővizes' : 'hálózati vizes') + ' öntözéssel (TÉKA 3. melléklet); egybefüggő, legalább 10 m²-es felület számít.'];
  if (o.kicsi > 0.5) m.push ('10 m²-nél kisebb, ezért nem számító zöldtető: ' + F (o.kicsi) + ' m².'); if (o.ism > 0.02 * telek) m.push (F (o.ism) + ' m² területen nincs kültéri felület a modellben; ez nem számít zöldnek.'); return m;
}
// A földszint (a legalsó terepszint feletti szint) és az összes terepszint feletti szint együttes körvonala, loggiákkal
function AvFolszint (l, felso) { var s = l.filter (function (x) { return x.szerep === 'felett'; })[0]; return s ? s.kont.map (function (x) { return { p: x.p, ly: x.ly, ter: x.ter }; }) : felso; }
function AvLoggias (a, l) {
  var fsz = {}; l.forEach (function (s) { if (s.szerep === 'felett') fsz[s.sz] = 1; }); var log = terepAdat.zonak.filter (function (z) { return fsz[z.sz] && z.p && z.p.length > 2 && /loggia/i.test (z.nev || ''); }), fod = a.belso.filter (function (x) { return /szerk|\.STR/i.test (x.lay || ''); });
  function U (t) { return AvTomeg (t, 4).filter (function (x) { return x.ter > 3; }); } var alap = U ([].concat.apply ([], l.filter (function (s) { return s.szerep === 'felett'; }).map (function (s) { return s.kont.map (function (x) { return { p: x.p, ly: x.ly }; }); })));
  return { nelkul: alap.reduce (function (q, x) { return q + x.ter; }, 0), fel: log.length ? U (alap.map (function (x) { return { p: x.p, ly: x.ly }; }).concat (log.map (function (z) { return { p: z.p, ly: z.ly }; }), [].concat.apply ([], log.map (function (z) { return AvLoggiaSzel (z, fod); })))) : alap };
}
AV_TERV.terulet = { cim: 'Terület- és beépítésszámítás', ref: 'TB', fajl: 'Beepites_szamitas', leiras: 'Beépített terület, szintterület és zöldfelület a modellből. TÉKA 5. § 138., 145–150., 157. pont, 10. § (1), 49. §, 3. melléklet.',
  szamol: function () {
    var a = AvAlap (), st = AvAll ('terulet'), l = AvSzintek (); if (!l.length) return { baj: 'Nincs zóna a modellben, ezért nem különíthetők el az épület szintjei.' };
    l.forEach (function (s) { s.szerep = (st.szint || {})[s.sz] || s.auto; });
    function Unio (k) { return AvTomeg ([].concat.apply ([], l.filter (function (s) { return s.szerep === k; }).map (function (s) { return s.kont.map (function (x) { return { p: x.p, ly: x.ly }; }); })), 4).filter (function (x) { return x.ter > 3; }); }
    function Ossz (u) { return u.reduce (function (s, x) { return s + x.ter; }, 0); }
    var fel = Unio ('felett'), al = Unio ('alatt'), nul = TrNulla (), megj = []; if (!fel.length) return { baj: 'Nincs terepszint feletti szint kijelölve.' };
    // a loggia a beépített területbe beleszámít (a szintterületbe nem)
    var lg = AvLoggias (a, l), nelkul = lg.nelkul; fel = lg.fel;
    var kiall = AvKiallo (a, fel, nul == null ? a.lent : nul), tul = kiall.erkTul + kiall.eloTul + kiall.alacsony;
    var kie = AvKiemelt (al, fel, l), kiemelt = kie.ter, kiemBe = st.kiemelt !== 'nem'; var T1 = a.telek ? SokTer (a.telek) : NaN, Ta = Szam (A ('telek')), telek = isFinite (T1) ? T1 : Ta, bf = Ossz (fel) + (tul > 0.5 ? tul : 0) + (kiemBe ? kiemelt : 0), ba = Ossz (al), sf = l.filter (function (s) { return s.szerep === 'felett'; }).reduce (function (s, x) { return s + x.ter; }, 0), sa = l.filter (function (s) { return s.szerep === 'alatt'; }).reduce (function (s, x) { return s + x.ter; }, 0), fszt = AvFolszint (l, fel), z = a.telek ? AvZoldRacs (a.telek, fszt, fel, st) : null;
    // rajz: bal oldalt a beépítés, jobbra a zöldfelület, alatta a szintek körvonala, közös léptékben
    var tl = a.telek, minden = [].concat.apply (tl || [], fel.concat (al).map (function (x) { return x.p; })), b = Doboz (minden, 0), W = b[2] - b[0], H = b[3] - b[1], KER = 16, r = AvTabla (AvLeptek (W, H, 190 - 2 * KER, 150)), mm = r.mm, el = (W + 2 * KER * mm) + 4 * mm;
    function Told (g, dx, dy) { return g.map (function (p) { return [p[0] + dx, p[1] + dy]; }); }
    fel.forEach (function (x) { var g = [x.p].concat (x.ly); r.Folt (g, [232, 232, 232]); g.forEach (function (q) { r.Zart (q, 0.35); }); }); al.forEach (function (x) { [x.p].concat (x.ly).forEach (function (q) { r.Zart (q, 0.18, { szagg: true }); }); });
    if (kiemBe) kie.foltok.forEach (function (f) { if (!f.g.length) return; r.Folt (f.g, [205, 205, 205]); r.Vonalka (f.g, 1, 1.2, 0.1); f.g.forEach (function (q) { r.Zart (q, 0.13); }); });
    kiall.foltok.forEach (function (f) { if (!f.o || !f.g.length) return; f.g.forEach (function (q) { r.Zart (q, 0.13); }); if (f.o === 2) { r.Folt (f.g, [205, 205, 205]); r.Vonalka (f.g, 1, 1.2, 0.1); } });
    if (a.hely) r.Zart (a.hely, 0.13, { szagg: true, sz: AV_SZU }); if (tl) r.Zart (tl, 0.5);
    var tav = tl ? AvTavolsagok (tl, fel) : []; tav.forEach (function (t) { r.Meret (t.p, t.t, F (t.d)); });
    var ml = TrMeretek ({ alap: fel.map (function (x) { return { p: x.p, ly: x.ly }; }), meglevo: [{ p: minden }], terv: [], bb: b, epKoz: 4.5 * mm, pont: function () { return null; } }, mm); ml.v.forEach (function (v) { r.v.push (v); }); ml.t.forEach (function (t) { r.t.push (t); });
    var kp = AvBelso (fel[0]); r.Sz (kp[0], kp[1] + 2.4 * mm, 'Beépített terület', 2.4, { f: 1, hat: 1 }); r.Sz (kp[0], kp[1] - 1.6 * mm, F (bf) + ' m²', 2.8, { f: 1, hat: 1 }); if (isFinite (telek)) r.Sz (kp[0], kp[1] - 5.4 * mm, F (bf / telek * 100) + ' %', 2.2, { hat: 1 });
    var kb = AvKeret ([b[0] - KER * mm, b[1] - KER * mm, b[2] + KER * mm, b[3] + (KER - 1) * mm], ml, mm), ft = kb[3] + 3 * mm; el = Math.max (el, kb[2] - b[0] + 5 * mm);
    r.Sz (b[0], ft, 'Beépítés', 3, { h: 'b', f: 1 }); if (terepAdat.eszak != null) AvEszak (r, kb[2] - 8 * mm, kb[3] - 8 * mm, terepAdat.eszak);
    r.Resz ([kb[0], kb[1], kb[2], ft + 3 * mm], { sor: 0 });
    if (z) {
      AvZoldRajz (r, z, fszt, fel, tl, function (g) { return Told (g, el, 0); });
      r.Sz (b[0] + el, ft, 'Zöldfelület', 3, { h: 'b', f: 1 }); r.Resz ([b[0] + el - 3 * mm, kb[1], b[2] + el + 3 * mm, ft + 3 * mm], { sor: 0 });
    }
    // táblázatok
    function M (v) { return F (v) + ' m²'; } function Pr (v) { return isFinite (telek) ? F (v / telek * 100) + ' %' : ''; }
    function Eloir (k, v, irany, me) { var e = Szam (A (k)); return isFinite (e) && isFinite (v) ? [(irany === 'max' ? 'legf. ' : 'legal. ') + F (e, e % 1 ? 2 : 0) + me, (irany === 'max' ? v <= e + 0.005 : v >= e - 0.005) ? 'megfelel' : 'nem felel meg'] : ['', '']; }
    var mut = [['Telek területe', isFinite (telek) ? M (telek) : 'nincs adat', '', '', '']]; mut.push (['Beépítettség terepszint felett', M (bf), Pr (bf)].concat (Eloir ('e_felett', bf / telek * 100, 'max', ' %'))); var tulNy = al.length ? Math.max (0, Ossz (Unio2 (fel, al)) - Ossz (fel)) : 0, tm = AlattMod () === 'tul'; if (ba) { mut.push (['Beépítettség terepszint alatt', M (ba), Pr (ba)].concat (tm ? ['', ''] : Eloir ('e_alatt', ba / telek * 100, 'max', ' %'))); mut.push (['   ebből az épületen túlnyúló', M (tulNy), Pr (tulNy)].concat (tm ? Eloir ('e_alatt', tulNy / telek * 100, 'max', ' %') : ['', ''])); }
    mut.push (['Szintterület, terepszint felett', M (sf), isFinite (telek) ? F (sf / telek) + ' m²/m²' : ''].concat (Eloir ('e_szint', sf / telek, 'max', ''))); if (z) mut.push (['Zöldfelület, beszámítható', M (z.o.besz), Pr (z.o.besz)].concat (Eloir ('e_zold', z.o.besz / telek * 100, 'min', ' %')));
    var tablak = [{ cim: 'Beépítési mutatók', fej: ['', 'terület', 'arány', 'előírás', ''], sz: [29, 19, 17, 18, 17], sorok: mut }], os = ['Összesen', '', F (sf + sa), F (l.reduce (function (s, x) { return s + (x.szerep === 'nem' ? 0 : x.netto); }, 0))]; os.f = 1;
    tablak.push ({ cim: 'Szintenként (m²)', fej: ['Szint', 'padlószint', 'bruttó', 'nettó'], sz: [40, 20, 20, 20], sorok: l.map (function (s) { return [s.nev + (s.szerep === 'nem' ? ' (nem számít)' : s.szerep === 'alatt' ? ' (terepszint alatt)' : ''), TrJel (s.z), F (s.ter), F (s.netto)]; }).concat ([os]) });
    var kt = [['Loggia, az épülettömegen belül', F (Math.max (0, Ossz (fel) - nelkul)), 'beszámít'], ['Erkély, 2,00 m-es sávon belül', F (kiall.erkBent), 'nem számít'], ['Erkély, a sávon túl', F (kiall.erkTul), 'beszámít'], ['Előtető, eresz, 1,50 m-es sávon belül', F (kiall.eloBent), 'nem számít'], ['Előtető, eresz, a sávon túl', F (kiall.eloTul), 'beszámít'], ['A terephez 2,00 m-nél közelebbi kiálló födém', F (kiall.alacsony), 'beszámít'], ['Terepszint alatti szint 1,00 m-nél jobban kiemelkedő, túlnyúló része', F (kiemelt), kiemBe ? 'beszámítva' : 'nincs beszámítva']].filter (function (x) { return Szam (x[1]) >= 0.5; }); if (kt.length) tablak.push ({ cim: 'Loggia és kiálló részek a beépítésben (m²)', sz: [58, 20, 22], sorok: kt });
    var kul = {}; l.forEach (function (s) { Object.keys (s.kul).forEach (function (k) { kul[k] = (kul[k] || 0) + s.kul[k]; }); }); if (Object.keys (kul).length) tablak.push ({ cim: 'Külső terek, a bruttó területben nincsenek benne (m²)', sz: [60, 40], sorok: Object.keys (kul).map (function (k) { return [k, F (kul[k])]; }) });
    if (z) tablak.push ({ cim: 'Zöldfelület (m²)', fej: ['', 'terület', 'számít', 'beszámítva'], sz: [46, 18, 16, 20], sorok: AvZoldSorok (z.o) });
    var jel = [[{ t: 'mezo', sz: [232, 232, 232], keret: 0.35 }, 'Beépített terület terepszint felett']]; if (kiall.erkBent + kiall.eloBent > 0.5) jel.push ([{ t: 'mezo', keret: 0.13 }, 'Kiálló erkély, előtető: nem számít']); if (tul > 0.5 || kiemBe && kiemelt > 0.5) jel.push ([{ t: 'mezo', sz: [205, 205, 205], v: 1, koz: 1.2, keret: 0.13 }, 'Kiálló, terepből kiemelkedő rész, amely beszámít']); if (al.length) jel.push ([{ t: 'vonal', szagg: 1, mm: 0.18 }, 'Terepszint alatti építményrész széle']); if (tl) jel.push ([{ t: 'vonal', mm: 0.5 }, 'Telekhatár']); if (a.hely) jel.push ([{ t: 'vonal', szagg: 1, mm: 0.13, sz: AV_SZU }, 'Építési hely']);
    if (z) jel = jel.concat (AvZoldJel (z.o));
    // megjegyzések
    l.forEach (function (s) { if (s.szerep !== 'nem' && s.ki != null && s.ki > 0.02 && s.ki < 0.98) megj.push (s.nev + ': a kerülete ' + F (s.ki * 100, 0) + ' %-án emelkedik 1,00 m-nél jobban a csatlakozó terep fölé; a számítás terepszint ' + (s.szerep === 'felett' ? 'felettinek' : 'alattinak') + ' veszi, a szerepe átállítható.'); });
    if (ba && tm && isFinite (Szam (A ('e_alatt')))) megj.push ('A terepszint alatti ' + F (Szam (A ('e_alatt')), 0) + ' %-os előírás arra a részre vonatkozik, amely fölött nincs épület; az épület alatt annyi építhető be, mint fölötte.');
    if (tulNy > 1) megj.push ('A terepszint alattinak vett szint ' + M (tulNy) + ' területen nyúlik túl a felső szinteken. Ebből ' + M (kiemelt) + ' teteje van 1,00 m-nél magasabban a legközelebbi csatlakozó terepnél: ez a TÉKA 5. § 145. szerint a terepszint feletti beépítésbe is beszámít' + (kiemBe ? ', és benne is van.' : ', de a fenti értékben nincs benne; vele együtt ' + M (bf + kiemelt) + ', ' + Pr (bf + kiemelt) + '.'));
    function Unio2 (x, y) { return AvTomeg (x.concat (y).map (function (q) { return { p: q.p, ly: q.ly }; }), 4).filter (function (q) { return q.ter > 3; }); }
    if (kiall.eloBent + kiall.eloTul > 0.5) megj.push ('Erkély az a kiálló födém, amelyen erkély vagy terasz zóna van; a többi kiálló födémet előtetőként, ereszként veszi. A sávokat az épülettömegtől méri (TÉKA 5. § 145. b).');
    megj.push ('A szintek bruttó területe a falak külső síkján belüli terület; a terasz, erkély, loggia nincs benne (10. § (1)). A liftakna és a több szintes tér minden szinten benne van, ezt a 10. § (3) szerint le lehet vonni.');
    if (isFinite (T1) && isFinite (Ta) && Math.abs (T1 - Ta) > 1) megj.push ('A telekhatár területe a modellben ' + M (T1) + ', az Adatlapon ' + M (Ta) + '. A számítás a modellbelivel dolgozik.');
    if (!tl) megj.push ('A modellben nincs zárt telekhatár, ezért a zöldfelület nem számítható.');
    if (z) megj = megj.concat (AvZoldMegj (z.o, st, T1));
    return { r: r, tablak: tablak, jelek: jel, megj: megj, adat: { felett: bf, alatt: ba, alatttul: ba ? tulNy : 0, szint: sf, zold: z ? z.o.besz : null } };
  },
  gombok: function () { return '<button data-m="avmle" title="A Beépítés fejezet értékei közé írja">Átírás a műleírás Beépítés fejezetébe</button>'; },
  beall: function (st) {
    var l = AvSzintek (), h = '<table class="t"><tr><th>Szint</th><th class="j">Padló</th><th class="j">Bruttó</th><th class="j">Terep fölé emelkedik</th><th>Szerep</th></tr>' + l.map (function (s) { return '<tr><td>' + Esc (s.nev) + '</td><td class="j">' + TrJel (s.z) + '</td><td class="j">' + F (s.ter) + ' m²</td><td class="j">' + (s.ki == null ? '?' : F (s.ki * 100, 0) + ' %') + '</td><td>' + AvVag ('szint.' + s.sz, AV_SZINTSZEREP, (st.szint || {})[s.sz] || s.auto) + '</td></tr>'; }).join ('') + '</table><p class="halv">Terepszint feletti, ha a kerülete legalább felén 1,00 m-nél jobban kiemelkedik a csatlakozó terepből.</p>' + (isFinite (Szam (A ('e_alatt'))) ? '<div class="gsor"><span>A terepszint alatti ' + Esc (A ('e_alatt')) + ' % mire vonatkozik?</span>' + AvVag ('alattmod', [['tul', 'Az épületen túlnyúló részre'], ['ossz', 'A teljes alatti beépítésre']], AlattMod ()) + '</div>' : '') + (l.some (function (s) { return ((st.szint || {})[s.sz] || s.auto) === 'alatt'; }) ? '<div class="gsor"><span>A mélygarázs terepből kiemelkedő, túlnyúló része a terepszint feletti beépítésben</span>' + AvVag ('kiemelt', [['nem', 'Nincs benne'], ['igen', 'Beszámít']], st.kiemelt === 'nem' ? 'nem' : 'igen') + '</div>' : '');
    h += '<p class="halv">A fóliák szerepe (zöld, burkolt) és a zöldtető öntözése a Zöldfelület nézetben állítható.</p>';
    return h;
  } };
function AvZoldJel (o) {
  var j = [[{ t: 'mezo', sz: AV_ZSZIN[1], keret: 0.1 }, 'Teljes értékű zöldfelület']]; if (o.konzol > 0.5) j.push ([{ t: 'mezo', sz: AV_ZSZIN[2], keret: 0.1 }, 'Zöld kiálló épületrész alatt']);
  if (Object.keys (o.garazs).length + Object.keys (o.teto).length + o.kicsi) j.push ([{ t: 'mezo', sz: AV_ZSZIN[3], keret: 0.1, v: 1, koz: 1.4 }, 'Zöldtető, építményen lévő zöld']); if (o.kicsi > 0.5) j.push ([{ t: 'mezo', sz: AV_ZSZIN[7], keret: 0.1 }, 'Zöldtető 10 m² alatt: nem számít']); if (o.burk > 0.5) j.push ([{ t: 'mezo', sz: AV_ZSZIN[4], keret: 0.1 }, 'Burkolt felület']); if (o.ism > 0.5) j.push ([{ t: 'mezo', sz: AV_ZSZIN[6], keret: 0.1 }, 'Nincs felület a modellben']); return j;
}
// === Idomtervek: a beépített terület és minden szint körvonala teljesen méretezve ===================================================
AV_TERV.idom = { cim: 'Idomtervek', ref: 'ID', fajl: 'Idomtervek', beallTerv: 'terulet', leiras: 'A beépített terület és a szintek körvonala minden töréssel méretezve, a bruttó és nettó területekkel. TÉKA 5. § 138., 145. pont, 10. § (1).',
  szamol: function () {
    var a = AvAlap (), st = AvAll ('terulet'), l = AvSzintek (); if (!l.length) return { baj: 'Nincs zóna a modellben, ezért nem különíthetők el az épület szintjei.' }; l.forEach (function (s) { s.szerep = (st.szint || {})[s.sz] || s.auto; });
    var lg = AvLoggias (a, l), rajz = [], ir = a.ir, co = Math.cos (ir), si = Math.sin (ir), kiemBe = st.kiemelt !== 'nem';
    if (lg.fel.length) { var al = AvTomeg ([].concat.apply ([], l.filter (function (s) { return s.szerep === 'alatt'; }).map (function (s) { return s.kont.map (function (x) { return { p: x.p, ly: x.ly }; }); })), 4).filter (function (x) { return x.ter > 3; }), kie = AvKiemelt (al, lg.fel, l); rajz.push ({ nev: 'Beépített terület terepszint felett', kont: lg.fel, ter: lg.fel.reduce (function (q, x) { return q + x.ter; }, 0), kie: kiemBe && kie.ter > 0.5 ? kie : null, elso: true }); }
    l.forEach (function (s) { rajz.push ({ nev: s.nev, z: s.z, kont: s.kont, ter: s.ter, netto: s.netto, szerep: s.szerep, kul: terepAdat.zonak.filter (function (z) { return z.sz === s.sz && z.p && z.p.length > 2 && AV_KULSOZONA.test (z.nev || ''); }) }); });
    // egy rajz teljes kiterjedése: körvonal, kiemelkedő rész, külső terek
    function Pontok (x) { return [].concat.apply ([], x.kont.map (function (k) { return k.p; }).concat (x.kie ? x.kie.foltok.map (function (f) { return f.g[0]; }) : [], (x.kul || []).map (function (z) { return z.p; }))); }
    var minden = [].concat.apply ([], rajz.map (Pontok)), b = Doboz (minden, 0), W = b[2] - b[0], H = b[3] - b[1], KER = 10.4, r = AvTabla (AvLeptek (W, H, 262, 190)), mm = r.mm, cw = W + (2 * KER + 6) * mm, oszl = Math.max (1, Math.min (rajz.length < 3 ? 1 : 2, Math.floor (590 * mm / cw))), y0 = b[3], sor = 0, sorok = [], megj = []; if (avKeny && avKeny.lap) { var hasz = avKeny.lap[0] - 30 + 4, egy = W / mm + 2 * KER + 4; oszl = Math.max (1, Math.min (rajz.length, 4, avKeny.lap[1] > avKeny.lap[0] ? Math.floor (hasz / egy) : Math.floor ((hasz - 99) / egy) || Math.floor (hasz / egy))); }
    for (var i = 0; i < rajz.length; i += oszl) {
      var also = Infinity, rs = rajz.slice (i, i + oszl), mag = Math.max.apply (null, rs.map (function (x) { var d = Doboz (Pontok (x), 0); x.d = d; return d[3] - d[1]; }));
      rs.forEach (function (x, o) {
        var dx = o * cw, dy = y0 - x.d[3], K = x.kont.map (function (k) { return { p: k.p.map (function (p) { return [p[0] + dx, p[1] + dy]; }), ly: k.ly.map (function (g) { return g.map (function (p) { return [p[0] + dx, p[1] + dy]; }); }), ter: k.ter }; }), pont = [].concat.apply ([], K.map (function (k) { return k.p; }));
        (x.kul || []).forEach (function (z) { var g = z.p.map (function (p) { return [p[0] + dx, p[1] + dy]; }); pont = pont.concat (g); r.Zart (g, 0.07, { sz: [165, 165, 165] }); });
        if (x.kie) x.kie.foltok.forEach (function (f) { if (!f.g.length) return; var g = f.g.map (function (q) { return q.map (function (p) { return [p[0] + dx, p[1] + dy]; }); }); r.Folt (g, [215, 215, 215]); r.Vonalka (g, 1, 1.4, 0.08); g.forEach (function (q) { r.Zart (q, 0.13); }); pont = pont.concat (g[0]); });
        K.forEach (function (k) { var g = [k.p].concat (k.ly); r.Folt (g, x.szerep === 'alatt' || x.szerep === 'nem' ? [246, 246, 246] : [234, 234, 234]); g.forEach (function (q) { r.Zart (q, 0.35); r.Akadaly (q, true); }); });
        // ferde élek hossza az él mentén, belül; a tengelyirányúakat a méretláncok adják
        K.forEach (function (k) { var g = AvTer (k.p) > 0 ? k.p : k.p.slice ().reverse (); g.forEach (function (p, n) { var q = g[(n + 1) % g.length], h = Tav (p, q), ux = (q[0] - p[0]) / h, uy = (q[1] - p[1]) / h, fe = Math.min (Math.abs (ux * co + uy * si), Math.abs (-ux * si + uy * co)); if (fe < 0.004 || h < 4 * mm) return; var sz = Math.atan2 (uy, ux) * 180 / Math.PI; if (sz > 90.01) sz -= 180; if (sz <= -89.99) sz += 180; var mx = (p[0] + q[0]) / 2 - uy * 1.7 * mm, my = (p[1] + q[1]) / 2 + ux * 1.7 * mm; r.foglalt.push ([mx, my, 8 * mm, 4 * mm]); r.Sz (mx, my, F (h), 1.6, { hat: 1, r: Math.round (sz * 100) / 100, sz: [60, 60, 60] }); }); });
        var ml = TrMeretek ({ alap: K.map (function (k) { return { p: k.p, ly: k.ly }; }), meglevo: [{ p: pont }], terv: [], bb: b, elol: 4.5, epKoz: 1.7 * mm, pont: function () { return null; } }, mm); ml.v.forEach (function (v) { r.v.push (v); }); ml.t.forEach (function (t) { r.t.push (t); });
        var c = AvBelso (K[0]), ossz = x.ter + (x.kie ? x.kie.ter : 0); r.Szabad (c[0], c[1], 40 * mm, 12 * mm);
        r.Sz (c[0], c[1] + 1.8 * mm, F (x.ter) + ' m²', 3, { f: 1, hat: 1 }); r.Sz (c[0], c[1] - 2.4 * mm, x.elso ? (x.kie ? '+ kiemelkedő garázsrész ' + F (x.kie.ter) + ' m² = ' + F (ossz) + ' m²' : 'loggiákkal') : 'nettó ' + F (x.netto) + ' m²', 1.9, { hat: 1 });
        K.slice (1).forEach (function (k) { var u = AvBelso (k); r.Sz (u[0], u[1], F (k.ter) + ' m²', 1.8, { hat: 1 }); });
        (x.kul || []).forEach (function (z) { var u = AvBelso (z), t = SokTer (z.p); u = [u[0] + dx, u[1] + dy]; if (t > 60 * mm * mm && r.Szabad (u[0], u[1], 11 * mm, 4.6 * mm)) { r.Sz (u[0], u[1] + 1 * mm, String (z.nev).toLowerCase (), 1.3, { sz: [120, 120, 120], hat: 1 }); r.Sz (u[0], u[1] - 1 * mm, F (t) + ' m²', 1.3, { sz: [120, 120, 120], hat: 1 }); } });
        var kr = AvKeret ([x.d[0] + dx - KER * mm, x.d[1] + dy - KER * mm, x.d[2] + dx + KER * mm, y0 + KER * mm], ml, mm, 2.4);
        r.Sz (b[0] + dx, kr[3] + 1.8 * mm, x.nev + (x.elso ? '' : '   ' + TrJel (x.z) + (x.szerep === 'alatt' ? '   (terepszint alatt)' : x.szerep === 'nem' ? '   (nem számít)' : '')), 2.8, { h: 'b', f: 1 });
        r.Resz ([b[0] + dx - KER * mm, kr[1], b[2] + dx + KER * mm, kr[3] + 3.8 * mm], { sor: sor }); also = Math.min (also, kr[1]);
        if (!x.elso) sorok.push ([x.nev + (x.szerep === 'alatt' ? ' (terepszint alatt)' : x.szerep === 'nem' ? ' (nem számít)' : ''), TrJel (x.z), F (x.ter), F (x.netto)]);
      });
      sor++; y0 = also - (KER + 7) * mm;
    }
    function Os (k) { return l.filter (k).reduce (function (q, s) { return [q[0] + s.ter, q[1] + s.netto]; }, [0, 0]); } var f = Os (function (s) { return s.szerep === 'felett'; }), o2 = Os (function (s) { return s.szerep !== 'nem'; }), s1 = ['Terepszint felett', '', F (f[0]), F (f[1])], s2 = ['Összesen', '', F (o2[0]), F (o2[1])]; s1.f = s2.f = 1; sorok.push (s1, s2);
    var tablak = [{ cim: 'Szintenként (m²)', fej: ['Szint', 'padlószint', 'bruttó', 'nettó'], sz: [40, 20, 20, 20], sorok: sorok }]; if (rajz[0] && rajz[0].elso) { var e = rajz[0], bs = [['Épület a loggiák nélkül', F (lg.nelkul)], ['Loggiák', F (Math.max (0, e.ter - lg.nelkul))]]; if (e.kie) bs.push (['Terepszint alatti szint kiemelkedő része', F (e.kie.ter)]); var bo = ['Beépített terület', F (e.ter + (e.kie ? e.kie.ter : 0))]; bo.f = 1; bs.push (bo); tablak.unshift ({ cim: 'Beépített terület (m²)', sz: [65, 35], sorok: bs }); }
    megj.push ('Méretek méterben, a külső falsíkokon; a belső lánc a körvonal töréseit, a külső a teljes méretet adja. A ferde élek hossza az él mentén olvasható. A láncban a papíron 1,7 mm-nél közelebbi törések egy pontnak számítanak.', 'A bruttó terület a szint falainak külső síkján belüli terület, terasz, erkély és loggia nélkül. A nettó a helyiségek zónáinak összege.', 'A terület a körvonal sarokpontjaiból számított pontos érték, nem a kiírt, kerekített méretek szorzata.');
    return { r: r, tablak: tablak, jelek: [[{ t: 'mezo', sz: [234, 234, 234], keret: 0.35 }, 'Bruttó terület'], [{ t: 'mezo', sz: [246, 246, 246], keret: 0.35 }, 'Terepszint alatti szint'], [{ t: 'mezo', keret: 0.07 }, 'Terasz, erkély, loggia: a bruttóban nincs benne']].concat (rajz[0] && rajz[0].kie ? [[{ t: 'mezo', sz: [215, 215, 215], v: 1, koz: 1.4, keret: 0.13 }, 'Terepből kiemelkedő garázsrész']] : []), megj: megj, adat: { felett: f[0] } };
  },
  beall: function () { return '<p class="halv">A szintek szerepe a Terület és beépítés nézetben állítható.</p>'; } };
// === Zöldfelületi terv: a helyszínrajz helyén és tájolásában, foltonként számozva ====================================================
AV_TERV.zold = { cim: 'Zöldfelületi terv', ref: 'ZF', fajl: 'Zoldfeluleti_terv', beallTerv: 'terulet', leiras: 'A földszint körüli zöldfelület és az épület zöldtetői a helyszínrajzon, foltonként kimutatva. TÉKA 5. § 149–150., 157. pont, 49. §, 3. melléklet.',
  szamol: function () {
    var a = AvAlap (), st = AvAll ('terulet'), l = AvSzintek (), tl = a.telek; if (!tl) return { baj: 'A modellben nincs zárt telekhatár. Rajzold meg vonallánccal egy „telek” szót tartalmazó nevű fólián.' }; if (!l.length) return { baj: 'Nincs zóna a modellben, ezért nem található a földszint körvonala.' };
    l.forEach (function (s) { s.szerep = (st.szint || {})[s.sz] || s.auto; }); var fel = AvLoggias (a, l).fel; if (!fel.length) return { baj: 'Nincs terepszint feletti szint kijelölve.' };
    var fszt = AvFolszint (l, fel), z = AvZoldRacs (tl, fszt, fel, st), o = z.o, b = Doboz (tl, 0), KER = 12, r = AvTabla (AvLeptek (b[2] - b[0], b[3] - b[1], 388 - 2 * KER, 262 - 2 * KER)), mm = r.mm, T1 = SokTer (tl), sorsz = { talaj: 0, teto: 0 }, sorok = [], apro = 0, aproB = 0;
    AvZoldRajz (r, z, fszt, fel, tl, function (g) { return g; }); if (a.hely) r.Zart (a.hely, 0.13, { szagg: true, sz: AV_SZU });
    // számozott foltok: Z a talajon, T az épületen
    z.foltok.forEach (function (f) { f.b = f.ter * f.szaz / 100; if (f.ter < 3 || !f.szaz) { if (f.szaz) { apro += f.ter; aproB += f.b; } return; } f.n = (f.hol === 'teto' ? 'T' : 'Z') + (++sorsz[f.hol]); sorok.push ([f.n + '   ' + (f.hol === 'teto' ? 'zöldtető' : f.kl === 1 ? 'teljes értékű' : f.kl === 2 ? 'épületrész alatt' : 'mélygarázs fölött'), F (f.ter), f.szaz + ' %', F (f.b)]); });
    z.foltok.filter (function (f) { return f.n; }).sort (function (x, y) { return y.ter - x.ter; }).forEach (function (f) { var nagy = f.ter > 12000 * mm * mm * 0.01, w = 11 * mm; if (f.ter > 14 * mm * 8 * mm && r.Szabad (f.p[0], f.p[1], w, 6.5 * mm)) { r.Sz (f.p[0], f.p[1] + 1.3 * mm, f.n, 2.1, { f: 1, hat: 1 }); r.Sz (f.p[0], f.p[1] - 1.7 * mm, F (f.ter, 1) + ' m²', 1.7, { hat: 1 }); } else r.Cimke (f.p, f.n, 1.9, Math.PI / 4, { f: 1 }); });
    var kf = AvBelso (fszt[0]); if (r.Szabad (kf[0], kf[1], 34 * mm, 8 * mm)) { r.Sz (kf[0], kf[1] + 1.8 * mm, 'Földszint', 2.6, { f: 1, hat: 1 }); r.Sz (kf[0], kf[1] - 1.9 * mm, F (o.epulet) + ' m²', 2, { hat: 1 }); }
    var kr = [b[0] - KER * mm, b[1] - KER * mm, b[2] + KER * mm, b[3] + KER * mm]; if (terepAdat.eszak != null) { kr[2] += 4 * mm; AvEszak (r, kr[2] - 9.5 * mm, kr[3] - 10 * mm, terepAdat.eszak); } r.Resz (kr);
    if (apro > 0.05) sorok.push (['3 m²-nél kisebb foltok', F (apro), '', F (aproB)]); var os = ['Összesen', '', '', F (o.besz)]; os.f = 1; sorok.push (os);
    var e = Szam (A ('e_zold')), sz = o.besz / T1 * 100, tablak = [{ cim: 'Zöldfelület (m²)', fej: ['', 'terület', 'számít', 'beszámítva'], sz: [46, 18, 16, 20], sorok: AvZoldSorok (o) }, { cim: 'Megfelelés', sz: [60, 40], sorok: [['Telek területe', F (T1) + ' m²'], ['Beszámítható zöldfelület', F (sz) + ' %'], ['Teljes értékű a telekből', F (o.teljes / T1 * 100) + ' %']].concat (isFinite (e) ? [['Előírás, legalább', F (e, e % 1 ? 2 : 0) + ' %'], ['', sz >= e - 0.005 ? 'megfelel' : 'nem felel meg']] : []) }, { cim: 'Foltonként (m²)', fej: ['Folt', 'terület', 'számít', 'beszámítva'], sz: [44, 19, 15, 22], sorok: sorok }];
    var jel = AvZoldJel (o).concat ([[{ t: 'mezo', sz: [246, 246, 246], keret: 0.35 }, 'Földszint'], [{ t: 'vonal', szagg: 1, mm: 0.13, sz: [90, 90, 90] }, 'Felső szintek vetülete, loggiákkal'], [{ t: 'vonal', mm: 0.5 }, 'Telekhatár']]); if (a.hely) jel.push ([{ t: 'vonal', szagg: 1, mm: 0.13, sz: AV_SZU }, 'Építési hely']);
    return { r: r, tablak: tablak, jelek: jel, megj: AvZoldMegj (o, st, T1).concat (['Az Archicad-munkalapon a rajz a modell saját koordinátáin van, ezért nyomvonal-referenciaként vagy bemásolva pontosan a helyszínrajzra esik.']), adat: { zold: o.besz } };
  },
  beall: function (st) { var h = ''; st = AvAll ('terulet');
    if (AvAlap ().telek) h += '<table class="t"><tr><th>Fólia</th><th class="j">Terület</th><th>Szerep</th></tr>' + AvFeluletek ().map (function (x) { return '<tr><td>' + Esc (x.lay) + '</td><td class="j">' + TrM2 (x.ter) + '</td><td>' + AvVag ('folia.' + x.lay.replace (/\./g, '\u0001'), AV_FOLIASZEREP, x.szerep) + '</td></tr>'; }).join ('') + '</table><p class="halv">Egymás fölötti felületek közül a legfelső számít.</p><div class="gsor"><span>Zöldtető öntözése</span>' + AvVag ('viz', [['halo', 'Hálózati víz'], ['eso', 'Esővíz, szürkevíz']], st.viz === 'eso' ? 'eso' : 'halo') + '</div>';
    return h;
  } };
// A sokszög belsejének az a pontja, amely a széleitől a legtávolabb van (felirat helye)
function AvBelso (k) { var b = Doboz (k.p, 0), jo = Kozep (k.p), d = -1, n = 24; for (var i = 1; i < n; i++) for (var j = 1; j < n; j++) { var p = [b[0] + (b[2] - b[0]) * i / n, b[1] + (b[3] - b[1]) * j / n]; if (!Benn (p, k)) continue; var m = Infinity; [k.p].concat (k.ly || []).forEach (function (l) { l.forEach (function (q, u) { m = Math.min (m, SzakaszTav (p, q, l[(u + 1) % l.length])); }); }); m -= Tav (p, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]) * 0.15; if (m > d) { d = m; jo = p; } } return jo; }
function AvMuleirasba () { var v = avAll.er.terulet.adat, b = St ('beepites'); ['felett', 'alatt', 'alatttul', 'szint', 'zold'].forEach (function (k) { if (v[k] > 0) b[k] = F (v[k]).replace (/\s/g, ''); }); Valtozas (true); Allapot ('A számított értékek bekerültek a műleírás Beépítés fejezetébe.'); }

// === Földkiemelési terv =============================================================================================================
// A gödör felülete: minden alaplemez alsó síkja a munkatér széléig, onnan rézsű; ahol több lemez hat, a mélyebb. Rézsű: vízszintes / függőleges arány.
var AV_REZSU = [['0', 'Függőleges, megtámasztva'], ['0.5', '2:1'], ['0.75', '4:3'], ['1', '1:1'], ['1.5', '1:1,5']];
function AvGodor (a, st) {
  var n = isFinite (Szam (st.rez)) ? Szam (st.rez) : 1, mt = isFinite (Szam (st.munka)) ? Math.max (0, Szam (st.munka)) : 0.6, agy = isFinite (Szam (st.agy)) ? Math.max (0, Szam (st.agy)) / 100 : 0;
  var l = a.alap.map (function (s) { var kp = Kozep (s.p), mely = a.alap.some (function (o) { return o !== s && o.z0 > s.z0 + 0.05 && SokTer (o.p) > SokTer (s.p) && BelulVan (kp, o.p); }); return { s: s, b: s.z0 - agy, mt: mely ? 0 : mt, mely: mely, tb: Doboz (s.p, 0) }; });
  function D (p, e) { if (BelulVan (p, e.s.p)) return 0; var m = Infinity; e.s.p.forEach (function (q, i) { m = Math.min (m, SzakaszTav (p, q, e.s.p[(i + 1) % e.s.p.length])); }); return m; }
  // e: a meghatározó lemez, d: távolság a szélétől, z: a gödör felülete
  return { n: n, mt: mt, agy: agy, l: l, D: D, z: function (p) { var jo = null; l.forEach (function (e) { var dx = Math.max (e.tb[0] - p[0], p[0] - e.tb[2], 0), dy = Math.max (e.tb[1] - p[1], p[1] - e.tb[3], 0); if (jo && n > 0 && e.b + Math.max (0, Math.sqrt (dx * dx + dy * dy) - e.mt) / n >= jo.z) return; if (n === 0 && Math.sqrt (dx * dx + dy * dy) > e.mt) return; var d = D (p, e), k = d - e.mt, z = k <= 1e-9 ? e.b : n > 0 ? e.b + k / n : Infinity; if (isFinite (z) && (!jo || z < jo.z)) jo = { z: z, e: e, d: d }; }); return jo; } };
}
// A meglévő terep rácsa a gödör széléig kibővítve; a hálón kívül a legközelebbi hálópont szintje. E (p): terepszint
function AvTerepBovit (r, g) {
  var b = Doboz ([].concat.apply ([], g.l.map (function (e) { return e.s.p; })), 0), mel = 0, lent = Math.min.apply (null, g.l.map (function (e) { return e.b; })), k; for (k = 0; k < r.nx * r.ny; k++) if (r.ez[k] - lent > mel) mel = r.ez[k] - lent;
  var t = g.mt + mel * g.n + 2 * r.h, ox = Math.max (0, Math.ceil ((r.bb[0] - b[0] + t) / r.h)), oy = Math.max (0, Math.ceil ((r.bb[1] - b[1] + t) / r.h)), jx = Math.max (0, Math.ceil ((b[2] + t - r.bb[0]) / r.h) - r.nx), jy = Math.max (0, Math.ceil ((b[3] + t - r.bb[1]) / r.h) - r.ny), nx = r.nx + ox + jx, ny = r.ny + oy + jy, n = nx * ny;
  var o = { h: r.h, nx: nx, ny: ny, bb: [r.bb[0] - ox * r.h, r.bb[1] - oy * r.h, r.bb[0] - ox * r.h + nx * r.h, r.bb[1] - oy * r.h + ny * r.h], ez: new Float32Array (n).fill (NaN), kat: new Uint8Array (n), kul: new Uint8Array (n) }, sor = [], q = 0;
  for (var j = 0; j < r.ny; j++) for (var i = 0; i < r.nx; i++) { var v = r.ez[j * r.nx + i]; if (!isNaN (v)) { k = (j + oy) * nx + i + ox; o.ez[k] = v; sor.push (k); } }
  while (q < sor.length) { var u = sor[q++], x = u % nx; [x > 0 ? u - 1 : -1, x < nx - 1 ? u + 1 : -1, u - nx, u + nx].forEach (function (w) { if (w >= 0 && w < n && isNaN (o.ez[w])) { o.ez[w] = o.ez[u]; o.kul[w] = 1; sor.push (w); } }); }
  o.E = function (p) { var m = r.pont (p[0], p[1]); if (m) return m.e; var i = Math.floor ((p[0] - o.bb[0]) / o.h), j = Math.floor ((p[1] - o.bb[1]) / o.h); if (i < 0 || j < 0 || i >= nx || j >= ny) return null; var v = o.ez[j * nx + i]; return isNaN (v) ? null : v; };
  return o;
}
AV_TERV.kiemeles = { cim: 'Földkiemelési terv', ref: 'FK', fajl: 'Foldkiemelesi_terv', leiras: 'A munkagödör síkjai, munkatérrel és rézsűvel, a kiemelt és a visszatöltendő föld mennyiségével, a meglévő tereptől számolva.',
  szamol: function () {
    var a = AvAlap (), st = AvAll ('kiemeles'), g, r0; if (!a.alap.length) return { baj: 'Nem találom az épület alaplemezét a modellben.' }; if (!terepAdat.terepmind.length) return { baj: 'Nincs terepháló a modellben, ezért a kiemelés nem számítható.' };
    r0 = TrSzamol (); if (r0.baj) return { baj: r0.baj + ' A terep szerepét a Tereprendezés nézetben lehet beállítani.' }; g = AvGodor (a, st); var t0 = r0; r0 = AvTerepBovit (r0, g);
    var c = r0.h * r0.h, N = r0.nx * r0.ny, o = { V: 0, alap: 0, ter: 0, max: 0, kul: 0, sik: {} }, f = new Float32Array (N).fill (NaN), dt = new Float32Array (N).fill (NaN), k;
    for (k = 0; k < N; k++) {
      var e = r0.ez[k]; if (isNaN (e)) continue; var p = [r0.bb[0] + (k % r0.nx + 0.5) * r0.h, r0.bb[1] + (Math.floor (k / r0.nx) + 0.5) * r0.h], q = g.z (p); f[k] = q ? Math.min (5, q.z - e) : 5; dt[k] = q ? Math.min (9, q.d - q.e.mt) : 9; if (!q || q.z >= e) continue;
      var m = e - q.z; o.V += m * c; o.ter += c; if (m > o.max) o.max = m; var al = null; g.l.forEach (function (x) { if (p[0] >= x.tb[0] && p[0] <= x.tb[2] && p[1] >= x.tb[1] && p[1] <= x.tb[3] && BelulVan (p, x.s.p) && (!al || x.b < al.b)) al = x; }); if (r0.kul[k]) o.kul += m * c; if (al && al.b < e) { o.alap += (e - al.b) * c; var sk = al.b.toFixed (2); (o.sik[sk] = o.sik[sk] || { ter: 0, V: 0 }).ter += c; o.sik[sk].V += (e - al.b) * c; }
    }
    if (o.V < 0.5) return { baj: 'A terep az alaplemez alatt van, nincs mit kiemelni.' };
    // keret: a gödör és a telek
    var tl = a.telek && a.alap.some (function (s) { return BelulVan (Kozep (s.p), a.telek); }) ? a.telek : null, minden = [].concat.apply (tl || [], a.alap.map (function (s) { return s.p; })), felso = TrSzintvonal (r0, f, -1e-4, false).map (function (v) { return TrRitkit (v, 0.05); }); felso.forEach (function (v) { minden = minden.concat (v); });
    var b = Doboz (minden, 0), W = b[2] - b[0], H = b[3] - b[1], KER = 19, r = AvTabla (AvLeptek (W, H, 388 - 2 * KER, 230 - 2 * KER)), mm = r.mm, megj = [], k0 = AvKituzKontur ('alap'), LV = [105, 105, 105];
    // meglévő szintvonalak
    var nul = TrNulla () || 0, zl = TrLepes (t0), fel = []; function Kereten (v) { var l = [[]]; v.forEach (function (p) { if (p[0] > b[0] - 2 * mm && p[0] < b[2] + 2 * mm && p[1] > b[1] - 2 * mm && p[1] < b[3] + 2 * mm) l[l.length - 1].push (p); else if (l[l.length - 1].length) l.push ([]); }); return l.filter (function (x) { return x.length > 1; }); }
    for (var z = Math.ceil ((t0.z0 - nul) / zl) * zl + nul; z <= t0.z1; z += zl) [].concat.apply ([], TrSzintvonal (t0, t0.ez, z + 1e-5, false).map (Kereten)).forEach (function (v) { v = TrRitkit (v, 0.05); r.Vo (v, 0.1, { szagg: true, sz: LV }); if (VonalHossz (v) > 8) fel.push ([v, z]); });
    if (tl) r.Zart (tl, 0.5); if (a.hely) r.Zart (a.hely, 0.13, { szagg: true, sz: AV_SZU });
    // gödörfenék széle lemezenként, felső él, rézsűjelek
    var also = TrSzintvonal (r0, dt, 1e-3, false).map (function (v) { return TrRitkit (v, 0.05); });
    if (g.mt > 0) also.forEach (function (v) { r.Vo (v, 0.25); }); felso.forEach (function (v) { r.Vo (v, 0.35); });
    k0.forEach (function (x) { [x.p].concat (x.ly).forEach (function (q) { r.Zart (q, 0.25, { szagg: true }); r.Akadaly (q, true); }); }); g.l.filter (function (e) { return e.mely; }).forEach (function (e) { r.Zart (e.s.p, 0.25); r.Akadaly (e.s.p, true); });
    if (g.n > 0) felso.forEach (function (v) {
      var h = 0, kov = 0, sorsz = 0; for (var i = 1; i < v.length; i++) { var L = Tav (v[i - 1], v[i]); while (kov <= h + L) { var t = (kov - h) / L, p = [v[i - 1][0] + (v[i][0] - v[i - 1][0]) * t, v[i - 1][1] + (v[i][1] - v[i - 1][1]) * t], q = g.z (p); kov += 1.8 * mm; sorsz++; if (!q || q.d - q.e.mt < 0.3) continue; var cel = null, legj = Infinity; q.e.s.p.forEach (function (s, j) { var w = q.e.s.p[(j + 1) % q.e.s.p.length], hh = Tav (s, w), u = Math.max (0, Math.min (1, ((p[0] - s[0]) * (w[0] - s[0]) + (p[1] - s[1]) * (w[1] - s[1])) / hh / hh)), x = [s[0] + (w[0] - s[0]) * u, s[1] + (w[1] - s[1]) * u], d = Tav (p, x); if (d < legj) { legj = d; cel = x; } }); var hossz = (q.d - q.e.mt) * (sorsz % 2 ? 0.45 : 0.9); r.Vo ([p, [p[0] + (cel[0] - p[0]) / legj * hossz, p[1] + (cel[1] - p[1]) / legj * hossz]], 0.1); } h += L; }
    });
    // síkok felirata
    var hely = {}; g.l.slice ().sort (function (x, y) { return SokTer (y.s.p) - SokTer (x.s.p); }).forEach (function (e) { var sk = e.b.toFixed (2); if (!e.mely && hely[sk]) return; hely[sk] = 1; var kp = e.mely ? Kozep (e.s.p) : AvBelso (e.s); if (e.mely) { r.Cimke (kp, TrJel (e.b) + (AvMbf (e.b) ? ' (' + AvMbf (e.b) + ')' : ''), 1.9, Math.PI / 4, { f: 1 }); return; } r.Szabad (kp[0], kp[1], 46 * mm, 10 * mm); r.Sz (kp[0], kp[1] + 2 * mm, 'Gödörfenék ' + TrJel (e.b), 3, { f: 1, hat: 1 }); if (AvMbf (e.b)) r.Sz (kp[0], kp[1] - 2.2 * mm, AvMbf (e.b), 2, { hat: 1 }); });
    // sarkok mélysége: a meglévő terep és a gödörfenék
    var sar = []; k0.forEach (function (x) { x.p.forEach (function (p, i) { var ki = AvIranyKi (x.p, i), t = r0.E ([p[0] + Math.cos (ki) * 0.05, p[1] + Math.sin (ki) * 0.05]), q = g.z ([p[0] - Math.cos (ki) * 0.02, p[1] - Math.sin (ki) * 0.02]); if (t == null || !q) return; sar.push ({ p: p, e: t, b: q.z, ki: ki }); }); });
    sar.forEach (function (s, i) { r.Kor (s.p, 0.6, 0.13, { tele: 1 }); r.Cimke (s.p, String (i + 1), 2.2, s.ki, { f: 1 }); });
    fel.sort (function (x, y) { return VonalHossz (y[0]) - VonalHossz (x[0]); }).slice (0, 30).forEach (function (v) { var p = v[0][Math.floor (v[0].length / 2)]; if (r.Szabad (p[0], p[1], 8 * mm, 3.5 * mm)) r.Sz (p[0], p[1], TrJel (v[1]), 1.5, { hat: 1, sz: LV }); });
    var ml = TrMeretek ({ alap: k0.map (function (x) { return { p: x.p, ly: x.ly }; }), meglevo: [{ p: minden }], terv: [], bb: b, epKoz: 3 * mm, pont: function () { return null; } }, mm); ml.v.forEach (function (v) { r.v.push (v); }); ml.t.forEach (function (t) { r.t.push (t); });
    // metszetvonalak
    var co = Math.cos (a.ir), si = Math.sin (a.ir); function Be (p) { return [p[0] * co + p[1] * si, -p[0] * si + p[1] * co]; } function Vi (p) { return [p[0] * co - p[1] * si, p[0] * si + p[1] * co]; }
    var ab = Doboz ([].concat.apply ([], a.alap.map (function (s) { return s.p.map (Be); })), 0), rb = Doboz (minden.map (Be), 0), m1 = Szam (st.m1), m2 = Szam (st.m2), y1 = ab[1] + (ab[3] - ab[1]) * (isFinite (m1) ? m1 : 50) / 100, x1 = ab[0] + (ab[2] - ab[0]) * (isFinite (m2) ? m2 : 50) / 100, metsz = [['A', [rb[0], y1], [rb[2], y1]], ['B', [x1, rb[1]], [x1, rb[3]]]];
    metsz.forEach (function (m, i) { var n = 14.5 * mm; function K (q, d) { return Vi (i ? [q[0], q[1] + d] : [q[0] + d, q[1]]); } r.Vo ([K (m[1], -n), K (m[2], n)], 0.25, { szagg: true }); [K (m[1], -n - 2 * mm), K (m[2], n + 2 * mm)].forEach (function (p) { r.Sz (p[0], p[1], m[0], 3.5, { f: 1 }); }); m[1] = Vi (m[1]); m[2] = Vi (m[2]); });
    var kr = AvKeret ([b[0] - KER * mm, b[1] - KER * mm, b[2] + KER * mm, b[3] + KER * mm], ml, mm);
    if (terepAdat.eszak != null) AvEszak (r, kr[2] - 9 * mm, kr[3] - 10 * mm, terepAdat.eszak);
    r.Resz (kr);
    // metszetek
    var ay = kr[1] - 6 * mm;
    metsz.forEach (function (m, i) {
      var L = Tav (m[1], m[2]), ux = (m[2][0] - m[1][0]) / L, uy = (m[2][1] - m[1][1]) / L, l = [], lo = Infinity, hi = -Infinity, s, elo = null;
      function Q (s) { var p = [m[1][0] + ux * s, m[1][1] + uy * s], t = r0.E (p), q = g.z (p); return t != null ? { s: s, e: t, z: q && q.z < t ? q.z : t } : null; }
      for (s = 0; s <= L; s += 0.05) { var u = Q (s); if (u && elo && Math.abs (u.z - elo.z) > 0.12) { var x = elo.s, y = s; for (var j = 0; j < 8; j++) { var w = Q ((x + y) / 2); if (w && Math.abs (w.z - elo.z) < Math.abs (w.z - u.z)) x = (x + y) / 2; else y = (x + y) / 2; } l.push ({ s: x, e: elo.e, z: elo.z }, { s: x, e: u.e, z: u.z }); } l.push (u || { s: s, e: NaN, z: NaN }); if (u) { lo = Math.min (lo, u.z); hi = Math.max (hi, u.e); } elo = u; }
      if (!isFinite (lo)) return; var z0 = Math.floor (lo - nul - 0.4) + nul, z1 = Math.ceil (hi - nul + 0.6) + nul, X = b[0], Y0 = ay - 8 * mm - (z1 - z0); function Y (z) { return Y0 + z - z0; }
      r.Sz (X, ay - 3 * mm, m[0] + '–' + m[0] + ' metszet', 3, { h: 'b', f: 1 }); for (var zz = z0; zz <= z1 + 1e-6; zz++) { r.Vo ([[X, Y (zz)], [X + L, Y (zz)]], 0.1, { sz: [190, 190, 190] }); if (Math.round (zz - nul) % Math.max (1, Math.ceil (2.4 * mm)) === 0) r.Sz (X - 1.5 * mm, Y (zz), TrJel (zz), 1.6, { h: 'j' }); }
      var tet = z1 - 0.2, sze = TrEgyesit (TrElmetszett (t0, m[1], m[2]).map (function (q) { return [q[0], q[1], Math.max (q[2], z0), Math.min (q[3], tet)]; })); sze.folt.forEach (function (q) { r.Folt ([[[X + q[0], Y (q[2])], [X + q[1], Y (q[2])], [X + q[1], Y (q[3])], [X + q[0], Y (q[3])]]], [240, 240, 240]); }); sze.el.forEach (function (q) { if (q[1] === q[3] && Math.abs (q[1] - tet) < 0.02) return; r.Vo ([[X + q[0], Y (q[1])], [X + q[2], Y (q[3])]], 0.1, { sz: AV_SZU }); });
      // kiemelt föld
      var po = null; function Zar () { if (po && po.a.length > 1) { var g2 = TrRitkit (po.a, 0.01).concat (TrRitkit (po.b, 0.01).reverse ()).filter (function (p, j, w) { return Tav (p, w[(j + 1) % w.length]) > 1e-3; }); if (g2.length > 2 && SokTer (g2) > 0.02) r.Vonalka ([g2], 1, 2.2, 0.08, { sz: LV }); } po = null; }
      l.forEach (function (p) { if (isNaN (p.e) || p.e - p.z < 0.01) { Zar (); return; } if (!po) po = { a: [], b: [] }; po.a.push ([X + p.s, Y (p.e)]); po.b.push ([X + p.s, Y (p.z)]); }); Zar ();
      [['e', 0.2, { szagg: true }], ['z', 0.35, {}]].forEach (function (w) { var v = []; function Ki () { if (v.length > 1) r.Vo (TrRitkit (v, 0.008), w[1], w[2]); v = []; } l.forEach (function (p) { if (isNaN (p[w[0]])) Ki (); else v.push ([X + p.s, Y (p[w[0]])]); }); Ki (); });
      r.Resz ([X - 12 * mm, Y0 - 2 * mm, X + L + 2 * mm, ay + 1 * mm], { sor: 1 + i }); ay = Y0 - 10 * mm;
    });
    // táblázatok
    var vissza = o.V - o.alap, laz = Szam (st.laz), so = [['Kiemelt föld összesen', TrM3 (o.V)], ['   ebből az épület alatt', TrM3 (o.alap)], ['   ebből munkatér és rézsű', TrM3 (vissza)], ['Visszatöltés az épület köré', TrM3 (vissza)], ['Elszállítandó, tömör térfogatban', TrM3 (o.alap)]]; if (laz > 1 && laz < 2) so.push (['Elszállítandó, lazán (' + F (laz) + '-szeres)', TrM3 (o.alap * laz)]); so.push (['A gödör felső területe', TrM2 (o.ter)], ['Legnagyobb mélység', F (o.max) + ' m']);
    var tablak = [{ cim: 'Földmennyiség', sorok: so, sz: [62, 38] }, { cim: 'Kiemelési síkok', fej: ['Sík', 'mBf', 'terület', 'kiemelés'], sz: [24, 28, 24, 24], sorok: Object.keys (o.sik).map (Number).sort (function (x, y) { return y - x; }).map (function (q) { var s = o.sik[q.toFixed (2)]; return [TrJel (q), AvMbf (q).replace (' mBf', ''), TrM2 (s.ter), TrM3 (s.V)]; }) },
      { cim: 'Sarokpontok', fej: ['Pont', 'meglévő terep', 'gödörfenék', 'mélység (m)'], sz: [16, 30, 28, 26], sorok: sar.map (function (s, i) { return [String (i + 1), TrJel (s.e), TrJel (s.b), F (Math.max (0, s.e - s.b))]; }) }];
    var jel = [[{ t: 'vonal', mm: 0.35 }, 'A gödör felső éle'], [{ t: 'vonal', mm: 0.25, szagg: 1 }, 'Alaplemez széle']]; if (g.mt > 0) jel.push ([{ t: 'vonal', mm: 0.25 }, 'Gödörfenék széle, ' + F (g.mt) + ' m munkatérrel']); jel.push ([{ t: 'vonal', szagg: 1, mm: 0.1, sz: LV }, 'Meglévő terep, szintvonal ' + F (zl) + ' m-enként']); if (tl) jel.push ([{ t: 'vonal', mm: 0.5 }, 'Telekhatár']); jel.push ([{ t: 'mezo', v: 1, koz: 2 }, 'Kiemelt föld a metszeten'], [{ t: 'pont', tele: 1 }, 'Alaplemez sarokpontja']);
    // megjegyzések
    megj.push ('Rézsű: ' + (g.n ? AV_REZSU.concat ([[String (g.n), F (g.n)]]).filter (function (x) { return Number (x[0]) === g.n; })[0][1] + ' (függőleges : vízszintes)' : 'függőleges fal, megtámasztással') + ', munkatér ' + F (g.mt) + ' m. A hajlásszöget, a megtámasztást és a víztelenítést a talajvizsgálati jelentés és a tartószerkezeti terv határozza meg.');
    megj.push (g.agy > 0 ? 'A gödörfenék az alaplemez alsó síkja alatt ' + F (g.agy * 100, 0) + ' cm-rel van (szerelőbeton, ágyazat).' : 'A gödörfenék az alaplemez alsó síkja; a szerelőbeton és az ágyazat vastagsága nincs megadva.');
    megj.push ('A mélyítéseknél (liftakna, zsomp) nincs külön munkatér. A térfogat tömör földre értendő, a meglévő tereptől számolva, humuszleszedés nélkül.');
    if (tl) { var ki3 = 0; felso.forEach (function (v) { v.forEach (function (p) { if (BelulVan (p, tl)) return; ki3 = Math.max (ki3, Math.min.apply (null, tl.map (function (q, i) { return SzakaszTav (p, q, tl[(i + 1) % tl.length]); }))); }); }); if (ki3 > 0.05) megj.unshift ('A gödör felső éle legfeljebb ' + F (ki3) + ' m-rel átlépi a telekhatárt: ott megtámasztás vagy meredekebb rézsű kell.'); }
    if (o.kul > 1) megj.push ('A gödör túlér a meglévő terep hálóján; ott a háló szélének szintjével számol (' + TrM3 (o.kul) + ').');
    return { r: r, tablak: tablak, jelek: jel, megj: megj, adat: { V: o.V, alap: o.alap } };
  },
  beall: function (st) {
    function Csuszka (k, cim) { var v = Szam (st[k]); return '<label>' + cim + ' <input type="range" min="2" max="98" data-av="' + k + '" value="' + (isFinite (v) ? v : 50) + '"></label>'; }
    return '<div class="gsor"><span>Rézsű</span>' + AvVag ('rez', AV_REZSU, isFinite (Szam (st.rez)) ? Szam (st.rez) : 1) + '</div><div class="gsor"><label>Munkatér ' + AvBe ('munka', st.munka, { ph: '0,60', w: 60 }) + ' m</label><label>Szerelőbeton, ágyazat ' + AvBe ('agy', st.agy, { ph: '0', w: 60 }) + ' cm</label><label>Lazulási tényező ' + AvBe ('laz', st.laz, { ph: 'pl. 1,25', w: 70 }) + '</label></div><div class="gsor">' + Csuszka ('m1', 'A–A helye') + Csuszka ('m2', 'B–B helye') + '</div>';
  } };
