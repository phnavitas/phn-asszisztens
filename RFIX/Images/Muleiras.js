// PHN Műleírás – szerkesztő. Az adatot és a tárolást az MLE objektum (C++) adja.
'use strict';

var modell = { info: [], tervlapok: [], retegrendek: [], egyszeruek: [], rszovegek: [], helyszin: [], zonak: [], szintek: [], szamitas: {}, targyak: [] };
var doc = null, projekt = 0, akt = 'adatlap', sablon = { szovegek: {}, logo: '' };
var mentesIdo = null, tiltva = false, valtozott = false;

// --- Apróságok --------------------------------------------------------------------
function $ (id) { return document.getElementById (id); }
function Esc (t) { return String (t == null ? '' : t).replace (/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function Szam (t) {
  if (typeof t === 'number') return t;
  var s = String (t == null ? '' : t).replace (/[\s\u00a0]/g, '');
  if (s.indexOf (',') >= 0) s = s.replace (/\./g, '').replace (',', '.');
  var m = s.match (/^[^\d\-]*(-?\d+(\.\d+)?)/);
  return m ? parseFloat (m[1]) : NaN;
}
function F (n, tized) { return isFinite (n) ? n.toLocaleString ('hu-HU', { minimumFractionDigits: tized == null ? 2 : tized, maximumFractionDigits: tized == null ? 2 : tized, useGrouping: 'always' }) : ''; }
function Rendez (a, b) { return String (a).localeCompare (String (b), 'hu', { numeric: true }); }
function Def (id) { return FEJEZETEK.filter (function (f) { return f.id === id; })[0] || null; }
function Klon (o) { return JSON.parse (JSON.stringify (o)); }
function Ma () { return new Date ().toLocaleDateString ('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' }); }
function Cm (m) { if (m > 0 && m < 0.00995) return F (m * 1000, 1).replace (/,0$/, '') + ' mm'; return F (m * 100, 1).replace (/,0$/, '') + ' cm'; }
function Hanyzik (t) { return '[' + t + ']'; }

var HIBAK = {
  hibas: 'Hibás adat.', masik_projekt: 'Közben másik projekt nyílt meg, ezért nem mentettem bele.', memoria: 'Kevés a memória a mentéshez.',
  info_iras: 'A Projektinfó írása nem sikerült: @. Teamworkben előbb le kell foglalni a Projektinfót.',
  tarolas: 'A projektbe mentés nem sikerült (hibakód: @).', ablak: 'Ebből az ablakból nem készíthető kép. Válts a 3D ablakra, és próbáld újra.',
  fajl_iras: 'A fájl nem írható. Lehet, hogy meg van nyitva.'
};
function Hiba (h) {
  if (!h || h.charAt (0) !== '#') return h || '';
  var r = h.substring (1).split ('|');
  return (HIBAK[r[0]] || r[0]).replace ('@', r[1] || '');
}
function Allapot (t, hiba) { var a = $ ('allapot'); a.textContent = t; a.className = hiba ? 'hiba' : ''; }

// --- Dokumentum ---------------------------------------------------------------------
function UjDoc () {
  var d = { v: 3, pi: {}, adat: {}, kapcs: {}, sorrend: FEJEZETEK.map (function (f) { return f.id; }), fej: {},
    stilus: { betu: 'Calibri', meret: 11, szin: '#2f6f4f', sorkoz: 1.15, sorkizart: true, jog: true, fejlec: true, cimlap: 'kepes' } };
  Kiegeszit (d);
  return d;
}
// Hiányzó fejezetek, mezők pótlása (új bővítményverzió új fejezetei is bekerülnek)
function Kiegeszit (d) {
  MemoTorol ();
  if (!(d.v >= 2)) Atalakit (d);
  d.pi = d.pi || {};
  if (!(d.v >= 3)) { AdatAtvetel (d); d.v = 3; }
  FEJEZETEK.forEach (function (f, i) {
    if (!d.fej[f.id]) {
      var s = { szoveg: f.alap != null ? f.alap : f.sablonok ? f.sablonok[0][1] : '' };
      if (!Feltetes (f)) s.be = f.be;
      if (f.tabla) s.sorok = Klon (f.tabla.sorok);
      d.fej[f.id] = s;
    }
    if (d.sorrend.indexOf (f.id) < 0) {
      var elozo = i > 0 ? d.sorrend.indexOf (FEJEZETEK[i - 1].id) : -1;
      d.sorrend.splice (elozo + 1, 0, f.id);
    }
  });
  d.sorrend = d.sorrend.filter (function (id) { return Def (id) || (d.fej[id] && d.fej[id].sajat); });
}
// Feltételhez kötött fejezet, amely alapból nincs benne: a feltétel magától beteszi, amíg a pipát kézzel nem állítják
function Feltetes (f) { return typeof f.kot === 'string' && !f.be; }
// 0.7.0-ban mentett dokumentum átvétele. Amit a felhasználó átírt, az marad.
function Atalakit (d) {
  var f = d.fej || {}, k = d.kapcs || {}, x;
  if (k.eljaras) { d.adat.eljaras = k.eljaras; delete k.eljaras; }
  Object.keys (k).forEach (function (i) { if (!k[i]) delete k[i]; });
  FEJEZETEK.forEach (function (def) { if (Feltetes (def) && f[def.id] && !f[def.id].be) delete f[def.id].be; });
  Object.keys (REGI_SZOVEG).forEach (function (id) {
    var st = f[id]; if (!st) return;
    var r = REGI_SZOVEG[id].filter (function (y) { return y[0] === st.szoveg; })[0];
    if (r) { st.szoveg = r[1]; st.kerd = Object.assign ({}, r[2], st.kerd); } else if (st.szoveg) st.regi = true;
  });
  if ((x = f.ertek) && x.sorok && x.sorok.length === 1 && !x.sorok[0].nev && !x.sorok[0].m) delete x.sorok;
  if ((x = f.kozlekedes)) {
    var ps = (x.sorok || []).filter (function (y) { return y[0] || y[2]; });
    if (ps.length) x.kezi = ps; else if (x.szukseges) x.kezi = [['Összes rendeltetés', '', x.szukseges]];
    delete x.sorok; delete x.szukseges;
  }
  if ((x = f.helyisegek) && x.egyseg) {
    x.tipus = {}; Object.keys (x.egyseg).forEach (function (i) { x.tipus[i] = !x.egyseg[i] ? 'kozos' : /^Ü/i.test (i) ? 'uzlet' : 'lakas'; });
    delete x.egyseg;
  }
  d.v = 2;
}
// Új projekthez: a projektre adott válaszok, méretek, képek törlése. Megmarad a stílus, a fejezetek sorrendje,
// címe, be- és kikapcsolása, az átírt szöveg és a saját fejezet.
var elozoDoc = null, torlesKerd = '';
function ValaszTorles (mindent) {
  elozoDoc = Klon (doc);
  if (mindent) { var st = doc.stilus; doc = UjDoc (); doc.stilus = st; }
  else {
    var fej = {};
    Object.keys (doc.fej).forEach (function (id) {
      var r = doc.fej[id], f = FDef (id), n = {};
      ['be', 'cim', 'szoveg', 'szak', 'mappa', 'forras', 'egyhasab', 'lapki'].forEach (function (k) { if (r[k] != null) n[k] = r[k]; });
      if (r.sajat === true) n.sajat = true;
      if (r.at != null && r.at === r.szoveg) { n.szoveg = f.alap != null ? f.alap : f.sablonok ? f.sablonok[0][1] : ''; if (f.id === 'csapadek') n.be = f.be; }      // az Architoolsból jött
      if (f.tabla) n.sorok = Klon (f.tabla.sorok);
      if (Array.isArray (r.mezok)) n.mezok = r.mezok.map (function (m) { return [m[0], '']; });
      fej[id] = n;
    });
    doc.fej = fej; doc.adat = {}; doc.kapcs = {}; doc.pi = {}; delete doc.architools; delete doc.tervell; delete doc.rajz;
    Kiegeszit (doc);
  }
  at.id = ''; at.adat = null; at.ki = {};
}
function TorlesDoboz () {
  return '<h2>Új projekt</h2>' + (torlesKerd
    ? '<div class="uzi figy">' + (torlesKerd === 'mind' ? 'Minden visszaáll a gyári műleírásra, az átírt szövegeid is. Csak a stílus marad.' : 'Törlődnek a válaszok, a kézzel beírt adatok és táblázatok, a rétegrendek kézi módosításai és a képek. A szövegeid, a fejezetek és a stílus maradnak.') + '</div><div class="gsor"><button class="fo" data-m="torlesigen">Törlés</button><button data-m="torlesnem">Mégse</button></div>'
    : '<div class="gsor"><button data-m="torles" data-k="valasz">Válaszok törlése</button><button data-m="torles" data-k="mind">Teljes alaphelyzet</button>' + (elozoDoc ? '<button data-m="torlesvissza">Visszavonás</button>' : '') + '</div><div class="halv">Sablonból indított projekthez. A Projektinfó adatait nem törli, azokat a Projekt adatlapon írd át.</div>');
}
function FDef (id) { return Def (id) || { id: id, cim: 'Új fejezet', hely: 'leiras', tipus: 'szoveg', kot: false, jog: [], sajat: true }; }
function St (id) { return doc.fej[id]; }
function Cim (id) { return St (id).cim || FDef (id).cim; }
function Kotelezo (f) { return f.kot === true || (typeof f.kot === 'string' && Kapcs (f.kot) === true); }

// --- Projektinfó: tárolt érték és mentésre váró módosítás (doc.pi) --------------------
function InfoSor (az) { return modell.info.filter (function (s) { return String (s[1]).replace (/[<>]/g, '') === az || s[0] === az; })[0] || null; }
function Tiszta (t) { var e = String (t == null ? '' : t).replace (/\r\n?|\n/g, '\r').trim (); return e === '-' || e === '–' ? '' : e; }
function InfoTarolt (az) { var s = InfoSor (az); return s ? Tiszta (s[2]) : ''; }
function InfoMost (az) { var p = doc.pi[az]; return p != null ? p : InfoTarolt (az); }
function InfoBeir (az, ertek) { MemoTorol (); var e = Tiszta (ertek); if (e === InfoTarolt (az)) delete doc.pi[az]; else doc.pi[az] = e; }
function PiLista () { return Object.keys (doc.pi).filter (function (az) { return doc.pi[az] !== InfoTarolt (az); }); }
// Az ADATMEZOK közül melyik írható a Projektinfóba; ezekhez nem tartozik külön műleírás-érték
function InfoAz (kulcs) {
  var m = ADATMEZOK.filter (function (x) { return x[0] === kulcs; })[0], az = m && m[2][0];
  return az && kulcs !== 'egysegek' && ADATLAP.some (function (g) { return g.mezok.some (function (x) { return x[0] === az; }); }) ? az : null;
}
// Korábbi változatban csak a műleírásban felülírt adat: mentésre váró módosítás lesz belőle
function AdatAtvetel (d) {
  Object.keys (d.adat).forEach (function (k) {
    var az = InfoAz (k); if (!az) return;
    if (d.adat[k] && d.pi[az] == null) d.pi[az] = Tiszta (k.indexOf ('t_') === 0 ? String (d.adat[k]).replace (/\s+\/\s+/, '\r') : d.adat[k]);
    delete d.adat[k];
  });
}
function InfoMent () {
  var l = [], cimek = { SITEFULLADDRESS: 'SITE', CLIENTFULLADDRESS: 'CLIENT' };
  function Tesz (az, ertek) { var s = InfoSor (az); if (s) l.push ([s[1], s[0], ertek]); else if (!/^[A-Z_\d]+$/.test (az) || az.length < 4) l.push (['', az, ertek]); }
  PiLista ().forEach (function (az) {
    var c = cimek[az], v = doc.pi[az];
    if (!c) { Tesz (az, v); return; }
    // a teljes cím számított mező: az első címsorba kerül, a többi részcím kiürül
    Tesz (c + 'ADDRESS1', v);
    ['ADDRESS2', 'ADDRESS3', 'POSTBOX', 'CITY', 'STATE', 'POSTCODE', 'COUNTRY'].forEach (function (r) { if (InfoTarolt (c + r)) Tesz (c + r, ''); });
  });
  if (!l.length) return Promise.resolve ();
  Allapot ('Mentés a Projektinfóba…');
  return window.MLE.InfoMentes (projekt + '\n' + JSON.stringify (l)).then (function (h) {
    return ModellBetolt ().then (function () {
      Object.keys (doc.pi).forEach (function (az) { if (doc.pi[az] === InfoTarolt (az)) delete doc.pi[az]; });
      Valtozas (true);
      return Ment ().then (function () {
        var m = PiLista ().length;
        if (h) Allapot (Hiba (h), true); else if (m) Allapot (m + ' adatot az Archicad nem vett át.', true); else Allapot ('A Projektinfó frissült, a tervlapok innen veszik az adatot. Mentsd el a projektet is.');
      });
    });
  });
}
// --- Szakági tervezők listája: ezen a gépen tárolt + (ha össze van kötve) a Tervlogból ------
var tervlogTerv = { osszekotve: false, tamogatja: false, lista: [] };
function SzakKulcs (t) { var s = String (t || '').trim (), x = SZAKTERV.filter (function (y) { return y[2] && y[2].test (s); })[0]; return x ? x[0] : 'egyeb'; }
function TervezokBetolt () {
  if (!window.MLE.Tervezok) return Promise.resolve ();
  return window.MLE.Tervezok ().then (function (j) { try { var t = JSON.parse (j); if (t && Array.isArray (t.lista)) tervlogTerv = t; } catch (e) { /* marad az előző */ } });
}
// Lekéri a Tervlogból, és megvárja, míg a kérés véget ér
function TervezokFriss () {
  if (!tervlogTerv.osszekotve || !window.MLE.TervezokFrissitese) return Promise.resolve (false);
  var elozo = tervlogTerv.szam || 0, n = 0;
  return window.MLE.TervezokFrissitese ().then (function Var () {
    return new Promise (function (k) { setTimeout (k, 700); }).then (TervezokBetolt).then (function () { return (tervlogTerv.szam || 0) !== elozo ? true : ++n < 20 ? Var () : false; });
  });
}
function HelyiTerv () { if (!Array.isArray (sablon.tervezok)) sablon.tervezok = []; return sablon.tervezok; }
function NevKulcs (n) { return String (n || '').toLowerCase ().replace (/\s+/g, ' ').trim (); }
// { szak, nev, jog, ceg, cim, email, tel, tervlog, projekt: ehhez a projekthez van rendelve }
function TervezoTar () {
  var van = {}, l = [];
  tervlogTerv.lista.forEach (function (sz) {
    (sz.tervezok || []).forEach (function (t) {
      if (t.nev) l.push ({ szak: SzakKulcs (sz.szakag), szakNev: sz.szakag || '', nev: t.nev, jog: t.kamarai_szam || '', ceg: t.ceg || '', cim: t.cim || '', email: t.email || '', tel: t.telefon || '', tervlog: true, projekt: !!t.kivalasztott, elso: !!t.alapertelmezett });
    });
  });
  l.forEach (function (t) { van[t.szak + '|' + NevKulcs (t.nev)] = t; });
  HelyiTerv ().forEach (function (t, i) {
    var m = van[t.szak + '|' + NevKulcs (t.nev)];
    // a Tervlogban lévőnél a helyi adat csak a hiányzó mezőket pótolja
    if (m) ['jog', 'ceg', 'cim', 'email', 'tel'].forEach (function (k) { if (!m[k]) m[k] = t[k] || ''; });
    else if (t.nev) l.push (Object.assign ({ i: i }, t));
  });
  return l.sort (function (a, b) { return (b.projekt ? 2 : b.elso ? 1 : 0) - (a.projekt ? 2 : a.elso ? 1 : 0) || Rendez (a.nev, b.nev); });
}
function SzakMezo (az) { return SZAKTERV.filter (function (x) { return x[3].indexOf (az) >= 0; })[0]; }
function TervezoKeres (nev) { var k = NevKulcs (nev); return TervezoTar ().filter (function (t) { return NevKulcs (t.nev) === k; })[0] || null; }
function TervezoValaszto (az) {
  var sz = SzakMezo (az); if (!sz) return '';
  var l = TervezoTar ().filter (function (t) { return t.szak === sz[0]; }), r = InfoMost (az).split ('\r');
  return '<select class="nyil" data-m="tervval" data-k="' + Esc (az) + '" title="Választás a listából" aria-label="Tervező választása a listából"' + (l.length ? '' : ' disabled') + '><option value="">' + (l.length ? 'Válassz…' : 'Üres a lista') + '</option>' +
    l.map (function (t) { return '<option value="' + Esc (t.nev + '\r' + t.jog) + '">' + (t.projekt ? '★ ' : '') + Esc ([t.nev, t.jog, t.ceg].filter (Boolean).join (', ')) + '</option>'; }).join ('') + '</select>' +
    (r[0] && !l.some (function (t) { return NevKulcs (t.nev) === NevKulcs (r[0]); }) ? '<div class="halv"><button class="link" data-m="tervlistaba" data-k="' + Esc (az) + '">Felvétel a listába</button></div>' : '');
}
// A Tervlogban a projekthez rendelt tervezők, ahol az adatlapon más vagy üres a név
function ProjektTervezoi () {
  var tar = TervezoTar (), l = [];
  SZAKTERV.forEach (function (sz) { var t = tar.filter (function (x) { return x.projekt && x.szak === sz[0]; })[0], az = sz[3][0]; if (t && az && NevKulcs (InfoMost (az).split ('\r')[0]) !== NevKulcs (t.nev)) l.push ([az, t.nev + (t.jog ? '\r' + t.jog : '')]); });
  return l;
}
// --- Projektadatok a Tervlogból: ami ott ki van töltve és itt más, azt egy gombbal átveszi. Üreset soha nem ír. ---
function CimSzoveg (x) { return typeof x === 'string' ? x : ''; }
function TervlogElteresek () {
  var p = tervlogTerv.projekt, l = [];
  function Fel (az, felirat, ertek) {
    var uj = Tiszta (CimSzoveg (ertek)), most = InfoMost (az);
    if (uj && NevKulcs (uj) !== NevKulcs (most)) l.push ({ az: az, felirat: felirat, most: most, uj: uj });
  }
  if (p) {
    Fel ('PROJECTNAME', 'Terv megnevezése', p.megnevezes); Fel ('Építési tevékenység megnevezés', 'Építési tevékenység', p.tevekenyseg);
    Fel ('PROJECTNUMBER', 'Munkaszám', p.munkaszam); Fel ('PROJECTSTATUS', 'Tervfázis', p.fazis);
    Fel ('BUILDING_NAME', 'Épület neve', p.epulet); Fel ('Épület rendeltetése', 'Rendeltetés', p.rendeltetes);
    Fel ('ÉTDR azonosító', 'ÉTDR azonosító', p.etdr);
    Fel ('SITEFULLADDRESS', 'Építés helye', p.cim); Fel ('Helyrajzi szám', 'Helyrajzi szám', p.hrsz);
    var e = p.epitteto || {}, m = p.megrendelo || {};
    Fel ('Építtető cége', 'Építtető', e.nev); Fel ('Építtető teljes címe', 'Építtető címe', e.cim); Fel ('Építtető e-mail címe', 'Építtető e-mail', e.email); Fel ('Építtető telefonszáma', 'Építtető telefon', e.telefon);
    Fel ('CLIENTCOMPANY', 'Megrendelő', m.nev); Fel ('CLIENTFULLADDRESS', 'Megrendelő címe', m.cim); Fel ('CLIENTEMAIL', 'Megrendelő e-mail', m.email); Fel ('CLIENTPHONE', 'Megrendelő telefon', m.telefon);
  }
  ProjektTervezoi ().forEach (function (x) { var sz = SzakMezo (x[0]); l.push ({ az: x[0], felirat: (sz ? sz[1] : '') + ' tervező', most: InfoMost (x[0]), uj: x[1] }); });
  return l;
}
var tlKihagy = {};
function TervlogDoboz () {
  if (!tervlogTerv.osszekotve) return '';
  var l = TervlogElteresek (), p = tervlogTerv.projekt, M = function (t) { return Esc (t.replace (/\r/g, ', ')) || '<span class="halv">üres</span>'; }, szoveg = '';
  if (!tervlogTerv.kod) szoveg = 'Ehhez a fájlhoz még nincs Tervlog-projekt választva. Válaszd ki a PHN Asszisztens palettán, a Munkaidő fülön.';
  else if (!tervlogTerv.projektTamogatja) szoveg = 'A Tervlog a projekt adatait még nem adja át, csak a tervezőket. Amint ott elkészül, itt magától megjelennek.';
  else if (!p) szoveg = 'A(z) ' + Esc (tervlogTerv.kod) + ' projekt adatai nem jöttek meg a Tervlogból.';
  else if (!l.length) szoveg = 'Minden egyezik, ami a Tervlogban ki van töltve.';
  return '<section class="doboz tl"><div class="fejsor"><h2 style="flex:1;margin:0">Tervlog' + (p ? ': ' + Esc ([p.kod, p.nev].filter (Boolean).join (' – ')) : '') + '</h2><button data-m="tlfriss">Frissítés</button>' + (l.length ? '<button class="fo" data-m="tlkitolt">Kitöltés a Tervlogból</button>' : '') + '</div>' +
    (szoveg ? '<div class="halv">' + szoveg + '</div>' : '') +
    (l.length ? '<table class="t sz"><tr><th></th><th>Adat</th><th>Most</th><th>A Tervlogban</th></tr>' + l.map (function (x) { return '<tr><td style="width:26px"><input type="checkbox" data-m="tlbe" data-k="' + Esc (x.az) + '"' + (tlKihagy[x.az] ? '' : ' checked') + ' aria-label="' + Esc (x.felirat) + ' átvétele"></td><td>' + Esc (x.felirat) + '</td><td>' + M (x.most) + '</td><td><b>' + M (x.uj) + '</b></td></tr>'; }).join ('') + '</table><div class="halv">A bejelölt adatok kerülnek a Projektinfóba. Ami a Tervlogban üres, az itt nem változik.</div>' : '') + '</section>';
}
// --- Architools: saját belépés, csak olvasás. A jelszót nem tároljuk, a belépés az ablak bezárásáig él. ---------
var AT_URL = 'https://ozfwnlsgadmqmedcasev.supabase.co', AT_KULCS = 'sb_publishable_kyRCV4gDAAjdO2DyT10nSA_gsG9R0nL';
var at = { jegy: '', email: '', projektek: null, id: '', adat: null, ki: {}, fut: false, uzenet: '', hiba: false };
var CSAP_FEJ = ['Felület', 'Terület (m²)', 'Lefolyási tényező', 'Redukált (m²)'];
function AtHivas (ut, test) {
  var o = { headers: { apikey: AT_KULCS, Accept: 'application/json' } };
  if (at.jegy) o.headers.Authorization = 'Bearer ' + at.jegy;
  if (test) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify (test); }
  return fetch (AT_URL + ut, o).then (function (v) {
    if (v.ok) return v.json ();
    if (!test && v.status === 401) { at.jegy = ''; throw new Error ('A belépés lejárt, lépj be újra.'); }
    throw new Error (test ? (v.status === 400 ? 'Hibás e-mail vagy jelszó.' : 'Nem sikerült belépni (' + v.status + ').') : 'Az Architools hibát jelzett (' + v.status + ').');
  }, function () { throw new Error ('Az Architools nem érhető el.'); });
}
function AtFuttat (f) {
  at.fut = true; at.uzenet = ''; at.hiba = false; AtRajz ();
  return f ().catch (function (h) { at.uzenet = h.message; at.hiba = true; }).then (function () { at.fut = false; AtRajz (); });
}
function AtRajz () { if (akt === 'architools') SzerkRajz (); }
function AtBelep (email, jelszo) {
  at.email = email;
  return AtFuttat (function () {
    return AtHivas ('/auth/v1/token?grant_type=password', { email: email, password: jelszo }).then (function (v) { at.jegy = v.access_token; return AtProjektek (); });
  });
}
function AtProjektek () {
  return AtHivas ('/rest/v1/projektek?select=*&archived_at=is.null&order=created_at.desc&limit=300').then (function (l) {
    at.projektek = l;
    var H = function (t) { return String (t || '').replace (/[^\d\/]/g, ''); }, h = H (InfoMost ('Helyrajzi szám')), n = NevKulcs (InfoMost ('PROJECTNAME'));
    var x = l.filter (function (p) { return p.id === doc.architools; })[0] || (h && l.filter (function (p) { return H (p.hrsz) === h; })[0]) || (n && l.filter (function (p) { return NevKulcs (p.projekt_nev) === n; })[0]);
    if (x) return AtValaszt (x.id);
  });
}
function AtValaszt (id) {
  at.id = id; at.adat = null; at.ki = {};
  if (!id) return Promise.resolve ();
  var E = function (t, m) { return AtHivas ('/rest/v1/' + t + '?project_id=eq.' + encodeURIComponent (id) + '&select=' + m + '&limit=1').then (function (l) { return l[0] || {}; }); };
  return Promise.all ([E ('module_mek_program', 'step_2_site,step_5_townscape'), E ('module_csapadekviz', 'state'), E ('module_geotechnika', 'state')]).then (function (v) {
    if (at.id !== id) return;
    at.adat = { p: at.projektek.filter (function (x) { return x.id === id; })[0] || {}, telek: v[0].step_2_site || {}, kep: v[0].step_5_townscape || {}, csap: v[1].state || null, geo: v[2].state || null };
    AtAjanlat ().forEach (function (x) { if (x.sajat) at.ki[x.k] = true; });
  });
}
function AtSzoveg (t) { t = String (t == null ? '' : t).trim (); return /^[-–—.]*$/.test (t) ? '' : t; }
// A program lefolyási tényezője: tetőnél a héjazat alapértéke szorozva a hajlás tényezőjével, legfeljebb 0,95 (mint az Architoolsban)
function AtPszi (f) {
  if (f.psiValue !== 'teto_dinamikus') return Szam (f.psiValue) || 0;
  var t = String (f.psiText || '').toLowerCase (), a = /pvc|bitumenes/.test (t) ? 0.8 : /kavicsolt/.test (t) ? 0.7 : 0.95;
  return Math.min (0.95, a * (Szam (f.slopeValue) || 1));
}
function AtCsapadek (c) {
  var fel = (c.surfaces || []).filter (function (f) { return Szam (f.area) > 0; }), red = 0;
  if (!fel.length) return null;
  var sorok = fel.map (function (f) { var p = AtPszi (f), a = Szam (f.area); red += a * p; return [AtSzoveg (f.label) || AtSzoveg (f.psiText).replace (/\s*\([^)]*\)\s*$/, ''), F (a, 0), F (p), F (a * p, 0)]; });
  sorok.push (['Összesen', F (fel.reduce (function (o, f) { return o + Szam (f.area); }, 0), 0), '', F (red, 0)]);
  var e = c.results || {}, V = Szam (String (e.V || '').replace ('.', ',')), Q = Szam (String (e.Q || '').replace ('.', ',')), qr = (Szam (c.qr) || 0) * (c.climate ? 1.2 : 1), m = c.share || {}, i = e.irr || {}, up = i.up || {}, t = [];
  t.push ('A telekre hulló csapadékvíz mennyiségét a vízgyűjtő felületek és lefolyási tényezőjük alapján határoztuk meg.');
  t.push ('- Mértékadó csapadékintenzitás: ' + F (qr, 1) + ' l/s·ha (' + (c.duration || 10) + ' perces, ' + (c.returnPeriod || 2) + ' éves gyakoriságú zápor' + (c.climate ? ', 20% klímaráhagyással' : '') + ')' + (AtSzoveg (c.qrSource) ? ', forrás: ' + AtSzoveg (c.qrSource) : ''));
  t.push ('- Redukált vízgyűjtő felület: ' + F (red, 0) + ' m²');
  if (isFinite (Q)) t.push ('- Mértékadó csúcshozam: ' + F (Q) + ' l/s');
  if (isFinite (V)) t.push ('- Kezelendő térfogat ' + (c.durationV || 60) + ' perces csapadékra: ' + F (V) + ' m³');
  var mo = [];
  if (isFinite (V)) {
    if (m.garden > 0) mo.push ('- Süllyesztett esőkert: ' + m.garden + '%, szükséges területe ' + F (V * m.garden / 100 / 0.2, 1) + ' m²');
    if (m.block > 0) mo.push ('- Szikkasztóblokk: ' + m.block + '%, szükséges nettó mérete ' + F (V * m.block / 100 / 0.95, 1) + ' m³');
    if (m.gravel > 0) mo.push ('- Zúzottkő szikkasztóágy (32/64): ' + m.gravel + '%, bruttó térfogata ' + F (V * m.gravel / 100 / 0.42, 1) + ' m³');
    if (m.tank > 0) mo.push ('- Esővízgyűjtő tartály: ' + m.tank + '%, záporból befogadandó ' + F (V * m.tank / 100, 1) + ' m³');
    if (m.puffer > 0) mo.push ('- Bekötés a csapadékvíz-közműbe, záportározóval: ' + m.puffer + '%, tározandó ' + F (V * m.puffer / 100) + ' m³');
  }
  if (mo.length) t = t.concat (['', 'A csapadékvíz kezelése:'], mo);
  if (i.Vloc > 0) t.push ('', 'Locsolóvíz: ' + F (i.A, 0) + ' m² zöldfelület, ' + F (i.rate, 1) + ' l/m²/nap igény, ' + F (i.days, 0) + ' nap áthidalása: ' + F (i.Vloc, 1) + ' m³.' + (up.tank ? ' Javasolt tartályméret legalább ' + F (up.tank, 1) + ' m³.' : ''));
  if (i.hRate > 0 && isFinite (i.Vhesz_req)) t.push ('', 'A helyi építési szabályzat szerinti tározás: ' + F (i.hArea, 0) + ' m² × ' + F (i.hRate, 0) + ' l/m² = ' + F (i.Vhesz_req, 1) + ' m³; ' + (i.Vhesz > 0 ? 'ebből ' + F (i.Vhesz, 1) + ' m³ még pótlandó.' : 'a tervezett megoldás teljesíti.'));
  return { szoveg: t.join ('\n'), sorok: sorok };
}
function AtHelyszin (a) {
  var s = a.telek, k = a.kep, l = [], v = [];
  l.push ('A telek címe: {cim}, hrsz. {hrsz}, övezeti besorolása: {ovezet}.');
  function Sor (cim, t) { t = AtSzoveg (t); if (t) v.push ('- ' + cim + ': ' + t); }
  Sor ('Környezet', k.kornyezet); Sor ('Domborzat', s.domborzat); Sor ('Útkapcsolat', s.utkapcsolat); Sor ('Telekrendezés', k.telek_rend); Sor ('Településképi szempontból', k.tkep_rendelet);
  Sor ('Védettség', (k.vedelem_statusz_group || {}).statusz); Sor ('Régészeti érintettség', k.regeszet);
  (k.vedotavolsag || []).forEach (function (x) { if (AtSzoveg (x.tipus) && AtSzoveg (x.ertek)) v.push ('- Védőtávolság, ' + x.tipus.charAt (0).toLowerCase () + x.tipus.slice (1) + ': ' + x.ertek + ' m'); });
  if (a.geo) Sor ('Talajvizsgálat', a.geo.recoTitle);
  return v.length ? l.concat (v).join ('\n') : '';
}
var AT_KOZMU = [[/szennyv/i, 'Szennyvízcsatorna'], [/csapad/i, 'Csapadékvíz'], [/^víz|ivóvíz/i, 'Vízellátás'], [/gáz/i, 'Gázellátás'], [/villam|elektro|áram/i, 'Villamos energia'], [/távh/i, 'Távhő']];
function AtKozmu (a) {
  var sorok = Klon (St ('kozmu').sorok || []), db = 0;
  (a.telek.kozmu_ellatas || []).forEach (function (x) {
    var n = AT_KOZMU.filter (function (y) { return y[0].test (x.tipus || ''); })[0], al = String (x.allapot || '');
    if (!n || !al) return;
    var r = sorok.filter (function (y) { return y[0] === n[1]; })[0]; if (!r) { r = [n[1], '', '']; sorok.push (r); }
    db++;
    if (/^ellátott/i.test (al)) { r[1] = 'Ellátott'; r[2] = /bővít/i.test (al) ? 'Bővítés' : 'Ellátott'; }
    else { r[1] = /nem ellátható/i.test (al) ? 'Nem ellátható' : 'Nem ellátott'; if (/^(Ellátott|Bővítés)?$/.test (r[2] || '')) r[2] = /nem ellátható/i.test (al) ? 'Nem ellátható' : 'Új bekötés'; }
  });
  return db ? sorok : null;
}
// Mit lehet átvenni: { k, felirat, most, uj, sajat: kézzel írt szöveget cserélne, tesz }
function AtAjanlat () {
  var a = at.adat, l = []; if (!a) return l;
  var p = a.p, s = a.telek, k = a.kep, mag = k.magassag || {};
  function Fel (az, felirat, ertek) {
    var uj = Tiszta (AtSzoveg (ertek)), most = InfoMost (az);
    if (!uj || NevKulcs (uj) === NevKulcs (most) || (isFinite (Szam (uj)) && /^[\d\s.,]+$/.test (uj + most) && Szam (uj) === Szam (most))) return;
    l.push ({ k: az, felirat: felirat, most: most, uj: uj, tesz: function () { InfoBeir (az, uj); } });
  }
  function Fej (id, uj, tesz) {
    var st = St (id), f = FDef (id), gyari = [f.alap || ''].concat ((f.sablonok || []).map (function (x) { return x[1]; }));
    l.push ({ k: '#' + id, felirat: 'Fejezet: ' + Cim (id), most: st.be === false ? 'nincs benne' : 'mostani szöveg', uj: uj, sajat: !!(st.szoveg && gyari.indexOf (st.szoveg) < 0 && st.at !== st.szoveg), fej: 1, tesz: function () { tesz (st); if ('be' in st || f.id === 'csapadek') st.be = true; } });
  }
  var Sz = function (x) { var n = Szam (x); return isFinite (n) && n > 0 ? String (n).replace ('.', ',') : ''; };
  Fel ('SITEFULLADDRESS', 'Építés helye', [[p.iranyitoszam, p.telepules].filter (Boolean).join (' '), p.cim].filter (Boolean).join (', ') || s.helyszin);
  Fel ('Helyrajzi szám', 'Helyrajzi szám', p.hrsz || s.hrsz);
  Fel ('SITEGROSSAREA', 'Telek területe (m²)', Sz (p.telek_terulet) || Sz (s.telekmeret));
  Fel ('Építési övezet jele', 'Építési övezet', p.ovezet_kod || k.ingatlan_besorolas);
  Fel ('Beépítési%_Terepszint felett', 'Beépítettség, legfeljebb (%)', Sz (p.beepithetoseg_max) || Sz (k.max_beepites));
  Fel ('Zöldfelület %', 'Zöldfelület, legalább (%)', Sz (p.zoldfelulet_min));
  if (/^épületmagasság/i.test (mag.tipus || '')) Fel ('Épületmagasság', 'Épületmagasság, legfeljebb (m)', Sz (mag.ertek));
  // az építtető adatait a Tervlogban szerkesztjük; onnan jön, ha össze van kötve
  if (!tervlogTerv.osszekotve) { Fel ('Építtető cége', 'Építtető', p.epitteto); Fel ('Építtető teljes címe', 'Építtető címe', [[p.epitteto_irsz, p.epitteto_telepules].filter (Boolean).join (' '), p.epitteto_cim].filter (Boolean).join (', ')); }
  var h = AtHelyszin (a), c = a.csap && AtCsapadek (a.csap), km = AtKozmu (a);
  if (h && h !== St ('helyszin').szoveg) Fej ('helyszin', h, function (st) { st.szoveg = st.at = h; });
  if (km && JSON.stringify (km) !== JSON.stringify (St ('kozmu').sorok)) l.push ({ k: '#kozmu', felirat: 'Fejezet: ' + Cim ('kozmu'), most: 'mostani táblázat', uj: km.map (function (r) { return r.join (' / '); }).join ('\n'), fej: 1, tesz: function () { St ('kozmu').sorok = km; } });
  if (c && (c.szoveg !== St ('csapadek').szoveg || JSON.stringify (c.sorok) !== JSON.stringify (St ('csapadek').sorok))) Fej ('csapadek', c.szoveg, function (st) { st.szoveg = st.at = c.szoveg; st.sorok = c.sorok; });
  return l;
}
function AtSzerk () {
  var h = '<div class="lapfej">' + Fejlec ('Átvétel az Architoolsból', 'Telek, övezet, közmű és csapadékvíz; csak olvas, az Architoolsban nem módosít.') + '</div>' + (at.uzenet ? '<div class="uzi' + (at.hiba ? ' figy' : '') + '">' + Esc (at.uzenet) + '</div>' : '');
  if (at.fut) return h + '<p class="halv">Betöltés…</p>';
  if (!at.jegy) return h + '<section class="doboz"><h2>Belépés az Architoolsba</h2>' + Urlap ([['E-mail', '<input type="email" id="atEmail" autocomplete="username" value="' + Esc (at.email) + '">'], ['Jelszó', '<input type="password" id="atJelszo" autocomplete="current-password">']]) + '<div class="gsor"><button class="fo" data-m="atbelep">Belépés</button></div><div class="halv">A jelszót nem tárolom. A belépés az Archicad bezárásáig marad meg.</div></section>';
  h += '<section class="doboz">' + Urlap ([['Projekt', '<select data-m="atproj"><option value="">Válassz…</option>' + (at.projektek || []).map (function (p) { return '<option value="' + Esc (p.id) + '"' + (p.id === at.id ? ' selected' : '') + '>' + Esc ([p.projekt_nev || 'Névtelen', p.telepules, p.hrsz && 'hrsz. ' + p.hrsz].filter (Boolean).join (', ')) + '</option>'; }).join ('') + '</select>']]) + '<div class="gsor"><button data-m="atfriss">Frissítés</button><button data-m="atki">Kilépés</button></div></section>';
  if (!at.adat) return h;
  var l = AtAjanlat ();
  if (!l.length) return h + '<div class="uzi">Minden egyezik, vagy ennél a projektnél nincs átvehető adat.</div>';
  return h + '<section class="doboz"><div class="fejsor"><h2 style="flex:1;margin:0">Átvehető adatok</h2><button class="fo" data-m="atatvesz">Bejelöltek átvétele</button></div><table class="t"><tr><th></th><th>Adat</th><th>Most</th><th>Az Architoolsban</th></tr>' + l.map (function (x) {
    return '<tr><td style="width:26px"><input type="checkbox" data-m="atbe" data-k="' + Esc (x.k) + '"' + (at.ki[x.k] ? '' : ' checked') + ' aria-label="' + Esc (x.felirat) + ' átvétele"></td><td>' + Esc (x.felirat) + '</td><td>' + (Esc (x.most.replace (/\r/g, ', ')) || '<span class="halv">üres</span>') + (x.sajat ? '<div class="valassz">saját szöveged van benne</div>' : '') + '</td><td>' + (x.fej ? '<details><summary>Megnézem</summary><div style="white-space:pre-wrap">' + Esc (Behelyettesit (x.uj)) + '</div></details>' : '<b>' + Esc (x.uj) + '</b>') + '</td></tr>';
  }).join ('') + '</table></section>';
}
function TervezokSzerk () {
  var tar = TervezoTar (), hely = HelyiTerv (); function Van (sz) { return tar.some (function (x) { return x.szak === sz[0] && x.tervlog; }) || hely.some (function (x) { return x.szak === sz[0] && x.nev; }); }
  return '<div class="lapfej">' + Fejlec ('Tervezők listája', 'Szakáganként ezek közül választhatsz a projekt adatlapján.', tervlogTerv.osszekotve ? 'A Tervlogból jövő neveket a Tervlogban kell szerkeszteni; az itt felvettek ezen a gépen tárolódnak.' : 'Ezen a gépen tárolódik, minden projektben ugyanaz.', SZAKTERV.filter (Van).length) +
    (tervlogTerv.osszekotve ? '<div class="gsor"><button data-m="tervfriss">Frissítés a Tervlogból</button></div>' : '') +
    (tervlogTerv.osszekotve && !tervlogTerv.tamogatja ? '<div class="uzi">A Tervlog még nem adja át a tervezőket. Amint ott elkészül, itt magától megjelennek.</div>' : '') +
    '<table class="t sz tervt"><tr><th>Név</th><th>Jogosultsági szám</th><th>Cég</th><th>E-mail</th><th>Telefon</th><th></th></tr>' + SZAKTERV.filter (function (sz) { return !keszRejt () || !Van (sz); }).map (function (sz) {
      var t = tar.filter (function (x) { return x.szak === sz[0] && x.tervlog; }), h = hely.map (function (x, i) { return [x, i]; }).filter (function (x) { return x[0].szak === sz[0]; }), n = t.length + h.length;
      return '<tr class="cs"><th colspan="5">' + sz[1] + ' <span class="halv">' + (n || 'nincs') + '</span></th><th><button data-m="tervuj" data-k="' + sz[0] + '" title="Új tervező: ' + sz[1] + '">+ Tervező</button></th></tr>' +
        t.map (function (x) { return '<tr>' + [x.nev + (x.szak === 'egyeb' && x.szakNev ? ' (' + x.szakNev + ')' : ''), x.jog || '–', x.ceg || '–', x.email || '–', x.tel || '–'].map (function (c) { return '<td>' + Esc (c) + '</td>'; }).join ('') + '<td class="halv">Tervlog</td></tr>'; }).join ('') +
        h.map (function (x) { return '<tr>' + [['nev', 'Név'], ['jog', 'Jogosultsági szám'], ['ceg', 'Cég'], ['email', 'E-mail'], ['tel', 'Telefon']].map (function (m) { return '<td><input type="text" data-m="tervmezo" data-i2="' + x[1] + '" data-f="' + m[0] + '" value="' + Esc (x[0][m[0]] || '') + '" aria-label="' + m[1] + '"></td>'; }).join ('') + '<td><button class="x" data-m="tervtorol" data-i2="' + x[1] + '" aria-label="Törlés a listából">✕</button></td></tr>'; }).join ('');
    }).join ('') + '</table></div>';
}
function PiSav () {
  var n = PiLista ().length; $ ('piSav').innerHTML = n ? '<b>' + n + ' módosított adat</b><button class="fo" data-m="infoment">Mentés a Projektinfóba</button><button data-m="infoelvet">Elvetés</button>' : '';
  $ ('pdfGomb').className = n ? '' : 'fo';
}

// --- Adatlap ---------------------------------------------------------------------------
function InfoErtek (kulcsok) {
  for (var i = 0; i < kulcsok.length; i++) {
    if (doc && doc.pi && doc.pi[kulcsok[i]] != null) { if (doc.pi[kulcsok[i]]) return doc.pi[kulcsok[i]]; continue; }
    for (var j = 0; j < modell.info.length; j++) {
      var s = modell.info[j], k = String (s[1]).replace (/[<>]/g, '');
      if (k === kulcsok[i] || s[0] === kulcsok[i]) {
        var e = String (s[2] || '').trim ();
        if (e && e !== '-' && e !== '–') return e;
      }
    }
  }
  return '';
}
function AutoAdat (kulcs) {
  if (kulcs === 'kelt') return Ma ();
  if (kulcs === 'eljaras') return EljarasAuto ().v;
  if (kulcs === 'kockazat') return KockazatAuto ().v;
  var m = ADATMEZOK.filter (function (x) { return x[0] === kulcs; })[0];
  return m ? InfoErtek (m[2]) : '';
}
function A (kulcs) { var f = doc.adat[kulcs]; return f != null && f !== '' ? f : AutoAdat (kulcs); }
// "Név\rÉ 11-0000" → [név, jogosultság]
function Tervezo (kulcs) {
  var r = A (kulcs).split (/[\r\n]+|\s+\/\s+/).map (function (x) { return x.trim (); }).filter (Boolean);
  var jog = r[1] || '';
  return r.length ? { nev: r[0], jog: jog } : null;
}
function TervezoLista () {
  var l = [];
  ADATMEZOK.forEach (function (m) {
    if (m[0].indexOf ('t_') === 0) { var t = Tervezo (m[0]); if (t) l.push ({ kulcs: m[0], szerep: m[1], nev: t.nev, jog: t.jog }); }
  });
  return l;
}
function Behelyettesit (t) {
  return String (t || '').replace (/\{(\w+)\}/g, function (m, k) {
    var mezo = ADATMEZOK.filter (function (x) { return x[0] === k; })[0];
    if (k === 'tuz_leiras') return TzLeiras (TzEpulet ()) || Hanyzik (TzEpulet ().hiany ? TzEpulet ().hiany.map (function (x) { return x[1]; }).join (', ') : 'rendeltetés vagy helyiségek'); if (k === 'tuz_csarnok') return cnAll.T && !cnAll.T.baj ? TzLeiras (TzCsarnok (cnAll.T)) : Hanyzik ('nyisd meg a Csarnok nézetet');
    if (k === 'szocialis_csarnok') return cnAll.T && !cnAll.T.baj ? SzLeiras (cnAll.T) || Hanyzik ('nincs öltözőblokk a csarnokban') : Hanyzik ('nyisd meg a Csarnok nézetet');
    if (k === 'gepesz_csarnok' || k === 'villany_csarnok') return cnAll.T && !cnAll.T.baj ? GvLeiras (GvSzamol (cnAll.T), k.split ('_')[0]) : Hanyzik ('nyisd meg a Csarnok nézetet');
    if (k === 'kockazat') return Kockazat () || Hanyzik ('kockázati osztály');
    if (!mezo) return m;
    if (k.indexOf ('t_') === 0) { var v = Tervezo (k); return v ? v.nev + (v.jog ? ' (' + v.jog + ')' : '') : Hanyzik (mezo[1]); }
    return A (k) || Hanyzik (mezo[1]);
  });
}

// --- Számított adatok a modellből -------------------------------------------------------
function ZonaKulcs (z) { return [z.id, z.szam, z.nev, z.szint].join ('|'); }
function SzintNev (i) { var s = modell.szintek.filter (function (x) { return x.i === i; })[0]; return s ? s.nev : i + '. szint'; }
function ZTer (z) { return z.szamitott > 0 ? z.szamitott : (z.ter || 0); }
function Osszeg (l, hasznos) {
  var ki = St ('helyisegek').nemhasznos || {};
  // a táblázatban két tizedesre kerekített értékek összege
  return l.reduce (function (s, z) { return s + (hasznos && ki[ZonaKulcs (z)] ? 0 : Math.round (ZTer (z) * 100) / 100); }, 0);
}
function NettoOssz () { return Osszeg (Zonak (), false); }
function HasznosOssz () { return Osszeg (Zonak (), true); }
function Egysegek () { return EgysegSzam ().n; }

// Tervlapok: a kiválasztott mappa alatti lapok
function TervMappak () {
  var ut = [], l = [];
  modell.tervlapok.forEach (function (t, i) {
    if (t.lap) return;
    ut = ut.slice (0, t.sz); ut[t.sz] = t.nev;
    var db = 0;
    for (var j = i + 1; j < modell.tervlapok.length && modell.tervlapok[j].sz > t.sz; j++) if (modell.tervlapok[j].lap) db++;
    if (db) l.push ({ i: i, nev: (t.id && t.nev.indexOf (t.id) !== 0 ? t.id + ' ' : '') + t.nev, sz: t.sz, db: db, kulcs: ut.filter (Boolean).join ('/') });
  });
  return l;
}
function TervMappa () {
  var l = TervMappak (), k = St ('tervjegyzek').mappa;
  var v = l.filter (function (m) { return m.kulcs === k; })[0];
  if (v) return v;
  var f = (A ('fazis') || 'engedélyezési').toLowerCase ().split (' ')[0];
  return l.filter (function (m) { return m.nev.toLowerCase ().indexOf (f) >= 0; })[0] || l[0] || null;
}
function TervAuto () {
  var m = TervMappa (); if (!m) return [];
  var ki = St ('tervjegyzek').kihagy || {}, l = [];
  for (var j = m.i + 1; j < modell.tervlapok.length && modell.tervlapok[j].sz > m.sz; j++) {
    var t = modell.tervlapok[j];
    if (!t.lap) continue;
    // a szöveges lapok (címlap, műleírás, jegyzék) nem tervlapok
    var alapKi = /-M-|műszaki leírás|címlap|tartalomjegyzék|jegyzék|nyilatkozat/i.test (t.id + ' ' + t.nev);
    var kulcs = t.id + '|' + t.nev;
    l.push ({ kulcs: kulcs, ki: ki[kulcs] != null ? ki[kulcs] : alapKi, sor: [t.id, t.nev, t.m > 0 ? 'M 1:' + Math.round (t.m) : '–'] });
  }
  return l;
}
function TervSorok () {
  var st = St ('tervjegyzek');
  return st.kezi ? st.kezi : TervAuto ().filter (function (t) { return !t.ki; }).map (function (t) { return t.sor; });
}

// Rétegrendek: modell + felülírás
var TIPUSNEV = { fal: 'Fal', fodem: 'Padló, födém', teto: 'Tető', hej: 'Héj', gerenda: 'Gerenda', oszlop: 'Oszlop', sajat: 'Saját' };
var TIPUSJEL = { fal: 'F', fodem: 'P', teto: 'T', hej: 'H', sajat: 'R' };
function Retegrendek () {
  var st = St ('retegrendek'), fel = st.felul || {}, szamlalo = {}, foglalt = {};
  var forras = RetegForras ();
  var l = (forras === 'szoveg' ? [] : modell.retegrendek).map (function (r) {
    var k = r.tipus + '|' + r.nev, f = fel[k] || {};
    return { k: k, tipus: r.tipus, db: r.db, idk: r.idk, be: f.be != null ? f.be : r.lathato > 0, jel: f.jel || '', nev: f.nev || r.nev.replace (/\s*\(\d+\)\s*$/, ''),
      retegek: f.retegek || r.retegek.map (function (x) { return { a: x.a, v: Cm (x.v), mag: x.mag }; }), felul: !!f.retegek, megj: f.megj || '', auto: r };
  }).concat ((st.sajat || []).map (function (s, i) { return { k: 'sajat|' + i, sajat: i, tipus: 'sajat', be: true, jel: s.jel, nev: s.nev, retegek: s.retegek, megj: s.megj || '', idk: [], db: 0 }; }));
  var kilap = {}; RetegLapok ().forEach (function (x) { kilap[x.nev] = x.ki; });
  if (forras !== 'modell') l = SzovegRetegrendek ().filter (function (r) { return !kilap[r.forras]; }).map (function (r) {
    var f = fel[r.k] || {};
    return { k: r.k, tipus: r.tipus, db: 0, idk: [r.jel], szoveg: r, be: f.be != null ? f.be : true, jel: f.jel || r.jel, nev: f.nev || r.nev, retegek: f.retegek || Klon (r.retegek), felul: !!f.retegek, megj: f.megj || '' };
  }).concat (l);
  var rend = ['teto', 'hej', 'fal', 'fodem', 'sajat'];
  l.sort (function (a, b) { return rend.indexOf (a.tipus) - rend.indexOf (b.tipus) || Rendez (a.idk[0] || a.nev, b.idk[0] || b.nev); });
  // jel: kézi, különben típusonként sorszámozva
  l.forEach (function (r) { if (r.jel && r.be) foglalt[r.jel] = 1; });
  l.forEach (function (r) {
    if (r.jel || !r.be) return;
    var b = TIPUSJEL[r.tipus], n = szamlalo[b] || 0, j;
    do { n++; j = b + n; } while (foglalt[j]);
    szamlalo[b] = n; r.jel = j; r.autojel = true;
  });
  return l;
}
function RetegOssz (r) {
  return r.retegek.reduce (function (o, x) {
    var e = /mm/.test (x.v) ? 0.1 : /cm/.test (x.v) ? 1 : 0;
    // „5+2 cm” összeadódik; „5-12 cm” esetén az első szám számít
    return o + (e ? String (x.v).split ('+').reduce (function (s, y) { var n = Szam (y); return s + (isFinite (n) ? n : 0); }, 0) * e : 0);
  }, 0);
}

// Beépítési mutatók
var BEEP = [
  // [kulcs, felirat, előírás kulcsa, irány, egység, százalékos-e]
  ['telek', 'Telekterület', 'e_telek', 'min', 'm²'], ['felett', 'Beépítettség terepszint felett', 'e_felett', 'max', '%', 1], ['alatt', 'Beépítettség terepszint alatt', 'e_alatt', 'max', '%', 1],
  ['szint', 'Szintterületi mutató', 'e_szint', 'max', '', 2], ['zold', 'Zöldfelület', 'e_zold', 'min', '%', 1], ['mag', 'Épületmagasság', 'e_mag', 'max', 'm'],
  ['elo', 'Előkert', 'e_elo', 'min', 'm'], ['oldal', 'Oldalkert', 'e_oldal', 'min', 'm'], ['hatso', 'Hátsókert', 'e_hatso', 'min', 'm']
];
function Zold () {
  var st = St ('zold'), t = Szam (A ('telek')), b = Szam (st.beepitett != null && st.beepitett !== '' ? st.beepitett : BeepErtek ('felett')), u = Szam (st.burkolt);
  var z = isFinite (t) && isFinite (b) && isFinite (u) ? t - b - u : NaN;
  return { telek: t, beepitett: b, burkolt: u, zold: z, szaz: z / t * 100, eloiras: Szam (A ('e_zold')) };
}
// Kézi érték, annak híján a modellből számolt
function BeepErtek (k) { var e = St ('beepites')[k]; if (e != null && e !== '') return e; var a = BeepAuto (k).v; return a == null ? '' : a; }
// A terepszint alatti előírás mire vonatkozik: 'tul' = csak az épületen túlnyúló részre (ami fölött nincs épület), 'ossz' = a teljes alatti beépítésre.
// Alapból túlnyúló, ha az előírt érték kisebb a terepszint felettinél: az épület alatt annyi lehet, mint fölötte.
function AlattMod () { var m = ((doc.auto || {}).terulet || {}).alattmod, a = Szam (A ('e_alatt')), f = Szam (A ('e_felett')); return m === 'tul' || m === 'ossz' ? m : isFinite (a) && isFinite (f) && a < f ? 'tul' : 'ossz'; }
function BeepSor (s) {
  var t = Szam (A ('telek')), eloSz = A (s[2]), elo = Szam (eloSz), be = BeepErtek (s[0]), n = Szam (be), ter = '', ossze = NaN;
  if (s[0] === 'telek') { n = t; be = isFinite (t) ? 'x' : ''; }
  if (s[0] === 'zold' && (be == null || be === '')) { n = Zold ().zold; be = isFinite (n) ? 'x' : ''; }
  if (be != null && be !== '' && isFinite (n)) {
    if (s[5] === 1) { ossze = n / t * 100; ter = F (n) + ' m²' + (isFinite (ossze) ? ' – ' + F (ossze) + ' %' : ''); }
    else if (s[5] === 2) { ossze = n / t; ter = F (n) + ' m²' + (isFinite (ossze) ? ' – ' + F (ossze) : ''); }
    else { ossze = n; ter = F (n) + ' ' + s[4]; }
  }
  var tul = s[0] === 'alatt' && isFinite (elo) && AlattMod () === 'tul';
  if (tul) { var tn = Szam (St ('beepites').alatttul); ossze = tn / t * 100; if (isFinite (ossze)) ter += (ter ? ', ebből ' : '') + 'az épületen túlnyúló rész ' + F (tn) + ' m² – ' + F (ossze) + ' %'; }
  var ok = null;
  if (isFinite (elo) && isFinite (ossze)) ok = s[3] === 'max' ? ossze <= elo + 1e-9 : ossze >= elo - 1e-9;
  return { nev: s[1], elo: isFinite (elo) ? s[3] + '. ' + eloSz.replace (/\s*(m²|m2|m|%)$/, '') + (s[4] ? ' ' + s[4] : '') + (tul ? ' az épületen túlnyúló részre' : '') : '–', ter: ter, ok: ok, vanElo: isFinite (elo) };
}

// Építményérték
function ErtekSorok () {
  return (St ('ertek').sorok || ErtekAuto ()).map (function (s) {
    var k = EGYSEGARAK.filter (function (e) { return e[0] === s.kat; })[0] || EGYSEGARAK[0], m = Szam (s.m);
    return { nev: s.nev || k[1], kat: k, m: m, ar: k[2] * 1000, ossz: isFinite (m) ? Math.round (m * k[2] * 1000) : NaN };
  });
}

// --- Blokkok: ebből készül az előnézet, a Word és a PDF ----------------------------------
function Menny (n, me) { return F (n, n % 1 ? 2 : 0) + ' ' + me; }
function P (s) { return { t: 'p', s: s }; }
// A sor kiemelt jelzése (sor.kiemelt = true) halványszürke hátteret ad az előnézetben, a PDF-ben és a Wordben
var KIEMELT = '#eeeeee';
function T (fej, sorok, szel, ig, ossz) { return { t: 'tabla', fej: fej, sorok: sorok, szel: szel, ig: ig || [], ossz: !!ossz }; }
function SzovegBlokk (szoveg) {
  var b = [], ul = null;
  Behelyettesit (szoveg).split (/\r?\n/).forEach (function (sor) {
    var s = sor.trim ();
    if (!s) { ul = null; return; }
    var m = s.match (/^[-•–]\s+(.*)$/);
    if (m) { if (!ul) { ul = { t: 'ul', l: [] }; b.push (ul); } ul.l.push (m[1]); return; }
    ul = null;
    b.push (/^[^.\[]{2,70}:$/.test (s) ? { t: 'h', s: s.slice (0, -1) } : P (s));
  });
  return b;
}
function Elerhetoseg (nev) { var t = TervezoKeres (nev); return t ? [t.ceg, t.cim, t.email, t.tel].filter (Boolean).join ('\n') : ''; }
function AlairoBlokk (t) {
  return [T (null, [
    ['Eljárás', A ('eljaras') || Hanyzik ('Eljárás')], ['Építési tevékenység', A ('tevekenyseg') || A ('targy') || Hanyzik ('Építési tevékenység')],
    ['Rendeltetés, egységek', (A ('rendeltetes') || Hanyzik ('Rendeltetés')) + (Egysegek () ? ', ' + Egysegek () + ' önálló rendeltetési egység' : '')],
    ['Építés helye', (A ('cim') || Hanyzik ('Építés helye')) + ', hrsz. ' + (A ('hrsz') || Hanyzik ('hrsz.'))],
    ['Építtető', [A ('epitteto') || Hanyzik ('Építtető'), A ('epitteto_cim'), A ('epitteto_email'), A ('epitteto_tel')].filter (Boolean).join ('\n')],
    ['Tervező', t.nev + '\n' + t.szerep], ['Kamarai azonosító', t.jog || Hanyzik ('kamarai szám')],
    ['Tervező elérhetősége', t.kulcs.match (/felelos|epitesz/) ? [A ('ceg'), A ('ceg_cim'), A ('ceg_email'), A ('ceg_tel')].filter (Boolean).join ('\n') : ((St ('alairo').elerh || {})[t.kulcs] || Elerhetoseg (t.nev) || Hanyzik ('elérhetőség'))]
  ], [32, 68], ['f']), P ('Kelt: ' + Kelt ()), { t: 'alairas', s: t.nev + (t.jog ? ' (' + t.jog + ')' : '') }];
}
function Kelt () { var v = (A ('ceg_cim').match (/^\d{4}\s+([^,]+)/) || [])[1]; return (v ? v.trim () + ', ' : '') + A ('kelt'); }

function Blokkok (id) {
  var f = FDef (id), st = St (id), b = [], sz = SzovegBlokk (st.szoveg);
  switch (f.tipus) {
    case 'nyilatkozat': {
      var t = Tervezo ('t_felelos');
      b.push (T (null, [['Tárgy', A ('tevekenyseg') || A ('targy')], ['Építés helye', A ('cim') + ', hrsz. ' + A ('hrsz')], ['Építtető', A ('epitteto') + (A ('epitteto_cim') ? '\n' + A ('epitteto_cim') : '')]], [28, 72], ['f']));
      b = b.concat (sz, [P ('Kelt: ' + Kelt ()), { t: 'alairas', s: (t ? t.nev + (t.jog ? ' (' + t.jog + ')' : '') : Hanyzik ('felelős tervező')) + '\nfelelős építész tervező' }]);
      return b;
    }
    case 'alairo':
      TervezoLista ().forEach (function (t, i) { if (i) b.push ({ t: 'oldal' }); b = b.concat (AlairoBlokk (t)); });
      return b;
    case 'tervjegyzek':
      var ts = TervSorok ();
      return (ts.length ? [T (['Jel', 'Megnevezés', 'Méretarány'], ts, [22, 58, 20], ['b', 'b', 'j'])] : [P (Hanyzik ('nincs kiválasztott tervlap'))]).concat (sz);
    case 'bevezetes': {
      var sorok = (st.mezok || []).filter (function (m) { return m[0] || m[1]; }).map (function (m) { return [m[0], Behelyettesit (m[1])]; });
      if (sorok.length) b.push (T (null, sorok, [32, 68], ['f']));
      return b.concat (sz);
    }
    case 'rendeltetes': {
      var bel = Zonak ().map (function (z) { return z.belmag; }).filter (function (x) { return x > 0; });
      var hz = HasznosOssz ();
      var r = [['Rendeltetés', A ('rendeltetes') || Hanyzik ('Rendeltetés')]];
      if (A ('jellemzo')) r.push (['Jellemző', A ('jellemzo')]);
      if (Kapcs ('bovites')) r.push (['Eredeti rendeltetés', st.eredeti || Hanyzik ('eredeti rendeltetés')]);
      r.push (['Önálló rendeltetési egységek száma', Egysegek () ? Egysegek () + (VanRend (function () { return true; }).length > 1 ? ' (' + EgysegSzoveg () + ')' : '') : Hanyzik ('szám')]);
      r.push (['Hasznos alapterület összesen', st.hasznos ? F (Szam (st.hasznos)) + ' m²' : hz ? F (hz) + ' m²' : Hanyzik ('m²')]);
      r.push (['Földszinti padlószint', '±0,00 = ' + (A ('nullaszint') || Hanyzik ('mBf'))]);
      if (st.belmag || bel.length) r.push (['Legkisebb belmagasság', st.belmag ? st.belmag : F (Math.min.apply (null, bel)) + ' m']);
      b.push (T (null, r, [42, 58], ['f']));
      var eg = ZonaCsoportok ().filter (function (c) { return c.egyseg; });
      if (EgysegDb ().biztos && !st.egysegNelkul) {
        b.push ({ t: 'h', s: 'Önálló rendeltetési egységek' });
        b.push (T (['Egység', 'Rendeltetés', 'Hasznos alapterület'], eg.map (function (c) { return [c.id, REND[c.tipus].nev, F (c.hasznos) + ' m²']; })
          .concat ([['Összesen', eg.length + ' egység', F (eg.reduce (function (s, c) { return s + c.hasznos; }, 0)) + ' m²']]), [30, 40, 30], ['b', 'b', 'j'], true));
      }
      return b.concat (sz);
    }
    case 'szerkezetek': {
      b = sz;
      if (st.lista) {
        var l = modell.egyszeruek.filter (function (e) { return e.lathato > 0 && e.anyag; });
        if (l.length) {
          b.push ({ t: 'h', s: 'Egyrétegű szerkezetek' });
          b.push (T (['Szerkezet', 'Anyag, profil', 'Vastagság'], l.map (function (e) { return [TIPUSNEV[e.tipus], e.anyag, e.v > 0 ? Cm (e.v) : '–']; }), [25, 53, 22], ['b', 'b', 'j']));
        }
      }
      return b;
    }
    case 'parkolas': {
      b = sz.concat (KerdBlokkok (id));
      var po = ParkOssz (), ps = st.kezi ? st.kezi.map (function (x) { return [x[0], x[1], x[2] ? x[2] + ' db' : Hanyzik ('db')]; })
        : po.sorok.map (function (x) { return [x.nev.charAt (0).toUpperCase () + x.nev.slice (1), x.d.alap + ': ' + (isFinite (x.n) ? Menny (x.n, x.d.me) : Hanyzik (x.d.me)) + '\n' + (x.kezi ? 'egyedi előírás szerint' : x.elo), isFinite (x.db) ? x.db + ' db' : Hanyzik ('db')]; });
      if (ps.length) {
        b.push ({ t: 'h', s: 'Parkolómérleg' });
        b.push (T (['Rendeltetés', 'Számítás alapja', 'Szükséges'], ps.concat ([['Szükséges összesen', '', po.kell + ' db']]), [34, 46, 20], ['b', 'b', 'j'], true));
      } else b.push (P ('Szükséges parkolóhelyek száma: ' + Hanyzik ('db') + '.'));
      b.push (P ('Tervezett parkolóhelyek száma: ' + (isFinite (po.terv) ? po.terv : Hanyzik ('db')) + (isFinite (po.terv) && po.jo ? po.terv >= po.kell ? ' – megfelel' : ' – nem elegendő' : '') + '.'));
      if (po.akad) b.push (P ('Ebből akadálymentes parkolóhely: legalább ' + po.akad + ' db (TÉKA 59. §).'));
      if (po.tolto) b.push (P ('Elektromos töltőponttal ellátott parkolóhely: legalább ' + po.tolto + ' db (TÉKA 60. §).'));
      if (!st.kezi && po.kerJo && po.ker) b.push (P ('Kerékpár- és motorkerékpár-tároló hely: szükséges ' + po.ker + ', tervezett ' + (isFinite (po.kerTerv) ? po.kerTerv + (po.kerTerv >= po.ker ? ' – megfelel' : ' – nem elegendő') : Hanyzik ('db')) + '.'));
      if (po.felszin > 10) b.push (P ('A ' + po.felszin + ' felszíni parkolóhely árnyékolására legalább ' + Kezdett (po.felszin, 6) + ' nagy vagy ' + Kezdett (po.felszin, 4) + ' közepes lombkoronájú fa kerül (TÉKA 60. §).'));
      return b;
    }
    case 'beepites':
      b.push (T (['Jellemző', 'Előírás', 'Tervezett', ''], [['Építési övezet', A ('ovezet') || '–', '', ''], ['Beépítési mód', A ('bmod') || '–', st.bmod || '', '']].concat (BEEP.map (BeepSor).filter (function (r) { return r.vanElo || r.ter; }).map (function (r) {
        return [r.nev, r.elo, r.ter || Hanyzik ('érték'), r.ok == null ? '' : r.ok ? 'Megfelel' : { s: 'Nem felel meg', rossz: 1 }];
      })), [32, 20, 30, 18], []));
      return b.concat (sz);
    case 'szakkerdes': {
      b.push (T (['Feltétel', 'Fennáll', 'Szakkérdés'], SZAKKERDESEK.map (function (s) { var v = SzakValasz (s[0]), r = [s[1], v === true ? { s: 'Igen', vastag: 1 } : v === false ? 'Nem' : Hanyzik ('?'), s[2]]; r.kiemelt = v === true; return r; }), [58, 13, 29], []));
      return b.concat (sz);
    }
    case 'asvany': {
      var ossz2 = Szam (st.ossz), sr = (st.sorok || []).filter (function (x) { return x[0] && Szam (x[1]) > 0; });
      b.push (P ('Kitermelt föld mennyisége: ' + (isFinite (ossz2) ? F (ossz2, 0) + ' m³' : Hanyzik ('m³')) + '.'));
      if (isFinite (ossz2) && sr.length) {
        var am = 0;
        b.push (T (['Ásványi nyersanyag (becslés)', 'Arány', 'Mennyiség'], sr.map (function (x) { var m = Math.round (ossz2 * Szam (x[1]) / 100); am += m; return [x[0], F (Szam (x[1]), 0) + ' %', F (m, 0) + ' m³']; }).concat ([['Összesen', '', F (am, 0) + ' m³']]), [50, 20, 30], ['b', 'j', 'j'], true));
      } else b.push (P (Hanyzik ('nyersanyagfajták aránya')));
      return b.concat (KerdBlokkok (id), sz);
    }
    case 'helyisegek': {
      if (st.kezi) b.push (T (['Egység', 'Szint', 'Szám', 'Helyiség', 'Terület'], st.kezi, [16, 18, 10, 36, 20], ['b', 'b', 'b', 'b', 'j']));
      else {
        var cs = ZonaCsoportok ();
        if (!cs.length) b.push (P (Hanyzik ('a modellben nincs látható zóna')));
        cs.forEach (function (c) {
          b.push ({ t: 'h', s: c.id + (EgysegDb ().biztos ? ' – ' + REND[c.tipus].nev : '') });
          b.push (T (['Szám', 'Helyiség', 'Szint', 'Alapterület'], c.zonak.map (function (z) { return [z.szam, z.nev, SzintNev (z.szint), F (ZTer (z)) + ' m²']; }).concat ([['', 'Összesen', '', F (c.netto) + ' m²']]), [12, 42, 24, 22], ['b', 'b', 'b', 'j'], true));
        });
        if (cs.length > 1) b.push (P ('**Nettó alapterület mindösszesen: ' + F (NettoOssz ()) + ' m²**'));
      }
      return b.concat (sz);
    }
    case 'retegrendek': {
      var rl = Retegrendek ().filter (function (r) { return r.be; });
      if (!rl.length) b.push (P (Hanyzik ('nincs rétegrend')));
      // két hasáb: soronként balról jobbra, egy pár mindig egy lapon marad
      var egyb = rl.map (function (r) {
        var rt = T (null, r.retegek.map (function (x) { return [x.v || '–', x.mag ? { s: x.a, vastag: 1 } : x.a]; }), st.egyhasab ? [13, 87] : [18, 82], ['j']); rt.suru = true;
        return [{ t: 'h', s: r.jel + ' – ' + r.nev, suru: true }, rt].concat (r.megj ? [P (r.megj)] : []);
      });
      if (st.egyhasab) egyb.forEach (function (x) { b = b.concat (x); });
      else for (var ri = 0; ri < egyb.length; ri += 2) b.push ({ t: 'ketto', l: [egyb[ri], egyb[ri + 1] || []] });
      return b.concat (sz);
    }
    case 'ertek': {
      var es = ErtekSorok (), eo = 0;
      if (!es.length) return [P (Hanyzik ('nettó alapterület'))].concat (sz);
      b.push (T (['Rendeltetés', 'Nettó alapterület', 'Egységár', 'Érték'], es.map (function (e) { eo += e.ossz || 0; return [e.nev, e.m > 0 ? F (e.m) + ' ' + e.kat[3] : Hanyzik ('m²'), F (e.ar, 0) + ' Ft/' + e.kat[3], F (e.ossz || 0, 0) + ' Ft']; }).concat ([['Számított építményérték', '', '', F (eo, 0) + ' Ft']]), [32, 20, 22, 26], ['b', 'j', 'j', 'j'], true));
      return b.concat (sz);
    }
    case 'zold': {
      var z = Zold ();
      b.push (T (null, [['Előírt zöldfelület', isFinite (z.eloiras) ? 'legalább ' + F (z.eloiras, 0) + ' %' : Hanyzik ('%')], ['Telek területe', isFinite (z.telek) ? F (z.telek) + ' m²' : Hanyzik ('m²')], ['Beépített terület', isFinite (z.beepitett) ? F (z.beepitett) + ' m²' : Hanyzik ('m²')], ['Burkolt felület', isFinite (z.burkolt) ? F (z.burkolt) + ' m²' : Hanyzik ('m²')],
        ['Zöldfelület', isFinite (z.zold) ? { s: F (z.zold) + ' m² – ' + F (z.szaz) + ' %' + (isFinite (z.eloiras) ? (z.szaz >= z.eloiras ? ' – megfelel' : ' – nem felel meg') : ''), rossz: z.szaz < z.eloiras } : Hanyzik ('m²')]], [45, 55], ['f']));
      var fa = st.fak || {}, fs = FAK.filter (function (x) { return Szam (fa[x[0]]) > 0; });
      if (fs.length) {
        var fd = 0, ft = 0;
        b.push (T (['Telepítendő fa', 'Darab', 'Zöldfelület/db', 'Összesen'], fs.map (function (x) { var n = Szam (fa[x[0]]); fd += n; ft += n * x[2]; return [x[1], String (n), F (x[2], 0) + ' m²', F (n * x[2], 0) + ' m²']; }).concat ([['Összesen', String (fd), '', F (ft, 0) + ' m²']]), [46, 12, 21, 21], ['b', 'j', 'j', 'j'], true));
      }
      return b.concat (KerdBlokkok (id), sz);
    }
    case 'szakagak':
      SZAKAGAK.forEach (function (s) {
        var x = (st.szak || {})[s[0]] || { mod: 'kulon' }, t = s[2] ? Tervezo (s[2]) : null;
        if (x.mod === 'nincs') return;
        b.push ({ t: 'h', s: s[1] });
        if (t) b.push (P ('Tervező: ' + t.nev + (t.jog ? ' (' + t.jog + ')' : '')));
        b = b.concat (x.mod === 'itt' ? SzovegBlokk (x.szoveg != null ? x.szoveg : s[4]) : [P ('A munkarész külön dokumentumban kerül benyújtásra.')]);
      });
      return b.concat (sz);
    case 'csapadek':
      if ((st.sorok || []).length) sz.push ({ t: 'h', s: 'Vízgyűjtő felületek' }, T (CSAP_FEJ, st.sorok, [46, 18, 18, 18], ['b', 'j', 'j', 'j']));
      return sz;
    case 'tabla':
      b.push (T (f.tabla.fej, st.sorok, f.tabla.szel, []));
      return b.concat (sz);
    case 'terep': return TrBlokkok ().concat (sz);
    case 'foto':
      (st.kepek || []).forEach (function (k) { b.push ({ t: 'kep', src: k.src, w: k.w, h: k.h, s: k.s }); });
      if (!b.length) b.push (P (Hanyzik ('fényképek a telekről, a meglévő épületekről és a környezetről')));
      return b.concat (sz);
    default:
      return sz.concat (KerdBlokkok (id));
  }
}

function Benne (id) { var b = St (id).be, f = FDef (id); return b == null ? Kotelezo (f) : b; }
// Üres választható fejezet nem kerül a dokumentumba
function Bekerul (id) { var f = FDef (id); return Benne (id) && (Kotelezo (f) || !!BlokkSzoveg (Blokkok (id)).trim ()); }
// A teljes dokumentum: számozott szakaszok
function Osszeallit () {
  var n = 0, l = [];
  doc.sorrend.forEach (function (id) {
    var f = FDef (id);
    if (!Bekerul (id)) return;
    l.push ({ id: id, tipus: f.tipus, hely: f.hely, szam: f.hely === 'leiras' ? ++n : 0, cim: Cim (id), jog: f.jog, blokkok: f.tipus === 'cimlap' || f.tipus === 'tartalom' ? [] : Blokkok (id) });
  });
  return l;
}
function CimlapAdat () {
  var tv = TervezoLista ().map (function (t) { return [t.szerep, t.nev + (t.jog ? ', ' + t.jog : '')]; });
  return {
    fo: A ('epulet') || A ('targy') || Hanyzik ('Terv megnevezése'), al: A ('tevekenyseg') || A ('jellemzo'), tipus: 'Építészeti műszaki leírás', fazis: A ('fazis') || Hanyzik ('Tervfázis'),
    sorok: [['Építés helye', (A ('cim') || Hanyzik ('cím')) + (A ('hrsz') ? ', hrsz. ' + A ('hrsz') : '')], ['Építtető', [A ('epitteto') || Hanyzik ('Építtető'), A ('epitteto_cim')].filter (Boolean).join (', ')],
      ['Tervező', [A ('ceg') || Hanyzik ('cég'), A ('ceg_kamara'), A ('ceg_cim')].filter (Boolean).join (', ')]].concat (tv, [['Dokumentum', [A ('munkaszam'), A ('kiadas') ? 'kiadás: ' + A ('kiadas') : ''].filter (Boolean).join (', ') || '–'], ['Kelt', A ('kelt')]])
  };
}

// --- Ellenőrzés -------------------------------------------------------------------------
function BlokkSzoveg (b) {
  return b.map (function (x) { return x.t === 'ketto' ? x.l.map (BlokkSzoveg).join (' ') : x.t === 'tabla' ? x.sorok.map (function (r) { return r.map (function (c) { return c && c.s != null ? c.s : c; }).join (' '); }).join (' ') : x.t === 'ul' ? x.l.join (' ') : x.t === 'kep' ? 'kép' : x.s || ''; }).join (' ');
}
function Hianyok (id) { return (BlokkSzoveg (Blokkok (id)).match (/\[[^\]]*\]/g) || []); }
function Pont (id) {
  var f = FDef (id);
  if (!Benne (id)) return Kotelezo (f) && id !== 'alairo' ? 'hiany' : '';
  if (f.tipus === 'cimlap') return /\[[^\]]+\]/.test (JSON.stringify (CimlapAdat ().sorok) .replace (/^\[|\]$/g, '').replace (/\["|"\]/g, '')) ? 'figy' : 'ok';
  if (f.tipus === 'tartalom') return 'ok';
  var h = Hianyok (id);
  if (h.length) return 'figy';
  if (!BlokkSzoveg (Blokkok (id)).trim ()) return Kotelezo (f) ? 'hiany' : '';
  return 'ok';
}
function Ellenorzes () {
  var l = [];
  function U (cs, pont, cim, megj, ugr) { l.push ({ cs: cs, pont: pont, cim: cim, megj: megj, ugr: ugr }); }
  FEJEZETEK.forEach (function (f) {
    if (!Kotelezo (f)) return;
    if (f.id === 'alairo') {
      var kesz = St ('alairo').kesz || {}, tl = TervezoLista (), hi = tl.filter (function (t) { return !kesz[t.nev]; });
      U ('fej', tl.length && !hi.length ? 'ok' : 'figy', 'Aláírólap tervezőnként', !tl.length ? 'Nincs tervező az adatlapon.' : hi.length ? 'Külön PDF kell mindenkitől, személyes elektronikus aláírással. Még nem készült: ' + hi.map (function (t) { return t.nev; }).join (', ') + '.' : 'Elkészültek; aláírni a PDF-eken kell.', f.id);
      return;
    }
    var p = Pont (f.id), h = p === 'figy' ? Hianyok (f.id).length : 0;
    U ('fej', p || 'ok', Cim (f.id), (p === 'hiany' ? (Benne (f.id) ? 'Üres. ' : 'Nincs benne a dokumentumban. ') : h ? h + ' kitöltetlen hely. ' : '') + f.jog.join (', '), f.id);
  });

  // tartalmi ellenőrzések
  BEEP.map (function (s) { return [s, BeepSor (s)]; }).forEach (function (x) { if (x[1].ok === false) U ('tart', 'hiany', x[1].nev + ' nem felel meg', 'Előírás: ' + x[1].elo + ', tervezett: ' + x[1].ter + '. Eltérési engedély vagy módosítás kell.', 'beepites'); });
  SZAKKERDESEK.forEach (function (x) {
    var k = (St ('szakkerdes').valasz || {})[x[0]], a = SzakAuto (x[0]);
    if (k != null && a.v != null && (k === 1) !== a.v) U ('tart', 'figy', 'Szakkérdés: ' + x[2], '„' + (k ? 'Igen' : 'Nem') + '” a válasz, a modell alapján „' + (a.v ? 'Igen' : 'Nem') + '” lenne (' + a.miert + ').', 'szakkerdes');
  });
  var ee = EgysegEllent (); if (ee) U ('tart', 'figy', 'Ellentmondó lakásszám', ee, 'adatlap');
  var nyitott = DontNyitott ();
  if (nyitott.length) U ('tart', 'figy', 'Még eldöntendő · ' + nyitott.length, nyitott.map (function (k) { return k[1]; }).join (', ') + '.', 'dontesek');
  l = l.concat (Vizsgalatok ());
  var bt = Szam (BeepErtek ('felett')), zb = Szam (St ('zold').beepitett);
  if (isFinite (bt) && isFinite (zb) && Math.abs (bt - zb) > 0.01) U ('tart', 'figy', 'Eltérő beépített terület', 'A beépítésnél ' + F (bt) + ', a zöldfelületnél ' + F (zb) + ' m² áll.', 'zold');
  var az = (St ('asvany').sorok || []).reduce (function (s, x) { return s + (Szam (x[1]) || 0); }, 0);
  if (az > 100) U ('tart', 'hiany', 'Ásványi nyersanyag', 'Az arányok összege ' + F (az, 0) + ' %.', 'asvany');

  return l;
}

// --- Bal oldali lista ---------------------------------------------------------------------
// Négy főfül, alattuk a nézetek. A Műleírás „fejezetek” nézete a bal oldali listából nyíló bármelyik fejezet.
var FULEK = { projekt: [['adatlap', 'Adatlap'], ['dontesek', 'Döntések'], ['tervezok', 'Tervezők'], ['architools', 'Architools']], muleiras: [['fejezetek', 'Fejezetek'], ['stilus', 'Stílus'], ['tuz', 'Tűzvédelem']], ellenorzes: [['ellenorzes', 'Műleírás és jogszabály'], ['tervell', 'Tervek a modellből'], ['rajz', 'Tervlapok']], autoterv: [['geod', 'Geodézia', 'Adatok a helyszínről'], ['kornyezo', 'Környező épületek'], ['kozmuv', 'Közművek'], ['elhely', 'Elhelyezkedés', 'Telek és beépítés'], ['ephely', 'Építési hely'], ['helyrajz', 'Helyszínrajz'], ['terulet', 'Terület és beépítés'], ['idom', 'Idomtervek'], ['zold', 'Zöldfelület'], ['kituzes', 'Kitűzés', 'Föld és kitűzés'], ['kiemeles', 'Földkiemelés'], ['tereprend', 'Tereprendezés'], ['csarnok', 'Csarnok', 'Épület']] };
var fulUtolso = {}, fejUtolso = 'bevezetes';
function FulNeve (id) { return Object.keys (FULEK).filter (function (f) { return FULEK[f].some (function (n) { return n[0] === id; }); })[0] || 'muleiras'; }
function NezetE (id) { return FULEK[FulNeve (id)].some (function (n) { return n[0] === id; }); }
function FulRajz () {
  var ful = FulNeve (akt), al = NezetE (akt) ? akt : 'fejezetek', db = { ellenorzes: Ellenorzes ().filter (function (x) { return x.pont !== 'ok'; }).length, tervell: geo && ful === 'ellenorzes' ? TvNyitDb () : 0, rajz: rajzAdat && ful === 'ellenorzes' ? RjDb () : 0 };
  document.querySelectorAll ('#sav [data-ful]').forEach (function (g) { g.setAttribute ('aria-current', g.dataset.ful === ful); });
  $ ('alsav').innerHTML = FULEK[ful].map (function (n, i) { return (n[2] && i ? '<span class="cs" aria-hidden="true"></span>' : '') + '<button data-nezet="' + n[0] + '" aria-current="' + (n[0] === al) + '">' + n[1] + (n[0] in db ? '<span class="fdb">' + (db[n[0]] ? '(' + db[n[0]] + ')' : '') + '</span>' : '') + '</button>'; }).join ('');
  $ ('fo').classList.toggle ('adatlap', ful !== 'muleiras' || akt === 'tuz');
  ['nezetGomb', 'wordGomb', 'pdfGomb'].forEach (function (x) { $ (x).hidden = ful !== 'muleiras' || akt === 'tuz'; });
}
function ListaRajz () {
  var h = '', hely = '', n = 0, cimek = { eleje: 'Dokumentum eleje', leiras: 'Műszaki leírás', melleklet: 'Melléklet' };
  var kz = doc.sorrend.filter (function (id) { return !Benne (id) || Pont (id) === 'ok'; }).length; h += '<div style="padding:2px 6px">' + KeszKapcs (kz) + '</div>';
  doc.sorrend.forEach (function (id) {
    var f = FDef (id), be = Benne (id);
    if (keszRejt () && id !== akt && (!be || Pont (id) === 'ok')) { if (f.hely === 'leiras' && be && Bekerul (id)) n++; return; }
    if (f.hely !== hely) { hely = f.hely; h += '<div class="csop">' + cimek[hely] + '</div>'; }
    var sz = f.hely === 'leiras' && be && Bekerul (id) ? ++n + '.' : '';
    h += '<div class="tetel' + (id === akt ? ' akt' : '') + (be ? '' : ' ki') + '" data-id="' + id + '" tabindex="0"><span class="fogo" aria-hidden="true">⋮⋮</span>' +
      '<input type="checkbox" ' + (be ? 'checked' : '') + ' aria-label="Benne van: ' + Esc (Cim (id)) + '"' + '>' +
      '<span class="c"><span class="sz">' + sz + '</span><span title="' + Esc (Cim (id)) + '">' + Esc (Cim (id)) + '</span></span><span class="pont ' + Pont (id) + '"></span></div>';
  });
  h += '<div class="gsor" style="margin:12px 6px"><button data-m="ujfej">+ Saját fejezet</button></div><div style="padding:0 6px"><button class="link" data-m="alapsor">Kamarai sorrend vissza</button></div>';
  $ ('lista').innerHTML = h;
  PiSav ();
  FulRajz ();
}
// A fejezet a megadott másik elé vagy mögé kerül, ugyanabban a csoportban
function Athelyez (id, ide, utan) {
  if (id === ide || FDef (id).hely !== FDef (ide).hely) return;
  var l = doc.sorrend, regi = l.join ();
  l.splice (l.indexOf (id), 1);
  l.splice (l.indexOf (ide) + (utan ? 1 : 0), 0, id);
  if (l.join () !== regi) Valtozas (true);
}
function Mozgat (id, d) {
  var l = doc.sorrend.filter (function (x) { return FDef (x).hely === FDef (id).hely; }), i = l.indexOf (id);
  if (l[i + d]) Athelyez (id, l[i + d], d > 0);
}

// --- Szerkesztő ----------------------------------------------------------------------------
// Mezőkötés: data-u = "útvonal" a dokumentumban, pl. fej.zold.burkolt
function Utvonal (u, ertek) {
  var r = u.split ('\u0001'), o = doc;
  for (var i = 0; i < r.length - 1; i++) { if (o[r[i]] == null) { if (ertek === undefined) return undefined; o[r[i]] = {}; } o = o[r[i]]; }
  if (ertek === undefined) return o[r[r.length - 1]];
  MemoTorol ();
  if (ertek === null) delete o[r[r.length - 1]]; else o[r[r.length - 1]] = ertek;
}
function U () { return Array.prototype.slice.call (arguments).join ('\u0001'); }
function Be (u, hely, extra) { var e = Utvonal (u); return '<input type="text" data-u="' + Esc (u) + '" value="' + Esc (e == null ? '' : e) + '" placeholder="' + Esc (hely || '') + '" ' + (extra || '') + '>'; }
// Projektinfó-mező: a tárolt érték látszik benne, az átírt a Mentésig várakozik
var sajatSzoveg = {};
function InfoBe (az, sugo, opc, resz) {
  var v = InfoMost (az), var_ = doc.pi[az] != null, r = v.split ('\r'), ert = resz == null ? v.replace (/\r/g, ', ') : resz ? r.slice (1).join (', ') : r[0] || '';
  var kozos = ' data-i="' + Esc (az) + '"' + (resz == null ? '' : ' data-r="' + resz + '"') + ' class="' + (var_ ? 'felul' : '') + '" aria-label="' + Esc (sugo && resz != null ? sugo : az) + '"';
  if (opc && !sajatSzoveg[az]) {
    var l = opc.map (function (o) { return typeof o === 'string' ? [o, o] : o; });
    if (ert && !l.some (function (o) { return o[0] === ert; })) l.push ([ert, ert]);
    return '<select' + kozos + '><option value="">–</option>' + l.map (function (o) { return '<option value="' + Esc (o[0]) + '"' + (o[0] === ert ? ' selected' : '') + '>' + Esc (o[1]) + '</option>'; }).join ('') + '<option value="\u0002">Saját szöveg…</option></select>';
  }
  return '<input type="text"' + kozos + ' value="' + Esc (ert) + '" placeholder="' + Esc (sugo || '') + '">';
}
function InfoBeK (kulcs, sugo) { return InfoBe (InfoAz (kulcs), sugo); }
function Pipa (u, felirat, ujra) { return '<label style="display:flex;gap:7px;align-items:center"><input type="checkbox" data-u="' + Esc (u) + '"' + (ujra ? ' data-ujra="1"' : '') + (Utvonal (u) ? ' checked' : '') + '><span>' + felirat + '</span></label>'; }
// Döntés: kézi választás vagy automatikus érték az indoklásával. opc: [[érték, felirat]], a: { v, miert }
function Dontes (u, opc, a) {
  var k = Utvonal (u), kezi = k != null && k !== '', akt2 = kezi ? k : a.v;
  function Nev (v) { var o = opc.filter (function (x) { return x[0] === v; })[0]; return o ? o[1] : String (v); }
  return '<div><span class="vag">' + opc.map (function (o) { var be = o[0] === akt2; return '<button data-m="dont" data-u="' + Esc (u) + '" data-v="' + Esc (JSON.stringify (o[0])) + '" aria-pressed="' + be + '" class="' + (be ? kezi ? 'akt' : 'akt aut' : '') + '">' + Esc (o[1]) + '</button>'; }).join ('') + '</span>' +
    '<div class="halv">' + (kezi ? 'kézi' + (a.v != null && a.v !== '' && a.v !== k ? ', automatikusan „' + Esc (Nev (a.v)) + '” lenne' + (a.miert ? ' (' + Esc (a.miert) + ')' : '') : '') + ' <button class="link" data-m="dontvissza" data-u="' + Esc (u) + '">' + (a.v != null && a.v !== '' ? 'automatikusra' : 'törlés') + '</button>'
      : a.v != null && a.v !== '' ? 'automatikus' + (a.miert ? ': ' + Esc (a.miert) : '') : '<span class="valassz">válassz</span>') + '</div></div>';
}
var IN = [[true, 'Igen'], [false, 'Nem']];
function KerdSzerk (id) {
  var q = KERDESEK[id], st = St (id); if (!q) return '';
  return '<h2>Eldöntendő</h2>' + q.map (function (x) {
    var v = KerdValasz (id, x[0]), o = x[2].filter (function (y) { return y[0] === v; })[0];
    return '<div class="kerd"><div>' + Esc (x[1]) + '</div><div>' + Dontes (U ('fej', id, 'kerd', x[0]), x[2], KerdAuto (id, x)) + (o && o[3] ? Be (U ('fej', id, 'reszlet', x[0] + '.' + v), o[3], 'aria-label="' + Esc (o[3]) + '"') : '') + '</div></div>';
  }).join ('') + '<p class="halv">A válaszokból kész mondatok kerülnek a fejezetbe.' + (st.regi ? ' Ezt a szöveget még a kérdések előtt írtad át: csak az itt megadott válasz ad új mondatot, az ismétlést töröld a szövegből.' : '') + '</p>';
}
// Választható cella, saját szöveggel is
function ValasztCella (u, opc, cim) {
  var v = Utvonal (u);
  if (opc.indexOf (v) < 0) return '<div style="display:flex;gap:4px">' + Be (u, 'saját szöveg', 'aria-label="' + Esc (cim) + '"') + '<button class="x" data-m="cellalista" data-u="' + Esc (u) + '" data-v="' + Esc (opc[0]) + '" title="Vissza a listához" aria-label="Vissza a listához">▾</button></div>';
  return '<select data-u="' + Esc (u) + '" data-ujra="1" aria-label="' + Esc (cim) + '">' + opc.map (function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + Esc (o) + '</option>'; }).join ('') + '<option value="">Saját szöveg…</option></select>';
}
// --- Tömör nézetek közös elemei: egysoros fejléc (az első mondat látszik, a többi egy kattintás), lenyíló a lényeggel a fejlécében ---
// „Készek elrejtése”: egy kapcsoló minden nézetben, a projekttel mentve
function keszRejt () { return !!(doc && doc.keszRejt); }
function KeszKapcs (db) { return '<label class="kesz" title="Ami rendben van vagy ki van töltve, nem látszik. Minden nézetben egyszerre érvényes."><input type="checkbox" data-kesz="1"' + (keszRejt () ? ' checked' : '') + '> Készek elrejtése' + (db ? ' <span class="halv">' + db + (keszRejt () ? ' rejtve' : '') + '</span>' : '') + '</label>'; }
document.addEventListener ('change', function (ev) { if (!(ev.target.dataset || {}).kesz) return; doc.keszRejt = ev.target.checked ? 1 : 0; Valtozas (true); ListaRajz (); });
function Fejlec (cim, szoveg, tudni, kesz) {
  var i = szoveg.search (/\.\s+(?=[A-ZÁÉÍÓÖŐÚÜŰ0-9])/), elso = i < 0 ? szoveg : szoveg.substr (0, i + 1), tobb = [i < 0 ? '' : szoveg.substr (i + 1).trim (), tudni || ''].filter (Boolean).join (' ');
  return '<div class="fej1"><h1>' + Esc (cim) + '</h1><span class="halv">' + JogHtml (elso) + '</span>' + (tobb ? '<details><summary>' + (/§|rendelet|szabályzat|melléklet|Segédlet/.test (tobb) ? 'Jogszabály, tudnivaló' : 'Tudnivaló') + '</summary>' + JogHtml (tobb) + '</details>' : '') + (kesz == null ? '<!--kesz-->' : KeszKapcs (kesz)) + '</div>';
}
var RAJZTUDNI = 'A modellhez nem nyúl, a rajz külön munkalapra kerül. Segédlet, a tervező felelősségét nem váltja ki.';
function Nyilo (k, cim, lenyeg, h, alap) { var ny = rjAll.nyit[k] == null ? alap : rjAll.nyit[k]; return '<details class="ny" data-ny="' + Esc (k) + '"' + (ny ? ' open' : '') + '><summary><b>' + cim + '</b>' + (lenyeg ? '<span class="halv">' + lenyeg + '</span>' : '') + '</summary><div class="be">' + h + '</div></details>'; }
document.addEventListener ('click', function (ev) { // lenyíló állapotának megjegyzése; sor kinyitása kattintásra
  if (!ev.target.closest || ev.target.closest ('a,button,input,select,textarea,label')) return;
  var su = ev.target.closest ('details.ny > summary'); if (su) { rjAll.nyit[su.parentNode.dataset.ny] = !su.parentNode.open; return; }
  var b = ev.target.closest ('.tvsor > .b, .esor > .b'); if (b && !String (getSelection ())) b.parentNode.classList.toggle ('nyitva');
});
document.addEventListener ('keydown', function (ev) { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches ('.tvsor > .b, .esor > .b')) { ev.preventDefault (); ev.target.parentNode.classList.toggle ('nyitva'); } });
function Urlap (sorok) { return '<div class="urlap">' + sorok.map (function (s) { return '<label>' + s[0] + '</label><div>' + s[1] + '</div>'; }).join ('') + '</div>'; }

function SablonLista (f) {
  return (f.sablonok || []).concat ((sablon.szovegek[f.id] || []).map (function (s, i) { return [s.nev, s.szoveg, i]; }));
}
function SzovegSzerk (id, felirat) {
  var f = FDef (id), l = SablonLista (f), st = St (id);
  return '<h2>' + (felirat || 'Szöveg') + '</h2>' +
    '<div class="gsor">' + (l.length ? '<select id="sabl" style="width:auto;max-width:230px" aria-label="Sablonszöveg">' + l.map (function (s, i) { return '<option value="' + i + '">' + Esc (s[0]) + (s.length > 2 ? ' (saját)' : '') + '</option>'; }).join ('') + '</select>' +
      '<button data-m="sablcsere">Csere erre</button><button data-m="sablhozza">Hozzáfűzés</button>' : '') +
    '<button data-m="sablment">Mentés saját sablonként</button>' + (l.some (function (s) { return s.length > 2; }) ? '<button data-m="sabltorol">Saját sablon törlése</button>' : '') + '</div><div id="sablHely"></div>' +
    '<textarea data-u="' + Esc (U ('fej', id, 'szoveg')) + '" rows="' + Math.min (26, Math.max (6, (st.szoveg || '').split ('\n').length + Math.floor ((st.szoveg || '').length / 70))) + '" spellcheck="false">' + Esc (st.szoveg) + '</textarea>' +
    '<div class="halv">Alcím: sor végén kettőspont. Felsorolás: „- ” a sor elején. **félkövér**. Adat beszúrása: <select id="beszur" style="width:auto;padding:2px 6px" aria-label="Adat beszúrása"><option value="">válassz…</option>' + ADATMEZOK.map (function (m) { return '<option value="' + m[0] + '">' + Esc (m[1]) + '</option>'; }).join ('') + '</select></div>';
}
// Szerkeszthető táblázat egy tömbhöz (útvonal: tömb a dokumentumban)
function TablaSzerk (u, fej, sorok, szel, valaszt) {
  return '<table class="t sz"><tr>' + fej.map (function (x, i) { return '<th' + (szel ? ' style="width:' + szel[i] + '%"' : '') + '>' + Esc (x) + '</th>'; }).join ('') + '<th></th></tr>' + sorok.map (function (r, i) {
    return '<tr>' + fej.map (function (x, j) { var cu = u + '\u0001' + i + '\u0001' + j; if (valaszt && valaszt[j]) return '<td>' + ValasztCella (cu, valaszt[j], x) + '</td>'; return '<td><input type="text" data-u="' + Esc (cu) + '" value="' + Esc (r[j]) + '" aria-label="' + Esc (x) + '"></td>'; }).join ('') + '<td><button class="x" data-m="sortorol" data-t="' + Esc (u) + '" data-i="' + i + '" aria-label="Sor törlése">✕</button></td></tr>';
  }).join ('') + '</table><button data-m="sorhozza" data-t="' + Esc (u) + '" data-n="' + fej.length + '">+ Sor</button>';
}
function KeziValto (kezi) {
  return '<div class="gsor"><span class="vag"><button data-m="auto" class="' + (kezi ? '' : 'akt') + '">A modellből</button><button data-m="kezi" class="' + (kezi ? 'akt' : '') + '">Kézi táblázat</button></span>' +
    '<span class="halv">' + (kezi ? 'A táblázat nem követi a modellt.' : 'Frissítéskor követi a modellt.') + '</span></div>';
}

function SzerkRajz () {
  var s = $ ('szerk'), h;
  if (akt === 'adatlap') h = '<div class="egylap">' + AdatlapSzerk () + '</div>';
  else if (akt === 'tervezok') h = '<div class="egylap">' + TervezokSzerk () + '</div>';
  else if (akt === 'architools') h = '<div class="egylap">' + AtSzerk () + '</div>';
  else if (akt === 'csarnok') h = '<div class="egylap">' + CnSzerk () + '</div>';
  else if (akt === 'tuz') h = '<div class="egylap">' + TzSzerk () + '</div>';
  else if (AV_TERV[akt]) { h = '<div class="egylap">' + AvSzerk (akt) + '</div>'; if (!avAll.er[akt] && !trAll.fut && !avAll.uzenet[akt] && !trAll.uzenet && !(GdJo () && GdEltolt ())) setTimeout (terepAdat ? function () { AvUjra (akt); SzerkRajz (); } : TrIndit, 0); }
  else if (akt === 'tereprend') { h = '<div class="egylap">' + TrSzerk () + '</div>'; if (!terepAdat && !(doc.tereprend || {}).er && !trAll.fut && !trAll.uzenet) setTimeout (TrIndit, 0); }
  else if (akt === 'elhely') { h = '<div class="egylap">' + EhSzerk () + '</div>'; if (!gdAll.proba && !gdAll.fut && Gd ().fajlok.length && !GdElemek ().length) setTimeout (GdUjra, 0); }
  else if (akt === 'kornyezo') { GdModellKell (); h = '<div class="egylap">' + TtSzerk () + '</div>'; if (!gdAll.proba && !gdAll.fut && Gd ().fajlok.length && !GdElemek ().length) setTimeout (GdUjra, 0); }
  else if (akt === 'geod') { GdModellKell (); h = '<div class="egylap">' + GdSzerk () + '</div>'; if (!gdAll.proba && !gdAll.fut && Gd ().fajlok.length && !GdElemek ().length) setTimeout (GdUjra, 0); }
  else if (akt === 'dontesek') h = '<div class="egylap">' + DontesekSzerk () + '</div>';
  else if (akt === 'stilus') h = StilusSzerk ();
  else if (akt === 'ellenorzes') h = '<div class="egylap">' + EllSzerk () + '</div>';
  else if (akt === 'tervell') { h = TvSzerk (); if (!geo && !tvAll.fut && !tvAll.uzenet) setTimeout (TvIndit, 0); }
  else if (akt === 'rajz') { h = '<div class="egylap">' + RjSzerk () + '</div>'; if (!rajzAdat && !rjAll.fut && !rjAll.uzenet && RjLapok ().length) setTimeout (RjIndit, 0); }
  else {
    var f = FDef (akt), st = St (akt), sorr = doc.sorrend.filter (function (x) { return FDef (x).hely === f.hely; }), i = sorr.indexOf (akt);
    h = '<div class="fejsor"><h1>' + Esc (Cim (akt)) + '</h1><button data-m="fel" ' + (i ? '' : 'disabled') + ' aria-label="Feljebb">↑</button><button data-m="le" ' + (i < sorr.length - 1 ? '' : 'disabled') + ' aria-label="Lejjebb">↓</button>' + (f.sajat ? '<button data-m="fejtorol">Törlés</button>' : '') + '</div>' +
      '<div class="jog">' + (Kotelezo (f) ? 'Kötelező' : 'Választható') + (f.jog.length ? ' – ' + Esc (f.jog.join (', ')) : '') + '</div>';
    if (!Benne (akt)) h += '<div class="uzi' + (Kotelezo (f) ? ' figy' : '') + '">' + (akt === 'alairo' ? 'A dokumentumba nem kerül bele, mert tervezőnként külön PDF kell.' : 'Ez a fejezet most nincs a dokumentumban.') + ' <button class="link" data-m="bekapcs">Beteszem</button></div>';
    if (f.hely !== 'eleje') h += Urlap ([['Fejezetcím', Be (U ('fej', akt, 'cim'), f.cim)]]);
    h += TipusSzerk (f, st);
  }
  // a térkép a képernyőn a helyén marad, akkor is, ha a fölötte lévő szöveg hossza változik
  var TK = '#gdTerkep,#ttTerkep,#cnKep,img.avkatt', e0 = szerkUtolso === akt ? s.querySelector (TK) : null, y0 = e0 ? e0.getBoundingClientRect ().top : 0; szerkUtolso = akt;
  s.innerHTML = h; var e1 = e0 && s.querySelector (TK); if (e1) { var dy = e1.getBoundingClientRect ().top - y0; if (Math.abs (dy) > 0.5) s.scrollTop += dy; }
}
var szerkUtolso = '';

function TipusSzerk (f, st) {
  var id = f.id, e = function (k) { return U ('fej', id, k); };
  switch (f.tipus) {
    case 'cimlap':
      return '<h2>Látványkép</h2>' + (st.kep ? '<img class="bor" alt="A címlap képe" src="' + st.kep.src + '">' : '<div class="uzi">Még nincs kép.</div>') +
        '<div class="gsor"><button data-m="ablakkep">Az Archicad-ablak képe</button><button data-m="kepfajl">Kép fájlból…</button>' + (st.kep ? '<button data-m="keptorol">Kép törlése</button>' : '') + '</div><div class="halv">Az Archicad-ablak képéhez állj előbb a 3D ablakra a kívánt nézettel.</div>' +
        '<h2>Cég logója</h2>' + (sablon.logo ? '<img alt="Logó" src="' + sablon.logo + '" style="max-height:60px;max-width:220px;background:#fff;padding:4px">' : '') + '<div class="gsor"><button data-m="logofajl">Logó fájlból…</button>' + (sablon.logo ? '<button data-m="logotorol">Törlés</button>' : '') + '<span class="halv">Ezen a gépen minden projektben ez lesz.</span></div>' +
        '<h2>Adatok</h2><p class="halv">A címlap az adatlapból készül. <button class="link" data-m="lap" data-l="adatlap">Adatlap megnyitása</button></p>';
    case 'tartalom':
      return '<p>A tartalomjegyzék a benne lévő fejezetekből készül. A PDF-ben az oldalszámok maguktól kitöltődnek, a Word a megnyitáskor rákérdez a frissítésre: válaszd az Igent.</p>';
    case 'alairo': {
      var tl = TervezoLista (), kesz = st.kesz || {};
      return '<p>A rendelet szerint minden tervezőnek külön aláírólapja van, PDF/A-ban, személyes elektronikus aláírással.</p>' + Urlap ([['Eljárás', Be (U ('adat', 'eljaras'), AutoAdat ('eljaras'))]]) +
        (tl.length ? tl.map (function (t) {
          var sajat = /felelos|epitesz/.test (t.kulcs);
          return '<div class="doboz"><div class="fejsor"><div style="flex:1"><b>' + Esc (t.nev) + '</b><div class="halv">' + Esc (t.szerep + (t.jog ? ', ' + t.jog : ', nincs kamarai szám')) + '</div></div>' + (kesz[t.nev] ? '<span class="halv">elkészült: ' + Esc (kesz[t.nev]) + '</span>' : '') + '<button data-m="alairopdf" data-k="' + t.kulcs + '">PDF készítése</button></div>' +
            (sajat ? '' : Be (U ('fej', 'alairo', 'elerh', t.kulcs), Elerhetoseg (t.nev).replace (/\n/g, ', ') || 'Elérhetőség (cím, e-mail, telefon)')) + '</div>';
        }).join ('') : '<div class="uzi figy">Az adatlapon nincs tervező.</div>');
    }
    case 'nyilatkozat': return SzovegSzerk (id, 'A nyilatkozat szövege') + '<p class="halv">A fejléc, a kelt és az aláíró neve az adatlapból kerül bele.</p>';
    case 'tervjegyzek': {
      var h = KeziValto (st.kezi);
      if (st.kezi) return h + TablaSzerk (e ('kezi'), ['Jel', 'Megnevezés', 'Méretarány'], st.kezi, [24, 50, 20]);
      var m = TervMappa ();
      if (!m) return h + '<div class="uzi figy">A Tervlapkönyvben nincs tervlap.</div>';
      return h + Urlap ([['Tervlapkönyv mappája', '<select data-m="tervmappa">' + TervMappak ().map (function (x) { return '<option value="' + Esc (x.kulcs) + '"' + (x.i === m.i ? ' selected' : '') + '>' + '\u00a0\u00a0'.repeat (x.sz) + Esc (x.nev) + ' (' + x.db + ')</option>'; }).join ('') + '</select>']]) +
        '<table class="t"><tr><th></th><th>Jel</th><th>Megnevezés</th><th class="j">Méretarány</th></tr>' + TervAuto ().map (function (t) { return '<tr><td><input type="checkbox" data-m="tervki" data-k="' + Esc (t.kulcs) + '"' + (t.ki ? '' : ' checked') + ' aria-label="Benne van"></td><td>' + Esc (t.sor[0]) + '</td><td>' + Esc (t.sor[1]) + '</td><td class="j">' + t.sor[2] + '</td></tr>'; }).join ('') + '</table>' + SzovegSzerk (id, 'Megjegyzés');
    }
    case 'bevezetes':
      return '<h2>Egyedi adatok</h2><p class="halv">Amit a projektről az elején ki akarsz emelni, például ütemezés, referenciaszám, kapcsolattartó.</p>' + TablaSzerk (e ('mezok'), ['Megnevezés', 'Érték'], st.mezok || [], [36, 58]) + SzovegSzerk (id, 'Bevezető szöveg');
    case 'rendeltetes': {
      var eg = ZonaCsoportok ().filter (function (c) { return c.egyseg; });
      return '<h2>Adatok</h2>' + Urlap ([['Rendeltetés', InfoBeK ('rendeltetes')]].concat (Kapcs ('bovites') ? [['Eredeti rendeltetés', Be (e ('eredeti'))]] : [], [
        ['Önálló egységek száma', Be (U ('adat', 'egysegek'), Egysegek () ? Egysegek () + ' (' + EgysegSzam ().miert + ')' : '') + '<div class="halv">' + Esc (EgysegSzoveg ()) + '</div>'], ['Hasznos alapterület (m²)', Be (e ('hasznos'), HasznosOssz () ? F (HasznosOssz ()) + ' (zónákból)' : '')],
        ['±0,00 szint', InfoBeK ('nullaszint')], ['Legkisebb belmagasság', Be (e ('belmag'), 'zónákból')]])) +
        '<p class="halv">Hogy melyik zóna számít önálló egységnek és melyik hasznos területnek, a <button class="link" data-m="lap" data-l="helyisegek">Helyiségkimutatásban</button> állítható.</p>' + (eg.length ? Pipa (e ('egysegNelkul'), 'Az egységenkénti táblázat ne kerüljön bele') : '') + SzovegSzerk (id, 'Kiegészítés');
    }
    case 'szerkezetek': return Pipa (e ('lista'), 'A modell egyrétegű falai, födémei, gerendái, oszlopai táblázatban is') + '<p class="halv">A többrétegű szerkezeteket a <button class="link" data-m="lap" data-l="retegrendek">Rétegrendi kimutatás</button> tartalmazza.</p>' + SzovegSzerk (id);
    case 'parkolas': {
      var po = ParkOssz (), ph = KerdSzerk (id) + '<h2>Parkolómérleg</h2>' + KeziValto (st.kezi);
      if (st.kezi) ph += TablaSzerk (e ('kezi'), ['Rendeltetés', 'Számítás alapja', 'Szükséges db'], st.kezi, [34, 40, 20]);
      else {
        var db = EgysegSzam ().db, marad = Object.keys (PARK).filter (function (k) { return !db[k] && (st.plusz || []).indexOf (k) < 0; });
        ph += (Kapcs ('bovites') ? '<div class="uzi">Bővítésnél, átalakításnál csak a változásból adódó többletet kell elhelyezni: a mennyiséget eszerint írd át.</div>' : '') + (po.sorok.length ? '' : '<div class="uzi figy">Nem ismertem fel rendeltetést a modellből. Válaszd ki itt, vagy állítsd be a Helyiségkimutatásban.</div>') +
          po.sorok.map (function (x) {
            return '<div class="doboz"><div class="fejsor"><b style="flex:1">' + Esc (x.nev.charAt (0).toUpperCase () + x.nev.slice (1)) + '</b>' + (x.plusz ? '<button class="x" data-m="parktorol" data-k="' + x.k + '" aria-label="Sor törlése">✕</button>' : '') + '</div>' + Urlap ([[Esc (x.d.alap) + ' (' + x.d.me + ')', Be (e ('park') + '\u0001' + x.k + '\u0001m', isFinite (x.auto) ? F (x.auto, x.auto % 1 ? 2 : 0) + ' (modellből)' : 'add meg')], ['Szükséges db<div class="halv">' + Esc (x.elo) + '</div>', Be (e ('park') + '\u0001' + x.k + '\u0001db', isFinite (x.szamolt) ? x.szamolt + ' (számított)' : '')]]) + '</div>';
          }).join ('') + '<div class="gsor"><select data-m="parkplusz" style="width:auto" aria-label="Rendeltetés hozzáadása"><option value="">+ Rendeltetés…</option>' + marad.map (function (k) { return '<option value="' + k + '">' + Esc (REND[k].nev) + '</option>'; }).join ('') + '</select></div>';
      }
      return ph + '<div class="uzi"><b>Szükséges: ' + po.kell + ' db</b>' + (po.jo ? '' : ' (hiányos adatból)') + [po.akad ? ', ebből akadálymentes ' + po.akad : '', po.tolto ? ', töltőponttal ' + po.tolto : '', !st.kezi && po.ker ? '; kerékpár, motorkerékpár ' + po.ker : ''].join ('') + '</div>' +
        Urlap ([['Tervezett férőhely', Be (e ('tervezett'), TervParkAuto ().v ? TervParkAuto ().v + ' (' + TervParkAuto ().miert + ')' : 'add meg')], ['Ebből felszíni', Be (e ('felszin'), FelsziniPark ().db ? FelsziniPark ().db + ' (helyszínrajzról)' : '10 felett fásítani kell')], ['Tervezett kerékpárhely', Be (e ('kerTerv'), 'add meg')]]) +
        '<p class="halv">TÉKA 4. és 5. melléklet, 59–60. §. Előkészületben van olyan módosítás, amely a parkolószabályokat újraírja: beadás előtt nézd meg a hatályos szöveget.</p>' + SzovegSzerk (id);
    }
    case 'beepites': {
      return '<h2>Tervezett értékek</h2><p class="halv">Az előírások a Projektinfóból jönnek, az <button class="link" data-m="lap" data-l="adatlap">Adatlapon</button> írhatók felül. A százalékot a telekterületből számolja.</p>' +
        Urlap ([['Telek területe (m²)', InfoBeK ('telek')], ['Tervezett beépítési mód', Be (e ('bmod'), A ('bmod'))]].concat (BEEP.slice (1).map (function (s) {
          var r = BeepSor (s);
          return [s[1] + ' (' + (s[5] ? 'm²' : s[4]) + ')', '<div style="display:flex;gap:8px;align-items:center">' + Be (e (s[0]), s[0] === 'zold' && isFinite (Zold ().zold) ? F (Zold ().zold) + ' (zöldfelületből)' : BeepAuto (s[0]).v ? F (BeepAuto (s[0]).v) + ' (modellből)' : '') + '<span class="halv" style="flex:none;width:130px">előírás: ' + Esc (r.elo) + '</span></div>'];
        })).concat (AlattMod () === 'tul' ? [['Terepszint alatt az épületen túlnyúló rész (m²)', Be (e ('alatttul'), 'Automatikus tervek / Terület és beépítés számolja')]] : [])) + '<p class="halv">Ha a helyi szabályzat nem rendelkezik: előkert 5 m, hátsókert legalább 6 m, oldalkert szabadon álló és ikres beépítésnél a párkánymagasság fele, oldalhatáron állónál 4 m (TÉKA 46. §). A terepszint feletti beépítés és a szintterület a „SZÁMÍTÁSOK” tulajdonságú kitöltésekből jön, ha vannak a modellben.</p>' + SzovegSzerk (id, 'Kiegészítés');
    }
    case 'szakkerdes': {
      var nyitott = SZAKKERDESEK.filter (function (s) { return SzakValasz (s[0]) == null; }).length;
      return '<div class="gsor"><span class="halv" style="flex:1">' + (nyitott ? nyitott + ' feltételnél még nincs válasz.' : 'Minden feltételnél van válasz.') + '</span>' + (nyitott ? '<button data-m="tobbinem">A többi: Nem</button>' : '') + '</div>' +
        SZAKKERDESEK.map (function (s) {
          return '<div class="kerd"><div>' + Esc (s[1]) + '<div class="halv">' + Esc (s[2]) + '</div></div><div>' + Dontes (U ('fej', 'szakkerdes', 'valasz', s[0]), [[1, 'Igen'], [0, 'Nem']], SzakSzamAuto (s[0])) + '</div></div>';
        }).join ('') + SzovegSzerk (id, 'Kiegészítés');
    }
    case 'asvany':
      return Urlap ([['Kitermelt föld (m³)', Be (e ('ossz'))]]) + '<h2>Fajták aránya</h2>' + '<table class="t"><tr><th>Nyersanyag</th><th style="width:110px">Arány (%)</th><th></th></tr>' + (st.sorok || []).map (function (r, i) {
        return '<tr><td><select data-u="' + Esc (e ('sorok') + '\u0001' + i + '\u00010') + '" aria-label="Nyersanyag">' + ASVANYOK.map (function (a) { return '<option' + (a === r[0] ? ' selected' : '') + '>' + a + '</option>'; }).join ('') + '</select></td><td>' + Be (e ('sorok') + '\u0001' + i + '\u00011') + '</td><td><button class="x" data-m="sortorol" data-t="' + Esc (e ('sorok')) + '" data-i="' + i + '" aria-label="Sor törlése">✕</button></td></tr>';
      }).join ('') + '</table><button data-m="sorhozza" data-t="' + Esc (e ('sorok')) + '" data-n="2" data-alap="Agyag">+ Nyersanyag</button>' + KerdSzerk (id) + SzovegSzerk (id, 'Kiegészítés');
    case 'helyisegek': {
      var hh = KeziValto (st.kezi);
      if (st.kezi) return hh + TablaSzerk (e ('kezi'), ['Egység', 'Szint', 'Szám', 'Helyiség', 'Terület'], st.kezi) + SzovegSzerk (id, 'Megjegyzés');
      var nh = st.nemhasznos || {};
      var cm = CsoportMod (), ed = EgysegDb (), cn = { id: 'Zóna azonosítója', szam: 'Zónaszám eleje', egy: 'Egyetlen lakás' };
      return hh + Urlap ([['Egységek összefogása', '<select data-u="' + Esc (e ('csoport')) + '" data-ujra="1"><option value="">Automatikus (' + cn[cm.v].toLowerCase () + ')</option>' + Object.keys (cn).map (function (k) { return '<option value="' + k + '"' + (st.csoport === k ? ' selected' : '') + '>' + cn[k] + '</option>'; }).join ('') + '</select>']]) +
        (ed.n && !ed.biztos ? '<div class="uzi figy">Az egységek nem ismerhetők fel biztosan: a lakások többsége egyetlen helyiség. Egy lakás minden zónájának adj azonos azonosítót (például L.01), vagy válassz más összefogást.</div>' : '<p>' + Esc (EgysegSzoveg () ? 'Felismerve: ' + EgysegSzoveg () + '.' : '') + '</p>') +
        Pipa (e ('rejtett'), 'Rejtett fólián lévő zónák is', true) + (Zonak ().length ? '' : '<div class="uzi figy">A modellben nincs látható zóna.</div>') +
        ZonaCsoportok ().map (function (c) {
          return '<div class="doboz"><div class="fejsor"><b style="flex:1">' + Esc (c.id) + '</b><select style="width:auto" data-u="' + Esc (e ('tipus') + '\u0001' + c.id) + '" data-ujra="1" aria-label="Rendeltetés"><option value="">' + Esc (REND[c.auto].nev + ' (' + (c.honnan === 'kézi' ? 'automatikus' : c.honnan) + ')') + '</option>' + Object.keys (REND).map (function (k) { return '<option value="' + k + '"' + ((st.tipus || {})[c.id] === k ? ' selected' : '') + '>' + Esc (REND[k].nev) + '</option>'; }).join ('') + '</select></div><table class="t"><tr><th>Szám</th><th>Helyiség</th><th>Szint</th><th class="j">m²</th><th class="j">Hasznos</th></tr>' +
            c.zonak.map (function (z) { return '<tr><td>' + Esc (z.szam) + '</td><td>' + Esc (z.nev) + '</td><td>' + Esc (SzintNev (z.szint)) + '</td><td class="j">' + F (ZTer (z)) + '</td><td class="j"><input type="checkbox" data-m="hasznos" data-k="' + Esc (ZonaKulcs (z)) + '"' + (nh[ZonaKulcs (z)] ? '' : ' checked') + ' aria-label="Hasznos alapterület"></td></tr>'; }).join ('') + '</table></div>';
        }).join ('') + '<p class="halv">A rendeltetés a helyiség „Rendeltetés” tulajdonságából, az azonosítóból és a helyiségnevekből jön. A bruttó területű zónák kimaradnak. A „Hasznos” pipa nélküli helyiség a nettó alapterületben benne marad.</p>' + SzovegSzerk (id, 'Megjegyzés');
    }
    case 'retegrendek': {
      var rl = Retegrendek ();
      var sr = SzovegRetegrendek ().length, rf = RetegForras (), auto = sr ? 'szoveg' : 'modell', fn = { szoveg: 'A tervlapok szövegeiből (' + sr + ')', modell: 'A modell réteges szerkezeteiből (' + modell.retegrendek.length + ')', mind: 'Mindkettőből' };
      return Urlap ([['Honnan vegye', '<select data-u="' + Esc (e ('forras')) + '" data-ujra="1"><option value="">Automatikus: ' + (auto === 'szoveg' ? 'tervlapok szövege' : 'modell') + '</option>' + Object.keys (fn).map (function (k) { return '<option value="' + k + '"' + (st.forras === k ? ' selected' : '') + '>' + fn[k] + '</option>'; }).join ('') + '</select>']]) +
        Pipa (e ('egyhasab'), 'Egy hasábban (hosszú rétegneveknél)', true) +
        (rf !== 'modell' && RetegLapok ().length > 1 ? '<div class="doboz"><b>Munkalapok</b>' + RetegLapok ().map (function (x) { return '<div><label><input type="checkbox" data-m="rlap" data-k="' + Esc (x.nev) + '"' + (x.ki ? '' : ' checked') + '> ' + Esc (x.nev) + ' (' + x.db + ')</label></div>'; }).join ('') + '</div>' : '') +
        (rf !== 'modell' && !sr ? '<div class="uzi figy">Tervlapra tett rétegrend-szöveget nem találtam. Felismert forma soronként: vastagság, majd anyag, például „30 cm vázkerámia falazat”; fölötte a cím, például „F01 Külső fal rétegrend”.</div>' : '') +
        '<p class="halv">Amit átírsz, az frissítéskor is megmarad. ' + (rf === 'szoveg' ? 'A rétegek sorrendje a tervlapé.' : 'Falnál kívülről befelé, padlónál és tetőnél felülről lefelé.') + '</p><button data-m="ujreteg">+ Saját rétegrend</button>' +
        rl.map (function (r) {
          var k = Esc (r.k);
          return '<div class="doboz' + (r.be ? '' : ' ki') + '"><div class="fejsor">' + (r.sajat != null ? '' : '<input type="checkbox" data-m="rbe" data-k="' + k + '"' + (r.be ? ' checked' : '') + ' aria-label="Benne van">') +
            '<input type="text" class="jel" data-m="rmezo" data-k="' + k + '" data-f="jel" value="' + Esc (r.autojel ? '' : r.jel) + '" placeholder="' + Esc (r.jel) + '" aria-label="Jel"><input type="text" data-m="rmezo" data-k="' + k + '" data-f="nev" value="' + Esc (r.nev) + '" aria-label="Megnevezés">' + (r.sajat != null ? '<button class="x" data-m="rtorol" data-k="' + k + '" aria-label="Rétegrend törlése">✕</button>' : '') + '</div>' +
            '<div class="halv">' + TIPUSNEV[r.tipus] + (r.szoveg ? ', szövegből: ' + Esc (r.szoveg.lapok.slice (0, 3).join (', ')) + (r.szoveg.lapok.length > 3 ? '…' : '') : '') + (r.db ? ', ' + r.db + ' elem' : '') + (r.idk.length ? ' (' + Esc (r.idk.slice (0, 4).join (', ')) + (r.idk.length > 4 ? '…' : '') + ')' : '') + (RetegOssz (r) ? ', összesen ' + F (RetegOssz (r), 1) + ' cm' : '') + (r.felul ? ', átírva' : '') + '</div>' +
            (r.be ? '<table class="t sz">' + r.retegek.map (function (x, i) { return '<tr><td style="width:92px"><input type="text" data-m="rreteg" data-k="' + k + '" data-i="' + i + '" data-f="v" value="' + Esc (x.v) + '" aria-label="Vastagság"></td><td><input type="text" data-m="rreteg" data-k="' + k + '" data-i="' + i + '" data-f="a" value="' + Esc (x.a) + '" aria-label="Réteg"></td><td style="width:30px"><button class="x" data-m="rsortorol" data-k="' + k + '" data-i="' + i + '" aria-label="Réteg törlése">✕</button></td></tr>'; }).join ('') + '</table>' +
            '<div class="gsor"><button data-m="rsor" data-k="' + k + '">+ Réteg</button><button data-m="rfordit" data-k="' + k + '">Sorrend megfordítása</button>' + (r.felul ? '<button data-m="rvissza" data-k="' + k + '">Vissza az eredetire</button>' : '') + '</div>' : '') + '</div>';
        }).join ('') + SzovegSzerk (id, 'Megjegyzés');
    }
    case 'ertek': {
      var es = ErtekSorok (), o = es.reduce (function (x, r) { return x + (r.ossz || 0); }, 0), ei = '<p class="halv">Nettó alapterület rendeltetésenként, 245/2006. Korm. rendelet 1. melléklet. A terepszint alatti szintek a pince egységárán.</p>' + KeziValto (st.sorok);
      if (!st.sorok) ei += es.length ? '<table class="t"><tr><th>Megnevezés</th><th class="j">m²</th><th class="j">eFt/m²</th><th class="j">Érték (Ft)</th></tr>' + es.map (function (r) { return '<tr><td>' + Esc (r.nev) + '<div class="halv">' + Esc (r.kat[1]) + '</div></td><td class="j">' + F (r.m) + '</td><td class="j">' + r.kat[2] + '</td><td class="j">' + F (r.ossz, 0) + '</td></tr>'; }).join ('') + '</table><p class="halv">Rossz kategória esetén a rendeltetést a <button class="link" data-m="lap" data-l="helyisegek">Helyiségkimutatásban</button> állítsd át. Medencéhez, kéményhez, állványhoz válts kézi táblázatra.</p>' : '<div class="uzi figy">A modellben nincs látható zóna.</div>';
      else ei += es.map (function (r, i) {
        return '<div class="doboz"><div class="urlap"><label>Megnevezés</label>' + Be (U ('fej', id, 'sorok', i, 'nev'), r.nev) + '<label>Kategória</label><select data-u="' + Esc (U ('fej', id, 'sorok', i, 'kat')) + '" data-ujra="1">' + EGYSEGARAK.map (function (k) { return '<option value="' + k[0] + '"' + (k === r.kat ? ' selected' : '') + '>' + Esc (k[1]) + ' – ' + k[2] + ' eFt/' + k[3] + '</option>'; }).join ('') + '</select><label>Mennyiség (' + r.kat[3] + ')</label>' + Be (U ('fej', id, 'sorok', i, 'm')) + '</div>' +
          '<div class="gsor"><button data-m="sortorol" data-t="' + Esc (e ('sorok')) + '" data-i="' + i + '">Sor törlése</button></div></div>';
      }).join ('') + '<div class="gsor"><button data-m="ertekhozza">+ Rendeltetés</button></div>';
      return ei + '<div class="uzi"><b>Összesen: ' + F (o, 0) + ' Ft</b></div>' + SzovegSzerk (id, 'Kiegészítés');
    }
    case 'zold': {
      var fi = FaIgeny ();
      return KerdSzerk (id) + '<h2>Zöldfelület</h2>' + Urlap ([['Előírt zöldfelület (%)', InfoBeK ('e_zold')], ['Telek területe (m²)', InfoBeK ('telek')], ['Beépített terület (m²)', Be (e ('beepitett'), typeof BeepErtek ('felett') === 'number' ? F (BeepErtek ('felett')) : BeepErtek ('felett'))], ['Burkolt felület (m²)', Be (e ('burkolt'))], ['Ebből teljes értékű zöldfelület (m²)', Be (e ('teljes'), isFinite (Zold ().zold) ? F (Zold ().zold) + ' (a teljes zöldfelület)' : '')]]) +
        '<h2>Telepítendő fák</h2>' + Urlap (FAK.map (function (x) { return [x[1], Be (e ('fak') + '\u0001' + x[0], 'db')]; })) + (fi.kell ? '<p class="halv">' + F (fi.ter) + ' m² teljes értékű zöldfelülethez ' + fi.nagy + ' nagy, vagy ' + fi.kozepes + ' közepes, vagy ' + fi.kis + ' kis fa kell, vegyesen is lehet (TÉKA 50. §).</p>' : '') + SzovegSzerk (id);
    }
    case 'szakagak':
      return SZAKAGAK.map (function (s) {
        var x = (st.szak || {})[s[0]] || {}, m = x.mod || 'kulon', t = s[2] ? Tervezo (s[2]) : null;
        return '<div class="doboz"><div class="fejsor"><div style="flex:1"><b>' + s[1] + '</b><div class="halv">' + Esc ([t ? t.nev : s[2] ? 'nincs tervező az adatlapon' : '', s[3]].filter (Boolean).join (', ')) + '</div></div><select style="width:auto" data-u="' + Esc (e ('szak') + '\u0001' + s[0] + '\u0001mod') + '" data-ujra="1" aria-label="' + s[1] + '">' +
          [['kulon', 'Külön dokumentum'], ['itt', 'Itt leírva'], ['nincs', 'Nem kell']].map (function (o) { return '<option value="' + o[0] + '"' + (o[0] === m ? ' selected' : '') + '>' + o[1] + '</option>'; }).join ('') + '</select></div>' + (m === 'itt' ? '<textarea data-u="' + Esc (e ('szak') + '\u0001' + s[0] + '\u0001szoveg') + '" rows="5">' + Esc (x.szoveg != null ? x.szoveg : s[4]) + '</textarea>' : '') + '</div>';
      }).join ('') + SzovegSzerk (id, 'Kiegészítés');
    case 'csapadek': return '<div class="gsor"><button data-m="lap" data-l="architools">Átvétel az Architoolsból…</button></div>' + SzovegSzerk (id) + '<h2>Vízgyűjtő felületek</h2>' + TablaSzerk (e ('sorok'), CSAP_FEJ, st.sorok || (st.sorok = []), [40, 18, 18, 18]);
    case 'tabla': return TablaSzerk (e ('sorok'), f.tabla.fej, st.sorok, [30, 32, 32], f.tabla.valaszt) + SzovegSzerk (id, 'Megjegyzés');
    case 'foto':
      return '<div class="gsor"><button data-m="fotok">Fényképek hozzáadása…</button></div><div class="kepek">' + (st.kepek || []).map (function (k, i) {
        return '<div><img alt="" src="' + k.src + '">' + Be (U ('fej', id, 'kepek', i, 's'), 'Képaláírás') + '<div class="gsor"><button data-m="fotomozg" data-i="' + i + '" data-d="-1" ' + (i ? '' : 'disabled') + ' aria-label="Előre">←</button><button data-m="fotomozg" data-i="' + i + '" data-d="1" ' + (i < st.kepek.length - 1 ? '' : 'disabled') + ' aria-label="Hátra">→</button><button data-m="fototorol" data-i="' + i + '">Törlés</button></div></div>';
      }).join ('') + '</div>' + SzovegSzerk (id);
    default: return KerdSzerk (id) + SzovegSzerk (id);
  }
}

function AdatlapSzerk () {
  function Ures (m) { return !String (InfoMost (m[0]) || '').trim (); }
  var tele = ADATLAP.reduce (function (s, g) { return s + g.mezok.filter (function (m) { return !Ures (m); }).length; }, 0);
  function Csop (g) {
    var mz = keszRejt () ? g.mezok.filter (Ures) : g.mezok; if (!mz.length) return '';
    var h = (g.megj ? '<div class="halv">' + Esc (g.megj) + '</div>' : '') + (g.tervezo ? '<div class="gsor"><button data-m="lap" data-l="tervezok">Tervezők listája…</button>' + (ProjektTervezoi ().length ? '<button data-m="tervprojekt">A projekthez rendelt tervezők beírása</button>' : '') + '</div>' : '') + (g.masol ? '<div class="gsor"><button data-m="infomasol" data-g="' + Esc (g.masol[1]) + '" data-c="' + Esc (g.cim) + '">' + Esc (g.masol[0]) + '</button></div>' : '') +
      '<div class="urlap' + (g.tervezo ? ' terv' : '') + '">' + mz.map (function (m) {
        var nincs = !InfoSor (m[0]) ? ' <span class="ujm" title="Ebben a projektben még nincs ilyen mező, kitöltve létrejön.">· új mező</span>' : '';
        return '<label>' + Esc (m[1]) + nincs + '</label>' + (g.tervezo ? '<div class="ket">' + InfoBe (m[0], 'Név', null, 0) + InfoBe (m[0], 'Jogosultsági szám', null, 1) + TervezoValaszto (m[0]) + '</div>' : '<div>' + InfoBe (m[0], m[2], m[3]) + '</div>');
      }).join ('') + '</div>';
    return g.ritka ? '<details class="doboz"' + (ritkaNyitva ? ' open' : '') + '><summary><b>' + Esc (g.cim) + '</b></summary>' + h + '</details>' : '<section class="doboz"><h2>' + Esc (g.cim) + '</h2>' + h + '</section>';
  }
  return '<div class="lapfej">' + Fejlec ('Projekt adatlap', 'Az Archicad Projektinfója: innen veszi az adatot a pecsét, a tervlap és a műleírás.', '', tele) + '</div>' + (EgysegEllent () ? '<div class="uzi figy"><b>Ellentmondó lakásszám.</b> ' + Esc (EgysegEllent ()) + '</div>' : '') + TervlogDoboz () + '<div class="csopok">' + ADATLAP.map (Csop).join ('') + '</div>';
}
var dontNyit = [], ritkaNyitva = false, tervIdo = null;
function DontesekSzerk () {
  function Sor (k, cim, sugo, d) { return [k, '<div class="kerd"><div>' + Esc (cim) + (sugo ? '<div class="halv">' + Esc (sugo) + '</div>' : '') + '</div><div>' + d + '</div></div>', d.indexOf ('valassz') >= 0]; }
  var l = [Sor ('eljaras', 'Eljárás', '', Dontes (U ('adat', 'eljaras'), [['Építési engedélyezési eljárás', 'Engedélyezés'], ['Egyszerű bejelentés', 'Egyszerű bejelentés']], EljarasAuto ())),
    Sor ('kockazat', 'Tűzvédelmi kockázati osztály', KockazatHiany () || 'becslés, a tűzvédelmi tervező állapítja meg', Dontes (U ('adat', 'kockazat'), OSZT.map (function (x) { return [x, x]; }), KockazatAuto ()))].concat (KAPCSOLOK.map (function (k) { return Sor (k[0], k[1], k[2], Dontes (U ('kapcs', k[0]), IN, KapcsAuto (k[0]))); }));
  if (szerkUtolso !== 'dontesek') dontNyit = l.filter (function (x) { return x[2]; }).map (function (x) { return x[0]; }); // a nézet megnyitásakor dől el, így válaszoláskor nem ugrik el a sor
  var fel = l.filter (function (x) { return dontNyit.indexOf (x[0]) >= 0; }), le = l.filter (function (x) { return dontNyit.indexOf (x[0]) < 0; }), db = l.filter (function (x) { return x[2]; }).length;
  return Fejlec ('Döntések', 'Ezektől függnek a kötelező fejezetek és a szakkérdések.', '', l.length - db) +
    (fel.length ? '<h2>' + (db ? '<span class="valassz">Válaszra vár · ' + db + '</span>' : 'Megválaszolva') + '</h2>' + fel.map (function (x) { return x[1]; }).join ('') : '') + (keszRejt () ? '' : '<h2>Eldöntve vagy automatikus · ' + le.length + '</h2>' + le.map (function (x) { return x[1]; }).join ('')) +
    '<h2>Méretezési adatok</h2>' + Urlap (ADATMEZOK.filter (function (m) { return !InfoAz (m[0]) && m[0] !== 'egysegek'; }).map (function (m) { return [m[1], Be (U ('adat', m[0]), AutoAdat (m[0]).replace (/[\r\n]+/g, ' / '), doc.adat[m[0]] ? 'class="felul"' : '')]; })) +
    TorlesDoboz () + '<h2>Műleírás átvitele</h2><div class="gsor"><button data-m="fajlba">Mentés fájlba…</button><button data-m="fajlbol">Betöltés fájlból…</button></div><div class="halv">A betöltés a mostani műleírás helyére kerül.</div><div id="betoltHely"></div>';
}
var STILUSOK = { 'Letisztult': { betu: 'Calibri', meret: 11, szin: '#2f6f4f', sorkoz: 1.15, sorkizart: false }, 'Klasszikus': { betu: 'Times New Roman', meret: 12, szin: '#222222', sorkoz: 1.2, sorkizart: true }, 'Műszaki': { betu: 'Arial', meret: 10.5, szin: '#1f4e79', sorkoz: 1.15, sorkizart: false } };
function StilusSzerk () {
  var s = doc.stilus, sel = function (k, l) { return '<select data-u="' + Esc (U ('stilus', k)) + '" data-szam="' + (typeof l[0] === 'number' ? 1 : '') + '">' + l.map (function (x) { return '<option' + (String (x) === String (s[k]) ? ' selected' : '') + ' value="' + x + '">' + String (x).replace ('.', ',') + '</option>'; }).join ('') + '</select>'; };
  return '<h1>Stílus</h1><div class="gsor">' + Object.keys (STILUSOK).map (function (k) { return '<button data-m="stilus" data-k="' + k + '">' + k + '</button>'; }).join ('') + '</div>' +
    Urlap ([['Betűtípus', sel ('betu', ['Calibri', 'Arial', 'Segoe UI', 'Times New Roman', 'Georgia', 'Roboto'])], ['Betűméret (pt)', sel ('meret', [10, 10.5, 11, 11.5, 12])], ['Sorköz', sel ('sorkoz', [1, 1.15, 1.2, 1.3, 1.5])], ['Kiemelő szín', '<input type="color" data-u="' + Esc (U ('stilus', 'szin')) + '" value="' + s.szin + '">'],
      ['Címlap', '<select data-u="' + Esc (U ('stilus', 'cimlap')) + '"><option value="kepes"' + (s.cimlap === 'kepes' ? ' selected' : '') + '>Nagy látványképpel</option><option value="szoveges"' + (s.cimlap === 'szoveges' ? ' selected' : '') + '>Csak szöveg</option></select>']]) +
    '<div style="margin-top:12px;display:grid;gap:8px">' + Pipa (U ('stilus', 'sorkizart'), 'Sorkizárt szöveg') + Pipa (U ('stilus', 'fejlec'), 'Élőfej és élőláb oldalszámmal') + Pipa (U ('stilus', 'jog'), 'Jogszabályi hivatkozás a fejezetcímek alatt') + Pipa (U ('stilus', 'ujoldal'), 'Minden fejezet új oldalon') + (s.ujoldal ? '' : Pipa (U ('stilus', 'egyben'), 'Fejezeten belül ne legyen oldaltörés') + (s.egyben ? '<div class="halv" style="margin-left:24px">Ami már nem fér ki a lapon, új oldalon kezdődik. Az egy oldalnál hosszabb fejezet továbbra is több lapra kerül.</div>' : '')) + '</div>';
}
function EllSzerk () {
  var l = Ellenorzes (), nev = { tart: 'Tartalmi eltérés', jog: 'Jogszabályi vizsgálat a modellből', fej: 'Kötelező rész' };
  function Sorok (r) { return r.map (function (x) { return '<div class="esor"><span class="pont ' + x.pont + '"></span><div class="b" tabindex="0" title="' + nev[x.cs] + '. Kattintásra a teljes szöveg."><b>' + Esc (x.cim) + '</b><span class="halv">' + JogHtml (x.megj) + '</span></div><button data-m="lap" data-l="' + x.ugr + '">Megnyitás</button></div>'; }).join (''); }
  function Tem (r, k, ny) { return ['fej', 'tart', 'jog'].map (function (c) { var q = r.filter (function (x) { return x.cs === c; }); return q.length ? Nyilo ('ell-' + k + c, { fej: 'Műleírás fejezetei', tart: 'Adatok, döntések', jog: 'Jogszabályi vizsgálat a modellből' }[c], q.length, Sorok (q), ny) : ''; }).join (''); }
  function P (p) { return l.filter (function (x) { return p.indexOf (x.pont) >= 0; }); } var pi = P (['hiany']), sa = P (['figy']), jo = l.filter (function (x) { return x.pont !== 'hiany' && x.pont !== 'figy'; });
  return Fejlec ('Műleírás és jogszabály', pi.length + sa.length ? (pi.length ? pi.length + ' hiány' : '') + (pi.length && sa.length ? ', ' : '') + (sa.length ? sa.length + ' átnézendő' : '') + ', ' + jo.length + ' rendben' : 'Minden rendben', 'Alapja a 281/2024. (IX. 30.) Korm. rendelet 1. és 3. melléklete, valamint a MÉK 2025. június 1-től hatályos szabályzata. A mellékelt szakvéleményeket nem vizsgálja. Segédlet, a tervező felelősségét nem váltja ki.', jo.length) +
    (pi.length ? '<h2><span class="tvrossz">Hiányzik vagy nem felel meg · ' + pi.length + '</span></h2>' + Tem (pi, 'h', true) : '') + (sa.length ? '<h2>Átnézendő vagy kitöltetlen · ' + sa.length + '</h2>' + Tem (sa, 'f', true) : '') + (jo.length && !keszRejt () ? '<h2>Rendben · ' + jo.length + '</h2>' + Tem (jo, 'j', false) : '') + (pi.length + sa.length ? '' : '<p>Minden rendben.</p>');
}

// --- Előnézet ---------------------------------------------------------------------------
function Inline (s) { return Esc (s).replace (/\*\*(.+?)\*\*/g, '<b>$1</b>').replace (/\[[^\]]*\]/g, '<span class="hianyzik">$&</span>').replace (/\n/g, '<br>'); }
function BlokkHtml (b) {
  switch (b.t) {
    case 'ketto': return '<div class="ketto">' + b.l.map (function (l) { return '<div>' + l.map (BlokkHtml).join ('') + '</div>'; }).join ('') + '</div>';
    case 'h': return '<h3' + (b.suru ? ' class="suru"' : '') + '>' + Inline (b.s) + '</h3>';
    case 'p': return '<p' + (doc.stilus.sorkizart ? ' style="text-align:justify"' : '') + '>' + Inline (b.s) + '</p>';
    case 'ul': return '<ul>' + b.l.map (function (x) { return '<li>' + Inline (x) + '</li>'; }).join ('') + '</ul>';
    case 'kep': return '<img alt="" src="' + b.src + '">' + (b.s ? '<div class="kapcs">' + Inline (b.s) + '</div>' : '');
    case 'alairas': return '<div class="alair">' + Inline (b.s) + '</div>';
    case 'oldal': return '<hr>';
    case 'tabla': return '<table' + (b.suru ? ' class="suru"' : '') + '><colgroup>' + b.szel.map (function (w) { return '<col style="width:' + w + '%">'; }).join ('') + '</colgroup>' + (b.fej ? '<tr>' + b.fej.map (function (x, i) { return '<th' + (b.ig[i] === 'j' ? ' class="j"' : '') + '>' + Esc (x) + '</th>'; }).join ('') + '</tr>' : '') +
      b.sorok.map (function (r, ri) { return '<tr' + (b.ossz && ri === b.sorok.length - 1 ? ' class="ossz"' : r.kiemelt ? ' class="kiemelt"' : '') + '>' + b.szel.map (function (w, i) { var c = r[i], o = c && typeof c === 'object' ? c : { s: c == null ? '' : c }, k = (b.ig[i] === 'j' ? 'j ' : '') + (o.rossz ? 'rossz' : ''), t = Inline (String (o.s)); return '<td class="' + k + '">' + (b.ig[i] === 'f' || o.vastag ? '<b>' + t + '</b>' : t) + '</td>'; }).join ('') + '</tr>'; }).join ('') + '</table>';
  }
  return '';
}
function NezetRajz (ugras) {
  var n = $ ('nezet'), s = doc.stilus, sz = Osszeallit (), top = n.scrollTop, c = CimlapAdat ();
  var kulso = '<div class="lap" style="font-family:\'' + s.betu + '\',sans-serif;font-size:' + s.meret * 1.12 + 'px;line-height:' + s.sorkoz * 1.2 + '"';
  n.innerHTML = sz.map (function (x) {
    var h = kulso + ' id="n_' + x.id + '">';
    if (x.tipus === 'cimlap') {
      h += (sablon.logo ? '<img alt="" src="' + sablon.logo + '" style="max-height:46px;margin:0 0 14px">' : '') + '<div style="font-size:2em;font-weight:700;line-height:1.15;color:' + s.szin + '">' + Inline (c.fo) + '</div><div style="font-size:1.15em;margin:.3em 0 1em">' + Inline (c.al || '') + '</div>' +
        (s.cimlap === 'kepes' && St ('cimlap').kep ? '<img alt="" src="' + St ('cimlap').kep.src + '" style="width:100%;max-height:300px;object-fit:contain">' : '') + '<div style="font-size:1.25em;font-weight:600;margin:1em 0 .2em">' + c.tipus + '</div><div>' + Inline (c.fazis) + '</div>' + BlokkHtml (T (null, c.sorok, [34, 66], ['f']));
    } else {
      h += '<h1 style="color:' + s.szin + '">' + (x.szam ? x.szam + '. ' : '') + Esc (x.cim) + '</h1>' + (s.jog && x.jog.length ? '<div class="jogh">' + Esc (x.jog.join (', ')) + '</div>' : '');
      if (x.tipus === 'tartalom') h += '<table>' + sz.filter (function (y) { return y.tipus !== 'cimlap' && y.tipus !== 'tartalom'; }).map (function (y) { return '<tr><td>' + (y.szam ? y.szam + '. ' : '') + Esc (y.cim) + '</td></tr>'; }).join ('') + '</table>';
      else h += x.blokkok.map (BlokkHtml).join ('');
    }
    return h + '</div>';
  }).join ('');
  n.scrollTop = top;
  if (ugras) { var e = $ ('n_' + akt); if (e) n.scrollTop = e.offsetTop - n.offsetTop - 12; }
}

// --- Változás, mentés ---------------------------------------------------------------------
var nezetIdo = null;
// Gépelés közben a számolt összegek is kövessék; a kurzor a helyén marad
function SzerkFrissit () {
  var a = document.activeElement, u = a && a.dataset ? a.dataset.u || a.dataset.i : null, k = a && a.selectionStart, v = a && a.selectionEnd, sc = $ ('szerk'), top = sc.scrollTop;
  if (a && a.tagName === 'TEXTAREA') return;
  SzerkRajz (); sc.scrollTop = top;
  if (!u) return;
  var e = Array.prototype.filter.call (sc.querySelectorAll ('[data-u],[data-i]'), function (x) { return (x.dataset.u || x.dataset.i) === u && x.tagName !== 'BUTTON'; })[0];
  if (e) { e.focus ({ preventScroll: true }); if (e.setSelectionRange && e.type === 'text') e.setSelectionRange (k, v); }
}
function Valtozas (mind) {
  if (!tvTart) tvNyers = null;
  MemoTorol ();
  valtozott = true;
  clearTimeout (nezetIdo); nezetIdo = setTimeout (function () { ListaRajz (); NezetRajz (); if (!mind && /^(kozlekedes|ertek|zold|beepites|dontesek)$/.test (akt)) SzerkFrissit (); }, mind ? 0 : 250);
  if (mind) SzerkRajz ();
  clearTimeout (mentesIdo); mentesIdo = setTimeout (Ment, 700);
  if (!tiltva) Allapot ('Módosítva…');
}
function Ment () {
  clearTimeout (mentesIdo); mentesIdo = null;
  if (tiltva || !valtozott) return Promise.resolve ();
  valtozott = false;
  return window.MLE.Mentes (projekt + '\n' + JSON.stringify (doc)).then (function (h) {
    if (h) { valtozott = true; Allapot (Hiba (h), true); } else if (!valtozott) Allapot ('Benne van a projektben. A lemezre a .pln mentésekor kerül.');
  });
}
function SablonMent () { return window.MLE.SablonMentes (JSON.stringify (sablon)).then (function (h) { if (h) Allapot (Hiba (h), true); }); }

function Nyit (id) {
  if (id === 'fejezetek') id = doc.fej[fejUtolso] ? fejUtolso : doc.sorrend[0];
  akt = id; fulUtolso[FulNeve (id)] = NezetE (id) ? id : 'fejezetek'; if (!NezetE (id)) fejUtolso = id;
  ListaRajz (); SzerkRajz (); $ ('szerk').scrollTop = 0; NezetRajz (true); }

function ModellBetolt () {
  Allapot ('A modell olvasása…');
  return window.MLE.Adatok ().then (function (j) {
    MemoTorol ();
    try { modell = JSON.parse (j); } catch (e) { Allapot ('A modell adatai nem olvashatók.', true); return; }
    // a beírt fölösleges szóköz ne csináljon külön egységet („L.01 ” = „L.01”)
    (modell.zonak || []).forEach (function (z) { ['id', 'nev', 'szam'].forEach (function (k) { z[k] = String (z[k] || '').replace (/\s+/g, ' ').trim (); }); });
    if (doc) Object.keys (doc.pi).forEach (function (az) { if (doc.pi[az] === InfoTarolt (az)) delete doc.pi[az]; });
    Allapot (tiltva ? $ ('allapot').textContent : (RetegForras () === 'szoveg' ? SzovegRetegrendek ().length : modell.retegrendek.length) + ' rétegrend, ' + modell.zonak.length + ' zóna, ' + modell.tervlapok.filter (function (t) { return t.lap; }).length + ' tervlap beolvasva.');
  });
}
function Indul () {
  if (!window.MLE || !window.MLE.Betoltes) { setTimeout (Indul, 200); return; }
  clearTimeout (mentesIdo); valtozott = false; tiltva = false;
  window.MLE.Sablonok ().then (function (j) {
    try { var s = JSON.parse (j); if (s && s.szovegek) sablon = s; } catch (e) { /* nincs még saját sablon */ }
    return window.MLE.Betoltes ();
  }).then (function (j) {
    var b = JSON.parse (j), baj = '';
    projekt = b.projekt; doc = null;
    if (b.ujabb) { tiltva = true; baj = 'Ezt a műleírást újabb bővítménnyel mentették. Frissítsd a bővítményt; addig itt nem mentek.'; }
    else if (b.doc) { try { doc = JSON.parse (b.doc); Kiegeszit (doc); } catch (e) { doc = null; tiltva = true; baj = 'A projektben tárolt műleírás sérült. Nem írom felül; mentés kikapcsolva.'; } }
    if (!doc) doc = UjDoc ();
    return TervezokBetolt ().then (function () { TervezokFriss ().then (function (ok) { if (ok && /adatlap|tervezok/.test (akt)) SzerkFrissit (); }); }).then (ModellBetolt).then (function () { if (baj) Allapot (baj, true); Nyit (FDef (akt) && (doc.fej[akt] || NezetE (akt)) ? akt : 'adatlap'); NezetNyit (); });
  });
}
// C++ hívja projektnyitáskor, -záráskor: a másik projekt műleírását tölti be
window.ProjektValtozott = function () { gdAll = { adat: {}, uzenet: '', jo: '', fut: false, lapok: null, kep: null, proba: false }; TtFriss (); ttAll.nez = null; ttAll.orto = {}; ehAll = { csempe: ehAll.csempe, foto: {}, kep: {}, uzenet: '', jo: '', fut: false }; avAll = { uzenet: {}, rajz: {}, er: {} }; trAll.futas++; trAll.fut = false; trAll.uzenet = ''; trAll.rajz = ''; trAll.nyers = null; terepAdat = null; tvAll.futas++; rjAll.futas++; tvAll.fut = rjAll.fut = false; tvNyers = null; rajzAdat = null; rjAll.uzenet = ''; geo = null; tvAll.uzenet = ''; tvAll.felul = ''; elozoDoc = null; torlesKerd = ''; tlKihagy = {}; at.id = ''; at.adat = null; at.ki = {}; at.uzenet = ''; akt = 'adatlap'; fulUtolso = {}; fejUtolso = 'bevezetes'; Indul (); };

// Az összecsukott részek állapota újrarajzoláskor megmarad
document.addEventListener ('toggle', function (ev) { if (ev.target.dataset && ev.target.dataset.rj) rjAll.nyit[ev.target.dataset.rj] = ev.target.open; }, true);

// --- Képek ----------------------------------------------------------------------------------
function KepKicsinyit (src, max, png) {
  return new Promise (function (jo, rossz) {
    var i = new Image ();
    i.onload = function () {
      var a = Math.min (1, max / Math.max (i.width, i.height)), c = document.createElement ('canvas');
      c.width = Math.max (1, Math.round (i.width * a)); c.height = Math.max (1, Math.round (i.height * a));
      var g = c.getContext ('2d');
      if (!png) { g.fillStyle = '#fff'; g.fillRect (0, 0, c.width, c.height); }
      g.drawImage (i, 0, 0, c.width, c.height);
      jo ({ src: png ? c.toDataURL ('image/png') : c.toDataURL ('image/jpeg', 0.88), w: c.width, h: c.height });
    };
    i.onerror = function () { rossz (new Error ('kep')); };
    i.src = src;
  });
}
function FajlValaszt (tipus, tobb, fn) {
  var i = document.createElement ('input'); i.type = 'file'; i.accept = tipus; i.multiple = !!tobb;
  i.onchange = function () { fn (Array.prototype.slice.call (i.files)); };
  i.click ();
}
function Olvas (f, szoveg) { return new Promise (function (jo, rossz) { var r = new FileReader (); r.onload = function () { jo (r.result); }; r.onerror = rossz; if (szoveg) r.readAsText (f); else r.readAsDataURL (f); }); }

// --- Export ----------------------------------------------------------------------------------
function Konyvtar (nev) {
  return new Promise (function (jo, rossz) {
    if (document.querySelector ('script[src="' + nev + '"][data-kesz]')) { jo (); return; }
    var s = document.createElement ('script'); s.src = nev; s.onload = function () { s.dataset.kesz = 1; jo (); }; s.onerror = function () { rossz (new Error (nev)); }; document.head.appendChild (s);
  });
}
function FajlNev (veg, kit) { return ['01_EPI', veg, A ('munkaszam').replace (/[^\w\-áéíóöőúüűÁÉÍÓÖŐÚÜŰ]+/g, '_'), A ('kiadas')].filter (Boolean).join ('_') + '.' + kit; }
function Futtat (szoveg, fn) {
  $ ('wordGomb').disabled = $ ('pdfGomb').disabled = true; Allapot (szoveg);
  return Ment ().then (fn).then (function (h) {
    if (h === '#megse') Allapot ('Mentés megszakítva.'); else if (h) Allapot (Hiba (h), true); else { var n = Osszeallit ().reduce (function (x, y) { return x + (BlokkSzoveg (y.blokkok).match (/\[[^\]]*\]/g) || []).length; }, 0); Allapot ('A fájl elkészült.' + (n ? ' ' + n + ' kitöltetlen hely maradt benne, szögletes zárójelben.' : '')); }
    return h;
  }).catch (function (e) { Allapot ('Nem sikerült elkészíteni a fájlt: ' + e.message, true); return '#hibas'; }).then (function (h) { $ ('wordGomb').disabled = $ ('pdfGomb').disabled = false; return h; });
}
// "aa **bb** cc" → [{s, b}]
function Darabok (s) { return String (s).split (/\*\*(.+?)\*\*/).map (function (x, i) { return { s: x, b: i % 2 === 1 }; }).filter (function (x) { return x.s; }); }
function Cella (c) { return c && typeof c === 'object' ? c : { s: c == null ? '' : String (c) }; }

function PdfBetu () {
  var fajl = { 'Calibri': ['calibri', 'calibrib', 'calibrii', 'calibriz'], 'Arial': ['arial', 'arialbd', 'ariali', 'arialbi'], 'Segoe UI': ['segoeui', 'segoeuib', 'segoeuii', 'segoeuiz'], 'Times New Roman': ['times', 'timesbd', 'timesi', 'timesbi'], 'Georgia': ['georgia', 'georgiab', 'georgiai', 'georgiaz'] }[doc.stilus.betu];
  if (!fajl) return Promise.resolve ('Roboto');
  return Promise.all (fajl.map (function (f) { return window.MLE.Betu (f + '.ttf'); })).then (function (l) {
    if (l.some (function (x) { return !x; })) return 'Roboto';
    var vfs = {}, d = {};
    fajl.forEach (function (f, i) { vfs[f + '.ttf'] = l[i]; });
    pdfMake.addVirtualFileSystem (vfs);
    d[doc.stilus.betu] = { normal: fajl[0] + '.ttf', bold: fajl[1] + '.ttf', italics: fajl[2] + '.ttf', bolditalics: fajl[3] + '.ttf' };
    pdfMake.addFonts (d);
    return doc.stilus.betu;
  });
}
var LAPSZEL = 595.28 - 71 - 57;   // A4, bal margó 25 mm, jobb 20 mm
var HASABKOZ = 12;
function PdfTabla (b, szeles) {
  szeles = szeles || LAPSZEL;
  var hatar = function (i, node) { return b.fej && i === 1 ? 1 : i === 0 || i === node.table.body.length ? 0 : 0.5; };
  return { margin: b.suru ? [0, 0, 0, 5] : [0, 3, 0, 10], lineHeight: b.suru ? 1 : undefined, table: { headerRows: b.fej ? 1 : 0, keepWithHeaderRows: b.fej ? 1 : 0, dontBreakRows: true, widths: b.szel.map (function (w) { return w / 100 * szeles - 8; }), body: (b.fej ? [b.fej.map (function (x, i) { return { text: x, bold: true, alignment: b.ig[i] === 'j' ? 'right' : 'left' }; })] : []).concat (b.sorok.map (function (r, ri) {
    return b.szel.map (function (w, i) { var c = Cella (r[i]); return { text: Darabok (c.s).map (function (d) { return { text: d.s, bold: d.b || undefined }; }), bold: !!(c.vastag || c.rossz || b.ig[i] === 'f' || (b.ossz && ri === b.sorok.length - 1)), color: c.rossz ? '#a32020' : undefined, alignment: b.ig[i] === 'j' ? 'right' : 'left', fillColor: r.kiemelt ? KIEMELT : undefined, noWrap: (b.suru && i === 0) || undefined }; });
  })) }, layout: { hLineWidth: b.suru ? function () { return 0; } : hatar, vLineWidth: function () { return 0; }, hLineColor: function (i) { return b.fej && i === 1 ? '#666666' : '#d0d0d0'; }, paddingLeft: function () { return 4; }, paddingRight: function () { return 4; }, paddingTop: function () { return b.suru ? 0.4 : 3; }, paddingBottom: function () { return b.suru ? 0.4 : 3; } }, fontSize: doc.stilus.meret - (szeles < LAPSZEL ? 1.5 : 1) };
}
function PdfBlokk (b, szeles) {
  var ig = doc.stilus.sorkizart ? 'justify' : 'left', D = function (s) { return Darabok (s).map (function (d) { return { text: d.s, bold: d.b }; }); };
  switch (b.t) {
    case 'h': return { text: b.s, bold: true, fontSize: doc.stilus.meret + 0.5, margin: b.suru ? [0, 4, 0, 1] : [0, 8, 0, 3], lineHeight: b.suru ? 1 : undefined, headlineLevel: 2 };
    case 'p': return { text: D (b.s), margin: [0, 0, 0, 5], alignment: ig };
    case 'ul': return { ul: b.l.map (function (x) { return { text: D (x) }; }), margin: [6, 0, 0, 6] };
    case 'kep': return { unbreakable: true, stack: [{ image: b.src, fit: [LAPSZEL, 300], alignment: 'center' }, b.s ? { text: b.s, alignment: 'center', color: '#555555', fontSize: doc.stilus.meret - 1, margin: [0, 4, 0, 0] } : ''], margin: [0, 4, 0, 12] };
    case 'alairas': return { unbreakable: true, margin: [LAPSZEL / 2, 46, 0, 0], stack: [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: LAPSZEL / 2, y2: 0, lineWidth: 0.7 }] }, { text: b.s, alignment: 'center', margin: [0, 4, 0, 0] }] };
    case 'oldal': return { text: '', pageBreak: 'after' };
    case 'tabla': return PdfTabla (b, szeles);
    case 'ketto': var fel = (LAPSZEL - HASABKOZ) / 2; return { unbreakable: true, columnGap: HASABKOZ, columns: b.l.map (function (l) { return { width: fel, stack: l.map (function (x) { var y = PdfBlokk (x, fel); delete y.headlineLevel; return y; }) }; }) };
  }
}
// Alcím és rövid táblázata egy lapon marad
function PdfBlokkok (l) {
  var ki = [];
  for (var i = 0; i < l.length; i++) {
    var k = l[i + 1];
    if (l[i].t === 'h' && k && k.t === 'tabla' && k.sorok.length <= (k.suru ? 40 : 16)) { ki.push ({ unbreakable: true, stack: [PdfBlokk (l[i]), PdfBlokk (k)] }); i++; }
    else ki.push (PdfBlokk (l[i]));
  }
  return ki;
}
function PdfAlap (betu, cim, tartalom, tores) {
  var s = doc.stilus, bal = A ('epulet') || A ('targy');
  return { version: '1.7', subset: 'PDF/A-2b', pageSize: 'A4', pageMargins: [71, 62, 57, 57], info: { title: cim, author: A ('ceg') || (Tervezo ('t_felelos') || {}).nev || '', subject: A ('tevekenyseg') || A ('targy'), creator: 'PHN Asszisztens' }, language: 'hu-HU', displayTitle: true,
    defaultStyle: { font: betu, fontSize: s.meret, lineHeight: s.sorkoz, color: '#1a1a1a' }, content: tartalom,
    // cím ne maradjon egyedül a lap alján
    pageBreakBefore: function (n) { return !!(tores && tores (n)) || !!n.headlineLevel && n.startPosition.top > (n.headlineLevel === 1 ? 670 : 715); },
    header: function (o) { return s.fejlec && o > 1 ? { margin: [71, 30, 57, 0], columns: [{ text: bal, fontSize: 8.5, color: '#666666' }, { text: [A ('munkaszam'), A ('fazis')].filter (Boolean).join (' – '), alignment: 'right', fontSize: 8.5, color: '#666666' }] } : ''; },
    footer: function (o, db) { return s.fejlec && o > 1 ? { margin: [71, 18, 57, 0], columns: [{ text: A ('ceg'), fontSize: 8.5, color: '#666666' }, { text: o + ' / ' + db, alignment: 'right', fontSize: 8.5, color: '#666666' }] } : ''; } };
}
var PDFFELSO = 62, PDFMAG = 842 - 62 - 57;      // a szövegtükör teteje és magassága, a PdfAlap margói szerint
// csakMeret: a fejezetek hosszát adja vissza ({ azonosító: { lap, hossz } }), a Word ebből tudja, mi fér el egy oldalon
function PdfKeszit (csakMeret) {
  var s = doc.stilus, c = CimlapAdat (), k = St ('cimlap').kep, sz = Osszeallit ();
  return Konyvtar ('pdfmake.js').then (function () { return Konyvtar ('vfs_fonts.js'); }).then (PdfBetu).then (function (betu) {
    var egyben = (s.egyben && !s.ujoldal) || csakMeret, cim = c.tipus + ' – ' + c.fo;
    function Tartalom (kulon) {
    var t = [], elozo = '';
    sz.forEach (function (x, i) {
      var kezd = [];
      if (x.tipus === 'cimlap') {
        if (sablon.logo) kezd.push ({ image: sablon.logo, fit: [170, 48], margin: [0, 0, 0, 16] });
        kezd.push ({ text: c.fo, fontSize: 25, bold: true, color: s.szin, lineHeight: 1.05 }, { text: c.al || '', fontSize: 13.5, margin: [0, 5, 0, 14] });
        if (s.cimlap === 'kepes' && k) kezd.push ({ image: k.src, fit: [LAPSZEL, c.sorok.length > 11 ? 215 : 265], alignment: 'center', margin: [0, 0, 0, 14] });
        kezd.push ({ text: c.tipus, fontSize: 16, bold: true, margin: [0, 4, 0, 0] }, { text: c.fazis, fontSize: 12, margin: [0, 2, 0, 10] }, PdfTabla (T (null, c.sorok, [34, 66], ['f'])));
      } else {
        kezd.push ({ text: (x.szam ? x.szam + '. ' : '') + x.cim, fontSize: 15, bold: true, color: s.szin, margin: [0, x.hely === elozo && x.hely === 'leiras' && !s.ujoldal ? 14 : 0, 0, s.jog && x.jog.length ? 1 : 7], lineHeight: 1.1, tocItem: x.tipus !== 'tartalom', tocMargin: [0, 2, 0, 2], headlineLevel: 1, id: 'fej-' + x.id });
        if (s.jog && x.jog.length) kezd.push ({ text: x.jog.join (', '), fontSize: 8.5, color: '#777777', margin: [0, 0, 0, 7] });
        if (x.tipus === 'tartalom') kezd.push ({ toc: {} }); else kezd = kezd.concat (PdfBlokkok (x.blokkok));
        if (egyben) kezd.push ({ text: '\u00a0', fontSize: 0.1, lineHeight: 0.1, id: 'veg-' + x.id });      // a fejezet végének helye a méréshez
      }
      // a dokumentum eleji részek külön lapon, a leírás fejezetei folyamatosan
      if (i && (x.hely !== 'leiras' || elozo !== 'leiras' || s.ujoldal || kulon)) kezd[0].pageBreak = 'before';
      elozo = x.hely; t = t.concat (kezd);
    });
    return t;
    }
    if (!egyben && !csakMeret) return pdfMake.createPdf (PdfAlap (betu, cim, Tartalom ())).getBase64 ();
    // Első menet: minden fejezet új lapon, így kiderül, melyik mekkora. Második menet: ha egy fejezet a folyó
    // szövegben több lapra kerülne, mint új oldalon kezdve, akkor új oldalon kezdődik.
    var meret = {}, elozoLap = 0;
    return pdfMake.createPdf (PdfAlap (betu, cim, Tartalom (true), function (n) {
      var m = /^veg-(.*)$/.exec (n.id || ''); if (!m) return false;
      var lap = n.pageNumbers[0] - elozoLap; elozoLap = n.pageNumbers[0];
      meret[m[1]] = { lap: lap, hossz: (lap - 1) * PDFMAG + n.startPosition.top - PDFFELSO }; return false;
    })).getBase64 ().then (function () {
      if (csakMeret) return meret;
      return pdfMake.createPdf (PdfAlap (betu, cim, Tartalom (), function (n) {
        var m = /^fej-(.*)$/.exec (n.id || ''), f = m && meret[m[1]], y = n.startPosition.top - PDFFELSO;
        return !!f && y > 20 && Math.ceil ((y + f.hossz) / PDFMAG) > f.lap;
      })).getBase64 ();
    });
  });
}
function AlairoPdf (kulcs) {
  var t = TervezoLista ().filter (function (x) { return x.kulcs === kulcs; })[0];
  return Futtat ('Aláírólap készül…', function () {
    return Konyvtar ('pdfmake.js').then (function () { return Konyvtar ('vfs_fonts.js'); }).then (PdfBetu).then (function (b) {
      return pdfMake.createPdf (PdfAlap (b, 'Aláírólap – ' + t.nev, [{ text: 'Aláírólap', fontSize: 20, bold: true, color: doc.stilus.szin, margin: [0, 0, 0, 12] }].concat (AlairoBlokk (t).map (function (x) { return PdfBlokk (x); })))).getBase64 ();
    }).then (function (b64) { return window.MLE.FajlMentes (FajlNev ('Alairolap_' + t.nev.replace (/\s+/g, '_'), 'pdf') + '\n' + b64); });
  }).then (function (h) { if (!h) { Utvonal (U ('fej', 'alairo', 'kesz', t.nev), Ma ()); Valtozas (true); } });
}

function WordKeszit () {
  var s = doc.stilus, c = CimlapAdat (), k = St ('cimlap').kep, sz = Osszeallit ();
  return (s.egyben && !s.ujoldal ? PdfKeszit (true) : Promise.resolve ({})).then (function (meret) { return Konyvtar ('docx.js').then (function () { return meret; }); }).then (function (meret) {
    var D = window.docx, TW = 9355, szin = s.szin.replace ('#', ''), fel = Math.round (s.meret * 2);
    function Bajt (src) { var b = atob (src.split (',')[1]), u = new Uint8Array (b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt (i); return u; }
    function Kep (src, w, h, mw, mh) { var a = Math.min (mw / w, mh / h); return new D.ImageRun ({ type: /^data:image\/png/.test (src) ? 'png' : 'jpg', data: Bajt (src), transformation: { width: Math.round (w * a), height: Math.round (h * a) } }); }
    function Futam (t, o) { var l = []; String (t).split ('\n').forEach (function (sor, i) { Darabok (sor).forEach (function (d, j) { l.push (new D.TextRun (Object.assign ({}, o, { text: d.s, bold: d.b || (o && o.bold), break: i && !j ? 1 : undefined }))); }); }); return l; }
    var egy = false;         // a fejezet egyben marad: minden bekezdése a következővel együtt
    function Bek (t, o, r) { return new D.Paragraph (Object.assign ({ children: Futam (t, r), keepNext: egy || undefined }, o)); }
    var nincs = { style: D.BorderStyle.NONE, size: 0, color: 'auto' };
    function Tabla (b) {
      var w = b.szel.map (function (x) { return Math.round (TW * x / 100); });
      function Sor (r, fej, ossz, egyben) {
        return new D.TableRow ({ tableHeader: fej, cantSplit: true, children: w.map (function (x, i) {
          var o = Cella (r[i]);
          return new D.TableCell ({ width: { size: x, type: D.WidthType.DXA }, shading: r.kiemelt ? { type: D.ShadingType.CLEAR, color: 'auto', fill: KIEMELT.replace ('#', '') } : undefined, margins: { top: b.suru ? 0 : 50, bottom: b.suru ? 0 : 50, left: 80, right: 80 }, borders: { top: nincs, left: nincs, right: nincs, bottom: ossz || b.suru ? nincs : { style: D.BorderStyle.SINGLE, size: fej ? 8 : 4, color: fej ? '666666' : 'D0D0D0' } },
            children: [Bek (o.s, { style: b.suru ? 'Reteg' : 'Tablazat', keepNext: !!egyben || egy, alignment: b.ig[i] === 'j' ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT }, { bold: !!(fej || ossz || o.vastag || o.rossz || b.ig[i] === 'f'), color: o.rossz ? 'A32020' : undefined })] });
        }) });
      }
      return new D.Table ({ width: { size: TW, type: D.WidthType.DXA }, columnWidths: w, layout: D.TableLayoutType.FIXED, borders: { top: nincs, bottom: nincs, left: nincs, right: nincs, insideHorizontal: nincs, insideVertical: nincs },
        rows: (b.fej ? [Sor (b.fej, true, false, true)] : []).concat (b.sorok.map (function (r, i) { var u = i === b.sorok.length - 1; return Sor (r, false, b.ossz && u, !u && b.sorok.length <= (b.suru ? 40 : 16)); })) });
    }
    // Két rétegrend egymás mellett: egysoros táblázat, így a lapváltás nem vágja ketté, és a két oldal sorai
    // nem húzzák szét egymást. A vastagság jobbra zárt tabulátoron áll, a hosszú rétegnév a név alatt folytatódik.
    function Ketto (b, utolso) {
      var koz = 240, f = Math.floor ((TW - koz) / 2), v = Math.round (f * 0.17), nev = v + 130;
      function Oldal (l) {
        var k = [];
        l.forEach (function (x) {
          if (x.t === 'h') k.push (Bek (x.s, { style: 'Reteg', spacing: { after: 20 } }, { bold: true, size: fel }));
          else if (x.t === 'tabla') x.sorok.forEach (function (y) {
            var n = Cella (y[1]);
            k.push (new D.Paragraph ({ style: 'Reteg', keepNext: egy || undefined, indent: { left: nev, hanging: nev }, tabStops: [{ type: D.TabStopType.RIGHT, position: v }, { type: D.TabStopType.LEFT, position: nev }], children: [new D.TextRun ({ text: '\t' + Cella (y[0]).s + '\t', size: fel - 3 })].concat (Futam (n.s, { bold: !!n.vastag, size: fel - 3 })) }));
          });
          else k.push (Bek (x.s, { style: 'Reteg' }));
        });
        return k.length ? k : [new D.Paragraph ({ style: 'Reteg', keepNext: egy || undefined })];
      }
      function C (sz, k) { return new D.TableCell ({ width: { size: sz, type: D.WidthType.DXA }, margins: { top: 0, bottom: 0, left: 0, right: 0 }, borders: { top: nincs, left: nincs, right: nincs, bottom: nincs }, children: k }); }
      return [new D.Table ({ width: { size: TW, type: D.WidthType.DXA }, columnWidths: [f, koz, f], layout: D.TableLayoutType.FIXED, borders: { top: nincs, bottom: nincs, left: nincs, right: nincs, insideHorizontal: nincs, insideVertical: nincs },
        rows: [new D.TableRow ({ cantSplit: true, children: [C (f, Oldal (b.l[0])), C (koz, [new D.Paragraph ({ style: 'Reteg', keepNext: egy || undefined })]), C (f, Oldal (b.l[1]))] })] }), new D.Paragraph ({ keepNext: (egy && !utolso) || undefined, spacing: { after: 0, line: 160, lineRule: D.LineRuleType.EXACT }, children: [] })];
    }
    function Blokk (b, utolso) {
      switch (b.t) {
        case 'h': return [Bek (b.s, { heading: D.HeadingLevel.HEADING_2, spacing: b.suru ? { before: 60, after: 0, line: 240, lineRule: D.LineRuleType.AUTO } : undefined })];
        case 'p': return [Bek (b.s, { keepNext: (egy && !utolso) || undefined, alignment: s.sorkizart ? D.AlignmentType.JUSTIFIED : undefined })];
        case 'ul': return b.l.map (function (x, i) { return Bek (x, { keepNext: (egy && !(utolso && i === b.l.length - 1)) || undefined, bullet: { level: 0 }, spacing: { after: 40 } }); });
        case 'kep': return [new D.Paragraph ({ alignment: D.AlignmentType.CENTER, keepNext: !!b.s || (egy && !utolso), children: [Kep (b.src, b.w, b.h, 600, 400)] })].concat (b.s ? [Bek (b.s, { keepNext: (egy && !utolso) || undefined, alignment: D.AlignmentType.CENTER, spacing: { after: 240 } }, { color: '555555' })] : []);
        case 'alairas': return [Bek (b.s, { keepNext: (egy && !utolso) || undefined, alignment: D.AlignmentType.CENTER, indent: { left: TW / 2 }, spacing: { before: 1000 }, border: { top: { style: D.BorderStyle.SINGLE, size: 6, space: 4, color: '444444' } } })];
        case 'oldal': return [new D.Paragraph ({ children: [new D.PageBreak ()] })];
        case 'ketto': return Ketto (b, utolso);
        case 'tabla': return [Tabla (b), new D.Paragraph ({ keepNext: (egy && !utolso) || undefined, spacing: b.suru ? { after: 0, line: 100, lineRule: D.LineRuleType.EXACT } : { after: 60, line: 200, lineRule: D.LineRuleType.AUTO }, children: [] })];
      }
    }
    var t = [], elozo = '';
    sz.forEach (function (x, i) {
      var uj = i > 0 && (x.hely !== 'leiras' || elozo !== 'leiras' || !!s.ujoldal);
      if (x.tipus === 'cimlap') {
        t.push (Bek (c.fo, { spacing: { after: 80 } }, { bold: true, size: 50, color: szin }), Bek (c.al || '', { spacing: { after: 240 } }, { size: 27 }));
        if (s.cimlap === 'kepes' && k) t.push (new D.Paragraph ({ alignment: D.AlignmentType.CENTER, spacing: { after: 240 }, children: [Kep (k.src, k.w, k.h, 600, c.sorok.length > 11 ? 285 : 350)] }));
        t.push (Bek (c.tipus, { spacing: { after: 40 } }, { bold: true, size: 32 }), Bek (c.fazis, { spacing: { after: 160 } }, { size: 24 }), Tabla (T (null, c.sorok, [34, 66], ['f'])));
      } else if (x.tipus === 'tartalom') {
        t.push (Bek (x.cim, { pageBreakBefore: uj, spacing: { after: 160 } }, { bold: true, size: 30, color: szin }), new D.TableOfContents ('Tartalomjegyzék', { hyperlink: true, headingStyleRange: '1-1' }));
      } else {
        t.push (Bek ((x.szam ? x.szam + '. ' : '') + x.cim, { heading: D.HeadingLevel.HEADING_1, pageBreakBefore: uj }));
        if (s.jog && x.jog.length) t.push (Bek (x.jog.join (', '), { keepNext: true, spacing: { after: 140 } }, { size: 17, color: '777777' }));
        egy = x.hely === 'leiras' && !!meret[x.id] && meret[x.id].hossz < PDFMAG * 0.93;      // a hosszabb fejezet folyik tovább, ott a láncolás szétcsúsztatná a táblázatokat
        x.blokkok.forEach (function (b, j) { t = t.concat (Blokk (b, j === x.blokkok.length - 1)); });
        egy = false;
      }
      elozo = x.hely;
    });
    var jobb = [{ type: D.TabStopType.RIGHT, position: TW }], kis = { size: 17, color: '666666' };
    var sec = { properties: { titlePage: true, page: { size: { width: 11906, height: 16838 }, margin: { top: 1240, bottom: 1140, left: 1417, right: 1134, header: 600, footer: 500 } } }, children: t };
    if (s.fejlec) {
      sec.headers = { default: new D.Header ({ children: [new D.Paragraph ({ tabStops: jobb, children: [new D.TextRun (Object.assign ({ text: A ('epulet') || A ('targy') }, kis)), new D.TextRun (Object.assign ({ text: '\t' + [A ('munkaszam'), A ('fazis')].filter (Boolean).join (' – ') }, kis))] })] }), first: new D.Header ({ children: sablon.logo && sablon.logoM ? [new D.Paragraph ({ children: [Kep (sablon.logo, sablon.logoM[0], sablon.logoM[1], 220, 60)] })] : [new D.Paragraph ({})] }) };
      sec.footers = { default: new D.Footer ({ children: [new D.Paragraph ({ tabStops: jobb, children: [new D.TextRun (Object.assign ({ text: A ('ceg') }, kis)), new D.TextRun (Object.assign ({ children: ['\t', D.PageNumber.CURRENT, ' / ', D.PageNumber.TOTAL_PAGES] }, kis))] })] }), first: new D.Footer ({ children: [new D.Paragraph ({})] }) };
    }
    var d = new D.Document ({ title: c.tipus + ' – ' + c.fo, creator: A ('ceg'), subject: A ('tevekenyseg'), language: undefined,
      styles: { default: { document: { run: { font: s.betu, size: fel, language: { value: 'hu-HU' } }, paragraph: { spacing: { after: 110, line: Math.round (240 * s.sorkoz), lineRule: D.LineRuleType.AUTO } } },
        heading1: { run: { font: s.betu, size: 30, bold: true, color: szin }, paragraph: { spacing: { before: 320, after: s.jog ? 30 : 140 }, keepNext: true } }, heading2: { run: { font: s.betu, size: fel + 1, bold: true, color: '1A1A1A' }, paragraph: { spacing: { before: 180, after: 60 }, keepNext: true } } },
        paragraphStyles: [{ id: 'Tablazat', name: 'Táblázat', basedOn: 'Normal', run: { size: fel - 2 }, paragraph: { spacing: { after: 0, line: 252, lineRule: D.LineRuleType.AUTO } } }, { id: 'Reteg', name: 'Rétegrend', basedOn: 'Normal', run: { size: fel - 2 }, paragraph: { spacing: { after: 0, line: 228, lineRule: D.LineRuleType.AUTO } } }] },
      sections: [sec] });
    return D.Packer.toBase64String (d);
  });
}

// --- Események --------------------------------------------------------------------------------
function RFel (k) { var st = St ('retegrendek'); if (k.indexOf ('sajat|') === 0) return st.sajat[+k.split ('|')[1]]; st.felul = st.felul || {}; return st.felul[k] = st.felul[k] || {}; }
function RRetegek (k) { var f = RFel (k); if (!f.retegek) f.retegek = Klon (Retegrendek ().filter (function (r) { return r.k === k; })[0].retegek); return f.retegek; }

var MUVELET = {
  infoment: function () { InfoMent (); },
  tervlistaba: function (g) { var az = g.dataset.k, r = InfoMost (az).split ('\r'); HelyiTerv ().push ({ szak: SzakMezo (az)[0], nev: r[0].trim (), jog: r.slice (1).join (', ').trim (), ceg: '', email: '', tel: '' }); SablonMent ().then (SzerkRajz); },
  tervuj: function (g) { HelyiTerv ().push ({ szak: g.dataset.k, nev: '', jog: '', ceg: '', email: '', tel: '' }); SzerkRajz (); var l = document.querySelectorAll ('[data-i2="' + (sablon.tervezok.length - 1) + '"]'); if (l[0]) l[0].focus (); },
  tervtorol: function (g) { HelyiTerv ().splice (+g.dataset.i2, 1); SablonMent ().then (SzerkRajz); },
  tervfriss: function () {
    Allapot ('Frissítés a Tervlogból…');
    TervezokFriss ().then (function (ok) { if (akt === 'tervezok') SzerkRajz (); Allapot (ok ? 'A tervezők listája friss: ' + TervezoTar ().filter (function (t) { return t.tervlog; }).length + ' név a Tervlogból.' : 'A Tervlog nem válaszolt.', !ok); });
  },
  tervprojekt: function () { ProjektTervezoi ().forEach (function (x) { InfoBeir (x[0], x[1]); }); Valtozas (true); },
  atbelep: function () { var e = $ ('atEmail').value.trim (), j = $ ('atJelszo').value; if (e && j) AtBelep (e, j); },
  atfriss: function () { AtFuttat (function () { var id = at.id; return AtProjektek ().then (function () { if (id && at.id !== id) return AtValaszt (id); }); }); },
  atki: function () { at = { jegy: '', email: at.email, projektek: null, id: '', adat: null, ki: {}, fut: false, uzenet: '', hiba: false }; SzerkRajz (); },
  atatvesz: function () {
    var l = AtAjanlat ().filter (function (x) { return !at.ki[x.k]; });
    if (!l.length) { Allapot ('Nincs bejelölt adat.', true); return; }
    l.forEach (function (x) { x.tesz (); });
    doc.architools = at.id; at.uzenet = l.length + ' adat átvéve.'; at.hiba = false;
    Valtozas (true); InfoMent ();
  },
  tlfriss: function () { Allapot ('Frissítés a Tervlogból…'); TervezokFriss ().then (function (ok) { if (akt === 'adatlap') SzerkRajz (); Allapot (ok ? 'A Tervlog adatai frissek.' : 'A Tervlog nem válaszolt.', !ok); }); },
  tlkitolt: function () {
    var l = TervlogElteresek ().filter (function (x) { return !tlKihagy[x.az]; });
    if (!l.length) { Allapot ('Nincs bejelölt adat.', true); return; }
    l.forEach (function (x) { InfoBeir (x.az, x.uj); });
    Valtozas (true); InfoMent ();
  },
  rjujra: function () { rjAll.uzenet = ''; ModellBetolt ().then (RjIndit); },
  rjfazis: function (g) { doc.rajz = doc.rajz || {}; doc.rajz.fazis = g.dataset.k; Valtozas (true); },
  rjelfogad: function (g) { RjElfogad (g.dataset.k, true); },
  rjvissza: function (g) { RjElfogad (g.dataset.k, false); },
  tvall: function () { tvAll.futas++; tvAll.fut = false; tvAll.uzenet = 'A vizsgálatot leállítottad.'; SzerkRajz (); },
  tvujra: function () { tvAll.uzenet = ''; ModellBetolt ().then (TvIndit); },
  tvszur: function (g) { tvAll.szur = g.dataset.k; SzerkRajz (); },
  tvnyit: function (g) { tvAll.nyit[g.dataset.k] = true; SzerkRajz (); },
  tvfelul: function (g) { tvAll.felul = g.dataset.k; SzerkRajz (); if ($ ('tvIndok')) $ ('tvIndok').focus (); },
  tvmegse: function () { tvAll.felul = ''; SzerkRajz (); },
  tvdont: function (g) { var i = $ ('tvIndok').value.trim (); if (!i) { Allapot ('Írj rövid indoklást.', true); $ ('tvIndok').focus (); return; } TvDont (g.dataset.k, g.dataset.e, i); },
  tvvissza: function (g) { TvDont (g.dataset.k, ''); },
  tvmutat: function (g) { var t = TvEredmeny ().filter (function (x) { return x.kulcs === g.dataset.k; })[0]; if (t) window.MLE.Mutat ((t.szint || 0) + '|' + t.elemek.slice (0, 200).join (',')).then (function (h) { Allapot (h ? 'Az elem nem található a modellben. Futtasd újra az ellenőrzést.' : 'Kijelölve az alaprajzon.', !!h); }); },
  trujra: function () { trAll.uzenet = ''; TrIndit (); },
  trszerep: function (g) { var t = doc.tereprend = doc.tereprend || {}; t.szerep = t.szerep || {}; t.szerep[g.dataset.k] = g.dataset.s; TrUjra (); SzerkRajz (); },
  trpdf: function () { Futtat ('PDF készül…', function () { return TrPdf ().then (function (b) { return window.MLE.FajlMentes (FajlNev ('Tereprendezesi_terv', 'pdf') + '\n' + b); }); }); },
  avujra: function () { TrIndit (); },
  cnmodell: function (g) { g.disabled = true; Allapot ('A csarnok készül az Archicadben…'); Ment ().then (CnModell).then (function () { Allapot (cnAll.uz || 'A csarnok a modellben van.', !!cnAll.uz); }).catch (function (e) { Allapot (e.message, true); }).then (function () { if (g.isConnected) g.disabled = false; }); },
  cnalap: function () { if (!cnAll.biztos) { cnAll.biztos = 1; SzerkRajz (); setTimeout (function () { if (cnAll.biztos) { cnAll.biztos = 0; if (akt === 'csarnok') SzerkRajz (); } }, 5000); return; } cnAll.biztos = 0; var c = Cn (), m = { lap: c.lap, volt: c.volt, papir: c.papir, tsz: c.tsz, mer: c.mer, kulcs: c.kulcs, belyeg: c.belyeg, cs: c.cs, pont: c.pont, x0: c.x0, y0: c.y0, forg: c.forg, me: c.me }; doc.auto.csarnok = {}; Object.keys (m).forEach (function (k) { if (m[k]) doc.auto.csarnok[k] = m[k]; }); CnFriss (); },
  cnhely: function () { CnHelyre (); },
  cntsz: function (b) { CnTszValt (b.dataset.s); },
  cnnez: function (b) { cnAll.nez = b.dataset.s; SzerkRajz (); },
  cnrend: function (b) { CnRendelt (b.dataset.s); if (Cn ().av || Cn ().mod === 'ter') { CnAjanl (); CnHelyreTesz (); } CnFriss (); },
  cnvalt: function () { cnAll.valtNyit = !cnAll.valtNyit; SzerkRajz (); },
  cnvalaszt: function (b) { CnValaszt (CnValtLista ()[+b.dataset.s]); },
  cnvissza: function () { CnVissza (); },
  cntelekre: function () { CnTelekre (); },
  cnuj: function () { if (!cnAll.epul && !cnAll.pontVar) CnUj (); },
  cnbe: function () { FajlValaszt ('.json', false, function (l) { if (l[0]) Olvas (l[0], true).then (CnFajlbol); }); },
  cnpont: function (g) { CnPontKer (g.dataset.s); },
  cntorol: function () { if (!cnAll.epul && !cnAll.pontVar) CnTorolCs ().catch (function (e) { Allapot (e.message, true); }); },
  avpdf: function () { var id = akt; if (AV_TERV[id].onallo) AvUjra (id); Futtat ('PDF készül…', function () { return (id === 'csarnok' ? Konyvtar ('pdfmake.js').then (function () { return Konyvtar ('vfs_fonts.js'); }).then (PdfBetu).then (function (betu) { return TlPdf (id, betu); }) : AvPdf (id)).then (function (b) { return window.MLE.FajlMentes (FajlNev (AV_TERV[id].fajl, 'pdf') + '\n' + b); }); }); },
  avrajz: function (g) { var id = akt; g.disabled = true; Allapot ('Rajz készül az Archicadben…'); Ment ().then (function () { return AvRajzol (id); }).then (function () { Allapot (avAll.rajz[id]); }).catch (function (e) { Allapot (e.message, true); g.disabled = false; }); },
  avlapra: function (g) { var id = akt; g.disabled = true; Allapot ('Tervlapok készülnek az Archicadben…'); Ment ().then (function () { return TlLerak (id); }).then (function () { return Ment (); }).then (function () { Allapot (avAll.rajz[id]); }).catch (function (e) { Allapot (e.message, true); }).then (function () { if (akt === id) SzerkRajz (); g.disabled = false; }); },
  avtaj: function (g) { AvPapirBe (akt, 'allo', g.dataset.s); },
  avlapmind: function () { AvPapirBe (akt, 'mind'); },
  tkjova: function () { TkJova (); },
  kmnyit: function () { window.MLE.Megnyit ('https://ekozmu.e-epites.hu/ekozmu/').then (function (h) { if (h) Allapot ('A böngésző nem indítható.', true); }); },
  kmill: function () { KmIll (); },
  kmfajl: function () { FajlValaszt ('image/png,image/jpeg,image/bmp', false, function (l) { if (l[0]) KmBeill (l[0]); }); },
  kmdxf: function () { KmDxf (); },
  kmkepuj: function (g) { var k = AvAll ('kozmuv').kep[+g.dataset.i]; k.p = []; delete k.i; SzerkRajz (); },
  kmkeple: function (g) { AvAll ('kozmuv').kep.splice (+g.dataset.i, 1); kmKep = {}; KmFriss (); },
  kmkeplat: function (g) { var k = AvAll ('kozmuv').kep[+g.dataset.i]; k.rejt = k.rejt ? 0 : 1; KmFriss (); },
  kmszin: function (g) { var st = AvAll ('kozmuv'), n = st.nemkell = st.nemkell || {}; if (n[g.dataset.s]) delete n[g.dataset.s]; else n[g.dataset.s] = 1; KmFriss (); },
  kmtorol: function () { kmTorol = !kmTorol; kmRajz = null; kmAkt = ''; SzerkRajz (); },
  kmtorolvissza: function () { (AvAll ('kozmuv').kep || []).forEach (function (k) { delete k.tor; }); KmFriss (); },
  kmrajz: function (g) { kmAkt = ''; kmTorol = false; kmRajz = kmRajz && kmRajz.sz === +g.dataset.s ? null : { sz: +g.dataset.s, p: [] }; SzerkRajz (); },
  kmrajzvissza: function () { if (kmRajz) kmRajz.p.pop (); SzerkRajz (); },
  kmrajzkesz: function () { KmVonalKesz (); },
  kmvonalle: function (g) { AvAll ('kozmuv').vonal.splice (+g.dataset.i, 1); KmFriss (); },
  kmakt: function (g) { kmAkt = kmAkt === g.dataset.k ? '' : g.dataset.k; SzerkRajz (); },
  kmhely: function (g) { KmHely (g.dataset.k, +g.dataset.i); },
  kmauto: function (g) { KmHely (g.dataset.k, 0); },
  kmjova: function () { var st = AvAll ('kozmuv'); st.jova = !st.jova; kmAkt = ''; if (terepAdat) delete terepAdat.kmk; delete avAll.er.helyrajz; AvUjra ('kozmuv'); Valtozas (true); SzerkRajz (); },
  kmtargy: function () { GdHivas ('A tárgyak készülnek az Archicadben…', function () { return Ment ().then (KmTargyak); }); },
  tkmle: function () { TkMle (); },
  ehpdf: function () { ehAll.uzenet = ehAll.jo = ''; Futtat ('PDF készül…', function () { return EhPdf ().then (function (b) { return window.MLE.FajlMentes (FajlNev ('Telek_elhelyezkedese', 'pdf') + '\n' + b); }); }); },
  ehmod: function (g) { EhT (g.dataset.k).mod = g.dataset.s; delete ehAll.kep[g.dataset.k]; Valtozas (true); },
  ehill: function (g) { EhIll (g.dataset.k); },
  ehujra: function (g) { EhT (g.dataset.k).p = []; delete ehAll.kep[g.dataset.k]; Valtozas (true); },
  ehfoto: function (g) { EhHivas ('Fotó beolvasása…', function () { return EhFotoBe (g.dataset.k); }); },
  ehtorol: function (g) { delete EhSt ().fotok[g.dataset.k]; Valtozas (true); },
  ttbecsles: function () { TtJavaslat (); },
  ttki: function (g) { ttAll.ki = g.dataset.k; SzerkRajz (); },
  tttip: function (g) { TtBeir (ttAll.ki, 'tip', g.dataset.s); SzerkRajz (); },
  ttszint: function (g) { TtBeir (ttAll.ki, 'parkany', String (TtSzintMag (+g.dataset.s))); SzerkRajz (); },
  tthajl: function (g) { TtBeir (ttAll.ki, 'hajlas', g.dataset.s); SzerkRajz (); },
  ttrendben: function () { TtRendben (); },
  tthason: function () { TtHasonlok (); },
  ttmind: function () { TtLista ().forEach (function (x) { var a = TtAdat (x); if (a.tip) a.jova = true; }); ttAll.kep = gdAll.kep = null; Valtozas (true); SzerkRajz (); },
  ttnez: function (g) { var x = TtLista ().filter (function (y) { return y.az === ttAll.ki; })[0]; if (!x) return; var w = GdWgs (x.k).map (function (v) { return v.toFixed (6); }).join (','); window.MLE.Megnyit ('https://www.google.com/maps/@?api=1&map_action=' + (g.dataset.s === 'pano' ? 'pano&viewpoint=' + w : 'map&basemap=satellite&zoom=20&center=' + w)); },
  ttforg: function (g) { var a = Gd ().epul[g.dataset.k]; a.forg = ((a.forg || 0) + 1) % (a.tip === 'fel' ? 4 : 2); delete a.orom; delete a.hajl; a.jova = false; ttAll.kep = gdAll.kep = null; Valtozas (true); },
  ttorto: function () { GdHivas ('Az ortofotó olvasása…', TtOrtoBe); },
  ttgeoshop: function () { window.MLE.Megnyit ('https://geoshop.hu/'); },
  ttortole: function (g) { Gd ().orto.splice (+g.dataset.i, 1); ttAll.orto = {}; Valtozas (true); },
  ttlep: function (g) { TtKov (+g.dataset.s); SzerkRajz (); },
  ttkov: function () { TtKov (0); SzerkRajz (); },
  tttol: function (g) { var c = ttAll.orto[ttAll.nez]; c.elt = [(c.elt || [0, 0])[0] + +g.dataset.x, (c.elt || [0, 0])[1] + +g.dataset.y]; SzerkRajz (); },
  ttmodell: function () { GdHivas ('A tömegek készülnek az Archicadben…', function () { return Ment ().then (TtModell); }); },
  gdbe: function (g) { GdHozza (g.dataset.s); },
  gdujra: function () { gdAll.jo = ''; GdUjra (); },
  gdle: function (g) { var st = Gd (), f = st.fajlok.splice (+g.dataset.i, 1)[0]; if (f) delete gdAll.adat[f.ut]; gdAll.lapok = null; if (!st.jova) GdFriss (); gdAll.kep = null; Valtozas (true); },
  gdmod: function (g) { Gd ().mod = g.dataset.s; GdFriss (); Valtozas (true); },
  gdfordit: function () { var st = Gd (); st.negyed = ((st.negyed || 0) + 1) % 4; GdFriss (); Valtozas (true); },
  gdjova: function (g) { GdJova (!!g.dataset.s); if (!g.dataset.s) { GdFriss (); SzerkRajz (); } },
  gdmodell: function () { GdModellBe (); },
  gdnezet: function () { gdAll.nezet = null; gdAll.kep = null; SzerkRajz (); },
  ttterkep: function () { TtFordit (); },
  ttkozel: function () { ttAll.kozel = !ttAll.kozel; SzerkRajz (); },
  gdjavit: function () { GdJavit (); },
  gdnyit: function () { Nyit ('geod'); },
  avfolalap: function () { doc.auto.fol = {}; AvFolUjra (); },
  gdrajz: function () { GdHivas ('A geodézia rajza készül az Archicadben…', function () { return Ment ().then (GdRajzol); }); },
  gdexport: function () { GdHivas ('A DXF készül…', GdExport); },
  gdhrsz: function () { GdHivas ('Helyrajzi szám keresése…', GdHrsz); },
  gdgoogle: function (g) { var w = GdWgs (Gd ().mag).map (function (x) { return x.toFixed (6); }).join (','); window.MLE.Megnyit ('https://www.google.com/maps/' + (g.dataset.s === 'pano' ? '@?api=1&map_action=pano&viewpoint=' + w : 'search/?api=1&query=' + w)); },
  avmle: function () { AvMuleirasba (); },
  avall: function (g) { AvBeir (akt, g.dataset.k, g.dataset.s); },
  trterasz: function (g) { (doc.tereprend = doc.tereprend || {}).terasz = g.dataset.s; if (terepAdat) { TrUjra (); SzerkRajz (); } else TrIndit (); },
  trstilus: function (g) { (doc.tereprend = doc.tereprend || {}).stilus = g.dataset.s; if (terepAdat) { TrUjra (); SzerkRajz (); } else TrIndit (); },
  trrajz: function (g) { g.disabled = true; Allapot ('Rajz készül az Archicadben…'); Ment ().then (TrRajzol).then (function () { Allapot (trAll.rajz); }).catch (function (e) { Allapot (e.message, true); g.disabled = false; }); },
  trfej: function () { St ('tereprendezes').be = true; Valtozas (true); Nyit ('tereprendezes'); },
  trasvany: function () { var e = doc.tereprend.er; St ('asvany').ossz = String (Math.round (e.be + e.epKi)); Valtozas (true); Allapot ('Kitermelt föld: ' + TrM3 (e.be + e.epKi) + ' beírva az ásványi nyersanyag fejezetbe.'); },
  jogny: function (g) { window.MLE.Megnyit (g.dataset.u).then (function (h) { if (h) Allapot ('A böngésző nem indítható.', true); }); },
  tvment: function () { Futtat ('Mentés…', function () { return window.MLE.FajlMentes (FajlNev ('Tervellenorzes', 'json') + '\n' + btoa (unescape (encodeURIComponent (JSON.stringify (TvJson (), null, 1))))); }); },
  torles: function (g) { torlesKerd = g.dataset.k; SzerkRajz (); },
  torlesnem: function () { torlesKerd = ''; SzerkRajz (); },
  torlesigen: function () { ValaszTorles (torlesKerd === 'mind'); torlesKerd = ''; Valtozas (true); Allapot ('Törölve. A Visszavonás az ablak bezárásáig él.'); },
  torlesvissza: function () { doc = elozoDoc; elozoDoc = null; Valtozas (true); Allapot ('Visszaállítva.'); },
  infoelvet: function () { doc.pi = {}; Valtozas (true); },
  infomasol: function (g) {
    var M = function (c) { return ADATLAP.filter (function (x) { return x.cim === c; })[0].mezok; }, be = M (g.dataset.g), ki = M (g.dataset.c);
    ki.forEach (function (m, i) { InfoBeir (m[0], InfoMost (be[i][0])); }); Valtozas (true);
  },
  lap: function (g) { Nyit (g.dataset.l); },
  fel: function () { Mozgat (akt, -1); }, le: function () { Mozgat (akt, 1); },
  bekapcs: function () { St (akt).be = true; Valtozas (true); },
  ujfej: function () { var id = 'sajat' + Date.now (); doc.fej[id] = { be: true, sajat: true, cim: 'Új fejezet', szoveg: '' }; var l = doc.sorrend, i = l.length; while (i && FDef (l[i - 1]).hely !== 'leiras') i--; l.splice (i, 0, id); valtozott = true; Nyit (id); Valtozas (true); },
  fejtorol: function (g) { if (!g.dataset.b) { g.dataset.b = 1; g.textContent = 'Biztosan törlöd?'; return; } delete doc.fej[akt]; doc.sorrend = doc.sorrend.filter (function (x) { return x !== akt; }); Nyit ('bevezetes'); Valtozas (true); },
  alapsor: function () { var saj = doc.sorrend.filter (function (x) { return !Def (x); }); doc.sorrend = FEJEZETEK.map (function (f) { return f.id; }); var i = doc.sorrend.length; while (FDef (doc.sorrend[i - 1]).hely !== 'leiras') i--; Array.prototype.splice.apply (doc.sorrend, [i, 0].concat (saj)); Valtozas (true); },
  sablcsere: function () { St (akt).szoveg = SablonLista (FDef (akt))[+$ ('sabl').value][1]; Valtozas (true); },
  sablhozza: function () { var s = St (akt); s.szoveg = (s.szoveg ? s.szoveg.replace (/\s+$/, '') + '\n\n' : '') + SablonLista (FDef (akt))[+$ ('sabl').value][1]; Valtozas (true); },
  sablment: function () { $ ('sablHely').innerHTML = '<div class="gsor"><input type="text" id="sablNev" style="width:220px" placeholder="A sablon neve" aria-label="A sablon neve"><button class="fo" data-m="sablok">Mentés</button></div>'; $ ('sablNev').focus (); },
  sablok: function () { var n = $ ('sablNev').value.trim (); if (!n) return; var l = sablon.szovegek[akt] = (sablon.szovegek[akt] || []).filter (function (s) { return s.nev !== n; }); l.push ({ nev: n, szoveg: St (akt).szoveg }); SablonMent ().then (SzerkRajz); },
  sabltorol: function () { var s = SablonLista (FDef (akt))[+$ ('sabl').value]; if (s.length < 3) { Allapot ('Beépített sablon nem törölhető. Válassz a listából saját sablont.', true); return; } sablon.szovegek[akt].splice (s[2], 1); SablonMent ().then (SzerkRajz); },
  sorhozza: function (g) { var l = Utvonal (g.dataset.t); if (!Array.isArray (l)) { l = []; Utvonal (g.dataset.t, l); } var r = []; for (var i = 0; i < +g.dataset.n; i++) r.push (i ? '' : g.dataset.alap || ''); l.push (r); Valtozas (true); },
  sortorol: function (g) { Utvonal (g.dataset.t).splice (+g.dataset.i, 1); Valtozas (true); },
  ertekhozza: function () { St ('ertek').sorok.push ({ nev: '', kat: 'egyeb', m: '' }); Valtozas (true); },
  auto: function () { delete St (akt)[akt === 'ertek' ? 'sorok' : 'kezi']; Valtozas (true); },
  kezi: function () { var st = St (akt); if (st.kezi) return;
    if (akt === 'ertek') { if (!st.sorok) st.sorok = ErtekAuto ().map (function (r) { return { nev: r.nev, kat: r.kat, m: F (r.m) }; }); Valtozas (true); return; }
    st.kezi = akt === 'tervjegyzek' ? TervSorok () : akt === 'kozlekedes' ? ParkSorok ().map (function (x) { return [x.nev, x.d.alap + (isFinite (x.n) ? ': ' + Menny (x.n, x.d.me) : ''), isFinite (x.db) ? String (x.db) : '']; }) : Array.prototype.concat.apply ([], ZonaCsoportok ().map (function (c) { return c.zonak.map (function (z) { return [c.id, SzintNev (z.szint), z.szam, z.nev, F (ZTer (z)) + ' m²']; }); })); Valtozas (true); },
  dont: function (g) { Utvonal (g.dataset.u, JSON.parse (g.dataset.v)); Valtozas (true); },
  dontvissza: function (g) { Utvonal (g.dataset.u, null); Valtozas (true); },
  cellalista: function (g) { Utvonal (g.dataset.u, g.dataset.v); Valtozas (true); },
  parktorol: function (g) { var st = St ('kozlekedes'); st.plusz = st.plusz.filter (function (x) { return x !== g.dataset.k; }); if (st.park) delete st.park[g.dataset.k]; Valtozas (true); },
  tobbinem: function () { SZAKKERDESEK.forEach (function (s) { var u = U ('fej', 'szakkerdes', 'valasz', s[0]); if (SzakValasz (s[0]) == null) Utvonal (u, 0); }); Valtozas (true); },
  stilus: function (g) { Object.assign (doc.stilus, STILUSOK[g.dataset.k]); Valtozas (true); },
  ujreteg: function () { var st = St ('retegrendek'); (st.sajat = st.sajat || []).push ({ jel: '', nev: 'Új rétegrend', retegek: [{ v: '', a: '' }] }); Valtozas (true); },
  rtorol: function (g) { St ('retegrendek').sajat.splice (+g.dataset.k.split ('|')[1], 1); Valtozas (true); },
  rsor: function (g) { RRetegek (g.dataset.k).push ({ v: '', a: '' }); Valtozas (true); },
  rsortorol: function (g) { RRetegek (g.dataset.k).splice (+g.dataset.i, 1); Valtozas (true); },
  rfordit: function (g) { RRetegek (g.dataset.k).reverse (); Valtozas (true); },
  rvissza: function (g) { delete RFel (g.dataset.k).retegek; Valtozas (true); },
  ablakkep: function () { Allapot ('Kép készül az Archicad-ablakról…'); window.MLE.AblakKep ().then (function (u) { if (!u || u.charAt (0) === '#') { Allapot (Hiba (u || '#ablak'), true); return; } return KepKicsinyit (u, 1800).then (function (k) { St ('cimlap').kep = k; Valtozas (true); }); }); },
  kepfajl: function () { FajlValaszt ('image/*', false, function (l) { if (l[0]) Olvas (l[0]).then (function (u) { return KepKicsinyit (u, 1800); }).then (function (k) { St ('cimlap').kep = k; Valtozas (true); }).catch (function () { Allapot ('Ez a kép nem olvasható.', true); }); }); },
  keptorol: function () { delete St ('cimlap').kep; Valtozas (true); },
  logofajl: function () { FajlValaszt ('image/*', false, function (l) { if (l[0]) Olvas (l[0]).then (function (u) { return KepKicsinyit (u, 800, true); }).then (function (k) { sablon.logo = k.src; sablon.logoM = [k.w, k.h]; SablonMent (); Valtozas (true); }).catch (function () { Allapot ('Ez a kép nem olvasható.', true); }); }); },
  logotorol: function () { sablon.logo = ''; SablonMent (); Valtozas (true); },
  fotok: function () { FajlValaszt ('image/*', true, function (l) { var st = St ('foto'); st.kepek = st.kepek || []; l.reduce (function (p, f) { return p.then (function () { return Olvas (f).then (function (u) { return KepKicsinyit (u, 1600); }).then (function (k) { k.s = ''; st.kepek.push (k); }).catch (function () { Allapot (f.name + ' nem olvasható.', true); }); }); }, Promise.resolve ()).then (function () { Valtozas (true); }); }); },
  fototorol: function (g) { St ('foto').kepek.splice (+g.dataset.i, 1); Valtozas (true); },
  fotomozg: function (g) { var l = St ('foto').kepek, i = +g.dataset.i, x = l.splice (i, 1)[0]; l.splice (i + +g.dataset.d, 0, x); Valtozas (true); },
  alairopdf: function (g) { AlairoPdf (g.dataset.k); },
  fajlba: function () { Futtat ('Mentés…', function () { return window.MLE.FajlMentes (FajlNev ('Muleiras', 'json') + '\n' + btoa (unescape (encodeURIComponent (JSON.stringify ({ phn_muleiras: 1, doc: doc }))))); }); },
  fajlbol: function () { FajlValaszt ('.json', false, function (l) { if (l[0]) Olvas (l[0], true).then (function (s) { var d; try { d = JSON.parse (s); } catch (e) { d = null; } if (!d || !d.phn_muleiras || !d.doc || !d.doc.fej) { Allapot ('Ez nem műleírásfájl.', true); return; } doc = d.doc; if (doc.v >= 3) doc.pi = {}; Kiegeszit (doc); Valtozas (true); }); }); }
};

document.addEventListener ('click', function (ev) {
  var g = ev.target.closest ('button[data-m]');
  if (g) { MUVELET[g.dataset.m] (g); return; }
  var l = ev.target.closest ('#sav [data-ful]'); if (l && doc) { Nyit (fulUtolso[l.dataset.ful] || FULEK[l.dataset.ful][0][0]); return; }
  l = ev.target.closest ('#alsav [data-nezet]'); if (l && doc) { Nyit (l.dataset.nezet); return; }
  var t = ev.target.closest ('.tetel');
  if (t && ev.target.type !== 'checkbox') Nyit (t.dataset.id);
});
document.addEventListener ('keydown', function (ev) {
  if (ev.key === 'Enter' && /^at(Email|Jelszo)$/.test (ev.target.id)) { MUVELET.atbelep (); return; }
  if (!ev.target.classList || !ev.target.classList.contains ('tetel')) return;
  if (ev.key === 'Enter') Nyit (ev.target.dataset.id);
  if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) { ev.preventDefault (); Mozgat (ev.target.dataset.id, ev.key === 'ArrowUp' ? -1 : 1); }
});
function InfoMezoValt (e) {
  var az = e.dataset.i, v = e.value;
  if (e.dataset.r != null) { var r = InfoMost (az).split ('\r'), uj = [r[0] || '', r.slice (1).join (', ')]; uj[+e.dataset.r] = v.trim (); v = uj[1] ? uj.join ('\r') : uj[0]; }
  InfoBeir (az, v); e.classList.toggle ('felul', doc.pi[az] != null);
}
document.addEventListener ('toggle', function (ev) { if (ev.target.matches ('details.doboz')) ritkaNyitva = ev.target.open; }, true);
document.addEventListener ('input', function (ev) {
  var e = ev.target;
  if (e.dataset.i) { if (e.tagName !== 'SELECT') { InfoMezoValt (e); Valtozas (); } return; }
  if (e.dataset.u && e.type !== 'checkbox' && e.tagName !== 'SELECT') { Utvonal (e.dataset.u, e.value === '' && !/\u0001\d+\u0001|szoveg$/.test (e.dataset.u) ? null : e.value); Valtozas (); }
  else if (e.dataset.m === 'tervmezo') { HelyiTerv ()[+e.dataset.i2][e.dataset.f] = e.value; clearTimeout (tervIdo); tervIdo = setTimeout (SablonMent, 600); }
  else if (e.dataset.m === 'rmezo') { RFel (e.dataset.k)[e.dataset.f] = e.value; Valtozas (); }
  else if (e.dataset.m === 'rjok') RjElfogad (e.dataset.k, e.checked);
  else if (e.dataset.m === 'tvspec') { tvAll.spec = e.checked; MemoTorol (); SzerkRajz (); }
  else if (e.dataset.m === 'atbe') at.ki[e.dataset.k] = !e.checked;
  else if (e.dataset.m === 'atproj') { var ai = e.value; AtFuttat (function () { return AtValaszt (ai); }); }
  else if (e.dataset.m === 'tlbe') tlKihagy[e.dataset.k] = !e.checked;
  else if (e.dataset.m === 'rlap') { var rs = St ('retegrendek'); (rs.lapki = rs.lapki || {})[e.dataset.k] = !e.checked; Valtozas (true); }
  else if (e.dataset.m === 'rreteg') { RRetegek (e.dataset.k)[+e.dataset.i][e.dataset.f] = e.value; Valtozas (); }
});
document.addEventListener ('change', function (ev) {
  if (ev.target.dataset && ev.target.dataset.tr) { (doc.tereprend = doc.tereprend || {})[ev.target.dataset.tr] = Number (ev.target.value); TrUjra (); SzerkRajz (); return; }
  if (ev.target.dataset && ev.target.dataset.eh) { EhBeir (ev.target); return; }
  if (ev.target.dataset && ev.target.dataset.tt === 'hajl') { TtHajl (ev.target.dataset.k, +ev.target.dataset.i, ev.target.value); return; }
  if (ev.target.dataset && ev.target.dataset.tt) { TtBeir (ev.target.dataset.k, ev.target.dataset.tt, /^(jova|bont)$/.test (ev.target.dataset.tt) ? ev.target.checked : ev.target.value); return; }
  if (ev.target.dataset && ev.target.dataset.gd) { GdBeir (ev.target); return; }
  if (ev.target.dataset && ev.target.dataset.ap) { AvPapirBe (akt, ev.target.dataset.ap, ev.target.value.trim ()); return; }
  if (ev.target.dataset && ev.target.dataset.km) { KmBeir (ev.target); return; }
  if (ev.target.dataset && ev.target.dataset.av) { AvBeir (akt, ev.target.dataset.av, ev.target.value.trim ()); return; }
  var e = ev.target, d = e.dataset;
  if (d.i) { if (e.tagName !== 'SELECT') return; if (e.value === '\u0002') { sajatSzoveg[d.i] = true; SzerkRajz (); return; } InfoMezoValt (e); Valtozas (true); return; }
  if (e.id === 'beszur' && e.value) { var t = document.querySelector ('#szerk textarea[data-u$="' + akt + '\u0001szoveg"]'); t.setRangeText ('{' + e.value + '}', t.selectionStart, t.selectionEnd, 'end'); t.dispatchEvent (new Event ('input', { bubbles: true })); e.value = ''; t.focus (); return; }
  if (e.closest && e.closest ('.tetel')) { St (e.closest ('.tetel').dataset.id).be = e.checked; Valtozas (true); return; }
  if (d.u && (e.type === 'checkbox' || e.tagName === 'SELECT')) { Utvonal (d.u, e.type === 'checkbox' ? e.checked : d.szam ? +e.value : e.value); Valtozas (!!d.ujra || d.u.indexOf ('kapcs') === 0); }
  else if (d.m === 'tervval') { if (e.value) { InfoBeir (d.k, e.value); Valtozas (true); } }
  else if (d.m === 'tervmappa') { St ('tervjegyzek').mappa = e.value; rajzAdat = null; rjAll.uzenet = ''; Valtozas (true); }
  else if (d.m === 'tervki') { rajzAdat = null; rjAll.uzenet = ''; Utvonal (U ('fej', 'tervjegyzek', 'kihagy', d.k), !e.checked); Valtozas (); }
  else if (d.m === 'parkplusz' && e.value) { var kp = St ('kozlekedes'); (kp.plusz = kp.plusz || []).push (e.value); Valtozas (true); }
  else if (d.m === 'hasznos') { Utvonal (U ('fej', 'helyisegek', 'nemhasznos', d.k), !e.checked); Valtozas (); }
  else if (d.m === 'rbe') { RFel (d.k).be = e.checked; Valtozas (true); }
});
// Húzás a listában. Egérkövetéssel, mert az Archicad beágyazott böngészője a HTML fogd-és-vidd eseményeket nem adja át megbízhatóan.
var huz = null, huzVolt = false;
function HuzJel () { document.querySelectorAll ('.tetel.cel, .tetel.cel2').forEach (function (x) { x.classList.remove ('cel', 'cel2'); }); }
function HuzVege (letesz) {
  var h = huz; huz = null; if (!h) return;
  clearInterval (h.gorg); HuzJel (); document.body.classList.remove ('huz'); h.e.classList.remove ('viszi');
  if (!h.megy) return;
  huzVolt = true; setTimeout (function () { huzVolt = false; }, 0);
  if (letesz && h.cel) Athelyez (h.id, h.cel, h.utan);
}
function HuzHely () {
  // a csoport (dokumentum eleje, műszaki leírás, melléklet) sorai közül az, amelyiknél a mutató jár; a csoporton kívül a széle
  var hely = FDef (huz.id).hely, l = Array.prototype.filter.call (document.querySelectorAll ('#lista .tetel'), function (x) { return FDef (x.dataset.id).hely === hely; }), c = null, utan = false;
  for (var i = 0; i < l.length; i++) { var r = l[i].getBoundingClientRect (); c = l[i]; utan = huz.y > r.top + r.height / 2; if (!utan || huz.y < r.bottom) break; }
  HuzJel (); huz.cel = c.dataset.id; huz.utan = utan;
  if (huz.cel !== huz.id) c.classList.add (utan ? 'cel2' : 'cel');
}
document.addEventListener ('mousedown', function (e) {
  var t = e.button === 0 && e.target.closest && e.target.closest ('#lista .tetel');
  if (!t || !doc || e.target.type === 'checkbox') return;
  huz = { id: t.dataset.id, e: t, y0: e.clientY, y: e.clientY, megy: false };
});
document.addEventListener ('mousemove', function (e) {
  if (!huz) return;
  if (!(e.buttons & 1)) { HuzVege (false); return; }
  huz.y = e.clientY;
  if (!huz.megy) {
    if (Math.abs (huz.y - huz.y0) < 5) return;
    huz.megy = true; document.body.classList.add ('huz'); huz.e.classList.add ('viszi');
    // a lista szélénél magától gördül
    huz.gorg = setInterval (function () { var g = $ ('lista'), r; while (g && g.scrollHeight <= g.clientHeight + 1) g = g.parentElement; if (!g || !huz) return; r = g.getBoundingClientRect (); var d = huz.y < Math.max (r.top, 0) + 36 ? -10 : huz.y > Math.min (r.bottom, innerHeight) - 36 ? 10 : 0; if (d) { g.scrollTop += d; HuzHely (); } }, 30);
  }
  e.preventDefault (); HuzHely ();
});
document.addEventListener ('mouseup', function () { HuzVege (true); });
window.addEventListener ('blur', function () { HuzVege (false); });
document.addEventListener ('keydown', function (e) { if (e.key === 'Escape') HuzVege (false); });
document.addEventListener ('click', function (e) { if (huzVolt) { huzVolt = false; e.stopPropagation (); e.preventDefault (); } }, true);

$ ('frissGomb').onclick = function () { ModellBetolt ().then (function () { ListaRajz (); SzerkRajz (); NezetRajz (); }); };
$ ('nezetGomb').onclick = function () { var k = $ ('fo').classList.toggle ('keskeny'); this.textContent = k ? 'Előnézet' : 'Előnézet elrejtése'; };
$ ('pdfGomb').onclick = function () { Futtat ('PDF készül…', function () { return PdfKeszit ().then (function (b) { return window.MLE.FajlMentes (FajlNev ('Muszaki_leiras', 'pdf') + '\n' + b); }); }); };
$ ('wordGomb').onclick = function () { Futtat ('Word készül…', function () { return WordKeszit ().then (function (b) { return window.MLE.FajlMentes (FajlNev ('Muszaki_leiras', 'docx') + '\n' + b); }); }); };

Indul ();

// A nyitóoldal gombjai: a C++ hívja, illetve az első betöltés vége
function NezetNyit () { if (doc && window.MLE.KertNezet) window.MLE.KertNezet ().then (function (n) { if (n && NezetE (n) || n === 'fejezetek') Nyit (n); }); }
