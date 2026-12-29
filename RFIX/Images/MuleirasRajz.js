// PHN Asszisztens – a tervlapok tartalmi ellenőrzése a MÉK „A tervdokumentációk tartalmi és formai követelményei I.”
// szabályzata szerint (hatályos 2025. június 1-től): VI. fejezet engedélyezési, VII. fejezet kiviteli tervek.
// Az adatok a Rajz.cpp-ből jönnek. Amit gép nem tud eldönteni, az „szemmel” tétel, sosem „rendben”.
var rajzAdat = null, rjAll = { futas: 0, halad: '', fut: false, uzenet: '', nyit: {}, ideje: '' };

function RjFazisAuto () { var m = TervMappa (); return /kivitel|ajánlat|tender/i.test ((m ? m.nev : '') + ' ' + A ('fazis')) ? 'k' : 'e'; }
function RjFazis () { return (doc.rajz || {}).fazis || RjFazisAuto (); }
function RjLapok () { return TervAuto ().filter (function (t) { return !t.ki; }); }
function Tomor (s) { return String (s || '').toLowerCase ().replace (/[\s.,;:\/\-–_()„”"]+/g, ''); }

// Egy rajz fajtája a nézet típusából és a nevekből
var RJ_TIPUS = { helyszin: 'Helyszínrajz', alap: 'Alaprajz', metszet: 'Metszet', homlokzat: 'Homlokzat', utca: 'Utcakép', latvany: 'Látványterv', terep: 'Tereprendezési terv', terkep: 'Alaptérkép', egyeb: 'Egyéb rajz' };
function NevTipus (n) {
  n = n.toLowerCase ();
  if (/műleírás|műszaki leírás|jelmagyar|munkalap|tervpecsét|rétegrend|helyiséglista|kimutatás/.test (n)) return 'egyeb';
  return /alaptérkép|térképmásolat/.test (n) ? 'terkep' : /tereprend/.test (n) ? 'terep' : /helyszínrajz|kitűzés/.test (n) ? 'helyszin' : /utcakép|utcai? nézet/.test (n) ? 'utca' : /látvány|távlat|axon|render|légifot/.test (n) ? 'latvany' :
    /tetőfelül|felülnézet|részlet|csomópont|konszig|rétegrend|álmennyezet|burkolat|fedélszék|alapozás|zsaluz/.test (n) ? 'egyeb' : /metszet/.test (n) ? 'metszet' : /homlokzat/.test (n) ? 'homlokzat' : /alaprajz/.test (n) ? 'alap' : '';
}
function RajzTipus (r, f, lapNev, egyedul) {
  var n = NevTipus (r.nev + ' ' + (f ? f.nev : '')); if (n) return n;
  var l = NevTipus (lapNev);
  if (r.tipus === 1) return l === 'helyszin' || l === 'terep' || l === 'egyeb' ? l : 'alap';
  if (r.tipus === 2) return l === 'homlokzat' ? l : 'metszet';
  if (r.tipus === 11) return 'homlokzat';
  if (r.tipus === 4 || r.tipus === 5 || r.tipus === 9 || r.tipus === 14) return 'latvany';
  return l && (egyedul || r.tipus === 13 || l === 'latvany' || l === 'utca') ? l : 'egyeb';
}

// Segédlap: számítás, fotó, hirdetmény stb. Nem a szabályzat szerinti fő tervlap, a rajzi követelményeket nem nézzük rajta.
var RJ_SEGED = /számítás|számol|vizsgálat|hirdet|anyaghasznál|fotó|légifot|kimutat|helyiséglista|átnézeti|áttekint|magasság|zöldfelület|leírás|plakát|válasz|konszig/i;

// Lapok a rajzaikkal, fajtánként összegyűjtött tartalommal
function RjKeszlet () {
  return Memo ('rjkeszlet', function () {
    var o = {}; (rajzAdat.lapok || []).forEach (function (l) { o[l.kulcs] = l; });
    return RjLapok ().map (function (t) {
      var a = o[t.kulcs], l = { kulcs: t.kulcs, id: t.sor[0], nev: t.sor[1], a: a, felm: /felmérés|meglév|meglev|bontás/i.test (t.sor[1]), seged: RJ_SEGED.test (t.sor[1]), fajtak: {} };
      l.cim = [l.id, l.nev].filter (Boolean).join (' ');
      if (!a) return l;
      var legn = Math.max.apply (null, a.rajzok.map (function (r) { return r.t; }).concat (0));
      l.rajzok = a.rajzok.filter (function (r) { return r.t >= legn * 0.08; });
      l.rajzok.forEach (function (r) {
        r.f = r.forras && rajzAdat.forrasok[r.forras]; r.fajta = RajzTipus (r, r.f, l.nev, l.rajzok.length === 1);
        (l.fajtak[r.fajta] = l.fajtak[r.fajta] || []).push (r);
      });
      // a tervpecsét gyakran külön munkalap, rajzként a mesterlapon
      var mf = (a.mester.rajzok || []).map (function (r) { return r.forras && rajzAdat.forrasok[r.forras]; }).filter (Boolean), tf = a.rajzok.map (function (r) { return r.forras && rajzAdat.forrasok[r.forras]; }).filter (function (f) { return f && /pecsét/i.test (f.nev); });
      l.lapsz = a.szovegek.concat (a.mester.szovegek); mf.concat (tf).forEach (function (f) { l.lapsz = l.lapsz.concat (f.szovegek); });
      l.kulcsok = a.kulcsok.concat (a.mester.kulcsok, l.lapsz.filter (function (s) { return /#/.test (s); })).join (' '); l.targyak = a.targyak.concat (a.mester.targyak);
      // a lap többi rajza: jelmagyarázat, rétegrend, műleírás-részlet
      l.mellek = []; a.rajzok.forEach (function (r) { var f = r.forras && rajzAdat.forrasok[r.forras]; if (f && l.mellek.indexOf (f) < 0) l.mellek.push (f); });
      return l;
    });
  });
}

// Egy lap egy rajzfajtájának összesített tartalma, amiből a szabályok dolgoznak
function RjTart (l, rajzok) {
  var fs = [], c = { l: l, rajzok: rajzok, db: {}, sz: l.lapsz.slice (), targy: l.targyak.slice (), jelek: [], nevtelen: 0, szintek: [] };
  rajzok.forEach (function (r) { if (r.f && fs.indexOf (r.f) < 0) fs.push (r.f); });
  c.fs = fs; c.ok = rajzok.length > 0 && rajzok.every (function (r) { return r.f && r.f.ok; });
  fs.forEach (function (f) { Object.keys (f.db).forEach (function (k) { c.db[k] = (c.db[k] || 0) + f.db[k]; }); c.sz = c.sz.concat (f.szovegek); c.targy = c.targy.concat (Object.keys (f.targyak)); c.jelek = c.jelek.concat (f.jelek); c.nevtelen += f.nevtelen; c.szintek.push (f.szint); });
  l.mellek.forEach (function (f) { if (fs.indexOf (f) < 0 && f.tipus !== 1 && f.tipus !== 2 && f.tipus !== 11) { c.sz = c.sz.concat (f.szovegek); c.targy = c.targy.concat (Object.keys (f.targyak)); } });
  c.t = c.sz.join ('\n').toLowerCase ();
  c.van = function (re) { return re.test (c.t) || c.targy.some (function (n) { return re.test (String (n).toLowerCase ()); }); };
  c.n = function (k) { return c.db[k] || 0; };
  return c;
}
function Nem (c, m) { return ['figy', c.ok ? m : 'A rajz forrása kívülről jön vagy nem olvasható, ezért nem látok bele. ' + m]; }
function KellSzoveg (c, re, ok, nem) { return c.van (re) ? ['ok', ok] : Nem (c, nem); }

// Földszint: a szint vagy a lap neve szerint; ha egyik szint sem földszint nevű, a 0. szint
function RjFoldszint (c) {
  var re = /földszint|^\s*fsz/i, van = (modell.szintek || []).filter (function (s) { return re.test (s.nev || ''); }).map (function (s) { return s.i; });
  if (re.test (c.l.nev)) return true;
  return c.szintek.some (function (i) { return van.length ? van.indexOf (i) >= 0 : i === 0; });
}

var RJ = {
  eszak: function (c) { return c.van (/észak|eszak|égtáj|tájol|\bnorth|compass/) || c.sz.some (function (s) { return /^\s*É\.?\s*$/.test (s); }) ? ['ok', 'Van északjel.'] : Nem (c, 'Nem találok északjelet (tárgynév: észak, égtáj, north; vagy „É” felirat).'); },
  meret: function (c) { var n = c.n ('meret') + c.n ('sugar') + c.n ('szog'); return n ? ['ok', n + ' méretvonal.'] : c.ok ? ['hiany', 'A nézetben nincs látható méretvonal.'] : Nem (c, 'Méretvonalat nem látok.'); },
  szintkota: function (c) { var n = c.n ('szintkota') + c.n ('magassag'); return n || /\d{2,3}([.,]\d+)?\s*mbf/.test (c.t) || c.van (/szintkót|szintjel|magassági|level.?dim|elevation.?mark/) || c.sz.filter (function (s) { return /^\s*[+\-±–]\s*\d{1,2}[.,]\d{2}/.test (s); }).length > 1 ? ['ok', n ? n + ' magassági kóta.' : 'Van szintmagasság felirat.'] : Nem (c, 'Nem találok szintkótát.'); },
  nulla: function (c) {
    var a = (A ('nullaszint').match (/\d{2,3}[.,]\d+/) || [''])[0].replace (',', '.');
    if (a && c.t.replace (/,/g, '.').indexOf (a) >= 0) return ['ok', '±0,00 = ' + a.replace ('.', ',') + ' m, fel van írva.'];
    var m = c.t.match (/[±]\s*0[.,]0+\s*=?\s*(?:mbf\.?|m|b\.?f\.?)?\s*\+?\s*(\d{2,3}[.,]\d+)/) || c.t.match (/(\d{2,3}[.,]\d+)\s*m?\s*b\.?\s*f[^\n]*\n?[^\n]*[±+]\s*0[.,]0/);
    return m ? ['ok', '±0,00 = ' + m[1] + ' m.'] : Nem (c, 'Nem találom a ±0,00 szint abszolút magasságát (például „±0,00 = 152,30 mBf”).');
  },
  zona: function (c) {
    var n = c.n ('zona'); if (!n) return Nem (c, 'Nincs látható helyiségzóna. Ha szöveggel vannak a nevek, jelöld rendben.');
    return c.nevtelen ? ['hiany', c.nevtelen + ' zónának nincs neve a ' + n + ' közül.'] : ['ok', n + ' helyiségzóna, mindnek van neve.'];
  },
  metszetjel: function (c) { var n = c.n ('metszet'); return n > 1 ? ['ok', n + ' metszetjel.'] : Nem (c, n ? 'Csak egy metszetjel látszik.' : 'Nem látszik metszetjel.'); },
  retegrend: function (c) { return c.van (/rétegrend|(^|\n)\s*[pftl]-?\d{1,2}[a-z]?\*{0,3}\s*($|\n|\t)/) || c.sz.some (function (s) { return (s.match (/\d+[.,]?\d*\s*(cm|mm|rtg)/g) || []).length > 2; }) ? ['ok', 'Van rétegrend vagy rétegrendi jel.'] : Nem (c, 'Nem találok rétegrendet vagy rétegrendi jelet.'); },
  terepvonal: function (c) { return KellSzoveg (c, /terep|járda|rendezett|térkő|kavics|gyep|zöldfelület|telekhatár|támfal|burkolt|mbf/, 'Van terepre vagy környezetre utaló felirat.', 'Nem találok terepre, járdára utaló feliratot.'); },
  anyag: function (c) { return KellSzoveg (c, /vakolat|burkolat|travertin|függönyfal|zsalu|cserép|lemezfed|tégla|\bfa\b|beton|\bral\b|üveg|terméskő|kőburk/, 'Van anyagfelirat.', 'Nem találok homlokzati anyagfeliratot vagy jelmagyarázatot.'); },
  mutatok: function (c) { var h = [['telekterület', /telek.{0,20}ter/], ['beépítettség', /beépít/], ['beépítési magasság', /magasság/], ['zöldfelület', /zöldfel/]].filter (function (x) { return !x[1].test (c.t); }).map (function (x) { return x[0]; }); return h.length ? Nem (c, 'Nem találom a feliratok közt: ' + h.join (', ') + '.') : ['ok', 'A mutatók fel vannak írva.']; },
  szomszed: function (c) { var o = {}; c.sz.forEach (function (s) { var m = s.trim ().match (/^\(?(\d{1,5}(\/\d{1,3})?)\)?\s*(hrsz\.?)?$/i); if (m && (m[2] || m[3])) o[m[1]] = 1; (s.match (/hrsz\.?:?\s*\d{1,5}(\/\d{1,3})?/gi) || []).forEach (function (x) { o[x.replace (/^\D+/, '')] = 1; }); }); var n = Object.keys (o).length; return n > 1 ? ['ok', n + ' helyrajzi szám van felírva.'] : Nem (c, 'Nem találom a szomszédos telkek helyrajzi számát.'); },
  parkolo: function (c) { return KellSzoveg (c, /parkol|gépkocsi|gépjármű|várakozó|autó/, 'A parkoló jelölve van.', 'Nem találok parkolóhelyet.'); },
  csapadek: function (c) { return KellSzoveg (c, /csapad|esővíz|szikkaszt|ciszterna|tározó/, 'Van felirat a csapadékvízről.', 'Nem találok feliratot a csapadékvíz kezeléséről.'); },
  terepmag: function (c) { var n = c.n ('szintkota') + c.sz.filter (function (s) { return /^\s*\+?\d{2,3}([.,]\d{1,2})?\s*(m?\s*b\.?f\.?)\s*$/i.test (s) || /^\s*\+?\d{2,3}[.,]\d{1,2}\s*$/.test (s); }).length; return n > 2 ? ['ok', n + ' magassági adat.'] : Nem (c, 'Nem találok legalább három terepmagasságot.'); }
};
// Megengedett léptékek: [fázis e, fázis k] – „kell”: előírás, „jav”: javaslat
function RjLeptek (fajta, k) {
  if (!k) return { helyszin: { jo: [500, 1000], kell: true, sz: '1:500 vagy 1:1000' }, alap: { jo: [100, 200, 50], sz: '1:100, indokolt esetben 1:200 vagy 1:50' }, metszet: { jo: [100, 200, 50], sz: '1:100, indokolt esetben 1:200 vagy 1:50' }, homlokzat: { jo: [100, 200, 50], sz: '1:100, indokolt esetben 1:200 vagy 1:50' }, terep: { jo: [200, 250, 500], sz: '1:200, 1:250 vagy 1:500' } }[fajta];
  return { alap: { max: 50, kell: true, sz: 'legalább 1:50' }, metszet: { max: 50, kell: true, sz: 'legalább 1:50' }, homlokzat: { max: 50, kell: true, sz: 'legalább 1:50' } }[fajta];
}

// [azonosító, rajzfajta, követelmény, engedélyezési pont, kiviteli pont, vizsgálat vagy null = szemmel, feltétel]
var RJ_SZABALY = [
  ['h-eszak', 'helyszin', 'Égtájjelölés', '5.4 a)', '5.1 a)', RJ.eszak],
  ['h-szomszed', 'helyszin', 'Az érintett és a közvetlenül szomszédos telkek', '5.4 b)', '5.1 r)', RJ.szomszed],
  ['h-meret', 'helyszin', 'Távolságok a telekhatártól és az építmények között', '5.4 c)', '5.1 i)', RJ.meret],
  ['h-epitmeny', 'helyszin', 'Meglévő, tervezett és bontandó építmények körvonallal, tetőidommal, rendeltetéssel, beépítési magassággal', '5.4 c)', '5.1 g), h)', null],
  ['h-szomszedep', 'helyszin', 'Szomszédos épületek körvonala, szintszáma, tetőidoma, rendeltetése', '5.4 d)', '5.1 s)', null],
  ['h-foldalatt', 'helyszin', 'Föld alatti építmények, elbontandó vezetékek', '5.4 c), e)', '5.1 j)', null],
  ['h-fak', 'helyszin', 'Megtartandó és kivágandó, legalább 20 cm törzsátmérőjű fák', '5.4 f)', '5.1 m)', null],
  ['h-mutatok', 'helyszin', 'Telekterület, beépítettség, beépítési magasság, zöldfelület aránya', '5.4 g)', '5.1 b)', RJ.mutatok],
  ['h-kert', 'helyszin', 'Építési hely, elő-, oldal- és hátsókert', '5.4 g)', '5.1 b), c)', function (c) { return KellSzoveg (c, /építési hely|előkert|oldalkert|hátsókert|oldalkerti|építési vonal|(^|\n)\s*(ek|ok|hk)\s*[:=]?\s*\d/, 'Az építési hely vagy a kertek jelölve vannak.', 'Nem találok feliratot az építési helyről, elő-, oldal- és hátsókertről.'); }],
  ['h-behajto', 'helyszin', 'Csatlakozás a közúthoz, be- és kijárat, az út és a járda burkolata, szélessége, szintje', '5.4 h)', '5.1 k), p)', null],
  ['h-parkolo', 'helyszin', 'Parkolóhelyek, több hely esetén darabszámmal', '5.4 h), i)', '5.1 q)', RJ.parkolo],
  ['h-nulla', 'helyszin', 'A ±0,00 szint abszolút magassága', '5.4 j), 1.4 d)', '5.1 e)', RJ.nulla],
  ['h-terep', 'helyszin', 'Meglévő terep jellemző magasságai (10% felett 1 m-es szintvonal)', '5.4 k)', '5.1 n)', RJ.terepmag],
  ['h-csapadek', 'helyszin', 'A csapadékvíz kezelése, 0,2 m feletti tereprendezés', '5.4 l)', '5.1 o)', RJ.csapadek],

  ['a-eszak', 'alap', 'Északi irány a rajzon vagy a pecsétnél', '5.5 e)', '2.4', RJ.eszak],
  ['a-meret', 'alap', 'Kótázás: befoglaló, szerkezeti és helyiségméretek, nyílászárók tengelye', '5.5 d)', '5.7 c)', RJ.meret],
  ['a-szint', 'alap', 'Minden változó szint kótája', '5.5 d)', '5.7 d)', RJ.szintkota],
  ['a-nyilas', 'alap', 'Nyílászárók szélessége, magassága, parapetje', '5.5 e)', '5.7 c)', null, function (c) { return !c.ok || c.n ('ajto') + c.n ('ablak') > 0; }],
  ['a-lepcso', 'alap', 'Lépcső, rámpa iránya nyíllal, szintje két végén, fokméret, lejtés', '5.5 e)', '5.7 d)', null, function (c) { return !c.ok || c.n ('lepcso') > 0; }],
  ['a-zona', 'alap', 'Helyiségek neve és alapterülete', '5.5 e)', '5.7 i)', RJ.zona],
  ['a-burkolat', 'alap', 'Padlóburkolat minden helyiségben', '5.5 e)', '5.7 i)', null],
  ['a-metszet', 'alap', 'A metszetek helye, törése, nézetiránya', '5.5 e)', '5.7 j)', RJ.metszetjel],
  ['a-terep', 'alap', 'Földszinten a végleges terep, járda, előlépcső', '5.5 e)', '5.7 b)', RJ.terepvonal, RjFoldszint],
  ['a-nulla', 'alap', 'Földszinten a ±0,00 helye és abszolút magassága', '1.4 d)', '5.7 b)', RJ.nulla, RjFoldszint],
  ['a-kemeny', 'alap', 'Égéstermék-elvezetők sorszámmal', '5.5 e)', '5.7 a)', function (c) { return KellSzoveg (c, /kémény|égéstermék/, 'Van kéményre utaló felirat vagy elem.', 'Nem találok feliratot az égéstermék-elvezetőről.'); }, function () { return Kapcs ('egesztermek') === true; }],
  ['a-tuz', 'alap', 'Tűzszakaszhatár, tűzgátlási érték, menekülési útvonal (ha nincs külön tűzvédelmi fejezet)', '5.5 b)', '5.7 g)', null],
  ['a-dilat', 'alap', 'Dilatáció, szerkezeti raszter, nem teljes magasságú szerkezetek, beépített berendezések', '5.5 e)', '5.7 a), e), f)', null],

  ['m-meret', 'metszet', 'Méretvonalak: szerkezeti, magassági méretek, belmagasságok', '5.6 d)', '5.8 a)', RJ.meret],
  ['m-szint', 'metszet', 'Padlók és jellemző elemek szintkótái', '5.6 d)', '5.8 b)', RJ.szintkota],
  ['m-reteg', 'metszet', 'Rétegrendek egyértelmű jelöléssel', '5.6 e)', '5.8 e)', RJ.retegrend],
  ['m-terep', 'metszet', 'Végleges terep és járda', '5.6 e)', '5.8 c)', RJ.terepvonal],
  ['m-szomszed', 'metszet', 'A szomszédos épület alapsíkja mérettel, szintkótával', '5.6 e)', '5.8 b)', null, function () { return Kapcs ('zartsoru') !== false; }],
  ['m-nev', 'metszet', 'Dilatáció, tűzszakaszhatár, helyiségnevek, nézetben látszó szerkezetek', '5.6 e)', '5.8 a), d)', null],

  ['e-meret', 'homlokzat', 'Befoglaló méretek, a fő tömegek alaprajzi és magassági méretei', '5.8 b)', '5.9 g)', RJ.meret],
  ['e-szint', 'homlokzat', 'Fő szintkóták, a terep és a gerinc magassága', '5.8 b), c)', '5.9 b), g)', RJ.szintkota],
  ['e-anyag', 'homlokzat', 'A felületek anyaga, színe jelmagyarázattal vagy felirattal', '5.8 c)', '5.9 c), e)', RJ.anyag],
  ['e-elem', 'homlokzat', 'Nyílászárók, korlátok, árnyékolók, csatornák, reklám, kémény', '5.8 c)', '5.9 a)', null],
  ['e-szomszed', 'homlokzat', 'A csatlakozó szomszédos épületek nézete', '5.8 c)', '5.9', null, function () { return Kapcs ('zartsoru') !== false; }],

  ['u-anyag', 'utca', 'Környező épületek, növényzet, a tervezett homlokzat színezve, anyagmegnevezéssel', '5.8 d)', '–', null],
  ['l-korny', 'latvany', 'A környezet ábrázolásával, 300 DPI felbontással', '5.9 a)', '5.32', null],
  ['t-magas', 'terep', 'A meglévő és a tervezett terep magasságai', '5.7 b)', '5.2', RJ.terepmag],
  ['t-metszet', 'terep', 'Terepmetszet a meglévő és a rendezett állapotról', '5.7 c)', '5.2', function (c) { return KellSzoveg (c, /metszet|szelvény/, 'Van terepmetszet vagy szelvény.', 'Nem találok terepmetszetet.'); }],
  ['t-csapadek', 'terep', 'A csapadékvíz elvezetése, visszatartása', '5.7 c)', '5.2', RJ.csapadek]
];

function RjVizsgal () {
  return Memo ('rjered', function () {
    var ki = [], K = RjKeszlet (), k = RjFazis () === 'k', fej = k ? 'MÉK VII. ' : 'MÉK VI. ', el = (doc.rajz || {}).ok || {};
    function U (cs, az, pont, cim, megj, jog, lapok) { if (cs === 'kor' && pont === 'hiany' && !teljes) pont = 'figy'; var kulcs = cs + '|' + az; ki.push ({ cs: cs, kulcs: kulcs, pont: pont, cim: cim, megj: megj || '', jog: jog, lapok: lapok || null }); }
    var olvasott = K.filter (function (l) { return l.a; }), teljes = olvasott.length === K.length;   // hiányos olvasásból nem lehet hiányt megállapítani
    function Van (fajta, felm) { return olvasott.filter (function (l) { return (!l.seged || fajta === 'latvany' || fajta === 'terkep') && !!l.felm === !!felm && (l.fajtak[fajta] || (NevTipus (l.nev) === fajta && !l.rajzok.length)); }); }
    function Rajzok (fajta) { var o = []; olvasott.forEach (function (l) { if (!l.felm && !l.seged) (l.fajtak[fajta] || []).forEach (function (r) { if (!o.some (function (x) { return r.forras && x.forras === r.forras; })) o.push (r); }); }); return o; }

    // 1. A tervlapok köre
    function Lap (az, cim, fajta, jog, kell) { var n = Van (fajta).length; if (n || kell) U ('kor', az, n ? 'ok' : kell === 'figy' ? 'figy' : 'hiany', cim, n ? n + ' lapon.' : 'Nincs ilyen a vizsgált lapok közt.', jog); }
    if (!k) Lap ('terkep', 'Alaptérkép', 'terkep', 'MÉK VI. 5.2', 'figy');
    Lap ('helyszin', 'Helyszínrajz', 'helyszin', k ? 'MÉK VII. 5.1' : 'MÉK VI. 5.4, 281/2024. 1. m. 3.2.1', 1);
    Lap ('alap', 'Alaprajzok', 'alap', k ? 'MÉK VII. 5.7' : 'MÉK VI. 5.5, 281/2024. 1. m. 3.2.2', 1);
    var szk = Rajzok ('alap').map (function (r) { return r.f ? r.f.szint : null; }), hi = (modell.szintek || []).filter (function (s) { return Zonak ().some (function (z) { return z.szint === s.i; }) && szk.indexOf (s.i) < 0; });
    if (Van ('alap').length && hi.length) U ('kor', 'szintek', 'figy', 'Alaprajz minden eltérő szintről', 'Nincs lapon: ' + hi.map (function (s) { return s.nev || s.i; }).join (', ') + '. Azonos alaprajzú szintek összevonhatók, ha a szintmagasságok jelölve vannak.', k ? 'MÉK VII. 5.7' : 'MÉK VI. 5.5 a)');
    var ms = Rajzok ('metszet'), jel = [];
    U ('kor', 'metszet', ms.length > 1 ? 'ok' : 'hiany', 'Legalább két metszet', ms.length + ' különböző metszet van a lapokon.', k ? 'MÉK VII. 5.8 a)' : 'MÉK VI. 5.6 a), 281/2024. 1. m. 3.2.3');
    if (ms.length > 1) {
      Rajzok ('alap').concat (Rajzok ('helyszin')).forEach (function (r) { if (r.f) r.f.jelek.forEach (function (j) { if ((j.dx || j.dy) && ms.some (function (m) { return m.f && j.jel && (m.f.nev === j.jel || m.f.nev.split (/[^\wÁÉÍÓÖŐÚÜŰáéíóöőúüű]+/).indexOf (j.jel) >= 0 || m.f.nev.indexOf (j.jel + ' ') === 0); }) && !jel.some (function (x) { return x.jel === j.jel && x.nev === j.nev; })) jel.push (j); }); });
      var szog = jel.map (function (j) { return (Math.atan2 (j.dy, j.dx) * 180 / Math.PI + 360) % 180; }), kul = 0;
      szog.forEach (function (a) { szog.forEach (function (b) { var d = Math.abs (a - b); kul = Math.max (kul, Math.min (d, 180 - d)); }); });
      U ('kor', 'metszetszog', jel.length < 2 ? 'figy' : kul > 10 ? 'ok' : 'hiany', 'A két metszet egymással szöget zár be', jel.length < 2 ? 'A metszetvonalak irányát nem tudtam a lapokhoz kötni, nézd meg.' : kul > 10 ? 'A legnagyobb bezárt szög ' + F (kul, 0) + '°.' : 'Minden metszetvonal párhuzamos.', k ? 'MÉK VII. 5.8 a)' : 'MÉK VI. 5.6 a)');
    }
    var hs = Rajzok ('homlokzat').length;
    U ('kor', 'homlokzat', hs > 3 || (hs && Kapcs ('zartsoru') === true) ? 'ok' : hs ? 'figy' : 'hiany', 'Homlokzat minden jellemző nézetről', hs + ' különböző homlokzat van a lapokon.', k ? 'MÉK VII. 5.9' : 'MÉK VI. 5.8 c), 281/2024. 1. m. 3.2.5');
    if (Kapcs ('zartsoru') === true && !k) Lap ('utca', 'Utcakép a szomszédos épületekkel', 'utca', 'MÉK VI. 5.8 d), 281/2024. 1. m. 3.3.1', 1);
    if (!k && !Van ('utca').length) Lap ('latvany', 'Látványterv vagy utcakép', 'latvany', '281/2024. 1. m. 3.3, MÉK VI. 5.9', 'figy');
    if (Kapcs ('terep') === true) Lap ('terep', 'Tereprendezési terv (0,5 m feletti tereprendezés)', 'terep', k ? 'MÉK VII. 5.2' : 'MÉK VI. 5.7, 281/2024. 1. m. 3.2.4', 1);
    if (Kapcs ('bovites') === true) {
      var fl = [['helyszin', 'helyszínrajz'], ['alap', 'alaprajz'], ['metszet', 'két metszet'], ['homlokzat', 'homlokzat']].filter (function (x) { var n = 0; olvasott.forEach (function (l) { if (l.felm) n += (l.fajtak[x[0]] || []).length; }); return n < (x[0] === 'metszet' ? 2 : 1); }).map (function (x) { return x[1]; });
      U ('kor', 'felmeres', fl.length ? 'hiany' : 'ok', 'Felmérési tervek a meglévő állapotról', fl.length ? 'Hiányzik: ' + fl.join (', ') + '. A lap nevében legyen benne: felmérés, meglévő vagy bontás.' : 'Megvan minden rajzfajta.', k ? 'MÉK VII. 5.5' : 'MÉK VI. 5.10 a), 281/2024. 1. m. 3.2.6');
    }
    if (k) { var tn = K.map (function (l) { return l.nev.toLowerCase (); }).join ('\n'); [['lepcso', 'Lépcsőterv (1,5 m feletti szintkülönbségnél)', /lépcső/, '5.10', SzintAdat ().db > 1], ['konszig', 'Konszignációk', /konszig|kimutatás/, '5.16', true], ['csomopont', 'Részletrajzok, csomópontok', /csomópont|részlet/, '5.15', true], ['teto', 'Tetőfelülnézet', /tető/, '5.12, 5.17', true]].forEach (function (x) { if (x[4]) U ('kor', x[0], x[2].test (tn) ? 'ok' : 'figy', x[1], x[2].test (tn) ? 'Van ilyen nevű lap.' : 'Nincs ilyen nevű lap a vizsgáltak közt.', 'MÉK VII. ' + x[3]); }); }
    K.filter (function (l) { return !l.a; }).forEach (function (l) { U ('kor', 'olv' + l.kulcs, 'figy', l.cim, 'Ezt a lapot nem tudtam beolvasni. Frissíts a modellből.', ''); });

    // 2. Tervpecsét: az azonos hiányok egy sorban
    var pj = k ? 'MÉK VII. 2.3' : 'MÉK VI. 1.3 c)', cs = {}, ures = [];
    var mezok = [['az építés helye', [A ('cim')]], ['a helyrajzi szám', [A ('hrsz')]], ['az épület vagy a terv neve', [A ('epulet'), A ('targy')]], ['az építési tevékenység', [A ('tevekenyseg'), A ('targy')]], ['az építtető neve', [A ('epitteto')]], ['a tervező cég neve', [A ('ceg')]], ['a cég kamarai száma', [A ('ceg_kamara')]], ['a felelős tervező neve', [(Tervezo ('t_felelos') || {}).nev]], ['a felelős tervező jogosultsági száma', [(Tervezo ('t_felelos') || {}).jog]]];
    mezok.forEach (function (m) { m[1] = m[1].map (function (v) { return Tomor (v).replace (/^(hrsz|x+|\?+)$/, ''); }).filter (Boolean); if (!m[1].length) ures.push (m[0]); });
    if (ures.length) U ('pecset', 'ures', 'figy', 'Kitöltetlen adat', 'A projekt adatlapján nincs megadva: ' + ures.join (', ') + '.', pj);
    olvasott.forEach (function (l) {
      var t = Tomor (l.lapsz.join (' ')), nyers = l.lapsz.join ('\n'), h = mezok.filter (function (m) { return m[1].length && !m[1].some (function (v) { return t.indexOf (v) >= 0; }); }).map (function (m) { return m[0]; });
      if (t.indexOf (Tomor (l.nev)) < 0 && !/LAYOUT.?NAME|LAYOUTTITLE|#\s*tervlap\s*nev/i.test (l.kulcsok)) h.push ('a tervlap megnevezése');
      if (l.id && t.indexOf (Tomor (l.id)) < 0 && !/LAYOUT.?(ID|NUMBER)|#\s*tlapid|#\s*tervlap\s*(sorsz|szám|azon)|#\s*tlap/i.test (l.kulcsok)) h.push ('a tervlap száma');
      if (!/20\d\d\s*[.\-\/]\s*(\d|jan|feb|már|ápr|máj|jún|júl|aug|sze|okt|nov|dec)|#\s*(dátum|kelt)/i.test (nyers)) h.push ('a kibocsátás dátuma');
      if (l.rajzok.length && !/1\s*:\s*\d+/.test (nyers) && !/SCALE|1\s*:\s*#|#\s*(lépték|méretarány)/i.test (l.kulcsok)) h.push ('a méretarány');
      if (h.length) (cs[h.join (', ')] = cs[h.join (', ')] || []).push (l);
    });
    Object.keys (cs).forEach (function (h) { U ('pecset', h, 'figy', cs[h].length === olvasott.length ? 'Minden lapon' : cs[h].length === 1 ? cs[h][0].cim : cs[h].length + ' lapon', 'Nem találom a pecsétben: ' + h + '.', pj, cs[h].length === olvasott.length || cs[h].length === 1 ? null : cs[h].map (function (l) { return l.cim; })); });
    if (olvasott.length && !Object.keys (cs).length) U ('pecset', 'ok', 'ok', 'Tervpecsét', 'A kötelező adatok, amelyek az adatlapon ki vannak töltve, minden lapon megvannak.', pj);
    U ('pecset', 'modjel', 'szem', 'Módosítás esetén a módosított szám, a módosítás jele és dátuma', '', pj);

    // 3. Laponként
    olvasott.forEach (function (l) {
      if (l.felm) return;
      if (l.seged) { l.rajzok.forEach (function (r, i) { if (r.torolt || r.hiv === 'megszakadt') U ('l:' + l.kulcs, 'link' + i, 'hiany', 'Megszakadt hivatkozás', '„' + (r.nev || (i + 1) + '. rajz') + '” forrásnézete már nincs meg, a rajz nem frissül.', ''); }); return; }
      var cs = 'l:' + l.kulcs, vanSz = {};
      (l.lapsz.join ('\n').match (/1\s*:\s*\d+/g) || []).forEach (function (x) { vanSz[+x.split (':')[1]] = 1; });
      if (!l.rajzok.length) { U (cs, 'ures', 'figy', 'Nincs rajz a lapon', 'A lapon nem találtam elhelyezett rajzot.', ''); return; }
      l.rajzok.forEach (function (r, i) {
        var n = r.nev || (r.f && r.f.nev) || (i + 1) + '. rajz';
        if (r.torolt || r.hiv === 'megszakadt') U (cs, 'link' + i, 'hiany', 'Megszakadt hivatkozás', '„' + n + '” forrásnézete már nincs meg, a rajz nem frissül.', '');
        if (/^(kep|pdf)$/.test (r.hiv) && /^(helyszin|alap|metszet|homlokzat|terep)$/.test (r.fajta)) U (cs, 'kep' + i, 'figy', 'Nem az Archicadből jön', '„' + n + '” ' + (r.hiv === 'pdf' ? 'PDF' : 'kép') + '. A tervlapnak vektorosnak kell lennie, a képek felbontása 300 DPI.', 'MÉK VI. 1.2 b)');
      });
      Object.keys (l.fajtak).forEach (function (fj) {
        var rl = l.fajtak[fj], c = RjTart (l, rl), lp = RjLeptek (fj, k), m = {};
        var lt = Math.max.apply (null, rl.map (function (r) { return r.t; })); rl.forEach (function (r) { if (r.m >= 0.5 && r.t >= lt * 0.4) m[Math.round (r.m)] = 1; }); m = Object.keys (m).map (Number);
        var ur = rl.filter (function (r) { return !(r.m >= 0.5) && !r.torolt && !/^(kep|pdf)$/.test (r.hiv || ''); }); if (lp && ur.length) U (cs, fj + '-uresrajz', 'figy', 'Üres rajz', ur.map (function (r) { return '„' + (r.nev || (r.f && r.f.nev) || RJ_TIPUS[fj]) + '”'; }).join (', ') + ': nincs tartalma vagy méretaránya. Frissítsd a rajzot, vagy vedd le a lapról.', '');
        if (lp && m.length) {
          var rossz = m.filter (function (x) { return lp.max ? x > lp.max : lp.jo.indexOf (x) < 0; });
          U (cs, fj + '-leptek', rossz.length ? (lp.kell ? 'hiany' : 'figy') : 'ok', RJ_TIPUS[fj] + ' méretaránya', (rossz.length ? 'Most ' : '') + (rossz.length ? rossz : m).map (function (x) { return '1:' + x; }).join (', ') + (rossz.length ? ', ' + (lp.kell ? 'kell' : 'javasolt') + ': ' + lp.sz : '') + '.', fej + (k ? { alap: '5.7 a)', metszet: '5.8 a)', homlokzat: '5.9 a)' } : { helyszin: '5.4', alap: '5.5 a)', metszet: '5.6 b)', homlokzat: '5.8 a)', terep: '5.7' })[fj]);
        }
        var elt = m.filter (function (x) { return !vanSz[x]; });
        if (fj !== 'latvany' && elt.length && Object.keys (vanSz).length && !/SCALE|1\s*:\s*#|#\s*(lépték|méretarány)/i.test (l.kulcsok)) U (cs, fj + '-felirt', 'hiany', 'A felírt méretarány nem egyezik', 'A rajz 1:' + elt.join (', 1:') + ', a lapon 1:' + Object.keys (vanSz).join (', 1:') + ' áll.', k ? 'MÉK VII. 2.3' : 'MÉK VI. 1.3 c)');
        RJ_SZABALY.forEach (function (s) {
          if (s[1] !== fj || (k && s[4] === '–') || (s[6] && !s[6] (c))) return;
          var e = s[5] ? s[5] (c) : ['szem', '']; U (cs, s[0], e[0], s[2], e[1], fej + (k ? s[4] : s[3]));
        });
      });
    });
    if (!k) { // a metszet, a homlokzat és az alaprajz egyforma léptékű
      var lm = {}; ['alap', 'metszet', 'homlokzat'].forEach (function (f) { Rajzok (f).forEach (function (r) { if (r.m >= 0.5) lm[Math.round (r.m)] = 1; }); });
      if (Object.keys (lm).length > 1) U ('kor', 'azonos', 'figy', 'Az alaprajz, a metszet és a homlokzat azonos léptékű', 'Most vegyesen: ' + Object.keys (lm).map (function (x) { return '1:' + x; }).join (', ') + '.', 'MÉK VI. 5.6 b), 5.8 a)');
    }
    // Az elfogadás addig él, amíg a megállapítás szövege nem változik
    ki.forEach (function (x) { if (x.pont !== 'ok' && el[x.kulcs] === (x.megj || '-')) { x.eredeti = x.pont; x.pont = 'ok'; x.kezi = true; } });
    return ki;
  });
}
function RjDb () { return RjVizsgal ().filter (function (x) { return x.pont === 'hiany' || x.pont === 'figy'; }).length; }

// Laponként olvas, közben az Archicad használható marad. A már beolvasott nézeteket nem kéri újra.
function RjIndit () {
  if (!window.MLE.Rajzlapok) return Promise.resolve ();
  var futas = ++rjAll.futas, l = RjLapok (), i = 0, uj = { lapok: [], forrasok: {} };
  rjAll.fut = true; rjAll.uzenet = ''; rjAll.halad = ''; if (akt === 'rajz') SzerkRajz ();
  function Kov () {
    if (futas !== rjAll.futas || i >= l.length) return Promise.resolve ();
    rjAll.halad = (i + 1) + ' / ' + l.length + ' lap: ' + l[i].sor[1]; if ($ ('rjHalad')) $ ('rjHalad').textContent = rjAll.halad;
    return Szunet ().then (function () { return window.MLE.Rajzlapok ([l[i].kulcs].concat (Object.keys (uj.forrasok).map (function (x) { return '!' + x; })).join ('\n')); }).then (function (j) {
      j = JSON.parse (j); uj.lapok = uj.lapok.concat (j.lapok); Object.keys (j.forrasok).forEach (function (k) { if (!uj.forrasok[k]) uj.forrasok[k] = j.forrasok[k]; }); i++;
      return Kov ();
    });
  }
  return Kov ().then (function () { if (futas !== rjAll.futas) return; rajzAdat = uj; rjAll.ideje = new Date ().toISOString (); MemoTorol (); })
    .catch (function () { if (futas === rjAll.futas) rjAll.uzenet = 'A tervlapok tartalma nem olvasható.'; })
    .then (function () { if (futas !== rjAll.futas) return; rjAll.fut = false; if (akt === 'rajz') SzerkRajz (); FulRajz (); });
}

// --- Felület -------------------------------------------------------------------------------
function RjSor (x) {
  var szem = x.pont === 'szem';
  return '<div class="ell' + (szem ? ' szem' : '') + '">' + (szem || (x.kezi && x.eredeti === 'szem') ? '<input type="checkbox" data-m="rjok" data-k="' + Esc (x.kulcs) + '"' + (x.kezi ? ' checked' : '') + ' aria-label="Megnéztem: ' + Esc (x.cim) + '">' : '<span class="pont ' + x.pont + '"></span>') +
    '<div class="b">' + (szem || x.eredeti === 'szem' ? Esc (x.cim) : '<b>' + Esc (x.cim) + '</b>') + (x.megj ? ' ' + Esc (x.megj) : '') + ' <span class="halv">' + Esc (x.jog) + '</span>' + (x.lapok ? '<div class="halv">' + Esc (x.lapok.join ('; ')) + '</div>' : '') + '</div>' +
    (szem || x.eredeti === 'szem' ? '' : x.kezi ? '<button class="link" data-m="rjvissza" data-k="' + Esc (x.kulcs) + '">elfogadva, visszavonás</button>' : x.pont === 'ok' ? '' : '<button data-m="rjelfogad" data-k="' + Esc (x.kulcs) + '">Rendben van</button>') + '</div>';
}
function RjCsoport (cim, l, kulcs) {
  var baj = l.filter (function (x) { return x.pont === 'hiany' || x.pont === 'figy'; }).sort (function (a, b) { return (b.pont === 'hiany') - (a.pont === 'hiany'); }), szem = l.filter (function (x) { return x.pont === 'szem'; }), jo = l.filter (function (x) { return x.pont === 'ok'; });
  function Resz (n, r) { return r.length ? '<details' + (rjAll.nyit[kulcs + n] ? ' open' : '') + ' data-rj="' + Esc (kulcs + n) + '"><summary>' + n + ' (' + r.length + ')</summary>' + r.map (RjSor).join ('') + '</details>' : ''; }
  // egy lap egy sor: eltérés, szemmel nézendő, rendben; az eltéréses nyitva indul
  var hi = baj.filter (function (x) { return x.pont === 'hiany'; }).length, db = [baj.length ? '<span class="valassz">' + baj.length + ' eltérés</span>' : '', szem.length ? szem.length + ' szemmel nézendő' : '', jo.length + ' rendben'].filter (Boolean).join (' · ');
  return [baj.length, '<div class="rj">' + Nyilo ('rj' + kulcs, '<span class="pont ' + (hi ? 'hiany' : baj.length ? 'figy' : 'ok') + '" style="display:inline-block;margin-right:7px"></span>' + Esc (cim), db, baj.map (RjSor).join ('') + Resz ('Szemmel nézd meg', szem) + (keszRejt () ? '' : Resz ('Rendben', jo)), !!baj.length) + '</div>', szem.length];
}
function RjSzerk () {
  var m = TervMappa (), f = RjFazis (), h = Fejlec ('Tervlapok', 'A rajzok tartalma és a pecsét a kamarai szabályzat szerint.', 'Alapja: Magyar Építész Kamara, A tervdokumentációk tartalmi és formai követelményei I., hatályos 2025. június 1-től. Csak olvas, a terven nem módosít. Segédlet, a tervező felelősségét nem váltja ki.') +
    '<div class="gsor"><span class="vag"><button data-m="rjfazis" data-k="e" class="' + (f === 'e' ? 'akt' : '') + '">Engedélyezési terv</button><button data-m="rjfazis" data-k="k" class="' + (f === 'k' ? 'akt' : '') + '">Kiviteli terv</button></span><button data-m="rjujra">Újrafuttatás</button><span class="halv">' + (m ? 'Vizsgált mappa: ' + Esc (m.nev) + ', ' + RjLapok ().length + ' lap. ' : '') + '</span><button class="link" data-m="lap" data-l="tervjegyzek">Másik mappa, lapok kihagyása</button></div>' + (rjAll.uzenet ? '<div class="uzi figy">' + Esc (rjAll.uzenet) + '</div>' : '');
  if (!RjLapok ().length) return h + '<div class="uzi">Nincs vizsgálható tervlap. A Műleírás „Tervlapok jegyzéke” fejezetében válaszd ki a tervlapok mappáját.</div>';
  if (!window.MLE.Rajzlapok) return h;
  if (rjAll.fut || !rajzAdat) return h + (rjAll.uzenet ? '' : '<p>A tervlapok olvasása: <span id="rjHalad">' + Esc (rjAll.halad) + '</span></p>');
  var l = RjVizsgal (), C = function (cs) { return l.filter (function (x) { return x.cs === cs; }); };
  var g = [RjCsoport ('Megvan-e minden rajz', C ('kor'), 'kor'), RjCsoport ('Tervpecsét', C ('pecset'), 'pecset')];
  RjKeszlet ().forEach (function (x) { var r = C ('l:' + x.kulcs); if (r.length) g.push (RjCsoport (x.cim, r, x.kulcs)); });
  var ba = g.filter (function (x) { return x[0]; }), jo = g.filter (function (x) { return !x[0]; }), T = function (x) { return x[1]; };
  h = h.replace ('<!--kesz-->', KeszKapcs (l.filter (function (x) { return x.pont === 'ok'; }).length));
  if (keszRejt ()) jo = jo.filter (function (x) { return x[2]; });
  h += (ba.length ? '<h2>Eltérés · ' + ba.length + '</h2>' + ba.map (T).join ('') : '') + (jo.length ? '<h2>' + (keszRejt () ? 'Szemmel nézendő · ' : 'Gépi vizsgálatnál nincs eltérés · ') + jo.length + '</h2>' + jo.map (T).join ('') : '');
  return h + '<div class="halv" style="margin-top:12px">Piros: hiányzik vagy eltér. Sárga: nem találom, nézd meg. A program a látható fóliákon lévő méretvonalakat, szintkótákat, zónákat, feliratokat és a tárgyak nevét keresi. A PDF-ként vagy képként betett rajzba nem lát bele.</div>';
}
function RjElfogad (kulcs, be) {
  var x = RjVizsgal ().filter (function (y) { return y.kulcs === kulcs; })[0]; if (!x) return;
  doc.rajz = doc.rajz || {}; doc.rajz.ok = doc.rajz.ok || {};
  if (be) doc.rajz.ok[kulcs] = x.megj || '-'; else delete doc.rajz.ok[kulcs];
  tvTart = true; var s = $ ('szerk'), y = s.scrollTop; Valtozas (true); s.scrollTop = y; tvTart = false;
}
