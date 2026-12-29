// PHN Műleírás – szabályok: mit lehet a modellből és az adatlapból automatikusan eldönteni.
// Források: TÉKA = 280/2024. (IX. 30.), 281/2024., 282/2024. (IX. 30.), 245/2006. (XII. 5.) Korm. rendelet, OTSZ = 54/2014. (XII. 5.) BM rendelet.
// Minden automatikus döntés { v: érték vagy null, miert: indoklás }; a felhasználó felülírhatja.
'use strict';

// --- Gyorsítótár: minden újrarajzolás elején ürül -------------------------------------
var memo = {};
function Memo (k, fn) { if (!(k in memo)) memo[k] = fn (); return memo[k]; }
function MemoTorol () { memo = {}; }
function D (v, miert) { return { v: v, miert: miert || '' }; }

// --- Rendeltetések ----------------------------------------------------------------------
// ert: egységár-kategória, koz: közhasználatú, munka: munkahely, egyseg: önálló rendeltetési egység
var REND = {
  lakas:      { nev: 'lakás', ert: 'lako', egyseg: 1 },
  udulo:      { nev: 'üdülőegység', ert: 'lako', egyseg: 1 },
  uzlet:      { nev: 'üzlet, szolgáltatás', ert: 'ker', egyseg: 1, koz: 1, munka: 1 },
  elelmiszer: { nev: 'élelmiszer, napi cikk üzlet', ert: 'ker', egyseg: 1, koz: 1, munka: 1 },
  vendeglato: { nev: 'vendéglátás', ert: 'ker', egyseg: 1, koz: 1, munka: 1 },
  szallas:    { nev: 'szállás', ert: 'ker', egyseg: 1, koz: 1, munka: 1 },
  kollegium:  { nev: 'kollégium, idősek otthona', ert: 'lako', egyseg: 1, koz: 1, munka: 1 },
  iroda:      { nev: 'iroda', ert: 'ker', egyseg: 1, munka: 1 },
  igazgatas:  { nev: 'igazgatás', ert: 'lako', egyseg: 1, koz: 1, munka: 1 },
  egeszseg:   { nev: 'járóbeteg-ellátás', ert: 'lako', egyseg: 1, koz: 1, munka: 1 },
  korhaz:     { nev: 'fekvőbeteg-ellátás', ert: 'lako', egyseg: 1, koz: 1, munka: 1 },
  oktatas:    { nev: 'bölcsőde, óvoda, iskola', ert: 'lako', egyseg: 1, koz: 1, munka: 1 },
  felsookt:   { nev: 'felsőoktatás, kutatás', ert: 'lako', egyseg: 1, koz: 1, munka: 1 },
  kultura:    { nev: 'kulturális, hitéleti', ert: 'lako', egyseg: 1, koz: 1, munka: 1 },
  szorak:     { nev: 'szórakoztatás', ert: 'ker', egyseg: 1, koz: 1, munka: 1 },
  sport:      { nev: 'sport, strand', ert: 'ker', egyseg: 1, koz: 1, munka: 1 },
  ipar:       { nev: 'ipar, üzem', ert: 'ipar', egyseg: 1, munka: 1 },
  raktar:     { nev: 'raktár, logisztika', ert: 'rakt', egyseg: 1, munka: 1 },
  garazs:     { nev: 'garázs, parkoló', ert: '' },
  kozos:      { nev: 'közös, kiszolgáló terület', ert: '' }
};

// A fő rendeltetés a Projektinfó szövegeiből
function FoRend () {
  return Memo ('fo', function () {
    function Szoveg (t) {
      var l = [['lakas', /lakó|lakás|társasház|családi ház|ikerház|sorház/], ['udulo', /üdülő|nyaraló/], ['kollegium', /kollégium|munkásszálló|idősek|idősotthon/], ['korhaz', /kórház|fekvőbeteg/], ['egeszseg', /egészség|rendelő|orvosi/], ['felsookt', /egyetem|főiskola|kutató/], ['oktatas', /óvoda|bölcsőde|iskola|oktat/], ['szallas', /szállás|szálloda|hotel|panzió|vendégház/], ['vendeglato', /étterem|vendéglát|kávézó/], ['elelmiszer', /élelmiszer|abc/], ['raktar', /raktár|logisztik/], ['ipar', /ipar|üzem|gyár|műhely|csarnok/], ['uzlet', /üzlet|keresk|szolgáltat|bolt/], ['igazgatas', /igazgat|hivatal|polgármester/], ['iroda', /iroda/], ['sport', /sport|strand|uszoda|edző/], ['kultura', /kultur|művelőd|templom|múzeum|könyvtár|közösségi ház/], ['szorak', /szórakoz|mozi/]];
      for (var i = 0; i < l.length; i++) if (l[i][1].test (t)) return l[i][0];
      return '';
    }
    return Szoveg (A ('rendeltetes').toLowerCase ()) || Szoveg ((A ('jellemzo') + ' ' + A ('tevekenyseg') + ' ' + A ('targy')).toLowerCase ());
  });
}

// Helyiségnevek
var HN = {
  furdo: /fürdő|zuhany|mosdó|wc|w\.c|illemhely|toalett|vizesblokk/, konyha: /konyha|főző/, garazs: /garázs|gépkocsi|parkoló|beálló|autótár/,
  kiszolg: /közleked|lépcső|folyosó|előtér|előszoba|szélfogó|gépész|kazán|elektromos|villany|szerver|szeméttár|hulladék|kuka|takarít|tároló|kamra|gardrób|raktár|mosókonyha|háztartás|öltöző|teakonyha|felvonó|lift|akna|terasz|erkély|loggia|udvar|átrium/
};
function LakoSzoba (n) { return /szoba|háló|nappali|lakótér|dolgozó/.test (n) && !/fürdő|előszoba|gardrób|zuhany|mosó/.test (n); }
function Huzamos (n) { return !HN.furdo.test (n) && !HN.garazs.test (n) && !HN.kiszolg.test (n); }
// A helyiségnév kisbetűvel, a szokásos rövidítések feloldva („KÖZL.”, „TÁR.”, „HÁZT. H.”, „KONYHA-ÉTK.”)
var ROVID = [[/(^|[\s\-\/+])közl?ek?\.?(?=$|[\s\-\/+.])|(^|[\s\-\/+])közl\.?(?=$|[\s\-\/+.])/g, '$1$2közlekedő'], [/(^|[\s\-\/+])tár\.(?=$|[\s\-\/+])/g, '$1tároló'], [/(^|[\s\-\/+])házt\.?(\s*h(ely)?\.?)?(?=$|[\s\-\/+])/g, '$1háztartási helyiség'], [/(^|[\s\-\/+])étk\.*(?=$|[\s\-\/+])/g, '$1étkező'], [/(^|[\s\-\/+])ko\.?(?=[\s\-\/+])/g, '$1konyha'], [/(^|[\s\-\/+])gard\.?(?=$|[\s\-\/+])/g, '$1gardrób'], [/(^|[\s\-\/+])gép\.?(\s*h\.?)?(?=$|[\s\-\/+])/g, '$1gépészet'], [/(^|[\s\-\/+])l(épcső)?h\.?(?=$|[\s\-\/+])/g, '$1lépcsőház'], [/(^|[\s\-\/+])elő?t\.(?=$|[\s\-\/+])/g, '$1előtér'], [/(^|[\s\-\/+])öl?t\.(?=$|[\s\-\/+])/g, '$1öltöző'], [/(^|[\s\-\/+])fürd\.?(?=$|[\s\-\/+])/g, '$1fürdő'], [/(^|[\s\-\/+])napp\.?(?=$|[\s\-\/+])/g, '$1nappali']];
var knTar = {};
function Kn (z) { var n = String (z.nev || ''); if (!(n in knTar)) knTar[n] = ROVID.reduce (function (s, x) { return s.replace (x[0], x[1]); }, n.toLowerCase ()).trim (); return knTar[n]; }

// Egy zónacsoport rendeltetése: [típus, honnan]
function RendFelismer (id, l) {
  var i, t, fo = FoRend (), nev = l.map (Kn), van = function (re) { return nev.some (function (n) { return re.test (n); }); }, mind = function (re) { return nev.length && nev.every (function (n) { return re.test (n); }); };
  // 1. a helyiség „Rendeltetés” tulajdonsága
  var tul = { 'Lakó': 'lakas', 'Iroda': 'iroda', 'Gyártás': 'ipar', 'Kutatás': 'felsookt', 'Oktatás': 'oktatas', 'Kultúra': 'kultura', 'Értékesítés': 'uzlet', 'Raktározás': fo === 'lakas' ? 'kozos' : 'raktar', 'Kommunikáció': 'kozos', 'Berendezések': 'kozos', 'Elérhetőség': 'kozos' };
  for (i = 0; i < l.length; i++) { t = tul[String (l[i].rend || '').split (/[;,]/)[0].trim ()]; if (t) return [t, 'Rendeltetés tulajdonság']; }
  // 2. azonosító
  var az = String (id).toLowerCase (), m = az.match (/^([a-záéíóöőúüű]+)?[^a-záéíóöőúüű\d]*(\d.*)?$/), b = m ? m[1] || '' : '', szam = m && m[2];
  if (szam || !b) {
    var jel = { l: 'lakas', lak: 'lakas', 'lakás': 'lakas', 'ü': 'uzlet', 'üz': 'uzlet', 'üzl': 'uzlet', 'üzlet': 'uzlet', i: 'iroda', ir: 'iroda', iroda: 'iroda', g: 'garazs', gar: 'garazs', 'garázs': 'garazs', p: 'garazs', t: 'kozos', 'tár': 'kozos', 'tároló': 'kozos', k: 'kozos', 'köz': 'kozos', 'közös': 'kozos' }[b];
    if (jel) return [jel, 'azonosító'];
  }
  if (/lakás/.test (az)) return ['lakas', 'azonosító'];
  if (/üzlet/.test (az)) return ['uzlet', 'azonosító'];
  if (/iroda/.test (az)) return ['iroda', 'azonosító'];
  // 3. helyiségnevek
  if (mind (HN.garazs)) return ['garazs', 'helyiségnév'];
  if (van (HN.konyha) && nev.some (LakoSzoba)) return [fo === 'udulo' ? 'udulo' : 'lakas', 'helyiségnév'];
  if (van (/étterem|vendégtér|kávézó|fogyasztó/)) return ['vendeglato', 'helyiségnév'];
  if (van (/élelmiszer/)) return ['elelmiszer', 'helyiségnév'];
  if (van (/üzlettér|eladótér|eladótér|árusító|bolt|üzlet/)) return ['uzlet', 'helyiségnév'];
  if (van (/tanterem|csoportszoba|foglalkoztató/)) return ['oktatas', 'helyiségnév'];
  if (van (/orvosi|rendelő|vizsgáló/)) return ['egeszseg', 'helyiségnév'];
  if (van (/gyártó|műhely|üzemi/)) return ['ipar', 'helyiségnév'];
  if (van (/iroda|tárgyaló/)) return ['iroda', 'helyiségnév'];
  if (van (/raktár/) && fo && fo !== 'lakas' && fo !== 'udulo') return ['raktar', 'helyiségnév'];
  // 4. zónakategória
  var kat = l.map (function (z) { return z.kat; });
  if (kat.indexOf ('Kereskedelmi egység') >= 0) return ['uzlet', 'zónakategória'];
  if (kat.indexOf ('Iroda') >= 0) return ['iroda', 'zónakategória'];
  if (mind (HN.kiszolg) || mind (HN.furdo)) return ['kozos', 'helyiségnév'];
  return fo && fo !== 'lakas' && fo !== 'udulo' ? [fo, 'fő rendeltetés'] : ['kozos', 'nem ismertem fel'];
}

// --- Zónák, egységek ----------------------------------------------------------------------
function BruttoE (z) { return /bruttó/i.test (z.kat || '') || /^bruttó/i.test (z.nev || ''); }
function OsszesZona () { return modell.zonak.filter (function (z) { return z.lathato || St ('helyisegek').rejtett; }); }
function Zonak () { return Memo ('zonak', function () { return OsszesZona ().filter (function (z) { return !BruttoE (z); }); }); }
function BruttoZonak () { return OsszesZona ().filter (BruttoE); }

// Mi fogja össze a helyiségeket: az elemazonosító, a zónaszám eleje vagy az egész épület egy egység
function SzamEleje (z) { var m = String (z.szam || '').match (/^(.*?)[.\-\/_ ][^.\-\/_ ]+$/); return m && m[1] ? m[1] : ''; }
function CsoportMod () {
  return Memo ('csmod', function () {
    var kezi = St ('helyisegek').csoport; if (kezi) return D (kezi, 'kézi');
    var z = Zonak (), n = function (fn) { var o = {}; z.forEach (function (x) { var k = fn (x) || '–'; o[k] = (o[k] || 0) + 1; }); var k = Object.keys (o); return { db: k.length, tobb: k.filter (function (y) { return o[y] > 1; }).length }; };
    if (z.length < 2) return D ('id', '');
    var i = n (function (x) { return x.id; }), konyha = z.filter (function (x) { return HN.konyha.test (Kn (x)) && !/teakonyha/.test (Kn (x)); }).length;
    if (i.tobb * 2 >= i.db) return D ('id', 'a zónák azonosítója több helyiségnél közös');
    var sz = z.filter (SzamEleje).length, s = n (SzamEleje);
    if (sz === z.length && s.tobb * 2 >= s.db && s.db < z.length) return D ('szam', 'a zónaszámok eleje közös');
    if (konyha === 1 && FoRend () === 'lakas') return D ('egy', 'egyetlen konyha van a modellben');
    return D ('id', 'nem egyértelmű');
  });
}
function ZonaCsoportok () {
  return Memo ('csoportok', function () {
    var cs = {}, mod = CsoportMod ().v, kezi = St ('helyisegek').tipus || {};
    Zonak ().forEach (function (z) { var k = mod === 'egy' ? 'Épület' : mod === 'szam' ? SzamEleje (z) || '–' : z.id || '–'; (cs[k] = cs[k] || []).push (z); });
    return Object.keys (cs).sort (Rendez).map (function (k) {
      var l = cs[k].sort (function (a, b) { return a.szint - b.szint || Rendez (a.szam, b.szam); }), f = mod === 'egy' ? ['lakas', 'egyetlen lakás'] : RendFelismer (k, l), t = REND[kezi[k]] ? kezi[k] : f[0];
      return { id: k, zonak: l, tipus: t, auto: f[0], honnan: REND[kezi[k]] ? 'kézi' : f[1], egyseg: !!REND[t].egyseg, netto: Osszeg (l, false), hasznos: Osszeg (l, true) };
    });
  });
}
// Önálló egységek típusonként; a csak kategóriából, fő rendeltetésből felismert részek egy egységnek számítanak
function EgysegDb () {
  return Memo ('egysegdb', function () {
    var db = {}, gyenge = {}, egysz = 0, lak = 0;
    ZonaCsoportok ().forEach (function (c) {
      if (!c.egyseg) return;
      if (c.tipus === 'lakas') { lak++; if (c.zonak.length === 1) egysz++; }
      if (c.tipus !== 'lakas' && c.tipus !== 'udulo' && /helyiségnév|zónakategória|fő rend/.test (c.honnan)) gyenge[c.tipus] = 1; else db[c.tipus] = (db[c.tipus] || 0) + 1;
    });
    Object.keys (gyenge).forEach (function (t) { db[t] = (db[t] || 0) + 1; });
    var n = Object.keys (db).reduce (function (s, k) { return s + db[k]; }, 0);
    // ha szinte minden „lakás” egyetlen helyiség, az azonosító helyiségenként fut: abból nem számolunk
    return { db: db, n: n, biztos: n > 0 && !(lak >= 3 && egysz * 2 > lak), konyha: Zonak ().filter (function (z) { return HN.konyha.test (Kn (z)) && !/teakonyha/.test (Kn (z)); }).length };
  });
}
// { n, lakas, miert } – kézi > modell > Projektinfó > konyhák száma
function EgysegSzam () {
  return Memo ('egysegszam', function () {
    var e = EgysegDb (), kezi = Szam (doc.adat.egysegek), info = Szam (AutoAdat ('egysegek')), lakoE = /lakas|udulo/.test (FoRend ()), nev = FoRend ();
    function K (n, miert) { var db = {}; if (e.biztos && e.n === n) db = e.db; else if (n) db[nev && REND[nev].egyseg ? nev : 'lakas'] = n; return { n: n, db: db, lakas: db.lakas || 0, udulo: db.udulo || 0, miert: miert }; }
    if (isFinite (kezi)) return K (kezi, 'kézi érték');
    if (e.biztos) return K (e.n, 'a modell zónáiból');
    if (isFinite (info) && info > 0) return K (info, 'a Projektinfóból');
    if (lakoE && e.konyha) return K (e.konyha, 'a konyhák számából becsülve');
    return { n: 0, db: {}, lakas: 0, udulo: 0, miert: 'nincs adat' };
  });
}
function EgysegSzoveg () { var d = EgysegSzam ().db; return Object.keys (d).map (function (k) { return d[k] + ' ' + REND[k].nev; }).join (', '); }
function VanRend (fn) { var d = EgysegSzam ().db; return Object.keys (d).filter (function (k) { return d[k] > 0 && fn (REND[k], k); }); }
function CsakLako () { var k = VanRend (function () { return true; }); return k.length > 0 && k.every (function (x) { return x === 'lakas' || x === 'udulo'; }); }
function RendTer (t, hasznos, szur) { return ZonaCsoportok ().filter (function (c) { return c.tipus === t; }).reduce (function (s, c) { return s + Osszeg (szur ? c.zonak.filter (function (z) { return szur (Kn (z)); }) : c.zonak, hasznos); }, 0); }
function TargyDb (re) { return (modell.targyak || []).reduce (function (s, t) { return s + (re.test (t.nev.toLowerCase ()) ? t.db : 0); }, 0); }

// --- Szintek -------------------------------------------------------------------------------
function SzintAdat () {
  return Memo ('szintadat', function () {
    var van = {}; Zonak ().forEach (function (z) { van[z.szint] = 1; });
    var l = modell.szintek.filter (function (s) { return van[s.i]; }), m = l.map (function (s) { return s.m; });
    return { db: l.length, felso: m.length ? Math.max.apply (null, m) : NaN, also: m.length ? Math.min.apply (null, m) : NaN, kul: m.length ? Math.max.apply (null, m) - Math.min.apply (null, m) : NaN };
  });
}

// --- Alapkérdések (Adatlap): kulcs, automatikus válasz ----------------------------------------
var AUTO = {
  kozhasznalatu: function () {
    var k = VanRend (function (r) { return r.koz; }); if (k.length) return D (true, 'van benne: ' + k.map (function (x) { return REND[x].nev; }).join (', '));
    if (Zonak ().some (function (z) { return z.tulajdon === 'Közhasználatú'; })) return D (true, 'van közhasználatúnak jelölt helyiség');
    return VanRend (function () { return true; }).length ? D (false, 'nincs közhasználatú rendeltetés') : D (null);
  },
  bovites: function () { var t = (A ('tevekenyseg') + ' ' + A ('targy')).toLowerCase (); return /bővít|átalakít|felújít|ráépít|beépítése|emeletrá|korszerű/.test (t) ? D (true, 'a tevékenység megnevezése alapján') : /épít|létesít/.test (t) ? D (false, 'a tevékenység új építés') : D (null); },
  bontas: function () { return /bont/.test ((A ('tevekenyseg') + ' ' + A ('targy')).toLowerCase ()) ? D (true, 'a tevékenység megnevezése alapján') : D (null); },
  zartsoru: function () { var b = (St ('beepites').bmod || A ('bmod')).trim ().toUpperCase (); return !b ? D (null) : /^(Z|I|HZ|IK)|ZÁRT|IKRES/.test (b) ? D (true, 'beépítési mód: ' + b) : D (false, 'beépítési mód: ' + b); },
  egesztermek: function () { return TargyDb (/kémény|schiedel|kandalló/) ? D (true, 'kémény vagy kandalló van a modellben') : D (null); },
  terep: function () { var e = (doc.tereprend || {}).er; return !e ? D (null) : e.ter05 > 1 ? D (true, F (e.ter05, 0) + ' m² területen 0,5 m-nél nagyobb a szintváltozás') : D (false, 'a számított legnagyobb szintváltozás 0,5 m alatt van'); },
  kulterulet: function () { var h = A ('hrsz'); return /^\s*0\d/.test (h) ? D (true, 'a helyrajzi szám 0-val kezdődik') : /^\s*[1-9]/.test (h) ? D (false, 'belterületi helyrajzi szám') : D (null); },
  felvono: function () {
    var s = SzintAdat ();
    if (TargyDb (/felvonó|lift|elevator/) || Zonak ().some (function (z) { return /felvonó|(^|\s)lift/.test (Kn (z)); })) return D (true, 'van felvonó a modellben');
    if (s.kul > 10) return D (true, 'a szintkülönbség ' + F (s.kul) + ' m, 10 m felett kötelező (TÉKA 110. §)');
    return isFinite (s.kul) ? D (false, 'nincs a modellben, a szintkülönbség ' + F (s.kul) + ' m') : D (null);
  },
  zoldtan: function () { var h = HasznosTeljes (); if (!h) return D (null); return h > 5000 && !Kapcs ('bovites') ? D (true, F (h, 0) + ' m² hasznos alapterület, 5000 m² felett (282/2024. 27. §)') : D (false, h > 5000 ? 'nem új épület' : F (h, 0) + ' m² hasznos alapterület, 5000 m² alatt'); }
};
function KapcsAuto (k) { return Memo ('ka' + k, function () { return AUTO[k] ? AUTO[k] () : D (null); }); }
function Kapcs (k) { var f = doc.kapcs[k]; return f === true || f === false ? f : KapcsAuto (k).v; }
function HasznosTeljes () { var k = Szam (St ('rendeltetes').hasznos); return isFinite (k) ? k : HasznosOssz (); }

// --- Eljárás: 281/2024. 16–17. § -------------------------------------------------------------
function EljarasAuto () {
  var h = HasznosTeljes (), lako = VanRend (function (r, k) { return k !== 'lakas'; }).length === 0 && EgysegSzam ().lakas > 0;
  if (!h) { var fz = A ('fazis'); return /egyszerű/i.test (fz) ? D ('Egyszerű bejelentés', 'a tervfázis alapján: ' + fz) : /engedély|^ET\b/i.test (fz) ? D ('Építési engedélyezési eljárás', 'a tervfázis alapján: ' + fz) : D ('', ''); }
  if (lako && h <= 300 && !Kapcs ('zartsoru')) return D ('Egyszerű bejelentés', 'csak lakás, ' + F (h, 0) + ' m² hasznos alapterület (16. §)');
  if (lako && h <= 300) return D ('Építési engedélyezési eljárás', 'zártsorú vagy ikres; ha a szomszéd alapozását nem kell megerősíteni, egyszerű bejelentés is lehet (16–17. §)');
  return h > 35 ? D ('Építési engedélyezési eljárás', (lako ? F (h, 0) + ' m² hasznos alapterület, 300 m² felett' : 'nem csak lakóépület, 35 m² felett') + ' (17. §)') : D ('', '');
}

// --- Tűzvédelmi kockázati osztály, becslés: OTSZ 10–12. §, 1. melléklet -------------------------
var OSZT = ['NAK', 'AK', 'KK', 'MK'];
function KockazatAuto () { // a teljes számítás a MuleirasTuz.js-ben: kockázati egységenként, a hatályos 1. melléklettel
  return Memo ('kockazat', function () { var e = TzEpulet (); return e.baj ? D ('', '') : D (e.o, e.m + (e.oF.length ? '; feltételezett adat: ' + e.oF.join (', ') : '')); });
}
function KockazatHiany () { var e = TzEpulet (); return e.hiany ? 'a becsléshez hiányzik: ' + e.hiany.map (function (x) { return x[1]; }).join (', ') + ' (Automatikus tervek, Tűzvédelem)' : ''; }
function Kockazat () { return A ('kockazat'); }

// Ami még a tervezőre vár: ugyanez a lista a Döntések lapon és az Ellenőrzésben
function DontNyitott () { return [['eljaras', 'Eljárás'], ['kockazat', 'Tűzvédelmi kockázati osztály']].filter (function (x) { return !A (x[0]); }).concat (KAPCSOLOK.filter (function (k) { return Kapcs (k[0]) == null; })); }
// Lakás- és egységszám a szövegekben: ha nem egyezik a számolt egységszámmal vagy egymással, az ellentmondás
function EgysegEllent () {
  var l = [], e = EgysegSzam (); [['targy', 'Terv megnevezése'], ['tevekenyseg', 'Építési tevékenység'], ['epulet', 'Épület neve'], ['jellemzo', 'Épület jellemzője'], ['rendeltetes', 'Rendeltetés']].forEach (function (m) { var t = String (A (m[0]) || ''), re = /(\d+)\s*(?:db\s+)?(?:új\s+|önálló\s+)?(lakásos|lakás(?![a-záéíóöőúüű])|lakóegység|rendeltetési egység|apartman)/gi, x, sz = []; while (x = re.exec (t)) sz.push (+x[1]); if (sz.length) l.push ({ m: m[1], sz: sz, o: sz.reduce (function (a, b) { return a + b; }, 0) }); }); if (!l.length) return '';
  function Jo (q, n) { return q.o === n || q.sz.indexOf (n) >= 0; } var n = [e.n, e.lakas].filter (function (v) { return v > 0; }), ref = n.length ? n : [l[0].o], rossz = l.filter (function (q) { return !ref.some (function (v) { return Jo (q, v); }); }); if (!rossz.length) return '';
  return l.map (function (q) { return q.m + ': ' + q.sz.join (' + ') + ' lakás'; }).join ('; ') + (n.length ? '; egységszám ' + e.miert + ': ' + e.n : '') + '. Az Építési tevékenység szövege kerül a címlapra.';
}

// --- Szakkérdések: 281/2024. 3. melléklet ---------------------------------------------------------
function SzakAuto (k) { return Memo ('sz' + k, function () { return SzakSzamol (k); }); }
function SzakSzamol (k) {
  var e = EgysegSzam (), net = NettoOssz (), lako = CsakLako (), ku = Kapcs ('kulterulet'), kva = Szam (A ('kva')), ko = Kockazat (), rend = VanRend (function (r) { return r.munka; });
  var nemLako = function () { return lako ? D (false, 'csak lakó- vagy üdülőrendeltetés') : D (null); };
  switch (k) {
    case 'termofold': case 'erdo': return ku === false ? D (false, 'belterület') : D (null);
    case 'munka': return rend.length ? D (true, 'van benne: ' + rend.map (function (x) { return REND[x].nev; }).join (', ')) : nemLako ();
    case 'lakas25': return e.n ? D (e.lakas > 25, e.lakas + ' lakás') : D (null);
    case 'kva': return isFinite (kva) ? D (kva >= 50, F (kva, 0) + ' kVA') : D (null);
    case 'lift': var f = Kapcs ('felvono'); return f == null ? D (null) : D (f, f ? 'felvonó létesül' : 'nem létesül felvonó');
    case 'kozut': var q = KerdValasz ('kozlekedes', 'kozut'); return q ? D (q === 'igen', 'a Közlekedés fejezet válasza alapján') : D (null);
    case 'kozut50': return ku === false ? D (false, 'belterület') : D (null);
    case 'kozutipari': if (ku === true) return D (false, 'külterület'); var ip = VanRend (function (r, x) { return /uzlet|elelmiszer|vendeglato|ipar|raktar|szorak|szallas/.test (x); }); return ip.length && ku === false ? D (true, 'van benne: ' + ip.map (function (x) { return REND[x].nev; }).join (', ')) : nemLako ();
    case 'allat': case 'hulladek': case 'zaj': case 'levego': case 'khvr': case 'tuzallvany': return nemLako ();
    case 'tuzkk': return ko ? D (ko === 'KK' || ko === 'MK', 'kockázati osztály: ' + ko) : D (null);
    case 'tuzak':
      if (!ko) return D (null); if (ko !== 'AK') return D (false, 'kockázati osztály: ' + ko);
      if (e.lakas + e.udulo > 6) return D (true, 'AK, ' + (e.lakas + e.udulo) + ' lakó- vagy üdülőegység');
      if (VanRend (function (r, x) { return /oktatas|kollegium/.test (x); }).length) return D (true, 'AK, nevelési, oktatási vagy szociális rendeltetés');
      return net ? D (net > 1000, 'AK, nettó ' + F (net, 0) + ' m²') : D (null);
    case 'tuznak':
      if (!ko) return D (null); if (ko !== 'NAK') return D (false, 'kockázati osztály: ' + ko); if (lako) return D (false, 'lakóépület'); if (!net) return D (null);
      var nagy = ZonaCsoportok ().some (function (c) { return REND[c.tipus].koz && c.zonak.some (function (z) { return ZTer (z) > 100; }); });
      return D (net > 2000 || (net > 1000 && nagy), 'NAK, nettó ' + F (net, 0) + ' m²' + (nagy ? ', van 100 m²-nél nagyobb közösségi helyiség' : ''));
    case 'kulterulet': return ku === true ? D (true, 'külterület') : D (null);
  }
  return D (null);
}
// Ugyanaz a szerkesztőnek: a dokumentum 1/0 értéket tárol
function SzakSzamAuto (k) { var a = SzakAuto (k); return D (a.v == null ? null : a.v ? 1 : 0, a.miert); }
function SzakValasz (k) { var v = (St ('szakkerdes').valasz || {})[k]; return v === 1 || v === 0 ? v === 1 : SzakAuto (k).v; }

// --- Parkolás: TÉKA 4. és 5. melléklet ---------------------------------------------------------------
function Kezdett (n, x) { return Math.ceil (n / x - 1e-9); }
function Savos (n, h1, h2, a, b, c) { return Kezdett (Math.min (n, h1), a) + (n > h1 ? Kezdett (Math.min (n, h2) - h1, b) : 0) + (n > h2 ? Kezdett (n - h2, c) : 0); }
function KerSav (n) { return 2 * Kezdett (Math.min (n, 1000), 100) + (n > 1000 ? 2 * Kezdett (n - 1000, 500) : 0); }
function Nagyvarosi () { return /^\s*ln/i.test (A ('ovezet')); }
function KozosHelyiseg (n) { return Huzamos (n); }
// alap: mennyiség neve; me: mértékegység; auto: mennyiség a modellből; p: személygépkocsi; k: kerékpár, motorkerékpár; elo: előírás szövege
var PARK = {
  lakas: { alap: 'lakások száma', me: 'db', auto: function () { return EgysegSzam ().lakas; }, p: function (n) { return Nagyvarosi () ? Kezdett (n, 1.5) : n; }, k: function (n) { return n; }, elo: function () { return Nagyvarosi () ? '1 db / 1,5 lakás' : '1 db / lakás'; } },
  udulo: { alap: 'üdülőegységek száma', me: 'db', auto: function () { return EgysegSzam ().udulo; }, p: function (n) { return n; }, k: function (n) { return n; }, elo: '1 db / egység' },
  uzlet: { alap: 'nettó árusítótér', me: 'm²', auto: function () { return RendTer ('uzlet', false, function (n) { return /elad|árus|üzlettér|bolt/.test (n); }) || RendTer ('uzlet', false, Huzamos); }, p: function (n) { return Savos (n, 100, 5000, 15, 30, 45); }, k: KerSav, elo: '100 m²-ig 15, 5000 m²-ig 30, felette 45 m²-enként' },
  elelmiszer: { alap: 'nettó árusítótér', me: 'm²', auto: function () { return RendTer ('elelmiszer', false, function (n) { return /elad|árus|üzlettér|bolt/.test (n); }) || RendTer ('elelmiszer', false, Huzamos); }, p: function (n) { return Savos (n, 400, 5000, 10, 20, 30); }, k: KerSav, elo: '400 m²-ig 10, 5000 m²-ig 20, felette 30 m²-enként' },
  vendeglato: { alap: 'fogyasztótér', me: 'm²', auto: function () { return RendTer ('vendeglato', false, function (n) { return /fogyaszt|étterem|vendégtér|kávéz|terasz|kert/.test (n); }) || RendTer ('vendeglato', false, Huzamos); }, p: function (n) { return Kezdett (n, 10); }, k: function (n) { return 2 * Kezdett (n, 75); }, elo: 'megkezdett 10 m²-enként' },
  szallas: { alap: 'vendégszobák száma', me: 'db', auto: function () { return ZonaCsoportok ().filter (function (c) { return c.tipus === 'szallas'; }).reduce (function (s, c) { return s + c.zonak.filter (function (z) { return LakoSzoba (Kn (z)) || /apartman/.test (Kn (z)); }).length; }, 0); }, p: function (n) { return Kezdett (n, 2); }, k: function (n) { return 2 * Kezdett (n, 10); }, elo: '1 db / 2 vendégszoba' },
  kollegium: { alap: 'férőhelyek száma', me: 'fő', p: function (n) { return Kezdett (n, 10); }, elo: '1 db / 10 férőhely' },
  iroda: { alap: 'huzamos tartózkodású helyiségek', me: 'm²', auto: function () { return RendTer ('iroda', false, Huzamos); }, p: function (n) { return Kezdett (n, 20); }, k: function (n) { return 2 * Kezdett (n, 100); }, elo: 'megkezdett 20 m²-enként' },
  igazgatas: { alap: 'huzamos tartózkodású helyiségek', me: 'm²', auto: function () { return RendTer ('igazgatas', false, Huzamos); }, p: function (n) { return Kezdett (n, 20); }, k: function (n) { return 2 * Kezdett (n, 100); }, elo: 'megkezdett 20 m²-enként' },
  egeszseg: { alap: 'huzamos tartózkodású helyiségek', me: 'm²', auto: function () { return RendTer ('egeszseg', false, Huzamos); }, p: function (n) { return Kezdett (n, 20); }, k: function (n) { return 2 * Kezdett (n, 100); }, elo: 'megkezdett 20 m²-enként' },
  korhaz: { alap: 'betegágyak száma', me: 'db', p: function (n) { return Kezdett (n, 4); }, k: function (n) { return 2 * Kezdett (n, 50); }, elo: 'megkezdett 4 ágyanként' },
  oktatas: { alap: 'foglalkoztató, tanterem, nevelői szoba', me: 'm²', auto: function () { return RendTer ('oktatas', false, function (n) { return Huzamos (n) && !/torna/.test (n); }); }, p: function (n) { return Kezdett (n, 30); }, k: function (n) { return Kezdett (n, 20); }, elo: 'megkezdett 30 m²-enként' },
  felsookt: { alap: 'oktatási és kutatóhelyiségek', me: 'm²', auto: function () { return RendTer ('felsookt', false, Huzamos); }, p: function (n) { return Kezdett (n, 20); }, k: function (n) { return Kezdett (n, 20); }, elo: 'megkezdett 20 m²-enként' },
  kultura: { alap: 'ülőhelyek száma', me: 'db', p: function (n) { return Kezdett (n, 5); }, k: function (n) { return 2 * Kezdett (n, 50); }, elo: 'megkezdett 5 ülőhelyenként' },
  szorak: { alap: 'ülőhelyek száma', me: 'db', p: function (n) { return Kezdett (n, 5); }, k: function (n) { return 2 * Kezdett (n, 50); }, elo: 'megkezdett 5 ülőhelyenként' },
  sport: { alap: 'egyidejű befogadóképesség', me: 'fő', p: function (n) { return Kezdett (n, 10); }, k: function (n) { return 2 * Kezdett (n, 10); }, elo: '1 db / 10 fő' },
  ipar: { alap: 'dolgozók a legnagyobb műszakban', me: 'fő', auto: function () { return Szam (A ('letszam')); }, p: function (n) { return Kezdett (n, 3); }, k: function (n) { return Kezdett (n, 10); }, elo: '1 db / 3 dolgozó' },
  raktar: { alap: 'tárolótér', me: 'm²', auto: function () { return RendTer ('raktar', false, function (n) { return /raktár|tárol|csarnok/.test (n); }); }, p: function (n) { return Kezdett (n, 1500); }, k: function () { var l = Szam (A ('letszam')); return isFinite (l) ? (EgysegSzam ().db.ipar ? 0 : Kezdett (l, 10)) : NaN; }, elo: 'megkezdett 1500 m²-enként' }
};
function ParkSorok () {
  var st = St ('kozlekedes'), db = EgysegSzam ().db, l = Object.keys (PARK).filter (function (k) { return db[k] || (st.plusz || []).indexOf (k) >= 0; });
  return l.map (function (k) {
    var d = PARK[k], f = (st.park || {})[k] || {}, a = d.auto ? d.auto () : NaN, n = Szam (f.m); if (!(a > 0)) a = NaN;
    var ered = isFinite (n) ? n : a, sz = isFinite (ered) ? d.p (ered) : NaN, kezi = Szam (f.db);
    return { k: k, nev: REND[k].nev, d: d, auto: a, n: ered, elo: typeof d.elo === 'function' ? d.elo () : d.elo, szamolt: sz, db: isFinite (kezi) ? kezi : sz, kezi: isFinite (kezi), ker: isFinite (ered) && d.k ? d.k (ered) : NaN, plusz: !db[k] };
  });
}
function ParkOssz () {
  return Memo ('park', function () {
    var st = St ('kozlekedes'), l = ParkSorok (), jo = l.length > 0 && l.every (function (s) { return isFinite (s.db); }), kj = l.length > 0 && l.every (function (s) { return isFinite (s.ker); });
    var o = l.reduce (function (s, x) { return s + (x.db || 0); }, 0), kz = l.filter (function (x) { return REND[x.k].koz; }).reduce (function (s, x) { return s + (x.db || 0); }, 0);
    if (st.kezi) { o = st.kezi.reduce (function (s, x) { return s + (Szam (x[2]) || 0); }, 0); jo = st.kezi.length > 0; }
    var auto = TervParkAuto (), t = Szam (st.tervezett); if (!isFinite (t)) t = auto.v == null ? NaN : auto.v;
    var fe = Szam (st.felszin); if (!isFinite (fe) && FelsziniPark ().db) fe = FelsziniPark ().db;
    return { sorok: l, jo: jo, kell: o, terv: t, kerJo: kj, ker: l.reduce (function (s, x) { return s + (x.ker || 0); }, 0), kerTerv: isFinite (Szam (st.kerTerv)) || KerAuto ().v == null ? Szam (st.kerTerv) : KerAuto ().v, auto: !isFinite (Szam (st.tervezett)), akad: kz ? (kz <= 200 ? Kezdett (kz, 20) : 10 + Kezdett (kz - 200, 25)) : 0, felszin: fe,
      tolto: l.filter (function (x) { return x.k === 'elelmiszer'; }).reduce (function (s, x) { return s + 2 * Kezdett (x.db || 0, 100); }, 0) };
  });
}
// Egy férőhely saját zónával: „parkoló”, „gépkocsibeálló”; a nagy területű zóna az egész parkoló
function ParkZona (x) { return /parkoló|gépkocsi.?beálló|várakozóhely/.test (Kn (x)) && !/kerékpár|motor|közleked/.test (Kn (x)) && ZTer (x) < 40; }
function KerAuto () { var t = TargyDb (/kerékpár|bicikli|bicycle|bike/); return t ? D (t, 'kerékpár-tárgyak a modellben') : D (null); }
// Felszíni parkolók: mindig a helyszínrajz munkalapján vannak, darabszámos felirattal („4db parkoló”) vagy tárggyal.
// { db, lehet: ebből „lehetőség” feliratú, nev: a munkalap }
function FelsziniPark () {
  return Memo ('felszpark', function () {
    var lapok = {}; TervAuto ().forEach (function (t) { lapok[t.kulcs.replace ('|', ' ')] = t.sor[1]; });
    var l = (modell.helyszin || []).map (function (f) {
      var r = { db: 0, lehet: 0, nev: f.nev, itt: f.lapok.some (function (x) { return x in lapok && /helyszínrajz/i.test (x) && !RJ_SEGED.test (lapok[x]) && !/meglév|felmér|bontás/i.test (x); }) };
      f.szovegek.forEach (function (s) {
        var t = s.toLowerCase ().replace (/\s+/g, ' '); if (/kerékpár|motor|össz|szükséges|előír|meglév|garázs|pince|törl|megsz[űu]n/.test (t)) return;
        var n = 0, m, re = /(\d+)\s*(?:db|darab)?\.?\s*(?:(?:új|tervezett|felszíni|személy\S*|gépkocsi\S*|akadálymentes|vendég)\s*)*(?:parkol|férőhely|gépkocsi.?beáll)/g;
        while ((m = re.exec (t))) n += +m[1];
        if (!n && (m = t.match (/(?:parkol\S*|férőhely|gépkocsi.?beáll\S*)\s*[:–\-(]?\s*(\d+)\s*(?:db|darab|férő|hely)/))) n = +m[1];
        r.db += n; if (/lehetőség|lehetséges/.test (t)) r.lehet += n;
      });
      if (!r.db) r.db = f.targyak.filter (function (n) { return /parkol|parking|gépkocsi.?beáll/i.test (n) && !/kerékpár|motor/i.test (n); }).length;
      return r;
    }).filter (function (r) { return r.db; });
    if (l.some (function (r) { return r.itt; })) l = l.filter (function (r) { return r.itt; });
    return l.sort (function (a, b) { return b.db - a.db; })[0] || { db: 0, lehet: 0, nev: '' };      // több munkalapon ugyanazok a helyek szerepelnek, nem adjuk össze
  });
}
function TervParkAuto () {
  var t = TargyDb (/parkol|parking|gépkocsi.?beáll|várakozóhely/), z = t ? 0 : Zonak ().filter (ParkZona).length, f = FelsziniPark ().db, m = [];
  if (t) m.push (t + ' tárgy a modellben'); if (z) m.push (z + ' parkolózóna a modellben'); if (f) m.push (f + ' felszíni a helyszínrajzon');
  return m.length ? D (t + z + f, m.join (' + ')) : D (null);
}

// --- Építményérték sorai a zónákból: 245/2006. 1. és 3. melléklet ------------------------------------------
function ErtekAuto () {
  return Memo ('ertek', function () {
    var fo = FoRend (), foKat = fo && REND[fo].ert || 'lako', o = {}, sorr = [];
    ZonaCsoportok ().forEach (function (c) {
      var kat = REND[c.tipus].ert || foKat;
      c.zonak.forEach (function (z) {
        var lent = z.szint < 0, k = lent ? 'pince' : kat;
        var nev = lent ? 'Terepszint alatti rész' : c.tipus === 'kozos' || c.tipus === 'garazs' ? null : REND[c.tipus].nev, kulcs = k;
        if (!o[kulcs]) { o[kulcs] = { nevek: [], kat: k, m: 0 }; sorr.push (kulcs); }
        if (nev && o[kulcs].nevek.indexOf (nev) < 0) o[kulcs].nevek.push (nev);
        o[kulcs].m += Math.round (ZTer (z) * 100) / 100;
      });
    });
    return sorr.map (function (k) { var n = o[k].nevek.join (', ') || A ('rendeltetes') || 'Közös terület'; return { nev: n.charAt (0).toUpperCase () + n.slice (1), kat: k, m: Math.round (o[k].m * 100) / 100 }; }).sort (function (a, b) { return (a.kat === 'pince') - (b.kat === 'pince') || b.m - a.m; });
  });
}

// --- Beépítés: javasolt érték ----------------------------------------------------------------------------------
function BeepAuto (k) {
  var sz = modell.szamitas || {}, b;
  if (k === 'felett' && sz.beepitett > 0) return D (sz.beepitett, 'a „Beépített terület számítás” kitöltésekből');
  if (k === 'szint') {
    if (sz.szintterulet > 0) return D (sz.szintterulet, 'a „Szintterület” kitöltésekből');
    b = BruttoZonak ().filter (function (z) { return z.szint >= 0; }).reduce (function (s, z) { return s + ZTer (z); }, 0);
    if (b > 0) return D (b, 'a bruttó területű zónákból');
  }
  return D (null);
}

// --- Fejezetek eldöntendő kérdései ------------------------------------------------------------------------------
// [kulcs, kérdés, [[válaszkulcs, felirat, mondat ({r} = részlet), részlet kérdése]], automatikus válasz]
var KERDESEK = {
  elozmeny: [
    ['korabbi', 'Van korábbi terv vagy engedély?', [['nem', 'Nincs', 'Korábbi terv vagy engedély a telekre nem készült.'], ['igen', 'Van', 'Tervelőzmény: {r}.', 'Melyik terv, engedély, mikor']]],
    ['utem', 'Ütemezve épül?', [['nem', 'Nem', 'Az építés egy ütemben valósul meg.'], ['igen', 'Igen', 'Az építés több ütemben valósul meg: {r}.', 'Ütemek']]]
  ],
  helyszin: [
    ['teher', 'Van teher vagy szolgalom a telken?', [['nem', 'Nincs', 'A telek az ingatlan-nyilvántartás adatai szerint teher- és szolgalommentes.'], ['igen', 'Van', 'Az ingatlan-nyilvántartásban szereplő teher, szolgalom: {r}.', 'Teher, szolgalom']]],
    ['meglevo', 'Van meglévő épület a telken?', [['nincs', 'Nincs', 'A telken jelenleg épület nem áll.'], ['marad', 'Van, megmarad', 'A telken álló, megmaradó épület: {r}.', 'Melyik épület'], ['bont', 'Van, bontjuk', 'A telken álló, bontandó épület: {r}.', 'Melyik épület']], function () { return Kapcs ('bontas') ? D ('bont', 'bontás is van') : Kapcs ('bovites') ? D ('marad', 'bővítés, átalakítás') : D (null); }],
    ['lejtes', 'Milyen a domborzat?', [['sik', 'Közel sík', 'A telek közel sík.'], ['enyhe', 'Enyhén lejt', 'A telek enyhén lejtős.'], ['lejtos', 'Lejtős', 'A telek lejtős, a szintkülönbség {r}.', 'Szintkülönbség']]],
    ['csapadek', 'Hová kerül a csapadékvíz?', [['szikk', 'Szikkasztás', 'A csapadékvizet a telken belül, a zöldfelületen szikkasztjuk.'], ['tarol', 'Tárolás', 'A csapadékvizet a telken belül tárolóba gyűjtjük és öntözésre használjuk, a többletet elszikkasztjuk.'], ['csat', 'Elvezetés', 'A telken nem hasznosítható és nem szikkasztható csapadékvizet elvezetjük: {r}.', 'Hová, milyen hozzájárulással']]]
  ],
  kozlekedes: [
    ['behajto', 'Kell új kapubehajtó?', [['nem', 'Nem', 'A telek megközelítése a meglévő kapubehajtón történik.'], ['igen', 'Igen', 'A telekhez új kapubehajtó létesül a helyszínrajzon jelölt helyen, a közút kezelőjének hozzájárulásával.']]],
    ['rakodas', 'Lesz közterületi rakodás?', [['nem', 'Nem', 'Közterületi rakodás nincs.'], ['igen', 'Igen', 'Közterületi rakodás: {r}.', 'Hol, mikor']]],
    ['kozut', 'Épül valami közút területén, alatta vagy felette?', [['nem', 'Nem', 'Közút területét, terepszint alatti vagy feletti részét érintő építési tevékenység nem történik.'], ['igen', 'Igen', 'Közút területét érintő építési tevékenység: {r}.', 'Mi, hol']]],
    ['hesz', 'Eltér a helyi szabályzat a TÉKA parkolószámaitól?', [['nem', 'Nem', 'A helyi építési szabályzat a TÉKA 4. és 5. mellékletétől eltérő számot nem ír elő.'], ['igen', 'Igen', 'A helyi építési szabályzat eltérő előírása: {r}.', 'Előírás']]]
  ],
  teruletrend: [
    ['megfelel', 'Összhangban van a településrendezési eszközökkel?', [['igen', 'Igen', 'A tervezett építési tevékenység a hatályos településrendezési eszközökkel összhangban, {ovezet} jelű építési övezetben valósul meg.'], ['eltero', 'Egyedi eltéréssel', 'A tervezett építési tevékenység {ovezet} jelű építési övezetben, egyedi eltéréssel valósul meg: {r}.', 'Miben tér el, határozat száma']]],
    ['ovezet', 'Érint országos vagy kiemelt térségi övezetet?', [['nem', 'Nem', 'A telket országos vagy kiemelt térségi övezet nem érinti.'], ['igen', 'Igen', 'Érintett országos vagy kiemelt térségi övezet: {r}. A tervezett rendeltetés ennek megfelel.', 'Övezet neve']]]
  ],
  asvany: [
    ['hova', 'Hová kerül a kitermelt föld?', [['helyben', 'Helyben marad', 'A kitermelt földet a telken belül, visszatöltésre és tereprendezésre használjuk fel.'], ['el', 'Elszállítjuk', 'A telken fel nem használt földet elszállítjuk: {r}.', 'Hová'], ['resz', 'Részben', 'A kitermelt föld egy részét a telken belül használjuk fel, a többit elszállítjuk.']]]
  ],
  akadalymentes: [
    ['kell', 'Szükséges az akadálymentesítés?', [['nem', 'Nem', 'Az épület nem közhasználatú, akadálymentesítését jogszabály nem írja elő, és az építtető sem kérte.'], ['igen', 'Igen, itt leírva', 'Az akadálymentes használat biztosítása: {r}.', 'Megközelítés, parkolás, bejárat, szintek elérése, mosdó, tájékozódás'], ['kulon', 'Igen, külön munkarész', 'Az akadálymentesítési munkarész külön dokumentumban kerül benyújtásra.']], function () {
      if (Kapcs ('kozhasznalatu')) return D ('igen', 'közhasználatú rendeltetés van benne');
      var i = RendTer ('iroda', true); if (i > 300) return D ('igen', F (i, 0) + ' m² iroda, 300 m² felett (TÉKA 75. §)');
      return Kapcs ('kozhasznalatu') === false ? D ('nem', 'nincs közhasználatú rendeltetés') : D (null);
    }]
  ],
  kemeny: [
    ['mod', 'Milyen az égéstermék-elvezetés?', [['egyedi', 'Egyedi kémény', 'Az égéstermék elvezetése egyedi, szerelt vagy épített kéményen történik.'], ['kond', 'Kondenzációs, közös rendszer', 'A kondenzációs készülékek égéstermékét közös, zárt rendszerű elvezető vezeti a tető fölé.']]]
  ],
  bontas: [
    ['azbeszt', 'Van azbeszt a bontandó szerkezetben?', [['nem', 'Nincs', 'A bontandó szerkezetekben azbeszt nem található.'], ['igen', 'Van', 'Azbeszttartalmú szerkezet: {r}. Az azbesztmentesítést a vonatkozó előírások szerint, arra jogosult vállalkozó végzi.', 'Hol, mennyi'], ['vizsg', 'Vizsgálat kell', 'A bontás megkezdése előtt azbesztvizsgálatot kell végezni.']]]
  ],
  zold: [
    ['fa', 'Van fa a telken?', [['nincs', 'Nincs', 'Fás szárú növény jelenleg nincs a telken.'], ['marad', 'Van, megmarad', 'A telken meglévő, megmaradó fák: {r}.', 'Darab, faj'], ['kivag', 'Kivágás is lesz', 'A telken kivágandó fák: {r}. Pótlásuk a helyi előírás szerint történik.', 'Darab, faj, pótlás']]]
  ]
};
function KerdDef (id, k) { return (KERDESEK[id] || []).filter (function (q) { return q[0] === k; })[0]; }
function KerdAuto (id, q) { return Memo ('q' + id + q[0], function () { return q[3] ? q[3] () : D (null); }); }
function KerdValasz (id, k) { var q = KerdDef (id, k), v = (St (id).kerd || {})[k]; return v || (q ? KerdAuto (id, q).v : null); }
function KerdBlokkok (id) {
  // regi: 0.7.0-ban átírt szöveg, abban már benne lehet a válasz; ott csak a kézi válasz ad mondatot
  var st = St (id), mond = [];
  (KERDESEK[id] || []).forEach (function (q) {
    var v = st.regi ? (st.kerd || {})[q[0]] : KerdValasz (id, q[0]); if (!v) { if (!st.regi) mond.push (Hanyzik (q[1])); return; }
    var o = q[2].filter (function (x) { return x[0] === v; })[0]; if (!o) return;
    mond.push (Behelyettesit (o[2]).replace ('{r}', (st.reszlet || {})[q[0] + '.' + v] || Hanyzik (o[3] || '')));
  });
  return mond.length ? [P (mond.join (' '))] : [];
}

// --- Automatikus vizsgálatok az Ellenőrzéshez ----------------------------------------------------------------------
// A helyiség magassága: ha a „Tervek a modellből” már lefutott, a szerkezetből mért, különben a zónába írt érték
function ZMag (z) {
  var o = typeof geo !== 'undefined' && geo && geo.szintkotak ? Memo ('zmag', function () { var m = {}; geo.zonak.forEach (function (x) { var v = ValodiMag (x); if (v != null) m[x.g] = Cm2 (v); }); return m; }) : {};
  return o[z.g] || z.belmag;
}
function Vizsgalatok () {
  var l = [], e = EgysegSzam (), s = SzintAdat (), net = NettoOssz ();
  function V (pont, cim, megj, jog, ugr) { l.push ({ cs: 'jog', pont: pont, cim: cim, megj: megj + (jog ? ' ' + jog : ''), ugr: ugr }); }
  function Lista (x) { return x.slice (0, 6).join ('; ') + (x.length > 6 ? ' és még ' + (x.length - 6) : ''); }
  if (!Zonak ().length) { V ('figy', 'Nincs zóna a modellben', 'A legtöbb automatikus vizsgálat a zónákból dolgozik.', '', 'helyisegek'); return l; }

  if (!EgysegDb ().biztos && EgysegDb ().n) V ('figy', 'Az egységek nem ismerhetők fel biztosan', 'A lakások többsége egyetlen helyiség, valószínűleg helyiségenként más a zóna azonosítója. Adj egy lakás minden zónájának azonos azonosítót (például L.01), vagy válassz más csoportosítást.', '', 'helyisegek');
  var info = Szam (AutoAdat ('egysegek')); if (isFinite (info) && EgysegDb ().biztos && EgysegDb ().n !== info) V ('figy', 'Eltérő egységszám', 'A Projektinfóban ' + info + ', a modellben ' + EgysegDb ().n + ' önálló rendeltetési egység van. A műleírásba ' + e.n + ' kerül.', '', 'rendeltetes');

  var el = EljarasAuto (); if (el.v) V (A ('eljaras') === el.v ? 'ok' : 'figy', 'Eljárás: ' + A ('eljaras'), el.miert + (A ('eljaras') === el.v ? '.' : '; automatikusan ' + el.v + ' lenne.'), '281/2024.', 'dontesek');
  var ko = KockazatAuto (); if (ko.v) V (doc.adat.kockazat || !/feltételezett adat/.test (ko.miert) ? 'ok' : 'figy', 'Tűzvédelmi kockázati osztály: ' + Kockazat (), 'Becslés: ' + ko.miert + '. A tűzvédelmi tervező állapítja meg.', 'OTSZ 10–12. §', 'dontesek');
  if (s.kul > 10) V (Kapcs ('felvono') ? 'ok' : 'hiany', 'Személyfelvonó', 'A legalsó és legfelső szint között ' + F (s.kul) + ' m van, 10 m felett kötelező. Kétszintes egység felső szintje nem számít.', 'TÉKA 110. §', 'dontesek');
  else if (Kapcs ('kozhasznalatu') && s.db > 1) V (Kapcs ('felvono') ? 'ok' : 'figy', 'Szintek akadálymentes elérése', s.db + ' szint van, felvonó vagy más akadálymentes megközelítés kell.', 'TÉKA 110. §', 'akadalymentes');
  if (Kapcs ('kozhasznalatu')) V (TargyDb (/mozgássérült|akadálymentes/) || Zonak ().some (function (z) { return /akadálymentes|mozgáskorl/.test (Kn (z)); }) ? 'ok' : 'figy', 'Akadálymentes illemhely', 'Szintenként legalább egy kell.', 'TÉKA 122. §', 'akadalymentes');
  if (Kapcs ('zoldtan')) V ('figy', 'Zöldfelületi tanúsítvány', 'A használatbavételi kérelemhez kell, legalább „C” minősítéssel.', '282/2024. 27. §', 'zold');

  // parkolás
  var p = ParkOssz ();
  if (p.jo) {
    var lehet = p.auto ? FelsziniPark ().lehet : 0, csakLehet = p.terv >= p.kell && p.terv - lehet < p.kell;
    V (!isFinite (p.terv) ? 'figy' : csakLehet ? 'figy' : p.terv >= p.kell ? 'ok' : p.auto ? 'figy' : 'hiany', 'Parkolóhelyek', 'Szükséges ' + p.kell + ', tervezett ' + (isFinite (p.terv) ? p.terv + (p.auto ? ' (' + TervParkAuto ().miert + ')' : '') : 'nincs megadva') + '.' +
      (csakLehet ? ' Csak azzal van meg, hogy a helyszínrajzon ' + lehet + ' hely „lehetőség” felirattal szerepel. Ha ezek megépülnek, írd át a feliratot, vagy add meg a darabszámot a Közlekedés fejezetben.' : p.auto && isFinite (p.terv) && p.terv < p.kell ? ' Ha van még, a helyszínrajzon darabszámmal írd fel, például „4 db parkoló”.' : ''), 'TÉKA 4. m.', 'kozlekedes');
  }
  else V ('figy', 'Parkolóhelyek', 'Hiányzik egy bemenő adat a számításhoz.', 'TÉKA 4. m.', 'kozlekedes');
  if (p.kerJo && p.ker) V (!isFinite (p.kerTerv) ? 'figy' : p.kerTerv >= p.ker ? 'ok' : isFinite (Szam (St ('kozlekedes').kerTerv)) ? 'hiany' : 'figy', 'Kerékpár- és motorkerékpár-tároló', 'Szükséges ' + p.ker + ', tervezett ' + (isFinite (p.kerTerv) ? p.kerTerv : 'nincs megadva') + '.', 'TÉKA 5. m.', 'kozlekedes');

  // fák
  var f = FaIgeny (); if (f.kell) V (f.ok ? 'ok' : 'figy', 'Fatelepítés', 'A teljes értékű zöldfelület ' + F (f.ter) + ' m², a megadott fák ' + F (f.van, 0) + ' m²-re elegendők.', 'TÉKA 50. §', 'zold');

  // lakások
  var lak = EgysegDb ().biztos ? ZonaCsoportok ().filter (function (c) { return c.tipus === 'lakas' && c.zonak.length > 2; }) : [], b = { szoba: [], nappali: [], tar: [], hazt: [], wc: [] };
  lak.forEach (function (c) {
    var sz = c.zonak.filter (function (z) { return LakoSzoba (Kn (z)); }), nagy = Math.max.apply (null, sz.map (ZTer).concat (0)), tiszta = Math.max.apply (null, sz.filter (function (z) { return !/konyha|étkez|főző/.test (Kn (z)); }).map (ZTer).concat (0));
    var bel = c.zonak.filter (function (z) { return !/terasz|erkély|loggia|kert/.test (Kn (z)); }), ter = Osszeg (bel, false), van = function (re, m) { return c.zonak.some (function (z) { return re.test (Kn (z)) && ZTer (z) >= m - 0.005; }); };
    if (e.lakas >= 7) sz.forEach (function (z) { if (ZTer (z) < 9.995) b.szoba.push (c.id + ' ' + z.nev + ' ' + F (ZTer (z)) + ' m²'); });
    if (ter > 30 && tiszta < 17.995) b.nappali.push (c.id + (nagy >= 18 ? ' (konyhával, étkezővel egy légtérben)' : ' ' + F (nagy) + ' m²'));
    if (ter <= 30 && nagy < 15.995) b.nappali.push (c.id + ' ' + F (nagy) + ' m² (16 kell)');
    if (ter >= 30 && ter <= 80 && !van (/tárol|kamra|gardrób|háztartás/, 2)) b.tar.push (c.id);
    if (ter > 80 && !van (/háztartás|mosókonyha|mosó|kamra|tárol/, 5)) b.hazt.push (c.id);
    if (sz.length > 2 && !van (/^wc|illemhely|külön wc|toalett/, 0)) b.wc.push (c.id);
  });
  if (lak.length) {
    if (e.lakas >= 7) V (b.szoba.length ? 'hiany' : 'ok', 'Lakószobák legalább 10 m²', b.szoba.length ? Lista (b.szoba) + '.' : 'Minden lakásban rendben.', 'TÉKA 126. § (4)', 'helyisegek');
    V (b.nappali.length ? 'figy' : 'ok', 'Legalább egy 18 m²-es lakószoba', b.nappali.length ? 'Átnézendő: ' + Lista (b.nappali) + '.' : 'Minden lakásban rendben.', 'TÉKA 126. § (5), (8)', 'helyisegek');
    V (b.tar.length || b.hazt.length ? 'figy' : 'ok', 'Tároló, háztartási helyiség', b.tar.length || b.hazt.length ? [b.tar.length ? '2 m² tároló nem látszik: ' + Lista (b.tar) : '', b.hazt.length ? '5 m² háztartási helyiség nem látszik: ' + Lista (b.hazt) : ''].filter (Boolean).join ('. ') + '.' : 'Minden lakásban van.', 'TÉKA 126. § (6)–(7)', 'helyisegek');
    if (b.wc.length) V ('figy', 'Külön WC kettőnél több lakószobánál', 'Nem látszik: ' + Lista (b.wc) + '.', 'TÉKA 122. § (11)', 'helyisegek');
  }
  if (e.lakas >= 15) { var kt = Math.min (80, 20 + 2 * Math.floor ((e.lakas - 15) / 5)), vk = Zonak ().filter (function (z) { return /közösségi/.test (Kn (z)); }).reduce (function (x, z) { return x + ZTer (z); }, 0); V (vk >= kt ? 'ok' : 'hiany', 'Közösségi tér', e.lakas + ' lakáshoz legalább ' + kt + ' m² kell, a modellben ' + F (vk) + ' m² van.', 'TÉKA 121. §', 'helyisegek'); }
  if (e.lakas >= 10) {
    var lhk = ZonaCsoportok ().filter (function (c) { return c.tipus !== 'lakas' && c.zonak.some (function (z) { return /lépcsőház/.test (Kn (z)); }) && c.zonak.some (function (z) { return /előtér|közleked|előcsarnok|bejárat/.test (Kn (z)); }); }).map (function (c) {
      var also = Math.min.apply (null, c.zonak.filter (function (z) { return /előtér|közleked|előcsarnok|bejárat/.test (Kn (z)); }).map (function (z) { return z.szint; }));
      return c.zonak.filter (function (z) { return z.szint === also && /előtér|közleked|előcsarnok|bejárat/.test (Kn (z)); }).sort (function (x, y) { return ZTer (y) - ZTer (x); })[0];
    });
    V (lhk.length && lhk.every (function (z) { return ZTer (z) >= 14.995; }) ? 'ok' : 'figy', 'Lépcsőházi előtér', 'Tíz vagy több lakást kiszolgáló lépcsőháznál legalább 15 m² előtér kell.' + (lhk.length ? ' A modellben: ' + lhk.map (function (z) { return (z.szam || z.id) + ' ' + z.nev + ' ' + F (ZTer (z)) + ' m²'; }).join (', ') + '.' : ''), 'TÉKA 120. § (7)', 'helyisegek');
  }
  if (e.lakas >= 50) V ('figy', 'Akadálymentesen átalakítható lakás', 'Legalább ' + Kezdett (e.lakas, 50) + ' lakásnak ilyennek kell lennie.', 'TÉKA 126. § (10)', 'akadalymentes');

  // belmagasság
  if (e.lakas > 6 || !e.lakas) {
    var a = []; ZonaCsoportok ().forEach (function (c) { if (c.tipus === 'garazs') return; c.zonak.forEach (function (z) { var n = Kn (z), min = !Huzamos (n) ? 2.4 : c.tipus === 'oktatas' || ZTer (z) > 200 ? 3 : c.tipus === 'iroda' ? 2.8 : c.tipus === 'lakas' && /szoba|háló/.test (n) && !/nappali/.test (n) ? 2.4 : 2.7; var bm = ZMag (z); if (bm > 0 && bm < min - 0.005) a.push ([z.nev.toUpperCase ().replace (/[\s.]+$/, '') + ' ' + F (bm) + ' m (' + F (min) + ' kell)', c.id]); }); });
    var ag = {}; a.forEach (function (x) { (ag[x[0]] = ag[x[0]] || []).push (x[1]); }); a = Object.keys (ag).sort (function (x, y) { return ag[y].length - ag[x].length; }).map (function (k) { return k + ': ' + (ag[k].length > 3 ? ag[k].length + ' helyen' : ag[k].join (', ')); });
    V (a.length ? 'figy' : 'ok', 'Belmagasság', a.length ? (geo ? 'A burkolat és a födém között mérve: ' : 'Átnézendő a zónába írt magasság (a szerkezetből mért értékhez futtasd a „Tervek a modellből” vizsgálatot): ') + Lista (a) + '.' : geo ? 'A burkolat és a födém között mért magasságok elérik a minimumot.' : 'A zónákba írt magasságok elérik a minimumot.', 'TÉKA 111. §', 'helyisegek');
  }
  return l;
}
function FaIgeny () {
  var st = St ('zold'), z = Zold (), t = Szam (st.teljes); if (!isFinite (t)) t = z.zold;
  var van = FAK.reduce (function (s, x) { return s + (Szam ((st.fak || {})[x[0]]) || 0) * x[2]; }, 0);
  return { ter: t, kell: isFinite (t) && t > 0, van: van, ok: van >= t - 0.005, nagy: isFinite (t) ? Math.ceil (t / 400) : 0, kozepes: isFinite (t) ? Math.ceil (t / 300) : 0, kis: isFinite (t) ? Math.ceil (t / 200) : 0 };
}

// --- Rétegrendek a tervlapokra írt szövegekből --------------------------------------------------------------------
// Egy sor: „30 cm<tab>vázkerámia falazat”, „1 rtg. PE fólia”, „-- termett talaj”. Cím: „F01<tab>KÜLSŐ FAL RÉTEGREND”, a szöveg fölött vagy az első sorában.
var RSOR = /^\s*((?:(?:min|max|átl|kb)\.?\s*)?\d+(?:[.,]\d+)?(?:\s*[-–+x×\/]\s*\d+(?:[.,]\d+)?)*\s*(?:cm|mm|m|rtg\.?|réteg|r\.)|--|–|—)(?:\s+|$)(.*)$/i;
var RCIM = /^\s*([A-ZÁÉÍÓÖŐÚÜŰ]{1,4}[-.]?\d{1,3}(?:[.\/]\d+)?[a-z]?\*{0,2})(?:\s*[\t:–-]\s*|\s{1,})(\D.*)$/;
function SzepCim (t) {
  t = t.replace (/\s*r[ée]tegrend(je)?(?=\s|$)/gi, '').replace (/\s+/g, ' ').trim ().replace (/[A-ZÁÉÍÓÖŐÚÜŰ]{4,}|(?<=\()[A-ZÁÉÍÓÖŐÚÜŰ]{2,}|(^|\s)FAL(?=\s|$)/g, function (x) { return x.toLowerCase (); });
  return t ? t.charAt (0).toUpperCase () + t.slice (1) : '';
}
// Kéthasábos rétegrend: a vastagságok és a rétegnevek külön szövegben, egymás mellett; a jel és a cím is külön
var RVONAL = /^[-–—\s]+$/;
var RJEL = /^\s*([A-ZÁÉÍÓÖŐÚÜŰ]{1,4}[-.]?\d{1,3}(?:\/[a-z\d]+)?[a-z]?\*{0,2})\.?\s*$/;
function Sorai (t) { return t.s.replace (/\s+$/, '').split ('\n').map (function (x) { return x.trim (); }); }
function VastagHasab (t) {
  var l = Sorai (t).filter (Boolean), db = 0;
  return l.every (function (x) { var m = x.match (RSOR); if (m && !m[2] && !RVONAL.test (x)) { db++; return true; } return RVONAL.test (x); }) && db >= 2;
}
function KetHasab (v, n) {
  var a = Sorai (v), b = Sorai (n), r = [];
  for (var i = 0; i < Math.max (a.length, b.length); i++) {
    var x = a[i] || '', y = (b[i] || '').replace (/\s+/g, ' ');
    if (!x && !y) continue;
    if (!x && r.length && i < a.length) r[r.length - 1].a += ' ' + y;           // a név második sora
    else r.push ({ v: RVONAL.test (x) ? '' : x.replace (/\s+/g, ' '), a: y });
  }
  return r;
}
function Parosit (balok, jobbok, tav) {
  var par = [], volt = [], ki = [];
  balok.forEach (function (b) { jobbok.forEach (function (j) { var t = tav (b, j); if (t != null) par.push ([t, b, j]); }); });
  par.sort (function (p, q) { return p[0] - q[0]; }).forEach (function (p) { if (volt.indexOf (p[1]) < 0 && volt.indexOf (p[2]) < 0) { volt.push (p[1], p[2]); ki.push ([p[1], p[2]]); } });
  return ki;
}
function RetegTipus (jel, nev) { var n = nev.toLowerCase (); return /tető|fedés/.test (n) || /^T\d/.test (jel) ? 'teto' : /fal|lábazat/.test (n) || /^[FL]\d/.test (jel) ? 'fal' : 'fodem'; }
function SzovegRetegrendek () {
  return Memo ('szretegek', function () {
    var ki = [], van = {};
    (modell.rszovegek || []).forEach (function (f) {
      var cimek = [], tomb = [], kesz = [];
      var hasabok = f.szovegek.filter (VastagHasab);
      Parosit (hasabok, f.szovegek.filter (function (t) { return hasabok.indexOf (t) < 0 && Sorai (t).length >= 2 && Sorai (t).filter (function (x) { return RSOR.test (x); }).length * 2 <= Sorai (t).length; }), function (v, n) {
        var dx = n.x - v.x, dy = Math.abs (n.y - v.y);
        return dx > 0 && dx < 3 && dy < 0.15 && Math.abs (Sorai (v).length - Sorai (n).length) <= 2 ? dx + 5 * dy : null;
      }).forEach (function (p) { kesz.push (p[0], p[1]); tomb.push ({ x: p[0].x, y: p[0].y, r: KetHasab (p[0], p[1]), cim: null }); });
      Parosit (f.szovegek.filter (function (t) { return RJEL.test (t.s); }), f.szovegek.filter (function (t) { return kesz.indexOf (t) < 0 && Sorai (t).length <= 3 && /réteg|fal|födém|padló|tető|lábazat|terasz|erkély/i.test (t.s); }), function (j, n) {
        var dx = n.x - j.x, dy = n.y - j.y;
        return dx > 0 && dx < 2.5 && dy > -0.3 && dy < 0.8 ? dx + Math.abs (dy) : null;
      }).forEach (function (p) { kesz.push (p[0], p[1]); cimek.push ({ x: p[0].x, y: Math.max (p[0].y, p[1].y), jel: p[0].s.match (RJEL)[1], nev: Sorai (p[1]).map (function (x) { return x.replace (/\s*r[ée]tegrend(je)?(?=[\s:]|$)/gi, '').replace (/[\s:]+$/, ''); }).filter (Boolean).join (' – ').replace (/\s+-\s+/g, ' – ') }); });
      f.szovegek.forEach (function (t) {
        if (kesz.indexOf (t) >= 0) return;
        var sorok = t.s.split ('\n').map (function (x) { return x.replace (/\s+$/, ''); }).filter (function (x) { return x.trim (); });
        var db = sorok.filter (function (x) { return RSOR.test (x); }).length, m;
        if (db >= 2) {
          var c = !RSOR.test (sorok[0]) ? sorok.shift () : null, r = [];
          sorok.forEach (function (x) { var y = x.match (RSOR); if (y) r.push ({ v: /^[-–—]/.test (y[1]) ? '' : y[1].replace (/\s+/g, ' ').trim (), a: y[2].replace (/\s+/g, ' ').trim () }); else if (r.length) r[r.length - 1].a += ' ' + x.trim (); });
          tomb.push ({ x: t.x, y: t.y, r: r, cim: c });
        } else if (sorok.length === 1 && (m = sorok[0].match (RCIM))) cimek.push ({ x: t.x, y: t.y, jel: m[1], nev: m[2] });
      });
      // minden szöveghez a fölötte lévő legközelebbi cím; egy cím egyszer
      var par = [];
      tomb.forEach (function (b) { if (b.cim) return; cimek.forEach (function (c) { var dy = c.y - b.y; if (dy > 0) par.push ([dy + 3 * Math.abs (c.x - b.x), b, c]); }); });
      par.sort (function (a, b) { return a[0] - b[0]; }).forEach (function (p) { if (!p[1].c && !p[2].volt) { p[1].c = p[2]; p[2].volt = true; } });
      tomb.forEach (function (b) {
        var m = b.cim && b.cim.match (RCIM), jel = b.c ? b.c.jel : m ? m[1] : '', nev = SzepCim (b.c ? b.c.nev : m ? m[2] : b.cim || '') || 'Rétegrend';
        var ujj = jel + '|' + nev + '|' + b.r.map (function (x) { return x.v + x.a; }).join ();
        if (van[ujj]) return; van[ujj] = 1;           // ugyanaz több munkalapon is
        var k = 'szoveg|' + jel + '|' + nev, n = 1; while (ki.some (function (x) { return x.k === k; })) k = 'szoveg|' + jel + '|' + nev + '|' + (++n);
        ki.push ({ k: k, tipus: RetegTipus (jel, nev), jel: jel, nev: nev, retegek: b.r, lapok: f.lapok, forras: f.nev });
      });
    });
    return ki.sort (function (a, b) { return Rendez (a.jel, b.jel) || Rendez (a.nev, b.nev); });
  });
}
// Melyik munkalapokról vegye: a régi „Műleírás” munkalap kimarad, ha máshol is van rétegrend
function RetegLapok () {
  var st = St ('retegrendek'), l = [];
  SzovegRetegrendek ().forEach (function (r) { var x = l.filter (function (y) { return y.nev === r.forras; })[0]; if (x) x.db++; else l.push ({ nev: r.forras, db: 1 }); });
  var mas = l.some (function (x) { return !/műleírás/i.test (x.nev); });
  l.forEach (function (x) { var k = (st.lapki || {})[x.nev]; x.ki = k != null ? k : mas && /műleírás/i.test (x.nev); });
  return l;
}
function RetegForras () { var f = St ('retegrendek').forras; return f || (SzovegRetegrendek ().length ? 'szoveg' : 'modell'); }
