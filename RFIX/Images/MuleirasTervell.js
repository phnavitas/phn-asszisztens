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
  var o = {}, r = kulcs === 'falak' || kulcs === 'korlatok' || kulcs === 'oszlopok' ? 0.6 : 0.01;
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
  geo.lepcsok.forEach (function (l) { var k = LepcsoKontur (l); if (k.length > 2 && BelulVan (p, k)) { var lz = LepcsoZ (l, p); if (lz <= z + 0.25 && (!jo || lz > jo.z)) jo = { z: lz, honnan: 'lépcső' }; } });
  var t = TerepZ (p); if (t != null && t <= z + 0.05 && (!jo || t > jo.z)) jo = { z: t, honnan: 'terep' };
  if (!jo && !geo.terep.length && z > 0) jo = { z: 0, honnan: 'nulla' };
  return jo;
}
// A terep magassága a legközelebbi terepi pontokból, távolsággal súlyozva
function TerepZ (p) {
  var s = 0, o = 0;
  Kozel ('terep', p).forEach (function (t) {
    if (!Benn (p, t) || !t.pt.length) return;
    if (!t.pr) { t.pr = {}; t.pt.forEach (function (q) { var k = Math.floor (q[0] / 5) + '|' + Math.floor (q[1] / 5); (t.pr[k] = t.pr[k] || []).push (q); }); }
    var l = [], cx = Math.floor (p[0] / 5), cy = Math.floor (p[1] / 5), meg = 1;
    if (t.pt.length < 60) l = t.pt;
    else for (var r = 0; r < 60 && meg >= 0; r++) {
      for (var x = -r; x <= r; x++) for (var y = -r; y <= r; y++) if (Math.max (Math.abs (x), Math.abs (y)) === r) l = l.concat (t.pr[(cx + x) + '|' + (cy + y)] || []);
      if (l.length > 5) meg--;
    }
    l.forEach (function (q) { var d = Math.max (0.05, Tav (p, q)), w = 1 / (d * d); s += w; o += w * q[2]; });
  });
  return s ? o / s : null;
}
function LepcsoKontur (l) { return l.kont || (l.kont = (l.bal || []).concat ((l.jobb || []).slice ().reverse ())); }
function VonalHossz (v) { var h = 0; for (var i = 1; i < v.length; i++) h += Tav (v[i - 1], v[i]); return h; }
// A lépcső járófelülete a ponthoz legközelebbi járóvonal-helyen; a pihenőkön nem emelkedik
function LepcsoZ (l, p) {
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
      if (SzakaszTav (p, v[i - 1], v[i]) > (Parh (v[i - 1], v[i]) ? 0.31 : 0.08)) continue;
      var h = Tav (v[i - 1], v[i]), t = h ? Math.max (0, Math.min (1, ((p[0] - v[i - 1][0]) * (v[i][0] - v[i - 1][0]) + (p[1] - v[i - 1][1]) * (v[i][1] - v[i - 1][1])) / (h * h))) : 0, cs = k.cs || [];
      var em = (cs[i - 1] || 0) * (1 - t) + (cs[i] || 0) * t, mag = k.mk && k.mk.length >= i ? k.mk[i - 1] : k.mag, also = k.z + em;
      if (Math.abs (also - z) < 0.6) V (also + mag - z, 'korlát', k.g);
    }
  });
  // az egymás fölötti falak egy védelemnek számítanak, a födémvastagságnyi hézag nem szakítja meg
  var kozel = Kozel ('falak', p).filter (function (f) {
    if (!f.p || f.z1 < z - 0.5) return false;
    var d = f.iv ? Math.max (0, VonalTav (p, f.iv) - f.v) : SokszogTav (p, f.p), ho = null;
    f.p.forEach (function (a, i) { var b = f.p[(i + 1) % f.p.length]; if (!ho || Tav (a, b) > Tav (ho[0], ho[1])) ho = [a, b]; });
    return d <= (f.iv || !ho || Parh (ho[0], ho[1]) ? 0.31 : 0.08);
  }).sort (function (a, b) { return a.z0 - b.z0; });
  kozel.forEach (function (f) {
    if (f.z0 > z + 0.15) return;
    var fent = f.z1; kozel.forEach (function (g) { if (g !== f && g.z0 >= f.z0 && g.z0 <= fent + 0.5 && g.z1 > fent) fent = g.z1; });
    if (fent >= z + 0.2) V (fent - z, 'fal', f.g, f.v);
  });
  geo.targyak.forEach (function (t) { if (TvNev.korlat.test (t.nev) && t.p && t.p.length > 1 && t.z0 < z + 0.6 && t.z1 > z && SokszogTav (p, t.p) <= 0.31) V (t.z1 - z, 'korláttárgy', t.g); });
  Kozel ('oszlopok', p).forEach (function (o) { if (o.p && o.p.length > 2 && o.z0 < z + 0.1 && SokszogTav (p, o.p) <= 0.05) V (o.z1 - z, 'oszlop', o.g); });
  return jo;
}

// Járható-e a födém pereme: a zóna, a név vagy a lépcső alapján; null = nem derül ki
function Jarhato (f, bent) {
  var z = ZonaItt (bent, f.z1); if (z) return true;
  if (TvNev.szabad.test (f.nev + ' ' + f.id)) return true;
  if (TvNev.nemJarhato.test (f.nev + ' ' + f.id)) return false;
  return null;
}

// --- Vizsgálatok -------------------------------------------------------------------------------
function TvFuttat () {
  var ki = [], volt = {};
  function T (kod, eredmeny, x) { x = x || {}; x.kod = kod; x.eredmeny = eredmeny; x.elemek = x.elemek || []; volt[kod] = 1; ki.push (x); }
  function Ossz (kod, db, mi) { if (!volt[kod]) T (kod, 'jo', { hely: db + ' ' + mi + ' vizsgálva' }); }
  var lakoH = /lakas/.test (FoRend ()), koz = Kapcs ('kozhasznalatu') === true, tobb = EgysegSzam ().lakas > 1, kicsi = EgysegSzam ().lakas > 0 && EgysegSzam ().lakas <= 6;

  // I24, I15: védelem nélküli vagy alacsony perem. 0,5 m-enként a perem mellett, kívül mérjük a mélységet.
  var peremDb = 0, kerdes = [], fugg = geo.fuggofalak.length > 0;
  geo.fodemek.forEach (function (f) {
    if (!f.p || f.p.length < 3) return;
    [f.p].concat (f.ly || []).forEach (function (k) {
      var pontok = [];
      k.forEach (function (a, i) {
        var b = k[(i + 1) % k.length], h = Tav (a, b), n = Math.max (1, Math.ceil (h / 0.5)); if (h < 0.05) return;
        var nx = (b[1] - a[1]) / h, ny = -(b[0] - a[0]) / h;
        for (var j = 0; j < n; j++) {
          var t = (j + 0.5) / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], ki1 = [p[0] + nx * 0.3, p[1] + ny * 0.3], be = [p[0] - nx * 0.3, p[1] - ny * 0.3];
          if (Benn (ki1, f)) { var x = ki1; ki1 = be; be = x; }
          pontok.push ({ p: p, ki: ki1, be: be, h: h / n, ir: [(b[0] - a[0]) / h, (b[1] - a[1]) / h] });
        }
      });
      // összefüggő szakaszok
      var sz = [], akt = null;
      pontok.forEach (function (q) {
        var tipus = '', v = null, al = AlattaZ (q.ki, f.z1, f), szomszed = Kozel ('fodemek', q.ki).some (function (g) { return g !== f && Math.abs (g.z1 - f.z1) < 0.8 && Benn (q.ki, g); }), felette = Kozel ('fodemek', q.be).some (function (g) { return g !== f && g.z0 < f.z1 + 0.5 && g.z1 > f.z1 + 0.05 && Benn (q.be, g); });
        var mely = al ? f.z1 - al.z : null;
        if (!szomszed && !felette && (mely == null || mely > 0.805)) {
          v = Vedelem (q.p, f.z1, q.ir);
          if (!v) tipus = 'nincs'; else if (v.mag < 0.945 && !(v.szeles >= 0.3 && v.mag >= 0.795)) tipus = 'alacsony';
          peremDb++;
        }
        if (tipus && akt && akt.tipus === tipus && (tipus === 'nincs' || akt.v.g === v.g)) { akt.h += q.h; if (mely != null) akt.mely = Math.max (akt.mely || 0, mely); akt.pontok.push (q); }
        else if (tipus) { akt = { tipus: tipus, h: q.h, mely: mely, honnan: al && al.honnan, v: v, pontok: [q] }; sz.push (akt); }
        else akt = null;
      });
      if (sz.length > 1 && sz[0].tipus === sz[sz.length - 1].tipus && sz[0].tipus === 'nincs' && pontok.length && sz[0].pontok[0] === pontok[0] && sz[sz.length - 1].pontok.indexOf (pontok[pontok.length - 1]) >= 0) { sz[0].h += sz.pop ().h; }
      sz.forEach (function (s) {
        if (s.h < 0.45) return;
        var jar = Jarhato (f, s.pontok[Math.floor (s.pontok.length / 2)].be); if (jar === false) return;
        var zn = ZonaItt (s.pontok[Math.floor (s.pontok.length / 2)].be, f.z1), hely = SzNev (f.sz) + ', ' + (zn ? ZNev (zn) : f.id || f.nev || 'födém');
        var ml = s.mely == null ? 'a mélység nem mérhető' : 'a mélység ' + Cmm (s.mely) + (s.honnan === 'nulla' ? ' (±0,00-hoz mérve, nincs terep a modellben)' : '');
        if (s.tipus === 'nincs') {
          if (jar == null) { kerdes.push ({ f: f, h: s.h, hely: hely }); return; }
          var biz = s.mely != null && !fugg;
          T ('I24', biz ? 'hiba' : 'tisztazando', { hely: hely, szint: f.sz, elemek: [f.g], mert: 'nincs korlát ' + Cmm (s.h) + ' hosszon, ' + ml, kell: '0,95 m magas korlát vagy mellvéd', javaslat: 'Tegyél ide ' + Cmm (s.h) + ' hosszú, legalább 0,95 m magas korlátot.' + (fugg ? ' Ha függönyfal zárja le, jelöld rendben: a függönyfalat a program még nem látja védelemnek.' : '') });
        } else T ('I15', 'hiba', { hely: hely, szint: f.sz, elemek: [s.v.g], mert: Cmm (s.v.mag) + ' magas ' + s.v.tipus + ', ' + ml, kell: '0,95 m' + (s.v.tipus === 'fal' ? ' (0,30 m széles lezárásnál 0,80 m)' : ''), javaslat: 'Emeld meg ' + F ((0.95 - s.v.mag) * 100, 0) + ' cm-rel.' });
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
          var al = AlattaZ (ki1, z, null), d = al ? z - al.z : z - l.z; if (d <= 0.805 || i === v.length - 1 && z > l.z + l.h - 0.05) continue;
          peremDb++;
          var ve = Vedelem (p, z, [(v[i][0] - v[i - 1][0]) / h, (v[i][1] - v[i - 1][1]) / h]); if (!ve) { hossz += h / n; mely = Math.max (mely, d); } else if (ve.mag < 0.945 && !(ve.szeles >= 0.3 && ve.mag >= 0.795) && (!alacs || ve.mag < alacs.mag)) alacs = ve;
        }
      }
      if (hossz >= 0.45) T ('I24', fugg ? 'tisztazando' : 'hiba', { hely: SzNev (l.sz) + ', lépcső ' + (l.id || '') + (o === 'bal' ? ' bal' : ' jobb') + ' oldala', szint: l.sz, elemek: [l.g], mert: 'nincs korlát ' + Cmm (hossz) + ' hosszon, a mélység ' + Cmm (mely), kell: '0,95 m magas korlát', javaslat: 'Tegyél korlátot a lépcső szélére.' });
      // a fokok miatt a mért érték fél fokmagasságnyit szórhat, ezért csak a biztosan alacsony a hiba
      if (alacs) T ('I15', alacs.mag < 0.8 ? 'hiba' : 'tisztazando', { hely: SzNev (l.sz) + ', lépcső ' + (l.id || '') + (o === 'bal' ? ' bal' : ' jobb') + ' oldala', szint: l.sz, elemek: [alacs.g, l.g], mert: 'kb. ' + Cmm (alacs.mag) + ' magas ' + alacs.tipus + ' a lépcsővonal fölött', kell: '0,95 m', javaslat: 'Emeld meg, vagy ellenőrizd metszetben a fok élénél.' });
    });
  });
  if (kerdes.length) T ('I24', 'tisztazando', { hely: kerdes.slice (0, 5).map (function (k) { return k.hely; }).join ('; ') + (kerdes.length > 5 ? ' és még ' + (kerdes.length - 5) : ''), szint: kerdes[0].f.sz, elemek: kerdes.map (function (k) { return k.f.g; }), mert: 'nem derül ki, hogy járható-e; a szélén nincs korlát', kell: 'járható felületnél 0,95 m magas korlát', javaslat: 'Tegyél zónát a járható részre, vagy jelöld, hogy nem érinti.' });
  if (geo.fodemek.length) { Ossz ('I24', peremDb, 'peremszakasz'); if (geo.korlatok.length || peremDb) Ossz ('I15', geo.korlatok.length, 'korlát'); } else T ('I24', 'tisztazando', { mert: 'nincs födém a modellben' });
  if (geo.korlatok.length) T ('I16', 'tisztazando', { mert: geo.korlatok.length + ' korlát osztásköze nem olvasható ki', kell: '120 mm átmérőjű tárgy ne férjen át, ne lehessen felmászni', elemek: geo.korlatok.map (function (k) { return k.g; }), szint: geo.korlatok[0].sz }); else T ('I16', 'nem_erinti');

  // Lépcsők
  geo.lepcsok.forEach (function (l) {
    var hely = SzNev (l.sz) + ', lépcső ' + (l.id || ''), el = { hely: hely, szint: l.sz, elemek: [l.g] };
    function L (kod, er, mert, kell, jav) { T (kod, er, { hely: hely, szint: l.sz, elemek: [l.g], mert: mert, kell: kell, javaslat: jav }); }
    var kezd = (l.jv || [])[0], zn = kezd && ZonaItt (kezd, l.z), zr = zn && ZonaRend ()[zn.g], belul = zr ? zr.cs.tipus === 'lakas' || zr.cs.tipus === 'udulo' : lakoH && !tobb ? true : null;
    var fel = l.fok, m = l.fok ? l.h / l.fok : l.m;
    // karok a járóvonalból
    var karok = [], pih = [], ak = 0, v = l.jv || [];
    for (var i = 1; i < v.length; i++) { var h = Tav (v[i - 1], v[i]); if ((l.jvt || [])[i - 1]) { if (ak) karok.push (ak); ak = 0; if (pih.length && pih.nyit) pih[pih.length - 1] += h; else pih.push (h); pih.nyit = true; } else { ak += h; pih.nyit = false; } }
    if (ak) karok.push (ak);
    var kh = karok.reduce (function (s, x) { return s + x; }, 0), jar = l.jarolap || l.fok - 1, sz = pih.length ? (jar - pih.length > 0 ? kh / (jar - pih.length) : NaN) : jar > 0 ? kh / jar : NaN;
    var maxM = belul ? 0.2 : koz ? 0.15 : 0.17;
    function Uj () {          // új fokméret a szintmagasságból, 2m + sz = 62 cm körül
      var n = Math.ceil (l.h / maxM - 1e-6), mm = l.h / n * 100, s = Math.round ((62 - 2 * mm) * 2) / 2;
      return n + ' fellépés, ' + F (mm, 1) + ' × ' + F (s, 1) + ' cm (2m + sz = ' + F (2 * mm + s, 1) + ' cm)' + (n > 20 ? ', közbenső pihenővel' : '');
    }
    if (!(m > 0)) { L ('I08', 'tisztazando', 'a fokmagasság nem olvasható ki'); return; }
    if (m > maxM + 0.0005) L ('I08', 'hiba', F (m * 100, 1) + ' cm', 'legfeljebb ' + F (maxM * 100, 0) + ' cm' + (belul ? ' (lakáson belül)' : koz ? ' (mindenki által használt)' : ''), Uj ());
    else if (!belul && !koz && m > 0.1505) L ('I08', 'tisztazando', F (m * 100, 1) + ' cm', '17 cm, de mindenki által használható lépcsőnél 15 cm', 'Döntsd el, mindenki által használható-e. Ha igen: ' + (maxM = 0.15, Uj ()));
    if (isFinite (sz)) { var k2 = 2 * m + sz; if (k2 < 0.5995 || k2 > 0.6405) L ('I07', 'hiba', '2 × ' + F (m * 100, 1) + ' + ' + F (sz * 100, 1) + ' = ' + F (k2 * 100, 1) + ' cm', '60–64 cm', Uj ()); }
    else L ('I07', 'tisztazando', 'a fokszélesség nem olvasható ki', '60–64 cm');
    var egyKar = karok.length > 1 && isFinite (sz) ? karok.map (function (x) { return Math.round (x / sz) + 1; }) : [fel], legt = Math.max.apply (null, egyKar);
    if (legt > 20) L ('I03', 'hiba', legt + ' fellépés egy karban', 'legfeljebb 20', 'Tegyél be közbenső pihenőt, például ' + Math.ceil (legt / 2) + ' + ' + Math.floor (legt / 2) + ' fellépéssel.');
    var minK = belul ? 0.8 : null;
    if (belul && l.kar < 0.7995) L ('I04', 'hiba', Cmm (l.kar), '0,80 m (lakáson belül)', 'Szélesítsd ' + F ((0.8 - l.kar) * 100, 0) + ' cm-rel.');
    else if (!belul) L ('I04', l.kar < 0.5995 ? 'hiba' : 'tisztazando', Cmm (l.kar) + ' karszélesség', 'akadálymentes kiürítési útvonalon 1,50 m, egyébként tűzvédelmi méretezés szerint', 'Egyeztesd a tűzvédelmi tervezővel; a korlát és a kapaszkodó helyét is vond le.');
    pih.forEach (function (x) { if (x < 0.995) L ('I13', 'hiba', Cmm (x) + ' hosszú pihenő', 'legalább 1,00 m', 'Hosszabbítsd meg ' + F ((1 - x) * 100, 0) + ' cm-rel.'); else if (x < l.kar - 0.005) L ('I13', 'tisztazando', Cmm (x) + ' pihenő a járóvonalon, a kar ' + Cmm (l.kar), 'forduló pihenőnél legalább a kar szélessége', 'Nézd meg a pihenő kisebbik méretét.'); });
    // szabad magasság a járóvonalon
    var mag = Infinity, ki2 = belul ? 2 : 2.2, fg = null, s0 = 0;
    for (var i2 = 1; i2 < v.length; i2++) { var h2 = Tav (v[i2 - 1], v[i2]), n2 = Math.max (1, Math.ceil (h2 / 0.2)); for (var j2 = 0; j2 <= n2; j2++) { var p = [v[i2 - 1][0] + (v[i2][0] - v[i2 - 1][0]) * j2 / n2, v[i2 - 1][1] + (v[i2][1] - v[i2 - 1][1]) * j2 / n2], zz = LepcsoZ (l, p); s0++; Kozel ('fodemek', p).forEach (function (f) { if (f.z0 > zz + 1 && f.z0 - zz < mag && Benn (p, f)) { mag = f.z0 - zz; fg = f; } }); } }
    if (mag < ki2 - 0.005) T ('I05', 'hiba', { hely: hely, szint: l.sz, elemek: [l.g, fg.g], mert: Cmm (mag), kell: Cmm (ki2) + (belul ? ' (lakáson belül)' : ''), javaslat: 'Nagyobbítsd meg a födémáttörést: a lépcső fölött ' + F ((ki2 - mag) * 100, 0) + ' cm hiányzik.' });
  });
  ['I03', 'I04', 'I05', 'I07', 'I08', 'I13'].forEach (function (k) { if (geo.lepcsok.length) Ossz (k, geo.lepcsok.length, 'lépcső'); else T (k, SzintAdat ().db > 1 ? 'tisztazando' : 'nem_erinti', SzintAdat ().db > 1 ? { mert: 'több szint van, de nincs Lépcső elem a modellben' } : {}); });

  // Ajtók, ablakok
  var zg = {}; geo.zonak.forEach (function (z) { zg[z.g] = z; });
  function Zk (n) { return (n.zk || []).map (function (g) { return zg[g]; }).filter (Boolean); }
  function NyHely (n) { var z = Zk (n); return SzNev (n.sz) + ', ' + (n.id || n.nev) + (z.length ? ' (' + z.map (ZNev).join (' / ') + ')' : ''); }
  geo.ajtok.forEach (function (a) {
    if (a.sze < 0.5995 || a.mag < 1.9995) T ('H20', 'hiba', { hely: NyHely (a), szint: a.sz, elemek: [a.g], mert: F (a.sze) + ' × ' + F (a.mag) + ' m névleges méret', kell: 'legalább 0,60 × 2,00 m szabad nyílás', javaslat: 'Válaszd a következő szabványos méretet.' });
    else if (a.sze < 0.6995 || a.mag < 2.0495) T ('H20', 'tisztazando', { hely: NyHely (a), szint: a.sz, elemek: [a.g], mert: F (a.sze) + ' × ' + F (a.mag) + ' m névleges méret', kell: '0,60 × 2,00 m a tok nélkül', javaslat: 'Nézd meg, hogy a tokkal együtt marad-e ekkora szabad nyílás.' });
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
    var al = AlattaZ (kint, bz.z + 0.05, null), mely = al ? bz.z - al.z : null; ablDb++;
    if (mely != null && mely <= 0.805) return;
    var kv = Vedelem ([a.k[0] + (kint[0] - a.k[0]) * 0.5, a.k[1] + (kint[1] - a.k[1]) * 0.5], bz.z); if (kv && kv.tipus !== 'fal' && kv.mag >= 0.945) return;
    var biz = mely != null && !(a.bz0 != null && Math.abs (a.bz0 - a.z) > 0.5);
    T ('I25', biz ? 'hiba' : 'tisztazando', { hely: NyHely (a), szint: a.sz, elemek: [a.g], mert: (ajto ? 'ajtó' : F (Math.max (0, par)) + ' m parapet') + ', kint ' + (mely == null ? 'a mélység nem mérhető' : Cmm (mely) + ' mélység') + (al && al.honnan === 'nulla' ? ' (±0,00-hoz mérve)' : ''), kell: '0,95 m-ig kiesés elleni védelem', javaslat: ajto ? 'Tegyél elé korlátot (franciaerkély).' : 'Magasabb parapet, ablakkorlát, vagy 0,95 m-ig fix, biztonsági üvegű alsó mező kell.' });
  });
  if (geo.ablakok.length) Ossz ('I25', ablDb, 'homlokzati nyílás'); else T ('I25', 'tisztazando', { mert: 'nincs ablak a modellben' });

  // Bevilágítás
  var uveg = {}; geo.ablakok.forEach (function (a) { (a.zk || []).forEach (function (g) { (uveg[g] = uveg[g] || []).push (a); }); });
  var tetoU = {}; geo.tetoablakok.forEach (function (a) { (a.zk || []).forEach (function (g) { (tetoU[g] = tetoU[g] || []).push (a); }); });
  var kulsoA = {}; geo.ajtok.forEach (function (a) { if ((a.zk || []).length === 1) (kulsoA[a.zk[0]] = kulsoA[a.zk[0]] || []).push (a); });
  var hdb = 0, NemHelyiseg = /terasz|erkély|loggia|kert|tornác|közleked|folyosó|előtér|előszoba|lépcső|gardrób|tárol|kamra|akna|gépész|padlás|szélfogó|háztartás|mosó/;
  geo.zonak.forEach (function (z) {
    if (ParkGeo (z)) return;
    var n = Kn (z), zr = ZonaRend ()[z.g], t = SokTer (z.p || []) - (z.ly || []).reduce (function (s, l) { return s + SokTer (l); }, 0), tip = zr ? zr.cs.tipus : '';
    if (!zr || !z.p || t < 0.3) return;
    var m = Befoglalo (z.p), hely = SzNev (z.sz) + ', ' + ZNev (z), wc = /^wc|\bwc\b|illemhely|toalett|mosdó/.test (n) && !/fürdő|előtér/.test (n), hu = Huzamos (n) && !NemHelyiseg.test (n) && tip !== 'garazs' && tip !== 'kozos';
    function Z (kod, er, mert, kell, jav, el) { T (kod, er, { hely: hely, szint: z.sz, elemek: [z.g].concat (el || []), mert: mert, kell: kell, javaslat: jav }); }
    // méret
    if (wc) {
      if (m[0] < 0.895 || m[1] < 1.195) Z ('K22', 'hiba', F (m[0]) + ' × ' + F (m[1]) + ' m', '0,90 × 1,20 m; befelé nyíló ajtónál 0,90 × 1,60 m', 'Nagyobbítsd meg a helyiséget.');
      else if (m[1] < 1.595) Z ('K22', 'tisztazando', F (m[0]) + ' × ' + F (m[1]) + ' m', 'befelé nyíló ajtónál 0,90 × 1,60 m', 'Nyíljon kifelé az ajtó, vagy legyen 1,60 m a hosszabb oldal.');
    } else if (hu) { if (m[0] < 2.195) Z ('K01', 'hiba', 'a kisebb méret ' + Cmm (m[0]), 'huzamos helyiségnél 2,20 m', 'Szélesítsd ' + F ((2.2 - m[0]) * 100, 0) + ' cm-rel.'); }
    else if (!/akna|kémény|felvonó|lift|terasz|erkély|loggia|gardrób|szekrény/.test (n) && (m[0] < 0.895 || m[1] < 1.095)) Z ('K01', 'hiba', F (m[0]) + ' × ' + F (m[1]) + ' m', '0,90 × 1,10 m', 'Nagyobbítsd meg a helyiséget.');
    // szabad belmagasság
    if (!kicsi && z.mag > 0 && !/akna|felvonó|lift|terasz|erkély|loggia|kert/.test (n)) { var kb = hu ? 2.5 : 2.2; if (z.mag < kb - 0.005) Z ('K03', 'hiba', Cmm (z.mag) + ' zónamagasság', Cmm (kb), F ((kb - z.mag) * 100, 0) + ' cm hiányzik: emeld a szintet, vagy csökkentsd a padlóréteget.'); }
    // garázs
    if (/garázs/.test (n) && t < 26 && (m[0] < 2.795 || m[1] < 5.495)) Z ('K32', 'hiba', F (m[0]) + ' × ' + F (m[1]) + ' m', '2,80 × 5,50 m', 'Nagyobbítsd meg a garázst.');
    // fény
    if (!hu) return; hdb++;
    var ab = uveg[z.g] || [], ta = tetoU[z.g] || [], ka = kulsoA[z.g] || [], ossz = ab.reduce (function (s, a) { return s + a.sze * a.mag; }, 0), tf = ta.reduce (function (s, a) { return s + a.sze * a.mag; }, 0), kf = ka.reduce (function (s, a) { return s + a.sze * a.mag; }, 0);
    var ar = tip === 'oktatas' ? 6 : 8, kellm = t / ar, el = ab.concat (ta, ka).map (function (a) { return a.g; }), egyenl = ossz + tf * 10 / ar;
    if (!ab.length && !ta.length && !ka.length) { Z ('K09', 'tisztazando', 'nem látszik ablaka' + (fugg ? ' (függönyfal lehet)' : ''), 'huzamos helyiségnek közvetlen természetes fény kell', 'Ha egy légtérben van egy ablakos helyiséggel, jelöld rendben; különben ablak kell.'); return; }
    if (egyenl + kf < kellm - 0.005) Z ('K10', fugg ? 'tisztazando' : 'hiba', F (egyenl + kf) + ' m² névleges nyílás ' + F (t) + ' m²-hez (1:' + F (t / Math.max (0.01, egyenl + kf), 1) + ')', '1:' + ar + ', azaz ' + F (kellm) + ' m² üveg', 'Legalább ' + F (kellm - egyenl - kf) + ' m² hiányzik, a tokkal együtt több.', el);
    else if (egyenl * 0.7 < kellm) Z ('K10', 'tisztazando', F (egyenl) + ' m² névleges ablak' + (kf ? ' és ' + F (kf) + ' m² külső ajtó' : '') + ', ' + F (t) + ' m² alapterület', F (kellm) + ' m² üveg (1:' + ar + ')', 'A tok és az osztás nélküli üvegfelületet nézd meg.', el);
  });
  if (geo.zonak.length) { Ossz ('K01', geo.zonak.length, 'helyiség'); Ossz ('K22', geo.zonak.length, 'helyiség'); if (hdb) { Ossz ('K10', hdb, 'huzamos helyiség'); Ossz ('K09', hdb, 'huzamos helyiség'); } if (kicsi) T ('K03', 'nem_erinti'); else Ossz ('K03', geo.zonak.length, 'helyiség'); if (!volt.K32) T ('K32', geo.zonak.some (function (z) { return /garázs/i.test (z.nev); }) ? 'jo' : 'nem_erinti'); }
  else ['K01', 'K03', 'K09', 'K10', 'K22'].forEach (function (k) { T (k, 'tisztazando', { mert: 'nincs zóna a modellben' }); });

  // Parkolóhelyek mérete, akadály
  // a férőhely tárgy vagy saját zóna
  var ph = geo.targyak.filter (function (t) { return TvNev.parkolo.test (t.nev); }), kis = [], pz = geo.zonak.filter (ParkGeo);
  if (!ph.length || pz.length > ph.length) ph = pz.map (function (z) { var m = Befoglalo (z.p); return { g: z.g, sz: z.sz, id: ZNev (z), nev: z.nev, a: m[0], b: m[1], z: z.z, p: z.p, zona: true }; });
  ph.forEach (function (t, i) {
    var r = [t.a, t.b].sort (function (x, y) { return x - y; }), hely = SzNev (t.sz) + ', ' + (t.id || (i + 1) + '. hely'), x = { hely: hely, szint: t.sz, elemek: [t.g], mert: F (r[0]) + ' × ' + F (r[1]) + ' m' };
    function P (kod, er, kell, jav) { T (kod, er, { hely: x.hely, szint: x.szint, elemek: x.elemek, mert: x.mert, kell: kell, javaslat: jav }); }
    if (r[0] > 4.5) { P ('F05', 'tisztazando', 'egy hely mérete', 'A tárgy több helyet is jelölhet; helyenként nézd meg.'); return; }
    if (TvNev.akadaly.test (t.nev) || TvNev.akadaly.test (t.id)) { if (r[0] < 3.595 || r[1] < 5.395) P ('F06', 'hiba', '3,60 × 5,40 m', 'Nagyobbítsd meg az akadálymentes helyet.'); }
    else if (r[0] < 1.795 || r[1] < 4.095) P ('F05', 'hiba', 'legalább 1,80 × 4,80 m', 'Nagyobbítsd meg a helyet.');
    else if (r[1] < 4.795) { kis.push (t); if (r[0] < 2.195) P ('F07', 'hiba', 'kisméretű hely 2,20 × 4,10 m', 'Szélesítsd ' + F ((2.2 - r[0]) * 100, 0) + ' cm-rel.'); }
    else if (r[0] < 2.495 || r[1] < 4.995) P ('F05', 'tisztazando', 'mértékadó jármű 1,80 × 4,80 m, a teljes hely a 2. melléklet ábrája szerint', 'Szokásosan 2,50 × 5,00 m; vesd össze az ábrával.');
    if (t.p && t.p.length > 2) {
      var ak = geo.oszlopok.concat (geo.falak.filter (function (f) { return !f.iv; })).filter (function (o) { return o.p && o.p.length > 2 && o.z0 < t.z + 1.8 && o.z1 > t.z + 0.3; }), be = [], kozel = [];
      ak.forEach (function (o) { var mt = Metszet (t.p, o.p); if (mt.length > 2 && SokTer (mt) > 0.01) be.push ([o, Befoglalo (mt)[0]]); });
      if (be.length) { var leg = be.sort (function (p, q) { return q[1] - p[1]; })[0]; T ('F19', 'hiba', { hely: hely, szint: t.sz, elemek: [t.g].concat (be.map (function (b) { return b[0].g; })), mert: (geo.oszlopok.indexOf (leg[0]) >= 0 ? 'pillér' : 'fal') + ' nyúlik be ' + F (leg[1] * 100, 0) + ' cm-re', kell: 'szabad hely', javaslat: 'Told arrébb a helyet vagy a pillért ' + F (leg[1] * 100, 0) + ' cm-rel.' }); }
    }
  });
  if (ph.length) {
    if (kis.length > 0.2 * ph.length + 1e-9) T ('F07', 'hiba', { hely: 'összes parkolóhely', szint: kis[0].sz, elemek: kis.map (function (t) { return t.g; }), mert: kis.length + ' / ' + ph.length + ' kisméretű', kell: 'legfeljebb 20%, azaz ' + Math.floor (ph.length * 0.2), javaslat: 'Legalább ' + (kis.length - Math.floor (ph.length * 0.2)) + ' helyet hosszabbíts 4,80 m-re.' });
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
  return ki.filter (function (t) { return t.szabaly; });
}

// Az eredmény a felülbírálással. Kézi döntés addig él, amíg a mért érték nem változik.
function TvEredmeny () {
  if (!geo) return [];
  return Memo ('tveredmeny', function () {
    var l = (tvNyers = tvNyers || TvFuttat ()).map (function (t) { return Object.assign ({}, t); }), fb = doc.tervell || {}, van = {};
    l.forEach (function (t) { van[t.kod] = 1; });
    TERVELL.forEach (function (s) { if (s.mod === 'Emberi' && !van[s.kod] && (s.rang < 3 || tvAll.spec)) l.push ({ kod: s.kod, szabaly: s, eredmeny: 'tisztazando', kerdes: true, elemek: [], kulcs: s.kod + '||' }); });
    l.forEach (function (t) { var f = fb[t.kulcs]; if (f && t.eredmeny !== 'jo') { if ((f.mert || '') === (t.mert || '')) { t.eredeti = t.eredmeny; t.eredmeny = f.e; t.indok = f.i; t.kezi = true; } else t.lejart = f.i; } });
    return l;
  });
}
function TvJson () {
  var l = TvEredmeny (), kod = tervlogTerv.kod || '';
  return { projekt_kod: kod, ideje: tvAll.ideje, lista_verzio: TERVELL_VERZIO, osszes: l.length,
    talalatok: l.filter (function (t) { return !t.kerdes || t.kezi; }).map (function (t) { return { kod: t.kod, eredmeny: t.eredmeny, elem: t.elemek[0] || null, elemek: t.elemek, hely: t.hely || null, mert: t.mert || null, kell: t.kell || t.szabaly.elo, ref: t.szabaly.jog + ' ' + t.szabaly.ref, javaslat: t.javaslat || null, elteres: !!t.elteres, kezi: t.kezi ? t.indok : null }; }) };
}
function Szunet () { return new Promise (function (ok) { setTimeout (ok, 15); }); }
var TV_LISTAK = [['zonak', 'zónák'], ['falak', 'falak'], ['oszlopok', 'oszlopok'], ['fodemek', 'födémek'], ['tetok', 'tetők'], ['hejak', 'héjak'], ['lepcsok', 'lépcsők'], ['korlatok', 'korlátok'], ['ajtok', 'ajtók'], ['ablakok', 'ablakok'], ['tetoablakok', 'tetőablakok'], ['targyak', 'tárgyak'], ['terep', 'terep'], ['fuggofalak', 'függönyfalak']];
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
  var h = '<div class="tvsor"><span class="pont ' + pont + '"></span><div class="b"><div><b>' + Esc (t.kerdes ? s.elo : t.hely || s.elo) + '</b>' + (t.elteres ? ' <span class="valassz">eltérés, a szabály szövege még nincs egyeztetve</span>' : '') + '</div>';
  if (t.mert) h += '<div>' + (t.kell ? 'Most: ' : '') + Esc (t.mert) + (t.kell ? '. Kell: ' + Esc (t.kell) + '.' : '') + '</div>';
  if (t.javaslat && t.eredmeny !== 'jo') h += '<div class="tvjav">' + Esc (t.javaslat) + '</div>';
  if (t.kezi) h += '<div class="halv">Kézi döntés: ' + Esc (t.indok) + ' <button class="link" data-m="tvvissza" data-k="' + Esc (t.kulcs) + '">visszavonás</button></div>';
  if (t.lejart) h += '<div class="halv">Korábbi döntésed („' + Esc (t.lejart) + '”) lejárt, mert a mért érték változott.</div>';
  if (tvAll.felul === t.kulcs) h += '<div class="gsor"><input type="text" id="tvIndok" placeholder="Indoklás" aria-label="Indoklás" style="flex:1"><button class="fo" data-m="tvdont" data-k="' + Esc (t.kulcs) + '" data-e="jo">Rendben</button><button data-m="tvdont" data-k="' + Esc (t.kulcs) + '" data-e="nem_erinti">Nem érinti</button><button data-m="tvmegse">Mégse</button></div>';
  h += '</div><div class="tvgomb">' + (t.elemek.length ? '<button data-m="tvmutat" data-k="' + Esc (t.kulcs) + '">Mutasd</button>' : t.ugr ? '<button data-m="lap" data-l="' + t.ugr + '">Megnyitás</button>' : '') + (t.eredmeny !== 'jo' && t.eredmeny !== 'nem_erinti' && tvAll.felul !== t.kulcs ? '<button data-m="tvfelul" data-k="' + Esc (t.kulcs) + '">Döntés…</button>' : '') + '</div></div>';
  return h;
}
function TvCsoport (l, elo) {
  var o = {}, sorr = [];
  l.forEach (function (t) { if (!o[t.kod]) { o[t.kod] = []; sorr.push (t.kod); } o[t.kod].push (t); });
  sorr.sort (function (a, b) { var x = o[a][0], y = o[b][0]; return x.szabaly.rang - y.szabaly.rang || (o[b].some (function (t) { return t.elteres; }) - o[a].some (function (t) { return t.elteres; })) || (a < b ? -1 : 1); });
  return sorr.map (function (k) {
    var r = o[k], s = r[0].szabaly, kulcs = elo + k, mind = tvAll.nyit[kulcs] || r.length <= 6;
    return '<section class="tvkod"><h3>' + Esc (s.mit) + ' <span class="halv">' + Esc (k + ' · ' + s.jog + ' ' + s.ref) + '</span>' + (r.length > 1 ? ' <span class="halv">' + r.length + ' db</span>' : '') + '</h3>' + (mind ? r : r.slice (0, 5)).map (TvSor).join ('') + (mind ? '' : '<button class="link" data-m="tvnyit" data-k="' + kulcs + '">még ' + (r.length - 5) + ' megmutatása</button>') + '</section>';
  }).join ('');
}
function TvSzerk () { return '<div class="tvlap">' + TvTartalom () + '</div>'; }
function TvTartalom () {
  var h = '<div class="lapfej"><h1>Tervek a modellből</h1><div class="jog">A modellből számol, a modellt nem módosítja. Segédlet, a tervező felelősségét nem váltja ki.</div></div>' + (tvAll.uzenet ? '<div class="uzi figy">' + Esc (tvAll.uzenet) + '</div>' : '');
  if (tvAll.fut || !geo) return h + (tvAll.fut ? '<p>A modell olvasása: <span id="tvHalad">' + Esc (tvAll.halad) + '</span></p><p class="halv">Közben dolgozhatsz az Archicadben.</p><div class="gsor"><button data-m="tvall">Leállítás</button></div>' : '<div class="gsor"><button data-m="tvujra">Újrafuttatás</button></div>');
  var l = TvEredmeny (), N = function (e, k) { return l.filter (function (t) { return t.eredmeny === e && !!t.kerdes === !!k; }); }, hiba = N ('hiba'), tiszt = N ('tisztazando'), jo = N ('jo').concat (N ('jo', true)), nem = N ('nem_erinti').concat (N ('nem_erinti', true)), ker = N ('tisztazando', true);
  var ful = [['nyitott', 'Hiba és tisztázandó', hiba.length + tiszt.length], ['kerdes', 'Kérdés a tervezőnek', ker.length], ['jo', 'Rendben', jo.length], ['nem', 'Nem érinti', nem.length]];
  h += '<div class="gsor"><button data-m="tvujra">Újrafuttatás</button><button data-m="tvment">Eredmény mentése (JSON)…</button><span class="halv">' + new Date (tvAll.ideje).toLocaleTimeString ('hu-HU', { hour: '2-digit', minute: '2-digit' }) + '-kor futott</span></div><div class="gsor">' + ful.map (function (f) { return '<button data-m="tvszur" data-k="' + f[0] + '"' + (tvAll.szur === f[0] ? ' class="fo"' : '') + '>' + f[1] + ' (' + f[2] + ')</button>'; }).join ('') + '</div>';
  if (tvAll.szur === 'nyitott') h += (hiba.length ? '<h2>Hiba</h2>' + TvCsoport (hiba, 'h') : '<div class="uzi">Nem talált egyértelmű hibát.</div>') + (tiszt.length ? '<h2>Tisztázandó</h2>' + TvCsoport (tiszt, 't') : '');
  else if (tvAll.szur === 'kerdes') h += '<p class="halv">Ezeket a modellből nem lehet eldönteni. A „Döntés…” gombbal, indoklással lezárhatod.</p><label><input type="checkbox" data-m="tvspec"' + (tvAll.spec ? ' checked' : '') + '> A ritka, különleges tételek is</label>' + TvCsoport (ker, 'k');
  else h += TvCsoport (tvAll.szur === 'jo' ? jo : nem, 'x');
  if (tvAll.szur === 'nyitott') {
    var van = {}; l.forEach (function (t) { van[t.kod] = 1; }); var meg = TERVELL.filter (function (s) { return !van[s.kod] && s.mod !== 'Emberi' && s.rang < 3; }), tg = geo.targyak, D2 = function (re) { return tg.filter (function (t) { return re.test (t.nev); }).length; };
    h += '<h2>Mire figyelj</h2><div class="halv">Felismert tárgyak név alapján: ' + (D2 (TvNev.parkolo) || geo.zonak.filter (ParkGeo).length) + ' parkolóhely, ' + D2 (TvNev.tuzelo) + ' tüzelőberendezés, ' + (D2 (TvNev.kemeny) + geo.oszlopok.filter (function (o) { return TvNev.kemeny.test (o.id); }).length) + ' kémény, ' + geo.korlatok.length + ' korlát, ' + geo.lepcsok.length + ' lépcső.' + (geo.terep.length ? '' : ' Nincs terep a modellben, a mélységet ±0,00-tól mérem.') + ' Csak a látható fóliák elemeit nézi.</div>' +
      '<details><summary>' + meg.length + ' tételt a program még nem vizsgál</summary><div class="halv">' + meg.map (function (s) { return Esc (s.kod + ' ' + s.mit); }).join (', ') + '</div></details>';
  }
  return h;
}
function TvDont (kulcs, e, indok) { tvTart = true; doc.tervell = doc.tervell || {}; if (e) { var t = TvEredmeny ().filter (function (x) { return x.kulcs === kulcs; })[0]; doc.tervell[kulcs] = { e: e, i: indok, mert: (t && t.mert) || '' }; } else delete doc.tervell[kulcs]; tvAll.felul = ''; Valtozas (true); tvTart = false; }
