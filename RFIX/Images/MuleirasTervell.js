// PHN Asszisztens – tervellenőrzés a modellből. A szabályok a TervellLista.js-ben, az adatok a Terv.cpp-ből jönnek.
// Eredmény: jo | hiba | tisztazando | nem_erinti. Hiányzó adatnál mindig tisztazando, sosem jo.
var geo = null, tvNyers = null, tvTart = false, tvAll = { futas: 0, halad: '', fut: false, uzenet: '', szur: 'nyitott', nyit: {}, spec: false, ideje: '', felul: '' };

// --- Mértan -----------------------------------------------------------------------------
function Tav (a, b) { return Math.sqrt ((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
function SzakaszTav (p, a, b) {
  var dx = b[0] - a[0], dy = b[1] - a[1], h = dx * dx + dy * dy, t = h ? Math.max (0, Math.min (1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / h)) : 0;
  return Tav (p, [a[0] + t * dx, a[1] + t * dy]);
}
function BelulVan (p, k) {
  var b = false;
  for (var i = 0, j = k.length - 1; i < k.length; j = i++) if ((k[i][1] > p[1]) !== (k[j][1] > p[1]) && p[0] < (k[j][0] - k[i][0]) * (p[1] - k[i][1]) / (k[j][1] - k[i][1]) + k[i][0]) b = !b;
  return b;
}
function Benn (p, e) { return !!(e.p && e.p.length > 2 && BelulVan (p, e.p) && !(e.ly || []).some (function (l) { return BelulVan (p, l); })); }
function SokszogTav (p, k) { if (k.length > 2 && BelulVan (p, k)) return 0; return VonalTav (p, k, true); }
function VonalTav (p, k, zart) { var m = Infinity; for (var i = 0; i < k.length - (zart ? 0 : 1); i++) m = Math.min (m, SzakaszTav (p, k[i], k[(i + 1) % k.length])); return m; }
function SokTer (k) { var t = 0; k.forEach (function (p, i) { var q = k[(i + 1) % k.length]; t += p[0] * q[1] - q[0] * p[1]; }); return Math.abs (t) / 2; }
function Kozep (k) { var x = 0, y = 0; k.forEach (function (p) { x += p[0]; y += p[1]; }); return [x / k.length, y / k.length]; }
// A legkisebb befoglaló téglalap [keskenyebb, hosszabb] mérete
function Befoglalo (k) {
  var jo = null;
  k.forEach (function (p, i) {
    var q = k[(i + 1) % k.length], h = Tav (p, q); if (h < 0.01) return;
    var ux = (q[0] - p[0]) / h, uy = (q[1] - p[1]) / h, a = [Infinity, -Infinity, Infinity, -Infinity];
    k.forEach (function (r) { var u = r[0] * ux + r[1] * uy, v = -r[0] * uy + r[1] * ux; a = [Math.min (a[0], u), Math.max (a[1], u), Math.min (a[2], v), Math.max (a[3], v)]; });
    var m = [a[1] - a[0], a[3] - a[2]].sort (function (x, y) { return x - y; });
    if (!jo || m[0] * m[1] < jo[0] * jo[1] - 1e-6) jo = m;
  });
  return jo || [0, 0];
}
// Két domború sokszög közös része
function Metszet (a, b) {
  var ki = a.slice (), t = 0;
  b.forEach (function (p, i) { var q = b[(i + 1) % b.length]; t += p[0] * q[1] - q[0] * p[1]; });
  var s = t >= 0 ? 1 : -1;
  for (var i = 0; i < b.length && ki.length; i++) {
    var p = b[i], q = b[(i + 1) % b.length], be = ki; ki = [];
    var o = function (r) { return s * ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); };
    for (var j = 0; j < be.length; j++) {
      var u = be[j], v = be[(j + 1) % be.length], ou = o (u), ov = o (v);
      if (ou >= 0) ki.push (u);
      if ((ou >= 0) !== (ov >= 0)) { var f = ou / (ou - ov); ki.push ([u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f]); }
    }
  }
  return ki;
}

// --- Térbeli rács: egy ponthoz csak a közeli elemeket nézzük -------------------------------------
var CELLA = 4;
function Doboz (l, r) { var b = [Infinity, Infinity, -Infinity, -Infinity]; l.forEach (function (p) { b[0] = Math.min (b[0], p[0] - r); b[1] = Math.min (b[1], p[1] - r); b[2] = Math.max (b[2], p[0] + r); b[3] = Math.max (b[3], p[1] + r); }); return b; }
function Racs (kulcs) {
  geo.racs = geo.racs || {}; if (geo.racs[kulcs]) return geo.racs[kulcs];
  var o = {}, r = kulcs === 'falak' || kulcs === 'korlatok' || kulcs === 'oszlopok' || kulcs === 'fuggofalak' ? 0.8 : 0.01;
  geo[kulcs].forEach (function (e) {
    var l = e.iv || e.p || e.v || []; if (!Array.isArray (l) || !l.length) return;
    var b = e.bb = Doboz (l, r + (e.iv ? e.v || 0 : 0));
    for (var x = Math.floor (b[0] / CELLA); x <= Math.floor (b[2] / CELLA); x++) for (var y = Math.floor (b[1] / CELLA); y <= Math.floor (b[3] / CELLA); y++) (o[x + '|' + y] = o[x + '|' + y] || []).push (e);
  });
  return geo.racs[kulcs] = o;
}
function Kozel (kulcs, p) { return (Racs (kulcs)[Math.floor (p[0] / CELLA) + '|' + Math.floor (p[1] / CELLA)] || []).filter (function (e) { return p[0] >= e.bb[0] && p[0] <= e.bb[2] && p[1] >= e.bb[1] && p[1] <= e.bb[3]; }); }

// --- Segédek --------------------------------------------------------------------------------
function SzNev (i) { var s = (modell.szintek || []).filter (function (x) { return x.i === i; })[0]; return s && s.nev ? s.nev : i + '. szint'; }
function Cmm (v) { return F (v) + ' m'; }
function ZonaRend () {          // GUID → [csoport, zóna]
  return Memo ('tvzona', function () { var o = {}; ZonaCsoportok ().forEach (function (c) { c.zonak.forEach (function (z) { if (z.g) o[z.g] = { cs: c, z: z }; }); }); return o; });
}
function ZonaItt (p, z) { return Kozel ('zonak', p).filter (function (x) { return Math.abs (x.z - z) < 0.6 && Benn (p, x); })[0]; }
function ParkGeo (z) { return !!(z.p && z.p.length > 2) && /parkoló|gépkocsi.?beálló|várakozóhely/.test (Kn (z)) && !/kerékpár|motor|közleked/.test (Kn (z)) && SokTer (z.p) < 40; }
function ZNev (z) { return [z.szam || z.id, z.nev].filter (Boolean).join (' ') || 'zóna'; }
var TvNev = {
  parkolo: /parkol|parking|várakozóhely|gépkocsi.?beáll/i, akadaly: /akadály|mozgás|rokkant|disabled/i, kemeny: /kémény|schiedel|égéstermék|chimney/i,
  tuzelo: /kandalló|kályha|kazán|sparhelt|kandall|fireplace|stove|boiler/i, korlat: /korlát|mellvéd|railing/i,
  szabad: /terasz|erkély|loggia|galéria|tornác|függőfolyosó|tetőkert|járható/i, nemJarhato: /tető|zöldtető|attika|párkány|előtető|alap|lábazat/i
};

// A pont alatti legközelebbi járható sík vagy terep: { z, honnan }
function AlattaZ (p, z, kihagy) {
  var jo = null;
  Kozel ('fodemek', p).forEach (function (f) { if (f !== kihagy && f.z1 <= z + 0.05 && (!jo || f.z1 > jo.z) && Benn (p, f)) jo = { z: f.z1, honnan: 'födém' }; });
  geo.lepcsok.forEach (function (l) { var k = LepcsoKontur (l); if (k.length > 2 && BelulVan (p, k)) { var lz = LepcsoZ (l, p); if (lz <= z + 0.5 && /* a felfelé induló lépcső első fokai mellett nincs hova leesni */ (!jo || lz > jo.z)) jo = { z: lz, honnan: 'lépcső' }; } });
  var t = TerepZ (p, z); if (t != null && (!jo || t > jo.z)) jo = { z: t, honnan: 'terep' };
  if (!jo && !geo.terep.length && z > 0) jo = { z: 0, honnan: 'nulla' };
  return jo;
}
// A terep magassága terepmodellenként a legközelebbi pontokból, távolsággal súlyozva; több egymás fölötti
// terep közül a járósík alatti legmagasabb számít (a feltöltés, járda külön terepként is szerepelhet)
function TerepZ (p, z) {
  var jo = null;
  Kozel ('terep', p).forEach (function (t) {
    if (!Benn (p, t) || !t.pt.length) return;
    if (!t.pr) { t.pr = {}; t.pt.forEach (function (q) { var k = Math.floor (q[0] / 5) + '|' + Math.floor (q[1] / 5); (t.pr[k] = t.pr[k] || []).push (q); }); }
    var l = [], cx = Math.floor (p[0] / 5), cy = Math.floor (p[1] / 5), meg = 1, s = 0, o = 0;
    if (t.pt.length < 60) l = t.pt;
    else for (var r = 0; r < 60 && meg >= 0; r++) {
      for (var x = -r; x <= r; x++) for (var y = -r; y <= r; y++) if (Math.max (Math.abs (x), Math.abs (y)) === r) l = l.concat (t.pr[(cx + x) + '|' + (cy + y)] || []);
      if (l.length > 5) meg--;
    }
    l.forEach (function (q) { var d = Math.max (0.05, Tav (p, q)), w = 1 / (d * d); s += w; o += w * q[2]; });
    if (s && (z == null || o / s <= z + 0.05) && (jo == null || o / s > jo)) jo = o / s;
  });
  return jo;
}
function LepcsoKontur (l) { return l.kont || (l.kont = (l.bal || []).concat ((l.jobb || []).slice ().reverse ())); }
function VonalHossz (v) { var h = 0; for (var i = 1; i < v.length; i++) h += Tav (v[i - 1], v[i]); return h; }
// A legalsó zónás szint magassága: alatta nincs hova leesni, ott csak a szabadtéri perem számít
function Lent () { return geo.lent != null ? geo.lent : (geo.lent = geo.zonak.length ? Math.min.apply (null, geo.zonak.map (function (z) { return z.z; })) : -Infinity); }
// Álló szerkezet (fal, oszlop, függönyfal) a pontban, a járósík fölött 0,5–1,0 m között
function AlloFal (p, z) {
  function A (e) { return e.p && e.p.length > 2 && e.z0 < z + 0.5 && e.z1 > z + 0.94 && BelulVan (p, e.p); }
  return Kozel ('falak', p).some (A) || Kozel ('oszlopok', p).some (A) || Kozel ('fuggofalak', p).some (function (e) { return e.z0 < z + 0.5 && e.z1 > z + 0.94 && FuggoTav (p, e) < 0.12; });
}
function FuggoTav (p, e) { return (e.vo || []).length ? Math.min.apply (null, e.vo.map (function (x) { return SzakaszTav (p, x[0], x[1]); })) : SokszogTav (p, e.p); }
// Zárt tér (felvonóakna, helyiség zóna nélkül): mind a négy irányban fal van 4 m-en belül
function Zart (p, z, ir) {
  return [[ir[0], ir[1]], [-ir[0], -ir[1]], [-ir[1], ir[0]], [ir[1], -ir[0]]].every (function (d) { for (var t = 0; t <= 4; t += 0.1) if (AlloFal ([p[0] + d[0] * t, p[1] + d[1] * t], z)) return true; return false; });
}

// --- Szintkóták ---------------------------------------------------------------------------------
// A kóta kiírt száma („-0,02”, „-3,15m=+180,97 mbf”); a tengerszint feletti érték nem kell
function KotaErtek (t) { var m, re = /([+\-−–±]?)\s?(\d{1,3}[.,]\d{2,3})(\s*m?\s*b\.?\s*f)?/gi; while ((m = re.exec (t || ''))) if (!m[3] && !/^\s*m\s*b/i.test (t.slice (re.lastIndex))) return parseFloat (m[2].replace (',', '.')) * (/[\-−–]/.test (m[1]) ? -1 : 1); return null; }
// A ±0,00 helye a modellben: a kóták és az alattuk lévő burkolatok leggyakoribb különbsége; null = nem egyértelmű
function KotaNulla () {
  if (geo.nulla !== undefined) return geo.nulla;
  var db = {}, legj = null, ossz = 0;
  (geo.szintkotak || []).forEach (function (k) {
    k.ert = KotaErtek (k.t); if (k.ert == null || !k.k) return;
    var sz = (modell.szintek || []).filter (function (x) { return x.i === k.sz; })[0]; if (!sz) return;
    var f = Kozel ('fodemek', k.k).filter (function (x) { return x.z1 > sz.m - 0.3 && x.z1 < sz.m + 0.5 && Benn (k.k, x); }).sort (function (a, b) { return b.z1 - a.z1; })[0]; if (!f) return;
    var d = Math.round ((f.z1 - k.ert) * 100) / 100; ossz++; db[d] = (db[d] || 0) + 1; if (legj == null || db[d] > db[legj]) legj = d;
  });
  return geo.nulla = legj != null && db[legj] >= 3 && db[legj] >= ossz * 0.5 ? legj : null;
}
function Szintjel (z) { var n = KotaNulla (), v = Math.round ((z - (n || 0)) * 100) / 100; return (v > 0 ? '+' : v < 0 ? '−' : '±') + F (Math.abs (v)); }
// A ponthoz legközelebbi szabadtéri kóta 3 m-en belül, modellmagasságban
function TerepKota (p) {
  var n = KotaNulla (), jo = null; if (n == null) return null;
  geo.szintkotak.forEach (function (k) { if (k.ert == null || !k.k) return; var d = Tav (p, k.k); if (d < 3 && (!jo || d < jo.d) && !Kozel ('zonak', k.k).some (function (z) { return Benn (k.k, z); })) jo = { z: k.ert + n, d: d, g: k.g }; });
  return jo;
}
// A helyiség valódi magassága: a padlóburkolat tetejétől a fölötte lévő első födém aljáig, több pont közepes értéke
function ValodiMag (z) {
  if (z.vm !== undefined) return z.vm;
  var l = [], b, i, j; z.vm = null; if (!z.p || z.p.length < 3) return null;
  b = Doboz (z.p, 0);
  for (i = 1; i < 8; i++) for (j = 1; j < 8; j++) {
    var p = [b[0] + (b[2] - b[0]) * i / 8, b[1] + (b[3] - b[1]) * j / 8]; if (!Benn (p, z)) continue;
    var also = null, felso = null;
    Kozel ('fodemek', p).forEach (function (f) { if (!Benn (p, f)) return; if (f.z1 > z.z - 0.3 && f.z1 < z.z + 0.5 && (also == null || f.z1 > also)) also = f.z1; if (f.z0 > z.z + 1.5 && (felso == null || f.z0 < felso)) felso = f.z0; });
    if (also != null && felso != null && felso - also < 6 && !Kozel ('tetok', p).concat (Kozel ('hejak', p)).some (function (t) { return t.z0 < felso && t.z1 > also + 1 && BelulVan (p, t.p); })) l.push (felso - also);
  }
  if (!l.length) return null;
  l.sort (function (x, y) { return x - y; });
  return z.vm = Math.round (l[Math.floor (l.length / 2)] * 1000 + 0.01) / 1000;
}
function Cm2 (v) { return Math.round (v * 100 + 1e-6) / 100; }
// Melyik méret nem elég: [[név, van, kell], ...] → { rossz, jo } szöveg; az elégséges méret is látszik
function MeretBaj (l) {
  var r = [], j = [];
  l.forEach (function (x) { if (x[1] < x[2] - 0.005) r.push (x[0] + ' ' + Cmm (x[1]) + ', legalább ' + Cmm (x[2]) + ' kell (' + Math.max (1, Math.round ((x[2] - x[1]) * 100)) + ' cm hiányzik)'); else j.push (x[0] + ' ' + Cmm (x[1])); });
  return { rossz: r.join ('; '), jo: j.join (', ') };
}
// Üvegfelület: a könyvtári elem saját adata, ennek hiányában a tok és a szárny nélküli méret
function Uveg (a, ajto) {
  var n = a.sze * a.mag;
  if (a.uveg > 0.01 && a.uveg <= n) return { m2: a.uveg, honnan: 'elem' };
  if (ajto) return null;
  if (a.tok > 0) { var t = 2 * (a.tok + (a.szarny || 0)); return { m2: Math.max (0, a.sze - t) * Math.max (0, a.mag - t), honnan: 'tok' }; }
  return { m2: n * 0.7, honnan: 'becsles' };
}
// A lépcső járófelülete a ponthoz legközelebbi járóvonal-helyen; a pihenőkön nem emelkedik
// A lépcső felbontása a járólapokból: karok (fokszámmal) és pihenők (hosszal, fordulással) a járóvonal mentén.
// l.jl: [[x, y, 1 = pihenő, sorszám]]; a fokok helye a járóvonalra vetítve. Vissza: null, ha nincs járólapadat
function LepcsoBont (l) {
  if (l.bont !== undefined) return l.bont; l.bont = null; var v = l.jv || [], jl = (l.jl || []).slice ().sort (function (a, b) { return a[3] - b[3]; }), S = [0], elozo = 0; if (v.length < 2 || jl.length < 2 || jl.length < (l.jarolap || 0)) return null;
  for (var i = 1; i < v.length; i++) S.push (S[i - 1] + Tav (v[i - 1], v[i]));
  var t = jl.map (function (q) { var jo = elozo, m = Infinity; for (var i = 1; i < v.length; i++) { var h = S[i] - S[i - 1]; if (h < 1e-6) continue; var u = Math.max (0, Math.min (1, ((q[0] - v[i - 1][0]) * (v[i][0] - v[i - 1][0]) + (q[1] - v[i - 1][1]) * (v[i][1] - v[i - 1][1])) / (h * h))), s = S[i - 1] + u * h, d = Tav (q, [v[i - 1][0] + (v[i][0] - v[i - 1][0]) * u, v[i - 1][1] + (v[i][1] - v[i - 1][1]) * u]); if (s >= elozo - 0.01 && d < m - 1e-6) { m = d; jo = s; } } elozo = jo; return jo; });
  var koz = []; for (i = 1; i < jl.length; i++) if (!jl[i][2] && !jl[i - 1][2]) koz.push (t[i] - t[i - 1]); koz.sort (function (a, b) { return a - b; });
  var bel = koz.length ? koz[Math.floor (koz.length / 2)] : l.bel; if (l.bel > 0) bel = l.bel; if (!(bel > 0)) return null;
  var karok = [], pih = [], resz = [], n = 0;
  for (i = 0; i < jl.length; i++) {
    if (!jl[i][2]) { n++; resz.push ({ t0: t[i] - bel / 2, t1: t[i] + bel / 2, i: i }); continue; }
    var k = i; while (k + 1 < jl.length && jl[k + 1][2]) k++; // több egymás utáni pihenőlap egy pihenő
    if (i > 0) { karok.push (n + 1); n = 0; } if (i > 0 && k + 1 < jl.length) {
      var t0 = t[i - 1] + bel / 2, t1 = t[k + 1] - bel / 2, f = []; for (var j = 1; j < v.length - 1; j++) { var a = [v[j][0] - v[j - 1][0], v[j][1] - v[j - 1][1]], b = [v[j + 1][0] - v[j][0], v[j + 1][1] - v[j][1]], c = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot (a[0], a[1]) * Math.hypot (b[0], b[1]) || 1); if (S[j] > t0 && S[j] < t1 && c < 0.966) f.push (S[j]); }
      pih.push ({ hossz: t1 - t0, fordulo: f.length, meret: f.length ? Math.min (f[0] - t0, t1 - f[f.length - 1]) + l.kar / 2 : t1 - t0, utan: karok.length }); resz.push ({ t0: t0, t1: t1, i: k, pih: 1 });
    } i = k;
  }
  if (n) karok.push (Math.max (1, l.fok - karok.reduce (function (s, x) { return s + x; }, 0)));
  return l.bont = { karok: karok, pih: pih, bel: bel, resz: resz, S: S };
}
// A lépcső felszíne a pontban; orr: a fokok éleit érintő vonal, a belmagasság onnan mérendő (87. § (7))
function LepcsoZ (l, p, orr) {
  var bo = LepcsoBont (l); if (bo) {
    var w = l.jv, md = Infinity, s = 0; for (var q = 1; q < w.length; q++) { var hq = bo.S[q] - bo.S[q - 1], dq = SzakaszTav (p, w[q - 1], w[q]); if (dq < md) { md = dq; s = bo.S[q - 1] + (hq ? Math.max (0, Math.min (hq, ((p[0] - w[q - 1][0]) * (w[q][0] - w[q - 1][0]) + (p[1] - w[q - 1][1]) * (w[q][1] - w[q - 1][1])) / hq)) : 0); } }
    var mf = l.h / l.fok, r = bo.resz.filter (function (x) { return s <= x.t1; })[0] || bo.resz[bo.resz.length - 1]; if (r.pih) return l.z + (r.i + 1) * mf; return l.z + Math.min (l.h, (r.i + Math.max (0, Math.min (1, (s - r.t0) / (r.t1 - r.t0))) + (orr ? 1 : 0)) * mf);
  }
  var v = l.jv || [], ossz = 0, itt = 0, m = Infinity;
  for (var i = 1; i < v.length; i++) {
    var h = Tav (v[i - 1], v[i]), fok = !(l.jvt || [])[i - 1], d = SzakaszTav (p, v[i - 1], v[i]);
    if (d < m) { var t = h ? Math.max (0, Math.min (1, ((p[0] - v[i - 1][0]) * (v[i][0] - v[i - 1][0]) + (p[1] - v[i - 1][1]) * (v[i][1] - v[i - 1][1])) / (h * h))) : 0; m = d; itt = ossz + (fok ? h * t : 0); }
    if (fok) ossz += h;
  }
  return l.z + (ossz ? l.h * itt / ossz : 0);
}

// Mi védi a peremet: a legmagasabb védelem magassága a járósík fölött; { mag, szeles, g, tipus }
// ir: a perem iránya; a rá merőleges korlát vagy fal csak a közvetlen végénél számít
function Vedelem (p, z, ir) {
  var jo = null;
  function Parh (a, b) { var h = Tav (a, b); return !ir || h < 1e-6 || Math.abs ((b[0] - a[0]) * ir[0] + (b[1] - a[1]) * ir[1]) / h > 0.7; }
  function V (mag, tipus, g, szeles) { if (mag > 0.2 && (!jo || mag > jo.mag)) jo = { mag: mag, tipus: tipus, g: g, szeles: szeles }; }
  Kozel ('korlatok', p).forEach (function (k) {
    var v = k.v || [];
    for (var i = 1; i < v.length; i++) {
      if (SzakaszTav (p, v[i - 1], v[i]) > (Parh (v[i - 1], v[i]) ? 0.5 : 0.15)) continue;
      var h = Tav (v[i - 1], v[i]), t = h ? Math.max (0, Math.min (1, ((p[0] - v[i - 1][0]) * (v[i][0] - v[i - 1][0]) + (p[1] - v[i - 1][1]) * (v[i][1] - v[i - 1][1])) / (h * h))) : 0, cs = k.cs || [];
      var em = (cs[i - 1] || 0) * (1 - t) + (cs[i] || 0) * t, mag = k.mk && k.mk.length >= i ? k.mk[i - 1] : k.mag, also = k.z + em;
      if (mag > 0 && also - z > -0.6 && also - z < 1.0) V (also + mag - z, 'korlát', k.g);
    }
  });
  // az egymás fölötti falak egy védelemnek számítanak, a födémvastagságnyi hézag nem szakítja meg
  var kozel = Kozel ('falak', p).filter (function (f) {
    if (!f.p || f.z1 < z - 0.5) return false;
    var d = f.iv ? Math.max (0, VonalTav (p, f.iv) - f.v) : SokszogTav (p, f.p), ho = null;
    f.p.forEach (function (a, i) { var b = f.p[(i + 1) % f.p.length]; if (!ho || Tav (a, b) > Tav (ho[0], ho[1])) ho = [a, b]; });
    // magas fal mellett iránytól függetlenül nincs hova leesni; alacsony fal csak a perem vonalában véd
    return d <= (f.iv || !ho || Parh (ho[0], ho[1]) ? 0.5 : f.z1 >= z + 0.945 ? 0.15 : 0.08);
  }).sort (function (a, b) { return a.z0 - b.z0; });
  kozel.forEach (function (f) {
    if (f.z0 > z + 0.15) return;
    var fent = f.z1; kozel.forEach (function (g) { if (g !== f && g.z0 >= f.z0 && g.z0 <= fent + 0.5 && g.z1 > fent) fent = g.z1; });
    if (fent >= z + 0.2) V (fent - z, 'fal', f.g, f.v);
  });
  Kozel ('fuggofalak', p).forEach (function (f) { if (f.z0 < z + 0.3 && f.z1 > z + 0.2 && FuggoTav (p, f) <= 0.5 + (f.v || 0) / 2) V (f.z1 - z, 'függönyfal', f.g); });
  geo.targyak.forEach (function (t) { if (TvNev.korlat.test (t.nev) && t.p && t.p.length > 1 && t.z0 < z + 0.6 && t.z1 > z && SokszogTav (p, t.p) <= 0.31) V (t.z1 - z, 'korláttárgy', t.g); });
  Kozel ('oszlopok', p).forEach (function (o) { if (o.p && o.p.length > 2 && o.z0 < z + 0.1 && SokszogTav (p, o.p) <= 0.05) V (o.z1 - z, 'oszlop', o.g); });
  return jo;
}

// Járható-e a födém pereme: van-e rajta helyiség vagy terasz (zóna), illetve nyílik-e rá ajtó
function Jarhato (f, bent) {
  if (ZonaItt (bent, f.z1)) return true;
  if (TvNev.nemJarhato.test (f.nev + ' ' + f.id)) return false;
  if (f.ajtos == null) f.ajtos = geo.ajtok.some (function (a) { return a.k && a.z != null && Math.abs (a.z - f.z1) < 0.35 && [1, -1].some (function (o) { var d = a.fv / 2 + 0.4; return Benn ([a.k[0] - a.ir[1] * d * o, a.k[1] + a.ir[0] * d * o], f); }); });
  return f.ajtos || TvNev.szabad.test (f.nev + ' ' + f.id);
}

// --- Vizsgálatok -------------------------------------------------------------------------------
function TvFuttat () {
  var ki = [], volt = {};
  function T (kod, eredmeny, x) { x = x || {}; x.kod = kod; x.eredmeny = eredmeny; x.elemek = x.elemek || []; volt[kod] = 1; ki.push (x); }
  function Ossz (kod, db, mi) { if (!volt[kod]) T (kod, 'jo', { hely: db + ' ' + mi + ' vizsgálva' }); }
  var lakoH = /lakas/.test (FoRend ()), koz = Kapcs ('kozhasznalatu') === true, tobb = EgysegSzam ().lakas > 1, kicsi = EgysegSzam ().lakas > 0 && EgysegSzam ().lakas <= 6;

  // I24, I15: védelem nélküli vagy alacsony perem. 0,5 m-enként nézzük a járható felületek szélét:
  // ha a perem mellett fal, függönyfal vagy oszlop van, nem kell korlát; kívül a legmagasabb elérhető síkig mérünk.
  var peremDb = 0, nemMert = [], kotaElt = [];
  geo.fodemek.forEach (function (f) {
    if (!f.p || f.p.length < 3) return;
    [f.p].concat (f.ly || []).forEach (function (k) {
      var pontok = [];
      k.forEach (function (a, i) {
        var b = k[(i + 1) % k.length], h = Tav (a, b), n = Math.max (1, Math.ceil (h / 0.5)); if (h < 0.05) return;
        var nx = (b[1] - a[1]) / h, ny = -(b[0] - a[0]) / h;
        for (var j = 0; j < n; j++) {
          var t = (j + 0.5) / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], o = Benn ([p[0] + nx * 0.05, p[1] + ny * 0.05], f) ? -1 : 1;
          pontok.push ({ p: p, n: [nx * o, ny * o], h: h / n, ir: [(b[0] - a[0]) / h, (b[1] - a[1]) / h] });
        }
      });
      function Ki (q, d) { return [q.p[0] + q.n[0] * d, q.p[1] + q.n[1] * d]; }
      // összefüggő szakaszok
      var sz = [], akt = null;
      pontok.forEach (function (q) {
        var tipus = '', v = null, al = null, mely = null, z = f.z1, be = Ki (q, -0.3), zona = ZonaItt (be, z), lent = zona && zona.z < Lent () + 0.3, szabadter = zona && TvNev.szabad.test (zona.nev);
        q.be = be;
        // a legalsó szint belső tereinek nincs széle (garázs, pince, talajon fekvő padló)
        if (lent && !szabadter) { akt = null; return; }
        // a keskeny, mélyebben lévő perem (kavicssáv, födémszél) még nem folytatás, ezért 0,5 m-re nézünk ki
        var folyt = [0.5, 0.6].some (function (d) { var r = Ki (q, d); return Kozel ('fodemek', r).some (function (g) { return g !== f && Math.abs (g.z1 - z) < 0.8 && Benn (r, g); }); });
        var felette = Kozel ('fodemek', be).some (function (g) { return g !== f && g.z0 < z + 0.5 && g.z1 > z + 0.05 && Benn (be, g); });
        if (!folyt && !felette && ![-0.3, -0.15, 0, 0.1, 0.2, 0.3, 0.4, 0.5].some (function (d) { return AlloFal (Ki (q, d), z); })) {
          [0.5, 0.6].forEach (function (d) { var x = AlattaZ (Ki (q, d), z, f); if (x && (!al || x.z > al.z)) al = x; });
          mely = al ? z - al.z : null;
          if (mely == null || mely > 0.805) {
            v = Vedelem (q.p, z, q.ir); peremDb++;
            if (!v) tipus = 'nincs'; else if (v.mag < 0.945 && !(v.szeles >= 0.3 && v.mag >= 0.795)) tipus = v.mag < 0.3 ? 'nincs' : 'alacsony';
          }
        }
        if (tipus && akt && akt.tipus === tipus && (tipus === 'nincs' || akt.v.g === v.g)) { akt.h += q.h; if (mely != null && !(akt.mely >= mely)) { akt.mely = mely; akt.al = al; } akt.pontok.push (q); }
        else if (tipus) { akt = { tipus: tipus, h: q.h, mely: mely, al: al, v: v, pontok: [q] }; sz.push (akt); }
        else akt = null;
      });
      if (sz.length > 1 && sz[0].tipus === sz[sz.length - 1].tipus && sz[0].tipus === 'nincs' && sz[0].pontok[0] === pontok[0] && sz[sz.length - 1].pontok.indexOf (pontok[pontok.length - 1]) >= 0) { sz[0].h += sz.pop ().h; }
      sz.forEach (function (s) {
        if (s.h < 0.45) return;
        var q = s.pontok[Math.floor (s.pontok.length / 2)]; if (!Jarhato (f, q.be)) return;
        var zn = ZonaItt (q.be, f.z1), hely = SzNev (f.sz) + ', ' + (zn ? ZNev (zn) : f.id || f.nev || 'födém'), kota = TerepKota (Ki (q, 0.8));
        if (s.mely == null) {
          if (!kota && !zn) return;
          if (!kota) { nemMert.push ({ g: (zn || f).g, sz: f.sz, hely: hely, h: s.h }); return; }
          s.mely = f.z1 - kota.z; s.al = { z: kota.z, honnan: 'szintkóta' }; if (s.mely <= 0.805) return;
        }
        var kivul = s.al.honnan === 'nulla' ? 'nincs terep a modellben, ±0,00-hoz mérve ' + Cmm (s.mely) + ' mélység' : 'kívül ' + (s.al.honnan === 'terep' ? 'a terep' : 'a ' + s.al.honnan) + ' ' + Szintjel (s.al.z) + ', ' + Cmm (s.mely) + ' mélység', eltero = kota && s.al.honnan === 'terep' && Math.abs (kota.z - s.al.z) > 0.15;
        if (eltero) kivul += '; a közeli szintkóta szerint ' + Szintjel (kota.z);
        var jk = zn && KotaNulla () != null ? geo.szintkotak.filter (function (x) { return x.ert != null && x.k && x.sz === f.sz && Math.abs (x.ert + geo.nulla - f.z1) < 0.6 && Benn (x.k, zn); })[0] : null;
        var ok = !!zn && !(eltero && f.z1 - kota.z <= 0.805), jaro = 'a járósík ' + Szintjel (f.z1) + (jk && Math.abs (jk.ert + geo.nulla - f.z1) > 0.025 ? ' (a szintkótán ' + jk.t.trim () + ')' : '') + ', ' + kivul;
        if (s.tipus === 'nincs') T ('I24', ok && s.al.honnan !== 'nulla' ? 'hiba' : 'tisztazando', { hely: hely, szint: f.sz, elemek: [(zn || f).g, f.g], mert: 'nincs korlát ' + Cmm (s.h) + ' hosszon; ' + jaro, kell: '0,80 m-nél nagyobb szintkülönbségnél 0,95 m magas korlát vagy mellvéd', javaslat: ok ? 'Tegyél ide ' + Cmm (s.h) + ' hosszú, legalább 0,95 m magas korlátot' + (s.al.honnan === 'terep' && s.mely < 2 ? ', vagy emeld a terepet ' + Cmm (s.mely - 0.8) + '-rel.' : '.') : zn ? 'A terepmodell és a szintkóta eltér: a kóta szerint nem kell korlát. Egyeztesd a kettőt.' : 'Nincs rajta zóna, de ajtó nyílik rá. Ha járható, korlát kell; ha nem, jelöld, hogy nem érinti.' });
        else T ('I15', ok ? 'hiba' : 'tisztazando', { hely: hely, szint: f.sz, elemek: [s.v.g], mert: Cmm (s.v.mag) + ' magas ' + s.v.tipus + ' a járósíktól (' + Szintjel (f.z1) + ') mérve', kell: '0,95 m' + (s.v.tipus === 'fal' ? ' (0,30 m széles lezárásnál 0,80 m)' : ''), javaslat: 'Emeld meg ' + F ((0.95 - s.v.mag) * 100, 0) + ' cm-rel. A magasság a kész burkolattól számít.' });
      });
    });
  });
  // a lépcső két oldala
  geo.lepcsok.forEach (function (l) {
    ['bal', 'jobb'].forEach (function (o) {
      var v = l[o] || [], hossz = 0, mely = 0, alacs = null;
      for (var i = 1; i < v.length; i++) {
        var h = Tav (v[i - 1], v[i]), n = Math.max (1, Math.ceil (h / 0.4)); if (h < 0.05) continue;
        for (var j = 0; j < n; j++) {
          var t = (j + 0.5) / n, p = [v[i - 1][0] + (v[i][0] - v[i - 1][0]) * t, v[i - 1][1] + (v[i][1] - v[i - 1][1]) * t], z = LepcsoZ (l, p);
          var nx = (v[i][1] - v[i - 1][1]) / h * 0.3, ny = -(v[i][0] - v[i - 1][0]) / h * 0.3, kont = LepcsoKontur (l), ki1 = [p[0] + nx, p[1] + ny]; if (BelulVan (ki1, kont)) ki1 = [p[0] - nx, p[1] - ny];
          if (BelulVan (ki1, kont)) continue;
          var al = AlattaZ (ki1, z, null), d = al ? z - al.z : z - l.z; if (d <= 0.805 || [0, 0.1, 0.2, 0.3, 0.4, 0.5].some (function (t2) { return AlloFal ([p[0] + (ki1[0] - p[0]) / 0.3 * t2, p[1] + (ki1[1] - p[1]) / 0.3 * t2], z); }) || i === v.length - 1 && z > l.z + l.h - 0.05) continue;
          peremDb++;
          var ve = Vedelem (p, z, [(v[i][0] - v[i - 1][0]) / h, (v[i][1] - v[i - 1][1]) / h]); if (!ve) { hossz += h / n; mely = Math.max (mely, d); } else if (ve.mag < 0.945 && !(ve.szeles >= 0.3 && ve.mag >= 0.795) && (!alacs || ve.mag < alacs.mag)) alacs = ve;
        }
      }
      if (hossz >= 0.45) T ('I24', 'hiba', { hely: SzNev (l.sz) + ', lépcső ' + (l.id || '') + (o === 'bal' ? ' bal' : ' jobb') + ' oldala', szint: l.sz, elemek: [l.g], mert: 'nincs korlát ' + Cmm (hossz) + ' hosszon, a mélység ' + Cmm (mely), kell: '0,95 m magas korlát', javaslat: 'Tegyél korlátot a lépcső szélére.' });
      // a fokok miatt a mért érték fél fokmagasságnyit szórhat, ezért csak a biztosan alacsony a hiba
      if (alacs) T ('I15', alacs.mag < 0.8 ? 'hiba' : 'tisztazando', { hely: SzNev (l.sz) + ', lépcső ' + (l.id || '') + (o === 'bal' ? ' bal' : ' jobb') + ' oldala', szint: l.sz, elemek: [alacs.g, l.g], mert: 'kb. ' + Cmm (alacs.mag) + ' magas ' + alacs.tipus + ' a lépcsővonal fölött', kell: '0,95 m', javaslat: 'Emeld meg, vagy ellenőrizd metszetben a fok élénél.' });
    });
  });
  if (nemMert.length) T ('I24', 'tisztazando', { hely: nemMert.slice (0, 5).map (function (k) { return k.hely; }).join ('; ') + (nemMert.length > 5 ? ' és még ' + (nemMert.length - 5) : ''), szint: nemMert[0].sz, elemek: nemMert.map (function (k) { return k.g; }), mert: 'a szélén nincs korlát, és alatta nincs a modellben sem terep, sem födém, sem szintkóta', kell: '0,80 m-nél nagyobb szintkülönbségnél 0,95 m magas korlát', javaslat: 'Terepmodellel vagy a terep szintkótájával eldönthető.' });
  if (geo.fodemek.length) { Ossz ('I24', peremDb, 'peremszakasz'); if (geo.korlatok.length || peremDb) Ossz ('I15', geo.korlatok.length, 'korlát'); } else T ('I24', 'tisztazando', { mert: 'nincs födém a modellben' });
  if (geo.korlatok.length) T ('I16', 'tisztazando', { mert: geo.korlatok.length + ' korlát osztásköze nem olvasható ki', kell: '120 mm átmérőjű tárgy ne férjen át, ne lehessen felmászni', elemek: geo.korlatok.map (function (k) { return k.g; }), szint: geo.korlatok[0].sz }); else T ('I16', 'nem_erinti');

  // Lépcsők
  geo.lepcsok.forEach (function (l) {
    var hely = SzNev (l.sz) + ', lépcső ' + (l.id || ''), el = { hely: hely, szint: l.sz, elemek: [l.g] };
    function L (kod, er, mert, kell, jav) { T (kod, er, { hely: hely, szint: l.sz, elemek: [l.g], mert: mert, kell: kell, javaslat: jav }); }
    var kezd = (l.jv || [])[0], zn = kezd && ZonaItt (kezd, l.z), zr = zn && ZonaRend ()[zn.g], belul = zr ? zr.cs.tipus === 'lakas' || zr.cs.tipus === 'udulo' : lakoH && !tobb ? true : null;
    var fel = l.fok, m = l.fok ? l.h / l.fok : l.m;
    // karok és pihenők: a járólapokból; ha nincs ilyen adat, a járóvonalból
    var karok = [], pih = [], ak = 0, v = l.jv || [], bo = LepcsoBont (l);
    if (!bo) for (var i = 1; i < v.length; i++) { var h = Tav (v[i - 1], v[i]); if ((l.jvt || [])[i - 1]) { if (ak) karok.push (ak); ak = 0; if (pih.length && pih.nyit) pih[pih.length - 1] += h; else pih.push (h); pih.nyit = true; } else { ak += h; pih.nyit = false; } }
    if (ak) karok.push (ak);
    var kh = karok.reduce (function (s, x) { return s + x; }, 0), jar = l.jarolap || l.fok - 1, sz = l.bel > 0 ? l.bel : pih.length ? (jar - pih.length > 0 ? kh / (jar - pih.length) : NaN) : jar > 0 ? kh / jar : NaN;
    // a járóvonal nem mindig jelöli a pihenőt: ilyenkor a járólapok és a fokszélesség adja ki
    if (bo) sz = bo.bel;
    var rejtett = !bo && !pih.length && l.bel > 0 && l.pihdb !== 0 && kh > (jar - (l.pihdb || 0)) * l.bel + 0.6 ? l.pihdb || 1 : 0;
    var maxM = belul ? 0.2 : koz ? 0.15 : 0.17;
    function Uj () {          // új fokméret a szintmagasságból, 2m + sz = 62 cm körül
      var n = Math.ceil (l.h / maxM - 1e-6), mm = l.h / n * 100, s = Math.round ((62 - 2 * mm) * 2) / 2;
      return n + ' fellépés, ' + F (mm, 1) + ' × ' + F (s, 1) + ' cm (2m + sz = ' + F (2 * mm + s, 1) + ' cm)' + (n > 20 ? ', közbenső pihenővel' : '');
    }
    if (!(m > 0)) { L ('I08', 'tisztazando', 'a fokmagasság nem olvasható ki'); return; }
    if (m > maxM + 0.0005) L ('I08', 'hiba', F (m * 100, 1) + ' cm', 'legfeljebb ' + F (maxM * 100, 0) + ' cm' + (belul ? ' (lakáson belül)' : koz ? ' (mindenki által használt)' : ''), Uj ());
    else if (!belul && !koz && m > 0.1505) L ('I08', 'tisztazando', F (m * 100, 1) + ' cm', '17 cm, de mindenki által használható lépcsőnél 15 cm', 'Döntsd el, mindenki által használható-e. Ha igen: ' + (maxM = 0.15, Uj ()));
    if (isFinite (sz)) { var k2 = 2 * m + sz; if (k2 < 0.5995 || k2 > 0.6405) L ('I07', 'hiba', '2 × ' + F (m * 100, 1) + ' + ' + F (sz * 100, 1) + ' = ' + F (k2 * 100, 1) + ' cm' + (bo && bo.pih.length ? ' a karokban, a pihenő nélkül' : ''), '60–64 cm', m <= maxM + 0.0005 && 0.64 - 2 * m >= 0.24 && k2 > 0.64 ? 'Legfeljebb ' + F (Math.floor ((64 - 200 * m) * 2 + 1e-6) / 2, 1) + ' cm széles fokkal megfelel.' : Uj ()); }
    else L ('I07', 'tisztazando', 'a fokszélesség nem olvasható ki', '60–64 cm');
    var egyKar = karok.length > 1 && isFinite (sz) ? karok.map (function (x) { return Math.round (x / sz) + 1; }) : [fel], legt = Math.max.apply (null, egyKar);
    if (bo) bo.karok.forEach (function (x, i) { if (x > 20) L ('I03', 'hiba', (bo.karok.length > 1 ? (i + 1) + '. kar: ' : '') + x + ' fellépés pihenő nélkül', 'karonként legfeljebb 20', 'Tegyél be pihenőt, például ' + Math.ceil (x / 2) + ' + ' + Math.floor (x / 2) + ' fellépéssel.'); });
    else if (rejtett && legt > 20) L ('I03', legt / (rejtett + 1) > 20 ? 'hiba' : 'tisztazando', legt + ' fellépés, ' + rejtett + ' pihenővel', 'karonként legfeljebb 20', 'Nézd meg, hogy egy karra ne jusson 20-nál több.');
    else if (legt > 20) L ('I03', 'hiba', legt + ' fellépés egy karban', 'legfeljebb 20', 'Tegyél be közbenső pihenőt, például ' + Math.ceil (legt / 2) + ' + ' + Math.floor (legt / 2) + ' fellépéssel.');
    var minK = belul ? 0.8 : null;
    if (belul && l.kar < 0.7995) L ('I04', 'hiba', Cmm (l.kar), '0,80 m (lakáson belül)', 'Szélesítsd ' + F ((0.8 - l.kar) * 100, 0) + ' cm-rel.');
    else if (!belul) L ('I04', l.kar < 0.5995 ? 'hiba' : 'tisztazando', Cmm (l.kar) + ' karszélesség', 'akadálymentes kiürítési útvonalon 1,50 m, egyébként tűzvédelmi méretezés szerint', 'Egyeztesd a tűzvédelmi tervezővel; a korlát és a kapaszkodó helyét is vond le.');
    if (bo) bo.pih.forEach (function (x, i) { // 90. § (1): a pihenő kisebb mérete legalább a kar szélessége; (2): egyenes lépcső közbenső pihenője legalább 1,00 m
      var nev = (bo.pih.length > 1 ? (i + 1) + '. pihenő' : 'pihenő') + ', ' + bo.karok.slice (0, x.utan).reduce (function (s, y) { return s + y; }, 0) + ' fellépés után', kell = x.fordulo ? l.kar : 1, mi = x.fordulo ? ' a kisebbik mérete' : ' hosszú a járóvonalon';
      if (x.meret < kell - 0.015) L ('I13', x.fordulo && belul ? 'tisztazando' : 'hiba', nev + ': ' + Cmm (x.meret) + mi, x.fordulo ? 'legalább a kar szélessége, ' + Cmm (l.kar) : 'legalább 1,00 m', 'Növeld ' + F (Math.ceil ((kell - x.meret) * 100 - 0.01), 0) + ' cm-rel.');
      else if (!x.fordulo && !belul && x.meret < l.kar - 0.015) L ('I13', 'tisztazando', nev + ': ' + Cmm (x.meret) + mi + ', a kar ' + Cmm (l.kar), 'kiürítésre szolgáló pihenő kisebbik mérete legalább a kar szélessége', 'Döntsd el, kiürítésre szolgál-e.');
    });
    else pih.forEach (function (x) { if (x < 0.995) L ('I13', 'hiba', Cmm (x) + ' hosszú pihenő', 'legalább 1,00 m', 'Hosszabbítsd meg ' + F ((1 - x) * 100, 0) + ' cm-rel.'); else if (x < l.kar - 0.005) L ('I13', 'tisztazando', Cmm (x) + ' pihenő a járóvonalon, a kar ' + Cmm (l.kar), 'forduló pihenőnél legalább a kar szélessége', 'Nézd meg a pihenő kisebbik méretét.'); });
    if (rejtett) L ('I13', 'tisztazando', 'a pihenő mérete nem olvasható ki', 'legalább 1,00 m, fordulónál a kar szélessége (' + Cmm (l.kar) + ')', 'Mérd meg az alaprajzon.');
    // szabad magasság a járóvonalon
    var mag = Infinity, ki2 = belul ? 2 : 2.2, fg = null, s0 = 0;
    for (var i2 = 1; i2 < v.length; i2++) { var h2 = Tav (v[i2 - 1], v[i2]), n2 = Math.max (1, Math.ceil (h2 / 0.2)); for (var j2 = 0; j2 <= n2; j2++) { var p = [v[i2 - 1][0] + (v[i2][0] - v[i2 - 1][0]) * j2 / n2, v[i2 - 1][1] + (v[i2][1] - v[i2 - 1][1]) * j2 / n2], zz = LepcsoZ (l, p, true); s0++; Kozel ('fodemek', p).forEach (function (f) { if (f.z0 > zz + 1 && f.z0 - zz < mag && Benn (p, f)) { mag = f.z0 - zz; fg = f; } }); } }
    if (mag < ki2 - 0.005) T ('I05', 'hiba', { hely: hely, szint: l.sz, elemek: [l.g, fg.g], mert: Cmm (mag), kell: Cmm (ki2) + (belul ? ' (lakáson belül)' : ''), javaslat: 'Nagyobbítsd meg a födémáttörést: a lépcső fölött ' + F ((ki2 - mag) * 100, 0) + ' cm hiányzik.' });
  });
  ['I03', 'I04', 'I05', 'I07', 'I08', 'I13'].forEach (function (k) { if (geo.lepcsok.length) Ossz (k, geo.lepcsok.length, 'lépcső'); else T (k, SzintAdat ().db > 1 ? 'tisztazando' : 'nem_erinti', SzintAdat ().db > 1 ? { mert: 'több szint van, de nincs Lépcső elem a modellben' } : {}); });

  // Ajtók, ablakok
  var zg = {}; geo.zonak.forEach (function (z) { zg[z.g] = z; });
  function Zk (n) { return (n.zk || []).map (function (g) { return zg[g]; }).filter (Boolean); }
  function NyHely (n) { var z = Zk (n); return SzNev (n.sz) + ', ' + (n.id || n.nev) + (z.length ? ' (' + z.map (ZNev).join (' / ') + ')' : ''); }
  geo.ajtok.forEach (function (a) {
    // szabad nyílás a tok nélkül; kétszárnyúnál a nagyobbik szárnynak egymagában is elég szélesnek kell lennie
    var tok = a.tbs > 0 && a.tbm > 0, w = tok ? a.tbs : a.sze, m = tok ? a.tbm : a.mag, nyilas = /nyílás/i.test (a.nev) && !(a.lap > 0), ket = /kétszárnyú|double/i.test (a.nev), szarny = ket && a.lap > 0 && a.lap2 > 0 && a.lap2 < a.lap ? Math.max (a.lap2, a.lap - a.lap2) : null;
    var baj, x = { hely: NyHely (a), szint: a.sz, elemek: [a.g] };
    baj = MeretBaj ([['szélesség', w, 0.6]].concat (szarny != null ? [['nagyobbik szárny', szarny, 0.6]] : [], [['magasság', m, 2]]));
    if (baj.rossz) {
      x.meret = baj;
      x.mert = (nyilas ? 'ajtólap nélküli nyílás, ' : 'szabad nyílás ') + F (w) + ' × ' + F (m) + ' m' + (szarny != null ? ', szárnyak ' + F (szarny) + ' + ' + F (a.lap - szarny) + ' m' : ''); x.kell = 'legalább 0,60 × 2,00 m szabad nyílás';
      x.javaslat = nyilas ? 'Ha itt közlekednek, emeld 2,00 m-re. Ha csak áttörés vagy falfülke, jelöld, hogy nem érinti.' : (m < 1.9995 ? 'Emeld meg ' + F ((2 - m) * 100, 0) + ' cm-rel.' : 'Válaszd a következő szabványos méretet.');
      T ('H20', nyilas ? 'tisztazando' : 'hiba', x);
    } else if (!tok && (a.sze < 0.6995 || a.mag < 2.0495)) T ('H20', 'tisztazando', { hely: x.hely, szint: a.sz, elemek: [a.g], mert: F (a.sze) + ' × ' + F (a.mag) + ' m névleges méret, a tok mérete nem olvasható ki', kell: '0,60 × 2,00 m a tok nélkül', javaslat: 'Nézd meg, hogy a tokkal együtt marad-e ekkora szabad nyílás.' });
  });
  if (geo.ajtok.length) Ossz ('H20', geo.ajtok.length, 'ajtó'); else T ('H20', 'tisztazando', { mert: 'nincs ajtó a modellben' });
  // alacsony parapet, kint mélység
  var ablDb = 0;
  geo.ablakok.concat (geo.ajtok).forEach (function (a) {
    if (!a.k || a.z == null) return;
    var z = Zk (a), ajto = geo.ajtok.indexOf (a) >= 0; if (z.length > 1) return;           // két helyiség közti nyílás
    var n = [-a.ir[1], a.ir[0]], d = a.fv + 0.35, o1 = [a.k[0] + n[0] * d, a.k[1] + n[1] * d], o2 = [a.k[0] - n[0] * d, a.k[1] - n[1] * d];
    var b1 = Kozel ('zonak', o1).filter (function (x) { return x.z < a.z + 0.3 && x.z + x.mag > a.z + 0.3 && Benn (o1, x); })[0], b2 = Kozel ('zonak', o2).filter (function (x) { return x.z < a.z + 0.3 && x.z + x.mag > a.z + 0.3 && Benn (o2, x); })[0];
    if (!!b1 === !!b2) return;
    var bz = b1 || b2, kint = b1 ? o2 : o1, par = a.z - bz.z; if (par >= 0.945) { ablDb++; return; }
    if (Zart (kint, bz.z, a.ir)) return;                                             // felvonóakna vagy más zárt tér
    var al = AlattaZ (kint, bz.z + 0.2, null), ko = al ? null : TerepKota (kint), mely = al ? bz.z - al.z : ko ? bz.z - ko.z : null; ablDb++;
    if (mely == null && bz.z < Lent () + 0.3) return;
    if (mely != null && mely <= 0.805) return;
    var kv = Vedelem ([a.k[0] + (kint[0] - a.k[0]) * 0.5, a.k[1] + (kint[1] - a.k[1]) * 0.5], bz.z); if (kv && kv.tipus !== 'fal' && kv.mag >= 0.945) return;
    var biz = mely != null && !(a.bz0 != null && Math.abs (a.bz0 - a.z) > 0.5);
    T ('I25', biz ? 'hiba' : 'tisztazando', { hely: NyHely (a), szint: a.sz, elemek: [a.g], mert: (ajto ? 'ajtó' : F (Math.max (0, par)) + ' m parapet') + ', kint ' + (mely == null ? 'a mélység nem mérhető' : Cmm (mely) + ' mélység') + (al && al.honnan === 'nulla' ? ' (±0,00-hoz mérve)' : ko ? ' (szintkótából)' : ''), kell: '0,95 m-ig kiesés elleni védelem', javaslat: ajto ? 'Tegyél elé korlátot (franciaerkély).' : 'Magasabb parapet, ablakkorlát, vagy 0,95 m-ig fix, biztonsági üvegű alsó mező kell.' });
  });
  if (geo.ablakok.length) Ossz ('I25', ablDb, 'homlokzati nyílás'); else T ('I25', 'tisztazando', { mert: 'nincs ablak a modellben' });

  // Bevilágítás
  var uveg = {}; geo.ablakok.forEach (function (a) { (a.zk || []).forEach (function (g) { (uveg[g] = uveg[g] || []).push (a); }); });
  var tetoU = {}; geo.tetoablakok.forEach (function (a) { (a.zk || []).forEach (function (g) { (tetoU[g] = tetoU[g] || []).push (a); }); });
  var kulsoA = {}; geo.ajtok.forEach (function (a) { if ((a.zk || []).length === 1) (kulsoA[a.zk[0]] = kulsoA[a.zk[0]] || []).push (a); });
  var abTip = {}, magElt = [], hdb = 0, NemHelyiseg = /terasz|erkély|loggia|kert|tornác|közleked|folyosó|előtér|előszoba|lépcső|gardrób|tárol|kamra|akna|gépész|padlás|szélfogó|háztartás|mosó/;
  geo.zonak.forEach (function (z) {
    if (ParkGeo (z)) return;
    var n = Kn (z), zr = ZonaRend ()[z.g], t = SokTer (z.p || []) - (z.ly || []).reduce (function (s, l) { return s + SokTer (l); }, 0), tip = zr ? zr.cs.tipus : '';
    if (!zr || !z.p || t < 0.3) return;
    var m = Befoglalo (z.p), hely = SzNev (z.sz) + ', ' + ZNev (z), wc = /^wc|\bwc\b|illemhely|toalett|mosdó/.test (n) && !/fürdő|előtér/.test (n), hu = Huzamos (n) && !NemHelyiseg.test (n) && tip !== 'garazs' && tip !== 'kozos';
    function Z (kod, er, mert, kell, jav, el) { T (kod, er, { hely: hely, szint: z.sz, elemek: [z.g].concat (el || []), mert: mert, kell: kell, javaslat: jav }); return ki[ki.length - 1]; }
    function MB (a, b) { return MeretBaj ([['szélesség', m[0], a], ['hosszúság', m[1], b]]); }
    // méret
    if (wc) {
      if (m[0] < 0.895 || m[1] < 1.195) Z ('K22', 'hiba', F (m[0]) + ' × ' + F (m[1]) + ' m', '0,90 × 1,20 m; befelé nyíló ajtónál 0,90 × 1,60 m', 'Nagyobbítsd meg a helyiséget.').meret = MB (0.9, 1.2);
      else if (m[1] < 1.595) Z ('K22', 'tisztazando', F (m[0]) + ' × ' + F (m[1]) + ' m', 'befelé nyíló ajtónál 0,90 × 1,60 m', 'Nyíljon kifelé az ajtó, vagy legyen 1,60 m a hosszabb oldal.').meret = MB (0.9, 1.6);
    } else if (hu) { if (m[0] < 2.195) Z ('K01', 'hiba', 'a kisebb méret ' + Cmm (m[0]), 'huzamos helyiségnél 2,20 m', 'Szélesítsd ' + F ((2.2 - m[0]) * 100, 0) + ' cm-rel.').meret = MeretBaj ([['szélesség', m[0], 2.2]]); }
    else if (!/akna|kémény|felvonó|lift|terasz|erkély|loggia|gardrób|szekrény/.test (n) && (m[0] < 0.895 || m[1] < 1.095)) Z ('K01', 'hiba', F (m[0]) + ' × ' + F (m[1]) + ' m', '0,90 × 1,10 m', 'Nagyobbítsd meg a helyiséget.').meret = MB (0.9, 1.1);
    // szabad belmagasság
    if (!/akna|felvonó|lift|terasz|erkély|loggia|kert/.test (n)) {
      var kb = hu ? 2.5 : 2.2, vm = ValodiMag (z), mh = vm != null ? vm : z.mag;
      if (vm != null && z.mag > 0 && Math.abs (Cm2 (vm) - Cm2 (z.mag)) > 0.011) magElt.push ({ z: z, vm: Cm2 (vm), zm: Cm2 (z.mag) });
      if (!kicsi && mh > 0 && Cm2 (mh) < kb - 0.005) Z ('K03', 'hiba', Cmm (mh) + (vm != null ? ' a burkolat és a födém között' : ' zónamagasság'), Cmm (kb), F ((kb - mh) * 100, 0) + ' cm hiányzik: emeld a szintet, vagy csökkentsd a padlóréteget.');
    }
    // garázs
    if (/garázs/.test (n) && t < 26 && (m[0] < 2.795 || m[1] < 5.495)) Z ('K32', 'hiba', F (m[0]) + ' × ' + F (m[1]) + ' m', '2,80 × 5,50 m', 'Nagyobbítsd meg a garázst.').meret = MB (2.8, 5.5);
    // fény
    if (!hu) return; hdb++;
    var ab = uveg[z.g] || [], ta = tetoU[z.g] || [], ka = kulsoA[z.g] || [], ar = tip === 'oktatas' ? 6 : 8, kellm = t / ar, el = ab.concat (ta, ka).map (function (a) { return a.g; });
    if (!ab.length && !ta.length && !ka.length) { Z ('K09', 'tisztazando', 'nem látszik ablaka' + (geo.fuggofalak.length ? ' (függönyfal lehet)' : ''), 'huzamos helyiségnek közvetlen természetes fény kell', 'Ha egy légtérben van egy ablakos helyiséggel, jelöld rendben; különben ablak kell.'); return; }
    var van = 0, nyitott = 0, becs = false, reszek = {};
    function Hozza (a, u, szorzo, nev) { var k = nev + ' ' + F (a.sze) + ' × ' + F (a.mag) + ' m: üveg ' + F (u) + ' m²'; reszek[k] = (reszek[k] || 0) + 1; van += u * szorzo; }
    ab.forEach (function (a) { var u = Uveg (a); if (u.honnan !== 'elem') becs = true; Hozza (a, u.m2, 1, 'ablak'); });
    ta.forEach (function (a) { becs = true; Hozza (a, a.sze * a.mag * 0.7, 10 / ar, 'tetőablak'); });
    ka.forEach (function (a) { var u = Uveg (a, true); if (u) Hozza (a, u.m2, 1, 'ajtó'); else nyitott += a.sze * a.mag; });
    var lista = Object.keys (reszek).map (function (k) { return (reszek[k] > 1 ? reszek[k] + ' db ' : '') + k; }).join (', ');
    var mert = 'üveg összesen ' + F (van) + ' m² (1:' + F (t / Math.max (0.01, van), 1) + ')' + (lista ? '; ' + lista : '') + (nyitott ? '; ' + F (nyitott) + ' m² külső ajtó, üvege nem olvasható ki' : '') + (becs ? '. Az üveg részben a tok és a szárny méretéből számolt' : ''), kellSz = F (kellm) + ' m² (' + F (t) + ' m² alapterület 1/' + ar + ' része)';
    ab.forEach (function (a) { var k = F (a.sze) + ' × ' + F (a.mag), o = abTip[k] || (abTip[k] = { u: Uveg (a).m2, n: 0, keves: 0, ar: ar }); o.n++; if (ab.length === 1 && !ka.length && !ta.length && van < kellm - 0.005) o.keves++; });
    var nevl = ab.concat (ka, ta).reduce (function (s, a) { return s + a.sze * a.mag; }, 0), k10 = ki.length;
    if (van >= kellm - 0.005) Z ('K10', 'jo', mert, kellSz, '', el);
    else if (van + nyitott * 0.7 >= kellm) Z ('K10', 'tisztazando', mert, kellSz, 'Az ajtó üvegfelületével együtt lehet meg; nézd meg, mennyi az üvege.', el);
    else if (nevl >= kellm - 0.005) Z ('K10', 'tisztazando', mert, kellSz, F (kellm - van) + ' m² üveg hiányzik. A névleges ablakméret (' + F (nevl) + ' m²) elég lenne, de a tok és a szárny nem ad fényt.', el);
    else Z ('K10', geo.fuggofalak.length && !ab.length ? 'tisztazando' : 'hiba', mert, kellSz, F (kellm - van) + ' m² üveg hiányzik, a névleges ablakméret (' + F (nevl) + ' m²) is kevés.', el);
    ki[k10].arany = van / kellm;
  });
  var kt = Object.keys (abTip).filter (function (k) { return abTip[k].keves > 0; }).sort (function (a, b) { return abTip[b].keves - abTip[a].keves; });
  if (kt.length) { T ('K10', 'tisztazando', { hely: 'Közös ok: az ablaktípus üvege kevés', mert: kt.slice (0, 5).map (function (k) { var x = abTip[k]; return 'a ' + k + ' m-es ablak üvege ' + F (x.u) + ' m², egymagában ' + F (x.u * x.ar, 1) + ' m²-es helyiségig elég, ' + x.keves + ' helyiségben kevés'; }).join ('; '), javaslat: 'Nagyobb ablaktípussal egyszerre több helyiség rendeződik.' }); ki[ki.length - 1].arany = -1; }
  // a zónába írt magasság és a szerkezet eltérése, szintenként és értékenként összevonva
  var me = {}; magElt.forEach (function (x) { var k = x.z.sz + '|' + x.zm + '|' + x.vm; (me[k] = me[k] || []).push (x); });
  Object.keys (me).forEach (function (k) { var l = me[k], x = l[0]; T ('K03', 'tisztazando', { hely: SzNev (x.z.sz) + ', ' + (l.length > 3 ? l.length + ' helyiség' : l.map (function (y) { return ZNev (y.z); }).join (', ')), szint: x.z.sz, elemek: l.map (function (y) { return y.z.g; }), mert: 'a zónába írt magasság ' + Cmm (x.zm) + ', a burkolat és a födém között ' + Cmm (x.vm), kell: 'egyező érték', javaslat: 'A modell a mérvadó, a program is azzal számol. Írd át a zóna magasságát ' + Cmm (x.vm) + '-re; ha álmennyezet miatt kevesebb, jelöld rendben.' }); });
  if (geo.zonak.length) { Ossz ('K01', geo.zonak.length, 'helyiség'); Ossz ('K22', geo.zonak.length, 'helyiség'); if (hdb) { Ossz ('K09', hdb, 'huzamos helyiség'); } if (kicsi) { if (!volt.K03) T ('K03', 'nem_erinti'); } else Ossz ('K03', geo.zonak.length, 'helyiség'); if (!volt.K32) T ('K32', geo.zonak.some (function (z) { return /garázs/i.test (z.nev); }) ? 'jo' : 'nem_erinti'); }
  else ['K01', 'K03', 'K09', 'K10', 'K22'].forEach (function (k) { T (k, 'tisztazando', { mert: 'nincs zóna a modellben' }); });

  // Parkolóhelyek mérete, akadály
  // a férőhely tárgy vagy saját zóna
  var ph = geo.targyak.filter (function (t) { return TvNev.parkolo.test (t.nev); }), kis = [], pz = geo.zonak.filter (ParkGeo);
  if (!ph.length || pz.length > ph.length) ph = pz.map (function (z) { var m = Befoglalo (z.p); return { g: z.g, sz: z.sz, id: ZNev (z), nev: z.nev, a: m[0], b: m[1], z: z.z, p: z.p, zona: true }; });
  ph.forEach (function (t, i) {
    var r = [t.a, t.b].sort (function (x, y) { return x - y; }), hely = SzNev (t.sz) + ', ' + (t.id || (i + 1) + '. hely'), x = { hely: hely, szint: t.sz, elemek: [t.g], mert: F (r[0]) + ' × ' + F (r[1]) + ' m' };
    function P (kod, er, kell, jav, a, b) { T (kod, er, { hely: x.hely, szint: x.szint, elemek: x.elemek, mert: x.mert, kell: kell, javaslat: jav, meret: a ? MeretBaj ([['szélesség', r[0], a], ['hosszúság', r[1], b]]) : null }); }
    if (r[0] > 4.5) { P ('F05', 'tisztazando', 'egy hely mérete', 'A tárgy több helyet is jelölhet; helyenként nézd meg.'); return; }
    if (TvNev.akadaly.test (t.nev) || TvNev.akadaly.test (t.id)) { if (r[0] < 3.595 || r[1] < 5.395) P ('F06', 'hiba', '3,60 × 5,40 m', 'Nagyobbítsd meg az akadálymentes helyet.', 3.6, 5.4); }
    else if (r[0] < 1.795 || r[1] < 4.095) P ('F05', 'hiba', 'legalább 1,80 × 4,80 m', 'Nagyobbítsd meg a helyet.', 1.8, 4.8);
    else if (r[1] < 4.795) { kis.push (t); if (r[0] < 2.195) P ('F07', 'hiba', 'kisméretű hely 2,20 × 4,10 m', 'Szélesítsd ' + F ((2.2 - r[0]) * 100, 0) + ' cm-rel.', 2.2, 4.1); }
    else if (r[0] < 2.495 || r[1] < 4.995) P ('F05', 'tisztazando', 'mértékadó jármű 1,80 × 4,80 m, a teljes hely a 2. melléklet ábrája szerint', 'Szokásosan 2,50 × 5,00 m; vesd össze az ábrával.', 2.5, 5);
    if (t.p && t.p.length > 2) {
      var ak = geo.oszlopok.concat (geo.falak.filter (function (f) { return !f.iv; })).filter (function (o) { return o.p && o.p.length > 2 && o.z0 < t.z + 1.8 && o.z1 > t.z + 0.3; }), be = [], kozel = [];
      ak.forEach (function (o) { var mt = Metszet (t.p, o.p); if (mt.length > 2 && SokTer (mt) > 0.01) be.push ([o, Befoglalo (mt)[0]]); });
      if (be.length) { var leg = be.sort (function (p, q) { return q[1] - p[1]; })[0]; T ('F19', 'hiba', { hely: hely, szint: t.sz, elemek: [t.g].concat (be.map (function (b) { return b[0].g; })), mert: (geo.oszlopok.indexOf (leg[0]) >= 0 ? 'pillér' : 'fal') + ' nyúlik be ' + F (leg[1] * 100, 0) + ' cm-re', kell: 'szabad hely', javaslat: 'Told arrébb a helyet vagy a pillért ' + F (leg[1] * 100, 0) + ' cm-rel.' }); }
    }
  });
  if (ph.length) {
    // 6. melléklet 4.: 4,10 × 2,20 m-es hely csak a közforgalom elől elzárt gépjárműtárolóban, a helyek legfeljebb 20%-a
    if (kis.length) {
      var Fedett = function (t) { var c = t.p && t.p.length > 2 ? Kozep (t.p) : t.k; return !!c && Kozel ('fodemek', c).some (function (f) { return f.z0 > t.z + 1.8 && Benn (c, f); }); };
      // ha egy szinten a helyek többsége fedett, az egész szint tároló (a födémen lehet nyílás vagy hiányzó rész)
      var szf = {}; ph.forEach (function (t) { var x = szf[t.sz] = szf[t.sz] || [0, 0]; x[Fedett (t) ? 0 : 1]++; });
      var tar = ph.filter (function (t) { return szf[t.sz][0] > szf[t.sz][1]; }), kinn = kis.filter (function (t) { return tar.indexOf (t) < 0; }), benn = kis.length - kinn.length, max = Math.floor (tar.length * 0.2 + 1e-9), jokis = kis.filter (function (t) { return Math.min (t.a, t.b) >= 2.195; }).length;
      var gk = kis.map (function (t) { return t.g; }), meret = kis.map (function (t) { return F (Math.max (t.a, t.b)) + ' × ' + F (Math.min (t.a, t.b)); }).filter (function (x, i, l) { return l.indexOf (x) === i; }).slice (0, 4).join ('; ') + ' m';
      if (kinn.length) T ('F07', 'hiba', { hely: kinn.length + ' kisméretű hely nem gépjárműtárolóban', szint: kinn[0].sz, elemek: kinn.map (function (t) { return t.g; }), mert: meret, kell: 'felszínen 4,80 × 1,80 m járműméret; kisméretű hely csak zárt gépjárműtárolóban lehet', javaslat: 'Hosszabbítsd meg ezeket.' });
      if (benn) T ('F07', benn > max ? 'hiba' : 'jo', { hely: 'Kisméretű helyek száma', szint: kis[0].sz, elemek: gk, mert: benn + ' db a tároló ' + tar.length + ' helyéből (' + F (benn / tar.length * 100, 0) + '%); méretük ' + meret + ', ' + (jokis === kis.length ? 'mind eléri a 4,10 × 2,20 m-t' : (kis.length - jokis) + ' keskenyebb 2,20 m-nél'), kell: 'legfeljebb 20%, azaz ' + max + ' db', javaslat: benn > max ? 'Legalább ' + (benn - max) + ' helyet hosszabbíts 4,80 m-re.' : '' });
    }
    Ossz ('F05', ph.length, 'parkolóhely'); Ossz ('F19', ph.length, 'parkolóhely'); if (!volt.F07) T ('F07', kis.length ? 'jo' : 'nem_erinti'); if (!volt.F06) T ('F06', ph.some (function (t) { return TvNev.akadaly.test (t.nev + t.id); }) ? 'jo' : 'nem_erinti');
    T ('F18', 'tisztazando', { mert: 'a program még nem méri', kell: 'a beállási szög szerinti sávszélesség a 2. melléklet 11–13. ábrája szerint' });
  } else ['F05', 'F19', 'F18'].forEach (function (k) { T (k, 'tisztazando', { mert: 'nincs parkolóhely-tárgy vagy „parkoló” nevű zóna a modellben' }); });

  // Kémény
  var tuz = geo.targyak.filter (function (t) { return TvNev.tuzelo.test (t.nev) && !/hőszivatty|villany|elektromos/i.test (t.nev); }), kem = geo.targyak.concat (geo.oszlopok).filter (function (t) { return TvNev.kemeny.test ((t.nev || '') + ' ' + (t.id || '')) && t.p && t.p.length > 2; }), osz = [];
  kem.forEach (function (k) { var c = Kozep (k.p), o = osz.filter (function (x) { return Tav (x.c, c) < 0.4; })[0]; if (o) o.l.push (k); else osz.push ({ c: c, l: [k] }); });
  tuz.forEach (function (t) {
    var c = t.p && t.p.length > 2 ? Kozep (t.p) : t.k, k = osz.filter (function (x) { return Math.min.apply (null, x.l.map (function (y) { return SokszogTav (c, y.p); })) < 3; })[0], hely = SzNev (t.sz) + ', ' + t.nev;
    if (!k) T ('J17', 'tisztazando', { hely: hely, szint: t.sz, elemek: [t.g], mert: '3 m-en belül nem ismerek fel kéményt (a név vagy az azonosító alapján keresem)', kell: 'kémény vagy megengedett kivezetés a tető fölé', javaslat: 'Ha nincs, tedd be a kéményt a tetőig, a felső szinteken áttöréssel. Ha van, a nevében vagy az azonosítójában legyen benne, hogy kémény. Homlokzati kivezetés csak kivételesen lehet (109. §).' });
  });
  osz.forEach (function (o) {
    var l = o.l.slice ().sort (function (a, b) { return a.z0 - b.z0; }), fent = l[0].z1, hiany = [], g = l.map (function (x) { return x.g; });
    l.forEach (function (x) { if (x.z0 > fent + 0.45) hiany.push ([fent, x.z0]); fent = Math.max (fent, x.z1); });
    hiany.forEach (function (h) { var s = modell.szintek.filter (function (y) { return y.m >= h[0] - 0.5 && y.m < h[1] - 0.3; }).map (function (y) { return y.nev || y.i; }); T ('J17', 'hiba', { hely: 'kémény' + (s.length ? ', ' + s.join (', ') : ''), szint: l[0].sz, elemek: g, mert: F (h[0]) + ' és ' + F (h[1]) + ' m között megszakad', kell: 'folytonos kémény a tető fölé', javaslat: 'Tedd be a hiányzó szakaszt és a födémáttörést.' }); });
    var teto = geo.tetok.concat (geo.hejak).filter (function (r) { return r.p && r.p.length > 2 && BelulVan (o.c, r.p); }), fod = geo.fodemek.filter (function (f) { return Benn (o.c, f) && f.z1 > fent + 0.05; });
    if (fod.length || teto.some (function (r) { return fent < r.z0; })) T ('J17', 'hiba', { hely: 'kémény', szint: l[l.length - 1].sz, elemek: g, mert: 'a teteje ' + F (fent) + ' m-en van, fölötte még ' + (fod.length ? 'födém' : 'tető') + ' van', kell: 'a tető fölé vezetve', javaslat: 'Vezesd a tető fölé.' });
    else T ('J18', 'tisztazando', { hely: 'kémény', szint: l[l.length - 1].sz, elemek: g, mert: 'a teteje ' + F (fent) + ' m' + (teto.length ? ', a tető legmagasabb pontja ' + F (Math.max.apply (null, teto.map (function (r) { return r.z1; }))) + ' m' : ''), kell: 'a szabvány és a kéményseprő szerinti magasság', javaslat: 'A pontos határérték még nincs a listában, egyeztesd a kéményseprővel.' });
  });
  if (!tuz.length && !kem.length) { T ('J17', Kapcs ('egesztermek') === true ? 'tisztazando' : 'nem_erinti', Kapcs ('egesztermek') === true ? { mert: 'égéstermék-elvezetés van megadva, de nincs kémény a modellben' } : {}); T ('J18', 'nem_erinti'); }
  else if (!volt.J17) T ('J17', 'jo', { hely: tuz.length + ' tüzelőberendezés, ' + osz.length + ' kémény' });

  // A meglévő vizsgálatok (parkolószám, lakás, belmagasság ...)
  var MEG = [[/^Parkolóhelyek/, 'F01'], [/^Kerékpár/, 'F17'], [/^Fatelepítés/, 'E07'], [/^Lakószobák/, 'K34'], [/18 m²/, 'K35'], [/^Tároló/, 'K36'], [/^Külön WC/, 'K28'], [/^Köz(ös|össég)/, 'K20'], [/előtér/, 'K19'], [/átalakítható/, 'K40'], [/^Belmagasság/, 'K02'], [/^Személyfelvonó/, 'I19'], [/^Eljárás/, 'O01'], [/kockázati osztály/, 'M01'], [/^Akadálymentes illemhely/, 'K27'], [/^Zöldfelületi tan/, 'O05'], [/^Akadálymentes (parkol|várak)/, 'F04']];
  Vizsgalatok ().forEach (function (v) { var m = MEG.filter (function (x) { return x[0].test (v.cim); })[0]; if (m) T (m[1], v.pont === 'ok' ? 'jo' : v.pont === 'hiany' ? 'hiba' : 'tisztazando', { hely: v.cim, mert: v.megj, ugr: v.ugr }); });
  MEG.forEach (function (m) { if (!volt[m[1]]) T (m[1], geo.zonak.length ? 'nem_erinti' : 'tisztazando', geo.zonak.length ? {} : { mert: 'nincs zóna a modellben' }); });

  // Bizonytalan szövegű szabálynál a hiba csak tisztázandó
  var sz = {}; TERVELL.forEach (function (x) { sz[x.kod] = x; });
  ki.forEach (function (t) {
    var s = t.szabaly = sz[t.kod]; if (!s) return;
    if (t.eredmeny === 'hiba' && /^(Kivonatból|Pótolandó)/.test (s.all)) { t.eredmeny = 'tisztazando'; t.elteres = true; }
    t.kulcs = t.kod + '|' + (t.elemek[0] || t.hely || '') + '|' + (t.hely || '').slice (-12);
  });
  return TvOsszevon (ki.filter (function (t) { return t.szabaly; }));
}
// Ugyanaz az eltérés ugyanazon a szinten egy sor: egy ok, egy teendő
function TvOsszevon (l) {
  var o = {}, ki = [];
  l.forEach (function (t) {
    var i = (t.hely || '').indexOf (', '), elo = i > 0 ? t.hely.slice (0, i) : '', k = [t.kod, t.eredmeny, elo, t.mert, t.kell, t.javaslat].join ('|');
    if (t.eredmeny === 'nem_erinti' || !elo || !t.mert) { ki.push (t); return; }
    if (!o[k]) { o[k] = t; t.nevek = [t.hely.slice (i + 2)]; t.elo = elo; ki.push (t); return; }
    o[k].nevek.push (t.hely.slice (i + 2)); t.elemek.forEach (function (g) { if (o[k].elemek.indexOf (g) < 0) o[k].elemek.push (g); });
  });
  ki.forEach (function (t) {
    if (!t.nevek || t.nevek.length < 2) return;
    var n = t.nevek.filter (function (x, i, a) { return a.indexOf (x) === i; }); t.db = t.nevek.length;
    t.hely = t.elo + ', ' + n.slice (0, 4).join (', ') + (n.length > 4 ? ' és még ' + (n.length - 4) : '') + (t.db > 1 ? ' (' + t.db + ' helyen)' : '');
  });
  return ki;
}

// Az eredmény a felülbírálással. Kézi döntés addig él, amíg a mért érték nem változik.
function TvEredmeny () {
  if (!geo) return [];
  return Memo ('tveredmeny', function () {
    var l = (tvNyers = tvNyers || TvFuttat ()).map (function (t) { return Object.assign ({}, t); }), fb = doc.tervell || {}, van = {};
    l.forEach (function (t) { van[t.kod] = 1; });
    TERVELL.forEach (function (s) { if (s.mod === 'Emberi' && !van[s.kod] && (s.rang < 3 || tvAll.spec)) l.push ({ kod: s.kod, szabaly: s, eredmeny: 'tisztazando', kerdes: true, elemek: [], kulcs: s.kod + '||' }); });
    // azonos nevű helyen több külön tétel: a mért értékkel lesz egyedi az azonosító, különben az egyik döntése a másikra is hatna
    var kdb = {}, kvan = {}; l.forEach (function (t) { kdb[t.kulcs] = (kdb[t.kulcs] || 0) + 1; });
    l.forEach (function (t) { if (kdb[t.kulcs] < 2) return; var k = t.kulcs + '#' + (t.mert || ''); while (kvan[k]) k += '#'; kvan[k] = 1; t.alap = t.kulcs; t.kulcs = k; });
    l.forEach (function (t) { var f = fb[t.kulcs]; if (!f && t.alap && fb[t.alap] && (fb[t.alap].mert || '') === (t.mert || '')) f = fb[t.alap]; if (f && t.eredmeny !== 'jo') { if ((f.mert || '') === (t.mert || '')) { t.eredeti = t.eredmeny; t.eredmeny = f.e; t.indok = f.i; t.kezi = true; } else t.lejart = f.i; } });
    return l;
  });
}
// Zóna nélküli modellnél sok vizsgálat ugyanazért marad el: ez egy ok, egy sor
function TvNincsZona (l) { return geo && !geo.zonak.length ? l.filter (function (t) { return !t.kezi && t.eredmeny === 'tisztazando' && t.mert === 'nincs zóna a modellben'; }) : []; }
function TvNyitDb () { var l = TvEredmeny (), nz = TvNincsZona (l); return l.filter (function (t) { return !t.kerdes && /hiba|tisztazando/.test (t.eredmeny) && nz.indexOf (t) < 0; }).length + (nz.length ? 1 : 0); }
function TvJson () {
  var l = TvEredmeny (), kod = tervlogTerv.kod || '';
  return { projekt_kod: kod, ideje: tvAll.ideje, lista_verzio: TERVELL_VERZIO, osszes: l.length,
    talalatok: l.filter (function (t) { return !t.kerdes || t.kezi; }).map (function (t) { return { kod: t.kod, eredmeny: t.eredmeny, elem: t.elemek[0] || null, elemek: t.elemek, hely: t.hely || null, mert: t.mert || null, rossz_meret: (t.meret && t.meret.rossz) || null, kell: t.kell || t.szabaly.elo, ref: t.szabaly.jog + ' ' + t.szabaly.ref, javaslat: t.javaslat || null, elteres: !!t.elteres, kezi: t.kezi ? t.indok : null }; }) };
}
function Szunet () { return new Promise (function (ok) { setTimeout (ok, 15); }); }
var TV_LISTAK = [['zonak', 'zónák'], ['falak', 'falak'], ['oszlopok', 'oszlopok'], ['fodemek', 'födémek'], ['tetok', 'tetők'], ['hejak', 'héjak'], ['lepcsok', 'lépcsők'], ['korlatok', 'korlátok'], ['ajtok', 'ajtók'], ['ablakok', 'ablakok'], ['tetoablakok', 'tetőablakok'], ['targyak', 'tárgyak'], ['terep', 'terep'], ['fuggofalak', 'függönyfalak'], ['szintkotak', 'szintkóták']];
function TvHalad (s) { tvAll.halad = s; if ($ ('tvHalad')) $ ('tvHalad').textContent = s; }
// Rövid adagokban olvas, közben az Archicad használható marad és a futás leállítható
function TvIndit () {
  if (!window.MLE.GeometriaResz) return Promise.resolve ();
  var futas = ++tvAll.futas, uj = {}, i = 0;
  tvAll.fut = true; tvAll.uzenet = ''; tvAll.halad = ''; if (akt === 'tervell') SzerkRajz ();
  function Adag (kulcs, cim, tol, par) {
    if (futas !== tvAll.futas) return Promise.resolve ();
    return window.MLE.GeometriaResz (kulcs + '|' + tol + (par ? '|' + par : '')).then (function (j) {
      j = JSON.parse (j); uj[kulcs] = (uj[kulcs] || []).concat (j.elemek);
      if (j.kov < 0) return;
      TvHalad (cim + ' ' + j.kov + ' / ' + j.ossz);
      return Szunet ().then (function () { return Adag (kulcs, cim, j.kov); });
    });
  }
  function Kov () {
    if (futas !== tvAll.futas || i >= TV_LISTAK.length) return Promise.resolve ();
    var x = TV_LISTAK[i++]; TvHalad (x[1]);
    return Szunet ().then (function () { return Adag (x[0], x[1], 0); }).then (Kov);
  }
  return Kov ().then (function () {
    if (futas !== tvAll.futas) return;
    // 3D-méret csak azoknál a tárgyaknál kell, amelyeket a vizsgálat felismer
    var kell = uj.targyak.filter (function (t) { var n = t.nev + ' ' + t.id; return TvNev.parkolo.test (n) || TvNev.kemeny.test (n) || TvNev.tuzelo.test (n) || TvNev.korlat.test (n); });
    return (kell.length ? Adag ('testek', 'felismert tárgyak', 0, kell.map (function (t) { return t.g; }).join (',')) : Promise.resolve ()).then (function () {
      var o = {}; (uj.testek || []).forEach (function (t) { o[t.g] = t; }); kell.forEach (function (t) { var x = o[t.g]; if (x) { t.p = x.p; t.z0 = x.z0; t.z1 = x.z1; } });
      TvHalad ('számolás'); return Szunet ();
    }).then (Szunet).then (function () { if (futas !== tvAll.futas) return; geo = uj; tvNyers = null; tvAll.ideje = new Date ().toISOString (); MemoTorol (); TvEredmeny (); });
  }).catch (function () { if (futas !== tvAll.futas) return; geo = null; tvAll.uzenet = 'A modell mértani adatai nem olvashatók.'; }).then (function () { if (futas !== tvAll.futas) return; tvAll.fut = false; if (akt === 'tervell') SzerkRajz (); FulRajz (); });
}

// --- Felület -------------------------------------------------------------------------------------
function TvSor (t) {
  var s = t.szabaly, pont = { jo: 'ok', hiba: 'hiany', tisztazando: 'figy', nem_erinti: '' }[t.eredmeny];
  var rossz = t.meret && t.meret.rossz && t.eredmeny !== 'jo' ? t.meret.rossz : '', rov = rossz ? '<span class="' + (t.eredmeny === 'hiba' ? 'tvrossz' : 'tvkeves') + '"><b style="max-width:none">' + Esc (rossz) + '</b></span>' : '<span>' + Esc (t.mert || t.javaslat || '') + '</span>';
  var h = '<div class="tvsor' + (tvAll.felul === t.kulcs || t.lejart ? ' nyitva' : '') + '"><span class="pont ' + pont + '"></span><div class="b" tabindex="0"><div class="egy"><b title="' + Esc (t.kerdes ? s.elo : t.hely || s.elo) + '">' + Esc (t.kerdes ? s.elo : t.hely || s.elo) + '</b>' + rov + '</div><div class="tobb">' + (t.elteres ? '<div class="valassz">eltérés, a szabály szövege még nincs egyeztetve</div>' : '');
  if (t.mert) h += '<div>' + (t.kell ? 'Most: ' : '') + Esc (t.mert) + (t.kell ? '. Kell: ' + Esc (t.kell) + '.' : '') + '</div>';
  if (t.meret && t.meret.rossz && t.eredmeny !== 'jo') h += '<div class="' + (t.eredmeny === 'hiba' ? 'tvrossz' : 'tvkeves') + '">' + (t.eredmeny === 'hiba' ? 'Nem jó: ' : 'Kevés lehet: ') + '<b>' + Esc (t.meret.rossz) + '</b>' + (t.meret.jo ? '. <span class="halv">Elég: ' + Esc (t.meret.jo) + '</span>' : '') + '</div>';
  if (t.javaslat && t.eredmeny !== 'jo') h += '<div class="tvjav">' + Esc (t.javaslat) + '</div>';
  if (t.kezi) h += '<div class="halv">Kézi döntés: ' + Esc (t.indok) + ' <button class="link" data-m="tvvissza" data-k="' + Esc (t.kulcs) + '">visszavonás</button></div>';
  if (t.lejart) h += '<div class="halv">Korábbi döntésed („' + Esc (t.lejart) + '”) lejárt, mert a mért érték változott.</div>';
  if (tvAll.felul === t.kulcs) h += '<div class="gsor"><input type="text" id="tvIndok" placeholder="Indoklás" aria-label="Indoklás" style="flex:1"><button class="fo" data-m="tvdont" data-k="' + Esc (t.kulcs) + '" data-e="jo">Rendben</button><button data-m="tvdont" data-k="' + Esc (t.kulcs) + '" data-e="nem_erinti">Nem érinti</button><button data-m="tvmegse">Mégse</button></div>';
  h += '</div></div><div class="tvgomb">' + (t.elemek.length ? '<button data-m="tvmutat" data-k="' + Esc (t.kulcs) + '">Mutasd</button>' : t.ugr ? '<button data-m="lap" data-l="' + t.ugr + '">Megnyitás</button>' : '') + (t.eredmeny !== 'jo' && t.eredmeny !== 'nem_erinti' && tvAll.felul !== t.kulcs ? '<button data-m="tvfelul" data-k="' + Esc (t.kulcs) + '">Döntés…</button>' : '') + '</div></div>';
  return h;
}
// Témák a munka szerint: a lista témái közül a nagyok szétbontva. [név, kódok]; a többi a lista saját témája
var TV_TEMA = [['Lépcső, lejtő', 'I01 I02 I03 I04 I05 I06 I07 I08 I09 I10 I11 I12 I13 I14'], ['Korlát, kiesés elleni védelem', 'I15 I16 I17 I24 I25 H22'], ['Felvonó', 'I18 I19 I20 I21 I22 I23 K18'], ['Ajtó, ablak', 'H17 H18 H19 H20 H21 H23 H24'],
  ['Helyiségek mérete, magassága', 'K01 K02 K03 K04 K05 K16 K17 K19 K20 K21 K30 K32 K34 K35 K36 K37 K38 K39'], ['Illemhely, fürdő', 'K22 K23 K26 K27 K28 K29'], ['Bevilágítás, szellőzés', 'K07 K09 K10 K11 K12 K13 K14 K15 K44'], ['Akadálymentesség, lakáshasználat', 'K40 H07 H08'],
  ['Parkolás, kerékpár, töltő'], ['Zöldfelület, fásítás, csapadék, terep'], ['Övezet, telek, beépítési mutatók'], ['Beépíthetőség, építési hely, kertek'], ['Távolságok, nyílások a szomszéd felé'], ['Tűzvédelem'], ['Kémény, szellőzés, légakna, gépészet']];
var TV_KODT = {}; TV_TEMA.forEach (function (x, i) { (x[1] || '').split (' ').forEach (function (k) { if (k) TV_KODT[k] = i; }); });
function TvTema (s) { return TV_KODT[s.kod] != null ? TV_TEMA[TV_KODT[s.kod]][0] : /^Helyiségek/.test (s.tema) ? 'Helyiségek mérete, magassága' : /^Lépcső/.test (s.tema) ? 'Lépcső, lejtő' : s.tema; }
function TvSzamok (l) { // „3 hiba · 5 tisztázandó”
  var o = {}; l.forEach (function (t) { var k = t.kerdes && t.eredmeny === 'tisztazando' ? 'kerdes' : t.eredmeny; o[k] = (o[k] || 0) + 1; }); return [['hiba', 'hiba', 'tvrossz'], ['tisztazando', 'tisztázandó', ''], ['kerdes', 'kérdés', ''], ['jo', 'rendben', ''], ['nem_erinti', 'nem érinti', '']].filter (function (x) { return o[x[0]]; }).map (function (x) { return '<b class="' + x[2] + '">' + o[x[0]] + '</b> ' + x[1]; }).join (' · ');
}
function TvPont (l) { var h = l.some (function (t) { return t.eredmeny === 'hiba'; }), f = l.some (function (t) { return t.eredmeny === 'tisztazando'; }); return '<span class="pont ' + (h ? 'hiany' : f ? 'figy' : l[0].eredmeny === 'jo' ? 'ok' : '') + '" style="display:inline-block;margin-right:7px"></span>'; }
function TvSzabalySor (r, elo) { // egy szabály egy sor; benne elöl a hibák, utánuk a tisztázandók
  var s = r[0].szabaly, k = s.kod, kulcs = elo + k; r = (k === 'K10' ? r.slice ().sort (function (a, b) { return (a.arany == null ? 9 : a.arany) - (b.arany == null ? 9 : b.arany); }) : r); r = r.filter (function (t) { return t.eredmeny === 'hiba'; }).concat (r.filter (function (t) { return t.eredmeny !== 'hiba'; }));
  var mind = tvAll.nyit[kulcs] || r.length <= 14, kell = r.length > 1 && r[0].kell && r.every (function (t) { return t.kell === r[0].kell; }) ? r[0].kell : '';
  return Nyilo ('tv' + kulcs, TvPont (r) + Esc (s.mit), TvSzamok (r) + ' · ' + Esc (k) + ' · ' + JogHtml ((s.jog === 'Külön jogszabályok' || /^281/.test (s.jog) ? '' : s.jog + ' ') + s.ref, s.jog, k),
    (kell ? '<div class="halv">Kell: ' + Esc (kell) + '</div>' : '') + (mind ? r : r.slice (0, 12)).map (TvSor).join ('') + (mind ? '' : '<button class="link" data-m="tvnyit" data-k="' + kulcs + '">még ' + (r.length - 12) + ' megmutatása</button>'), r.some (function (t) { return tvAll.felul === t.kulcs; }));
}
function TvCsoport (l, elo) { // téma → szabály → tétel; a hibás téma elöl
  var o = {}, tem = {}, sorr = [];
  l.forEach (function (t) { if (!o[t.kod]) { o[t.kod] = []; sorr.push (t.kod); } o[t.kod].push (t); });
  function Hi (k) { return o[k].some (function (t) { return t.eredmeny === 'hiba'; }) ? 0 : 1; }
  sorr.sort (function (a, b) { return Hi (a) - Hi (b) || o[a][0].szabaly.rang - o[b][0].szabaly.rang || (a < b ? -1 : 1); });
  sorr.forEach (function (k) { var n = TvTema (o[k][0].szabaly); (tem[n] = tem[n] || []).push (k); });
  function Rang (n) { var i = TV_TEMA.map (function (x) { return x[0]; }).indexOf (n); return i < 0 ? 99 : i; }
  var nevek = Object.keys (tem).sort (function (a, b) { return Math.min.apply (null, tem[a].map (Hi)) - Math.min.apply (null, tem[b].map (Hi)) || Rang (a) - Rang (b) || a.localeCompare (b, 'hu'); });
  return nevek.map (function (n) { var r = [].concat.apply ([], tem[n].map (function (k) { return o[k]; })); return '<div class="tema">' + Nyilo ('tt' + elo + n, TvPont (r) + Esc (n), TvSzamok (r), tem[n].map (function (k) { return TvSzabalySor (o[k], elo); }).join (''), sorr.length <= 30 || r.some (function (t) { return tvAll.felul === t.kulcs; })) + '</div>'; }).join ('');
}
function TvSzerk () { return '<div class="tvlap">' + TvTartalom () + '</div>'; }
function TvTartalom () {
  var h = '<div class="lapfej">' + Fejlec ('Tervek a modellből', 'Kattints egy szabályra, majd egy sorra a részletekért.', 'A modellből számol, a modellt nem módosítja. Segédlet, a tervező felelősségét nem váltja ki.') + '</div>' + (tvAll.uzenet ? '<div class="uzi figy">' + Esc (tvAll.uzenet) + '</div>' : '');
  if (tvAll.fut || !geo) return h + (tvAll.fut ? '<p>A modell olvasása: <span id="tvHalad">' + Esc (tvAll.halad) + '</span></p><p class="halv">Közben dolgozhatsz az Archicadben.</p><div class="gsor"><button data-m="tvall">Leállítás</button></div>' : '<div class="gsor"><button data-m="tvujra">Újrafuttatás</button></div>');
  var l = TvEredmeny (), N = function (e, k) { return l.filter (function (t) { return t.eredmeny === e && !!t.kerdes === !!k; }); }, hiba = N ('hiba'), tiszt = N ('tisztazando'), jo = N ('jo').concat (N ('jo', true)), nem = N ('nem_erinti').concat (N ('nem_erinti', true)), ker = N ('tisztazando', true), nz = TvNincsZona (l); tiszt = tiszt.filter (function (t) { return nz.indexOf (t) < 0; });
  var ful = [['nyitott', 'Hiba és tisztázandó', hiba.length + tiszt.length + (nz.length ? 1 : 0)], ['kerdes', 'Kérdés a tervezőnek', ker.length], ['jo', 'Rendben', jo.length], ['nem', 'Nem érinti', nem.length]];
  if (keszRejt ()) { ful = ful.slice (0, 2); if (tvAll.szur !== 'kerdes') tvAll.szur = 'nyitott'; }
  h = h.replace ('<!--kesz-->', KeszKapcs (jo.length + nem.length));
  h += '<div class="gsor"><span class="vag">' + ful.map (function (f) { return '<button data-m="tvszur" data-k="' + f[0] + '"' + (tvAll.szur === f[0] ? ' class="akt"' : '') + '>' + f[1] + ' (' + f[2] + ')</button>'; }).join ('') + '</span><button data-m="tvujra">Újrafuttatás</button><button data-m="tvment">Eredmény mentése (JSON)…</button><span class="halv">' + new Date (tvAll.ideje).toLocaleTimeString ('hu-HU', { hour: '2-digit', minute: '2-digit' }) + '-kor futott</span></div>';
  if (tvAll.szur === 'nyitott') h += (hiba.length ? '' : '<div class="uzi">Nem talált egyértelmű hibát.</div>') + (nz.length ? '<div class="uzi figy"><b>Nincs zóna a modellben, ezért ' + nz.length + ' vizsgálat nem futott le.</b> Készíts zónákat a helyiségekhez, majd futtasd újra.</div>' + Nyilo ('tvnz', 'Elmaradt vizsgálatok', nz.length + ' tétel', '<div class="halv">' + nz.map (function (t) { return Esc (t.kod + ' ' + t.szabaly.mit); }).join (', ') + '</div>', false) : '') + TvCsoport (hiba.concat (tiszt), 'n');
  else if (tvAll.szur === 'kerdes') h += '<p class="halv">Ezeket a modellből nem lehet eldönteni. A „Döntés…” gombbal, indoklással lezárhatod.</p><label><input type="checkbox" data-m="tvspec"' + (tvAll.spec ? ' checked' : '') + '> A ritka, különleges tételek is</label>' + TvCsoport (ker, 'k');
  else h += TvCsoport (tvAll.szur === 'jo' ? jo : nem, 'x');
  if (tvAll.szur === 'nyitott') {
    var van = {}; l.forEach (function (t) { van[t.kod] = 1; }); var meg = TERVELL.filter (function (s) { return !van[s.kod] && s.mod !== 'Emberi' && s.rang < 3; }), tg = geo.targyak, D2 = function (re) { return tg.filter (function (t) { return re.test (t.nev); }).length; };
    h += '<h2>Mire figyelj</h2>' + Nyilo ('tvtargy', 'Felismert tárgyak', (D2 (TvNev.parkolo) || geo.zonak.filter (ParkGeo).length) + ' parkoló, ' + geo.korlatok.length + ' korlát, ' + geo.lepcsok.length + ' lépcső', '<div class="halv">Felismert tárgyak név alapján: ' + (D2 (TvNev.parkolo) || geo.zonak.filter (ParkGeo).length) + ' parkolóhely, ' + D2 (TvNev.tuzelo) + ' tüzelőberendezés, ' + (D2 (TvNev.kemeny) + geo.oszlopok.filter (function (o) { return TvNev.kemeny.test (o.id); }).length) + ' kémény, ' + geo.korlatok.length + ' korlát, ' + geo.lepcsok.length + ' lépcső.' + (geo.terep.length ? '' : ' Nincs terep a modellben, a mélységet ±0,00-tól mérem.') + ' Csak a látható fóliák elemeit nézi.</div>', false) +
      Nyilo ('tvmeg', 'A program még nem vizsgálja', meg.length + ' tétel', '<div class="halv">' + meg.map (function (s) { return Esc (s.kod + ' ' + s.mit); }).join (', ') + '</div>', false);
  }
  return h;
}
function TvDont (kulcs, e, indok) { tvTart = true; doc.tervell = doc.tervell || {}; if (e) { var t = TvEredmeny ().filter (function (x) { return x.kulcs === kulcs; })[0]; doc.tervell[kulcs] = { e: e, i: indok, mert: (t && t.mert) || '' }; } else { delete doc.tervell[kulcs]; if (kulcs.indexOf ('#') > 0) delete doc.tervell[kulcs.substr (0, kulcs.indexOf ('#'))]; } tvAll.felul = ''; Valtozas (true); tvTart = false; }
