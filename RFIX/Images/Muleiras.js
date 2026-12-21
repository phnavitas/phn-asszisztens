// PHN Műleírás – szerkesztő. Az adatot és a tárolást az MLE objektum (C++) adja.
'use strict';

var modell = { info: [], tervlapok: [], retegrendek: [], egyszeruek: [], zonak: [], szintek: [] };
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
  var d = { v: 1, adat: {}, kapcs: {}, sorrend: FEJEZETEK.map (function (f) { return f.id; }), fej: {},
    stilus: { betu: 'Calibri', meret: 11, szin: '#2f6f4f', sorkoz: 1.15, sorkizart: true, jog: true, fejlec: true, cimlap: 'kepes' } };
  Kiegeszit (d);
  return d;
}
// Hiányzó fejezetek, mezők pótlása (új bővítményverzió új fejezetei is bekerülnek)
function Kiegeszit (d) {
  FEJEZETEK.forEach (function (f, i) {
    if (!d.fej[f.id]) {
      var s = { be: f.be, szoveg: f.alap || (f.sablonok ? f.sablonok[0][1] : '') };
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
function FDef (id) { return Def (id) || { id: id, cim: 'Új fejezet', hely: 'leiras', tipus: 'szoveg', kot: false, jog: [], sajat: true }; }
function St (id) { return doc.fej[id]; }
function Cim (id) { return St (id).cim || FDef (id).cim; }
function Kotelezo (f) { return f.kot === true || (typeof f.kot === 'string' && !!doc.kapcs[f.kot]); }

// --- Adatlap ---------------------------------------------------------------------------
function InfoErtek (kulcsok) {
  for (var i = 0; i < kulcsok.length; i++) {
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
  var m = ADATMEZOK.filter (function (x) { return x[0] === kulcs; })[0];
  return m ? InfoErtek (m[2]) : '';
}
function A (kulcs) { var f = doc.adat[kulcs]; return f != null && f !== '' ? f : AutoAdat (kulcs); }
// "Név\rÉ 11-0000" → [név, jogosultság]
function Tervezo (kulcs) {
  var r = A (kulcs).split (/[\r\n]+|\s+\/\s+/).map (function (x) { return x.trim (); }).filter (Boolean);
  var jog = r[1] || '';
  if (!jog && kulcs === 't_felelos') jog = InfoErtek (['CONTACT_ID']);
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
    if (!mezo) return m;
    if (k.indexOf ('t_') === 0) { var v = Tervezo (k); return v ? v.nev + (v.jog ? ' (' + v.jog + ')' : '') : Hanyzik (mezo[1]); }
    return A (k) || Hanyzik (mezo[1]);
  });
}

// --- Számított adatok a modellből -------------------------------------------------------
function ZonaKulcs (z) { return [z.id, z.szam, z.nev, z.szint].join ('|'); }
function SzintNev (i) { var s = modell.szintek.filter (function (x) { return x.i === i; })[0]; return s ? s.nev : i + '. szint'; }
function EgysegE (id) { var e = St ('helyisegek').egyseg || {}; return e[id] != null ? e[id] : /^(L|Ü|LAK|ÜZL)[^a-záéíóöőúüű]*\d/i.test (id); }
function Zonak () {
  var st = St ('helyisegek');
  return modell.zonak.filter (function (z) { return z.lathato || st.rejtett; });
}
function ZonaCsoportok () {
  var cs = {};
  Zonak ().forEach (function (z) { var k = z.id || '–'; (cs[k] = cs[k] || []).push (z); });
  return Object.keys (cs).sort (Rendez).map (function (k) {
    var l = cs[k].sort (function (a, b) { return a.szint - b.szint || Rendez (a.szam, b.szam); });
    return { id: k, zonak: l, egyseg: EgysegE (k), netto: Osszeg (l, false), hasznos: Osszeg (l, true) };
  });
}
function ZTer (z) { return z.szamitott > 0 ? z.szamitott : (z.ter || 0); }
function Osszeg (l, hasznos) {
  var ki = St ('helyisegek').nemhasznos || {};
  // a táblázatban két tizedesre kerekített értékek összege
  return l.reduce (function (s, z) { return s + (hasznos && ki[ZonaKulcs (z)] ? 0 : Math.round (ZTer (z) * 100) / 100); }, 0);
}
function NettoOssz () { return Osszeg (Zonak (), false); }
function HasznosOssz () { return Osszeg (Zonak (), true); }
function Egysegek () {
  var kezi = A ('egysegek'); if (kezi) return Szam (kezi);
  return ZonaCsoportok ().filter (function (c) { return c.egyseg; }).length;
}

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
  var l = modell.retegrendek.map (function (r) {
    var k = r.tipus + '|' + r.nev, f = fel[k] || {};
    return { k: k, tipus: r.tipus, db: r.db, idk: r.idk, be: f.be != null ? f.be : r.lathato > 0, jel: f.jel || '', nev: f.nev || r.nev.replace (/\s*\(\d+\)\s*$/, ''),
      retegek: f.retegek || r.retegek.map (function (x) { return { a: x.a, v: Cm (x.v), mag: x.mag }; }), felul: !!f.retegek, megj: f.megj || '', auto: r };
  }).concat ((st.sajat || []).map (function (s, i) { return { k: 'sajat|' + i, sajat: i, tipus: 'sajat', be: true, jel: s.jel, nev: s.nev, retegek: s.retegek, megj: s.megj || '', idk: [], db: 0 }; }));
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
  var ossz = 0;
  for (var i = 0; i < r.retegek.length; i++) { var n = Szam (r.retegek[i].v); if (isFinite (n)) ossz += /mm/.test (r.retegek[i].v) ? n / 10 : /cm/.test (r.retegek[i].v) ? n : 0; }
  return ossz;
}

// Beépítési mutatók
var BEEP = [
  // [kulcs, felirat, előírás kulcsa, irány, egység, százalékos-e]
  ['telek', 'Telekterület', 'e_telek', 'min', 'm²'], ['felett', 'Beépítettség terepszint felett', 'e_felett', 'max', '%', 1], ['alatt', 'Beépítettség terepszint alatt', 'e_alatt', 'max', '%', 1],
  ['szint', 'Szintterületi mutató', 'e_szint', 'max', '', 2], ['zold', 'Zöldfelület', 'e_zold', 'min', '%', 1], ['mag', 'Épületmagasság', 'e_mag', 'max', 'm'],
  ['elo', 'Előkert', 'e_elo', 'min', 'm'], ['oldal', 'Oldalkert', 'e_oldal', 'min', 'm'], ['hatso', 'Hátsókert', 'e_hatso', 'min', 'm']
];
function Zold () {
  var st = St ('zold'), t = Szam (A ('telek')), b = Szam (st.beepitett != null && st.beepitett !== '' ? st.beepitett : (St ('beepites').felett || '')), u = Szam (st.burkolt);
  var z = isFinite (t) && isFinite (b) && isFinite (u) ? t - b - u : NaN;
  return { telek: t, beepitett: b, burkolt: u, zold: z, szaz: z / t * 100, eloiras: Szam (A ('e_zold')) };
}
function BeepSor (s) {
  var st = St ('beepites'), t = Szam (A ('telek')), eloSz = A (s[2]), elo = Szam (eloSz), be = st[s[0]], n = Szam (be), ter = '', ossze = NaN;
  if (s[0] === 'telek') { n = t; be = isFinite (t) ? 'x' : ''; }
  if (s[0] === 'zold' && (be == null || be === '')) { n = Zold ().zold; be = isFinite (n) ? 'x' : ''; }
  if (be != null && be !== '' && isFinite (n)) {
    if (s[5] === 1) { ossze = n / t * 100; ter = F (n) + ' m²' + (isFinite (ossze) ? ' – ' + F (ossze) + ' %' : ''); }
    else if (s[5] === 2) { ossze = n / t; ter = F (n) + ' m²' + (isFinite (ossze) ? ' – ' + F (ossze) : ''); }
    else { ossze = n; ter = F (n) + ' ' + s[4]; }
  }
  var ok = null;
  if (isFinite (elo) && isFinite (ossze)) ok = s[3] === 'max' ? ossze <= elo + 1e-9 : ossze >= elo - 1e-9;
  return { nev: s[1], elo: isFinite (elo) ? s[3] + '. ' + eloSz.replace (/\s*(m²|m2|m|%)$/, '') + (s[4] ? ' ' + s[4] : '') : '–', ter: ter, ok: ok, vanElo: isFinite (elo) };
}

// Építményérték
function ErtekSorok () {
  var st = St ('ertek');
  var l = st.sorok || [{ nev: '', kat: /ipar|üzem|gyár/i.test (A ('rendeltetes')) ? 'ipar' : /raktár/i.test (A ('rendeltetes')) ? 'rakt' : /iroda|üzlet|keresk|szállás|vendég/i.test (A ('rendeltetes')) ? 'ker' : 'lako', m: '' }];
  return l.map (function (s, i) {
    var k = EGYSEGARAK.filter (function (e) { return e[0] === s.kat; })[0] || EGYSEGARAK[0];
    var auto = i === 0 && (s.m === '' || s.m == null), m = auto ? NettoOssz () : Szam (s.m);
    return { nev: s.nev || (i === 0 ? A ('rendeltetes') : '') || k[1], kat: k, m: m, auto: auto, ar: k[2] * 1000, ossz: isFinite (m) ? Math.round (m * k[2] * 1000) : NaN };
  });
}

// --- Blokkok: ebből készül az előnézet, a Word és a PDF ----------------------------------
function P (s) { return { t: 'p', s: s }; }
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
function AlairoBlokk (t) {
  return [T (null, [
    ['Eljárás', A ('eljaras') || doc.kapcs.eljaras || 'Építési engedélyezési eljárás'], ['Építési tevékenység', A ('tevekenyseg') || A ('targy') || Hanyzik ('Építési tevékenység')],
    ['Rendeltetés, egységek', (A ('rendeltetes') || Hanyzik ('Rendeltetés')) + (Egysegek () ? ', ' + Egysegek () + ' önálló rendeltetési egység' : '')],
    ['Építés helye', (A ('cim') || Hanyzik ('Építés helye')) + ', hrsz. ' + (A ('hrsz') || Hanyzik ('hrsz.'))],
    ['Építtető', [A ('epitteto') || Hanyzik ('Építtető'), A ('epitteto_cim'), A ('epitteto_email'), A ('epitteto_tel')].filter (Boolean).join ('\n')],
    ['Tervező', t.nev + '\n' + t.szerep], ['Kamarai azonosító', t.jog || Hanyzik ('kamarai szám')],
    ['Tervező elérhetősége', t.kulcs.match (/felelos|epitesz/) ? [A ('ceg'), A ('ceg_cim'), A ('ceg_email'), A ('ceg_tel')].filter (Boolean).join ('\n') : ((St ('alairo').elerh || {})[t.kulcs] || Hanyzik ('elérhetőség'))]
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
      if (doc.kapcs.bovites) r.push (['Eredeti rendeltetés', st.eredeti || Hanyzik ('eredeti rendeltetés')]);
      r.push (['Önálló rendeltetési egységek száma', Egysegek () ? String (Egysegek ()) : Hanyzik ('szám')]);
      r.push (['Hasznos alapterület összesen', st.hasznos ? F (Szam (st.hasznos)) + ' m²' : hz ? F (hz) + ' m²' : Hanyzik ('m²')]);
      r.push (['Földszinti padlószint', '±0,00 = ' + (A ('nullaszint') || Hanyzik ('mBf'))]);
      if (st.belmag || bel.length) r.push (['Legkisebb belmagasság', st.belmag ? st.belmag : F (Math.min.apply (null, bel)) + ' m']);
      b.push (T (null, r, [42, 58], ['f']));
      var eg = ZonaCsoportok ().filter (function (c) { return c.egyseg; });
      if (eg.length && !st.egysegNelkul) {
        b.push ({ t: 'h', s: 'Önálló rendeltetési egységek' });
        b.push (T (['Egység', 'Rendeltetés', 'Hasznos alapterület'], eg.map (function (c) { return [c.id, (st.egysegRend || {})[c.id] || (/^Ü/i.test (c.id) ? 'üzlet' : /^L/i.test (c.id) ? 'lakás' : A ('rendeltetes')), F (c.hasznos) + ' m²']; })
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
      b = sz;
      var ps = (st.sorok || []).filter (function (x) { return x[0]; }), ossz = 0;
      if (ps.length) {
        b.push ({ t: 'h', s: 'Parkolómérleg' });
        b.push (T (['Rendeltetés', 'Számítás alapja', 'Szükséges'], ps.map (function (x) { ossz += Szam (x[2]) || 0; return [x[0], x[1], x[2] ? x[2] + ' db' : Hanyzik ('db')]; }).concat ([['Szükséges összesen', '', ossz + ' db']]), [40, 38, 22], ['b', 'b', 'j'], true));
        b.push (P ('Tervezett parkolóhelyek száma: ' + (st.tervezett || Hanyzik ('db')) + ' db' + (Szam (st.tervezett) >= ossz ? ' – megfelel' : '') + '.'));
      } else {
        b.push (P ('Az elhelyezendő gépjárművek száma: ' + (st.szukseges || Hanyzik ('db')) + ', a tervezett parkolóhelyek száma: ' + (st.tervezett || Hanyzik ('db')) + '.'));
      }
      return b;
    }
    case 'beepites':
      b.push (T (['Jellemző', 'Előírás', 'Tervezett', ''], [['Építési övezet', A ('ovezet') || '–', '', ''], ['Beépítési mód', A ('bmod') || '–', st.bmod || '', '']].concat (BEEP.map (BeepSor).filter (function (r) { return r.vanElo || r.ter; }).map (function (r) {
        return [r.nev, r.elo, r.ter || Hanyzik ('érték'), r.ok == null ? '' : r.ok ? 'Megfelel' : { s: 'Nem felel meg', rossz: 1 }];
      })), [32, 20, 30, 18], []));
      return b.concat (sz);
    case 'szakkerdes': {
      var v = st.valasz || {};
      b.push (T (['Feltétel', 'Fennáll', 'Szakkérdés'], SZAKKERDESEK.map (function (s) { return [s[1], v[s[0]] === 1 ? { s: 'Igen', vastag: 1 } : v[s[0]] === 0 ? 'Nem' : Hanyzik ('?'), s[2]]; }), [58, 13, 29], []));
      return b.concat (sz);
    }
    case 'asvany': {
      var ossz2 = Szam (st.ossz), sr = (st.sorok || []).filter (function (x) { return x[0] && Szam (x[1]) > 0; });
      b.push (P ('Kitermelt föld mennyisége: ' + (isFinite (ossz2) ? F (ossz2, 0) + ' m³' : Hanyzik ('m³')) + '.'));
      if (isFinite (ossz2) && sr.length) {
        var am = 0;
        b.push (T (['Ásványi nyersanyag (becslés)', 'Arány', 'Mennyiség'], sr.map (function (x) { var m = Math.round (ossz2 * Szam (x[1]) / 100); am += m; return [x[0], F (Szam (x[1]), 0) + ' %', F (m, 0) + ' m³']; }).concat ([['Összesen', '', F (am, 0) + ' m³']]), [50, 20, 30], ['b', 'j', 'j'], true));
      } else b.push (P (Hanyzik ('nyersanyagfajták aránya')));
      return b.concat (sz);
    }
    case 'helyisegek': {
      if (st.kezi) b.push (T (['Egység', 'Szint', 'Szám', 'Helyiség', 'Terület'], st.kezi, [16, 18, 10, 36, 20], ['b', 'b', 'b', 'b', 'j']));
      else {
        var cs = ZonaCsoportok ();
        if (!cs.length) b.push (P (Hanyzik ('a modellben nincs látható zóna')));
        cs.forEach (function (c) {
          b.push ({ t: 'h', s: c.id });
          b.push (T (['Szám', 'Helyiség', 'Szint', 'Alapterület'], c.zonak.map (function (z) { return [z.szam, z.nev, SzintNev (z.szint), F (ZTer (z)) + ' m²']; }).concat ([['', 'Összesen', '', F (c.netto) + ' m²']]), [12, 42, 24, 22], ['b', 'b', 'b', 'j'], true));
        });
        if (cs.length > 1) b.push (P ('**Nettó alapterület mindösszesen: ' + F (NettoOssz ()) + ' m²**'));
      }
      return b.concat (sz);
    }
    case 'retegrendek': {
      var rl = Retegrendek ().filter (function (r) { return r.be; });
      if (!rl.length) b.push (P (Hanyzik ('nincs rétegrend')));
      rl.forEach (function (r) {
        b.push ({ t: 'h', s: r.jel + ' – ' + r.nev });
        b.push (T (null, r.retegek.map (function (x) { return [x.v || '–', x.mag ? { s: x.a, vastag: 1 } : x.a]; }), [18, 82], ['j']));
        if (r.megj) b.push (P (r.megj));
      });
      return b.concat (sz);
    }
    case 'ertek': {
      var es = ErtekSorok (), eo = 0;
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
      return b.concat (sz);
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
    case 'tabla':
      b.push (T (f.tabla.fej, st.sorok, f.tabla.szel, []));
      return b.concat (sz);
    case 'foto':
      (st.kepek || []).forEach (function (k) { b.push ({ t: 'kep', src: k.src, w: k.w, h: k.h, s: k.s }); });
      if (!b.length) b.push (P (Hanyzik ('fényképek a telekről, a meglévő épületekről és a környezetről')));
      return b.concat (sz);
    default:
      return sz;
  }
}

function Benne (id) { return St (id).be; }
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
  return b.map (function (x) { return x.t === 'tabla' ? x.sorok.map (function (r) { return r.map (function (c) { return c && c.s != null ? c.s : c; }).join (' '); }).join (' ') : x.t === 'ul' ? x.l.join (' ') : x.t === 'kep' ? 'kép' : x.s || ''; }).join (' ');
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
  var v = St ('szakkerdes').valasz || {}, egys = Egysegek (), net = NettoOssz ();
  if (egys > 25 && /lak/i.test (A ('rendeltetes')) && v.lakas25 !== 1) U ('tart', 'figy', '25-nél több lakás', 'Az adatlap szerint ' + egys + ' egység van, a szakkérdésnél ez nincs „Igen”-re állítva.', 'szakkerdes');
  if (egys > 6 && /lak|üdül/i.test (A ('rendeltetes')) && v.tuzak !== 1 && v.tuzkk !== 1) U ('tart', 'figy', '6-nál több lakó- vagy üdülőegység', 'AK kockázati osztálynál tűzvédelmi szakkérdés; nézd át a tűzvédelmi sorokat.', 'szakkerdes');
  if (net > 1000 && !v.tuzak && !v.tuzkk && !v.tuznak) U ('tart', 'figy', '1000 m² feletti nettó alapterület', 'A zónák összege ' + F (net) + ' m²; nézd át a tűzvédelmi sorokat.', 'szakkerdes');
  if (/ipar|üzem|gyár|raktár|iroda|üzlet|keresk|szolgált/i.test (A ('rendeltetes')) && v.munka !== 1) U ('tart', 'figy', 'Munkahely vagy raktár', 'A rendeltetés alapján népegészségügyi szakkérdés valószínű.', 'szakkerdes');
  var modE = ZonaCsoportok ().filter (function (c) { return c.egyseg; }).length;
  if (egys && modE && egys !== modE) U ('tart', 'figy', 'Eltérő egységszám', 'Az adatlapon ' + egys + ', a zónák azonosítói alapján ' + modE + ' önálló egység van.', 'rendeltetes');
  var bt = Szam (St ('beepites').felett), zb = Szam (St ('zold').beepitett);
  if (isFinite (bt) && isFinite (zb) && Math.abs (bt - zb) > 0.01) U ('tart', 'figy', 'Eltérő beépített terület', 'A beépítésnél ' + F (bt) + ', a zöldfelületnél ' + F (zb) + ' m² áll.', 'zold');
  var az = (St ('asvany').sorok || []).reduce (function (s, x) { return s + (Szam (x[1]) || 0); }, 0);
  if (az > 100) U ('tart', 'hiany', 'Ásványi nyersanyag', 'Az arányok összege ' + F (az, 0) + ' %.', 'asvany');

  // tervlapok
  var tn = TervSorok ().map (function (r) { return (r[0] + ' ' + r[1]).toLowerCase (); });
  function Van (re) { return tn.filter (function (x) { return re.test (x); }).length; }
  [['Helyszínrajz', /helyszínrajz/, 1, '3.2.1'], ['Alaprajzok', /alaprajz/, 1, '3.2.2'], ['Legalább két metszet', /metszet/, 2, '3.2.3'], ['Homlokzatok', /homlokzat/, 1, '3.2.5'], ['Látványterv vagy utcakép', /látvány|utcakép|távlati/, 1, '3.3']]
    .concat (doc.kapcs.terep ? [['Tereprendezési terv', /tereprend/, 1, '3.2.4']] : [], doc.kapcs.bovites ? [['Felmérési tervek', /felmérés|meglévő|meglevő/, 1, '3.2.6']] : [], doc.kapcs.zartsoru ? [['Utcakép a szomszédos épületekkel', /utcakép/, 1, '3.3.1']] : [])
    .forEach (function (x) { var n = Van (x[1]); U ('terv', n >= x[2] ? 'ok' : 'hiany', x[0], (n ? n + ' lap. ' : 'Nincs ilyen lap a jegyzékben. ') + '281/2024. 1. m. ' + x[3], 'tervjegyzek'); });
  return l;
}

// --- Bal oldali lista ---------------------------------------------------------------------
var huzott = null;
function ListaRajz () {
  var h = '', hely = '', n = 0, cimek = { eleje: 'Dokumentum eleje', leiras: 'Műszaki leírás', melleklet: 'Melléklet' };
  doc.sorrend.forEach (function (id) {
    var f = FDef (id), be = Benne (id);
    if (f.hely !== hely) { hely = f.hely; h += '<div class="csop">' + cimek[hely] + '</div>'; }
    var sz = f.hely === 'leiras' && be && Bekerul (id) ? ++n + '.' : '';
    h += '<div class="tetel' + (id === akt ? ' akt' : '') + (be ? '' : ' ki') + '" data-id="' + id + '" tabindex="0" draggable="true"><span class="fogo" aria-hidden="true">⋮⋮</span>' +
      '<input type="checkbox" ' + (be ? 'checked' : '') + ' aria-label="Benne van: ' + Esc (Cim (id)) + '"' + '>' +
      '<span class="c"><span class="sz">' + sz + '</span>' + Esc (Cim (id)) + '</span><span class="pont ' + Pont (id) + '"></span></div>';
  });
  h += '<div class="gsor" style="margin:12px 6px"><button data-m="ujfej">+ Saját fejezet</button></div><div style="padding:0 6px"><button class="link" data-m="alapsor">Kamarai sorrend vissza</button></div>';
  $ ('lista').innerHTML = h;
  document.querySelectorAll ('#sav [data-lap]').forEach (function (g) { g.style.borderColor = g.dataset.lap === akt ? 'var(--kiemelt)' : ''; });
  var hi = Ellenorzes ().filter (function (x) { return x.pont !== 'ok'; }).length;
  $ ('ellGomb').textContent = 'Ellenőrzés' + (hi ? ' (' + hi + ')' : '');
}
function Athelyez (id, ele) {
  if (id === ele || FDef (id).hely !== FDef (ele).hely) return;
  var l = doc.sorrend, i = l.indexOf (id), j = l.indexOf (ele);
  l.splice (i, 1);
  l.splice (l.indexOf (ele) + (i < j ? 1 : 0), 0, id);
  Valtozas (true);
}
function Mozgat (id, d) {
  var l = doc.sorrend.filter (function (x) { return FDef (x).hely === FDef (id).hely; }), i = l.indexOf (id);
  if (l[i + d]) Athelyez (id, l[i + d]);
}

// --- Szerkesztő ----------------------------------------------------------------------------
// Mezőkötés: data-u = "útvonal" a dokumentumban, pl. fej.zold.burkolt
function Utvonal (u, ertek) {
  var r = u.split ('\u0001'), o = doc;
  for (var i = 0; i < r.length - 1; i++) { if (o[r[i]] == null) { if (ertek === undefined) return undefined; o[r[i]] = {}; } o = o[r[i]]; }
  if (ertek === undefined) return o[r[r.length - 1]];
  if (ertek === null) delete o[r[r.length - 1]]; else o[r[r.length - 1]] = ertek;
}
function U () { return Array.prototype.slice.call (arguments).join ('\u0001'); }
function Be (u, hely, extra) { var e = Utvonal (u); return '<input type="text" data-u="' + Esc (u) + '" value="' + Esc (e == null ? '' : e) + '" placeholder="' + Esc (hely || '') + '" ' + (extra || '') + '>'; }
function Pipa (u, felirat, ujra) { return '<label style="display:flex;gap:7px;align-items:center"><input type="checkbox" data-u="' + Esc (u) + '"' + (ujra ? ' data-ujra="1"' : '') + (Utvonal (u) ? ' checked' : '') + '><span>' + felirat + '</span></label>'; }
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
function TablaSzerk (u, fej, sorok, szel) {
  return '<table class="t"><tr>' + fej.map (function (x, i) { return '<th' + (szel ? ' style="width:' + szel[i] + '%"' : '') + '>' + Esc (x) + '</th>'; }).join ('') + '<th></th></tr>' + sorok.map (function (r, i) {
    return '<tr>' + fej.map (function (x, j) { return '<td><input type="text" data-u="' + Esc (u + '\u0001' + i + '\u0001' + j) + '" value="' + Esc (r[j]) + '" aria-label="' + Esc (x) + '"></td>'; }).join ('') + '<td><button class="x" data-m="sortorol" data-t="' + Esc (u) + '" data-i="' + i + '" aria-label="Sor törlése">✕</button></td></tr>';
  }).join ('') + '</table><button data-m="sorhozza" data-t="' + Esc (u) + '" data-n="' + fej.length + '">+ Sor</button>';
}
function KeziValto (kezi) {
  return '<div class="gsor"><span class="vag"><button data-m="auto" class="' + (kezi ? '' : 'akt') + '">A modellből</button><button data-m="kezi" class="' + (kezi ? 'akt' : '') + '">Kézi táblázat</button></span>' +
    '<span class="halv">' + (kezi ? 'A táblázat nem követi a modellt.' : 'Frissítéskor követi a modellt.') + '</span></div>';
}

function SzerkRajz () {
  var s = $ ('szerk'), h;
  if (akt === 'adatlap') h = AdatlapSzerk ();
  else if (akt === 'stilus') h = StilusSzerk ();
  else if (akt === 'ellenorzes') h = EllSzerk ();
  else {
    var f = FDef (akt), st = St (akt), sorr = doc.sorrend.filter (function (x) { return FDef (x).hely === f.hely; }), i = sorr.indexOf (akt);
    h = '<div class="fejsor"><h1>' + Esc (Cim (akt)) + '</h1><button data-m="fel" ' + (i ? '' : 'disabled') + ' aria-label="Feljebb">↑</button><button data-m="le" ' + (i < sorr.length - 1 ? '' : 'disabled') + ' aria-label="Lejjebb">↓</button>' + (f.sajat ? '<button data-m="fejtorol">Törlés</button>' : '') + '</div>' +
      '<div class="jog">' + (Kotelezo (f) ? 'Kötelező' : 'Választható') + (f.jog.length ? ' – ' + Esc (f.jog.join (', ')) : '') + '</div>';
    if (!st.be) h += '<div class="uzi' + (Kotelezo (f) ? ' figy' : '') + '">' + (akt === 'alairo' ? 'A dokumentumba nem kerül bele, mert tervezőnként külön PDF kell.' : 'Ez a fejezet most nincs a dokumentumban.') + ' <button class="link" data-m="bekapcs">Beteszem</button></div>';
    if (f.hely !== 'eleje') h += Urlap ([['Fejezetcím', Be (U ('fej', akt, 'cim'), f.cim)]]);
    h += TipusSzerk (f, st);
  }
  s.innerHTML = h;
}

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
      return '<p>A rendelet szerint minden tervezőnek külön aláírólapja van, PDF/A-ban, személyes elektronikus aláírással.</p>' + Urlap ([['Eljárás', Be (U ('kapcs', 'eljaras'), 'Építési engedélyezési eljárás')]]) +
        (tl.length ? tl.map (function (t) {
          var sajat = /felelos|epitesz/.test (t.kulcs);
          return '<div class="doboz"><div class="fejsor"><div style="flex:1"><b>' + Esc (t.nev) + '</b><div class="halv">' + Esc (t.szerep + (t.jog ? ', ' + t.jog : ', nincs kamarai szám')) + '</div></div>' + (kesz[t.nev] ? '<span class="halv">elkészült: ' + Esc (kesz[t.nev]) + '</span>' : '') + '<button data-m="alairopdf" data-k="' + t.kulcs + '">PDF készítése</button></div>' +
            (sajat ? '' : Be (U ('fej', 'alairo', 'elerh', t.kulcs), 'Elérhetőség (cím, e-mail, telefon)')) + '</div>';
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
      return '<h2>Adatok</h2>' + Urlap ([['Rendeltetés', Be (U ('adat', 'rendeltetes'), AutoAdat ('rendeltetes'))]].concat (doc.kapcs.bovites ? [['Eredeti rendeltetés', Be (e ('eredeti'))]] : [], [
        ['Önálló egységek száma', Be (U ('adat', 'egysegek'), AutoAdat ('egysegek') || String (eg.length || ''))], ['Hasznos alapterület (m²)', Be (e ('hasznos'), HasznosOssz () ? F (HasznosOssz ()) + ' (zónákból)' : '')],
        ['±0,00 szint', Be (U ('adat', 'nullaszint'), AutoAdat ('nullaszint'))], ['Legkisebb belmagasság', Be (e ('belmag'), 'zónákból')]])) +
        '<p class="halv">Hogy melyik zóna számít önálló egységnek és melyik hasznos területnek, a <button class="link" data-m="lap" data-l="helyisegek">Helyiségkimutatásban</button> állítható.</p>' + (eg.length ? Pipa (e ('egysegNelkul'), 'Az egységenkénti táblázat ne kerüljön bele') : '') + SzovegSzerk (id, 'Kiegészítés');
    }
    case 'szerkezetek': return Pipa (e ('lista'), 'A modell egyrétegű falai, födémei, gerendái, oszlopai táblázatban is') + '<p class="halv">A többrétegű szerkezeteket a <button class="link" data-m="lap" data-l="retegrendek">Rétegrendi kimutatás</button> tartalmazza.</p>' + SzovegSzerk (id);
    case 'parkolas':
      return SzovegSzerk (id) + '<h2>Parkolómérleg</h2>' + TablaSzerk (e ('sorok'), ['Rendeltetés', 'Számítás alapja', 'Szükséges db'], st.sorok || [], [36, 38, 20]) +
        '<div style="height:10px"></div>' + Urlap (((st.sorok || []).length ? [] : [['Szükséges férőhely', Be (e ('szukseges'))]]).concat ([['Tervezett férőhely', Be (e ('tervezett'))]]));
    case 'beepites': {
      return '<h2>Tervezett értékek</h2><p class="halv">Az előírások a Projektinfóból jönnek, az <button class="link" data-m="lap" data-l="adatlap">Adatlapon</button> írhatók felül. A százalékot a telekterületből számolja.</p>' +
        Urlap ([['Telek területe (m²)', Be (U ('adat', 'telek'), AutoAdat ('telek'))], ['Tervezett beépítési mód', Be (e ('bmod'), A ('bmod'))]].concat (BEEP.slice (1).map (function (s) {
          var r = BeepSor (s);
          return [s[1] + ' (' + (s[5] ? 'm²' : s[4]) + ')', '<div style="display:flex;gap:8px;align-items:center">' + Be (e (s[0]), s[0] === 'zold' && isFinite (Zold ().zold) ? F (Zold ().zold) + ' (zöldfelületből)' : '') + '<span class="halv" style="flex:none;width:130px">előírás: ' + Esc (r.elo) + '</span></div>'];
        }))) + SzovegSzerk (id, 'Kiegészítés');
    }
    case 'szakkerdes': {
      var v = st.valasz || {}, nyitott = SZAKKERDESEK.filter (function (s) { return v[s[0]] == null; }).length;
      return '<div class="gsor"><span class="halv" style="flex:1">' + (nyitott ? nyitott + ' feltételnél még nincs válasz.' : 'Minden feltételnél van válasz.') + '</span>' + (nyitott ? '<button data-m="tobbinem">A többi: Nem</button>' : '') + '</div>' +
        '<table class="t">' + SZAKKERDESEK.map (function (s) {
          return '<tr><td>' + Esc (s[1]) + '<div class="halv">' + Esc (s[2]) + '</div></td><td style="width:104px"><span class="vag"><button data-m="szak" data-k="' + s[0] + '" data-v="1" class="' + (v[s[0]] === 1 ? 'akt' : '') + '">Igen</button><button data-m="szak" data-k="' + s[0] + '" data-v="0" class="' + (v[s[0]] === 0 ? 'akt' : '') + '">Nem</button></span></td></tr>';
        }).join ('') + '</table>' + SzovegSzerk (id, 'Kiegészítés');
    }
    case 'asvany':
      return Urlap ([['Kitermelt föld (m³)', Be (e ('ossz'))]]) + '<h2>Fajták aránya</h2>' + '<table class="t"><tr><th>Nyersanyag</th><th style="width:110px">Arány (%)</th><th></th></tr>' + (st.sorok || []).map (function (r, i) {
        return '<tr><td><select data-u="' + Esc (e ('sorok') + '\u0001' + i + '\u00010') + '" aria-label="Nyersanyag">' + ASVANYOK.map (function (a) { return '<option' + (a === r[0] ? ' selected' : '') + '>' + a + '</option>'; }).join ('') + '</select></td><td>' + Be (e ('sorok') + '\u0001' + i + '\u00011') + '</td><td><button class="x" data-m="sortorol" data-t="' + Esc (e ('sorok')) + '" data-i="' + i + '" aria-label="Sor törlése">✕</button></td></tr>';
      }).join ('') + '</table><button data-m="sorhozza" data-t="' + Esc (e ('sorok')) + '" data-n="2" data-alap="Agyag">+ Nyersanyag</button>' + SzovegSzerk (id, 'Kiegészítés');
    case 'helyisegek': {
      var hh = KeziValto (st.kezi);
      if (st.kezi) return hh + TablaSzerk (e ('kezi'), ['Egység', 'Szint', 'Szám', 'Helyiség', 'Terület'], st.kezi) + SzovegSzerk (id, 'Megjegyzés');
      var nh = st.nemhasznos || {};
      return hh + Pipa (e ('rejtett'), 'Rejtett fólián lévő zónák is', true) + (Zonak ().length ? '' : '<div class="uzi figy">A modellben nincs látható zóna.</div>') +
        ZonaCsoportok ().map (function (c) {
          return '<div class="doboz"><div class="fejsor"><b style="flex:1">' + Esc (c.id) + '</b><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-m="egyseg" data-k="' + Esc (c.id) + '"' + (c.egyseg ? ' checked' : '') + '> önálló egység</label></div><table class="t"><tr><th>Szám</th><th>Helyiség</th><th>Szint</th><th class="j">m²</th><th class="j">Hasznos</th></tr>' +
            c.zonak.map (function (z) { return '<tr><td>' + Esc (z.szam) + '</td><td>' + Esc (z.nev) + '</td><td>' + Esc (SzintNev (z.szint)) + '</td><td class="j">' + F (ZTer (z)) + '</td><td class="j"><input type="checkbox" data-m="hasznos" data-k="' + Esc (ZonaKulcs (z)) + '"' + (nh[ZonaKulcs (z)] ? '' : ' checked') + ' aria-label="Hasznos alapterület"></td></tr>'; }).join ('') + '</table></div>';
        }).join ('') + '<p class="halv">Az egységeket a zónák azonosítója (Element ID) fogja össze. A „Hasznos” pipa nélküli helyiség a nettó alapterületben benne marad.</p>' + SzovegSzerk (id, 'Megjegyzés');
    }
    case 'retegrendek': {
      var rl = Retegrendek ();
      return '<p class="halv">A modellben használt réteges szerkezetek. Amit átírsz, az frissítéskor is megmarad. Falnál kívülről befelé, padlónál és tetőnél felülről lefelé.</p><button data-m="ujreteg">+ Saját rétegrend</button>' +
        rl.map (function (r) {
          var k = Esc (r.k);
          return '<div class="doboz' + (r.be ? '' : ' ki') + '"><div class="fejsor">' + (r.sajat != null ? '' : '<input type="checkbox" data-m="rbe" data-k="' + k + '"' + (r.be ? ' checked' : '') + ' aria-label="Benne van">') +
            '<input type="text" class="jel" data-m="rmezo" data-k="' + k + '" data-f="jel" value="' + Esc (r.autojel ? '' : r.jel) + '" placeholder="' + Esc (r.jel) + '" aria-label="Jel"><input type="text" data-m="rmezo" data-k="' + k + '" data-f="nev" value="' + Esc (r.nev) + '" aria-label="Megnevezés">' + (r.sajat != null ? '<button class="x" data-m="rtorol" data-k="' + k + '" aria-label="Rétegrend törlése">✕</button>' : '') + '</div>' +
            '<div class="halv">' + TIPUSNEV[r.tipus] + (r.db ? ', ' + r.db + ' elem' : '') + (r.idk.length ? ' (' + Esc (r.idk.slice (0, 4).join (', ')) + (r.idk.length > 4 ? '…' : '') + ')' : '') + (RetegOssz (r) ? ', összesen ' + F (RetegOssz (r), 1) + ' cm' : '') + (r.felul ? ', átírva' : '') + '</div>' +
            (r.be ? '<table class="t">' + r.retegek.map (function (x, i) { return '<tr><td style="width:92px"><input type="text" data-m="rreteg" data-k="' + k + '" data-i="' + i + '" data-f="v" value="' + Esc (x.v) + '" aria-label="Vastagság"></td><td><input type="text" data-m="rreteg" data-k="' + k + '" data-i="' + i + '" data-f="a" value="' + Esc (x.a) + '" aria-label="Réteg"></td><td style="width:30px"><button class="x" data-m="rsortorol" data-k="' + k + '" data-i="' + i + '" aria-label="Réteg törlése">✕</button></td></tr>'; }).join ('') + '</table>' +
            '<div class="gsor"><button data-m="rsor" data-k="' + k + '">+ Réteg</button><button data-m="rfordit" data-k="' + k + '">Sorrend megfordítása</button>' + (r.felul ? '<button data-m="rvissza" data-k="' + k + '">Vissza a modell szerintire</button>' : '') + '</div>' : '') + '</div>';
        }).join ('') + SzovegSzerk (id, 'Megjegyzés');
    }
    case 'ertek': {
      if (!st.sorok) st.sorok = [{ nev: '', kat: ErtekSorok ()[0].kat[0], m: '' }];
      var es = ErtekSorok (), o = 0;
      return '<p class="halv">Az alap a nettó alapterület (245/2006. Korm. rendelet 1. melléklet). Az első sor üresen a zónák összegét veszi.</p>' + es.map (function (r, i) {
        o += r.ossz || 0;
        return '<div class="doboz"><div class="urlap"><label>Megnevezés</label>' + Be (U ('fej', id, 'sorok', i, 'nev'), r.nev) + '<label>Kategória</label><select data-u="' + Esc (U ('fej', id, 'sorok', i, 'kat')) + '" data-ujra="1">' + EGYSEGARAK.map (function (k) { return '<option value="' + k[0] + '"' + (k === r.kat ? ' selected' : '') + '>' + Esc (k[1]) + ' – ' + k[2] + ' eFt/' + k[3] + '</option>'; }).join ('') + '</select><label>Mennyiség (' + r.kat[3] + ')</label>' + Be (U ('fej', id, 'sorok', i, 'm'), r.auto ? F (r.m) + ' (zónákból)' : '') + '</div>' +
          (es.length > 1 ? '<div class="gsor"><button data-m="sortorol" data-t="' + Esc (e ('sorok')) + '" data-i="' + i + '">Sor törlése</button></div>' : '') + '</div>';
      }).join ('') + '<div class="gsor"><button data-m="ertekhozza">+ Rendeltetés</button></div>' + SzovegSzerk (id, 'Kiegészítés');
    }
    case 'zold':
      return Urlap ([['Előírt zöldfelület (%)', Be (U ('adat', 'e_zold'), AutoAdat ('e_zold'))], ['Telek területe (m²)', Be (U ('adat', 'telek'), AutoAdat ('telek'))], ['Beépített terület (m²)', Be (e ('beepitett'), St ('beepites').felett || '')], ['Burkolt felület (m²)', Be (e ('burkolt'))]]) +
        '<h2>Telepítendő fák</h2>' + Urlap (FAK.map (function (x) { return [x[1], Be (e ('fak') + '\u0001' + x[0], 'db')]; })) + SzovegSzerk (id);
    case 'szakagak':
      return SZAKAGAK.map (function (s) {
        var x = (st.szak || {})[s[0]] || {}, m = x.mod || 'kulon', t = s[2] ? Tervezo (s[2]) : null;
        return '<div class="doboz"><div class="fejsor"><div style="flex:1"><b>' + s[1] + '</b><div class="halv">' + Esc ([t ? t.nev : s[2] ? 'nincs tervező az adatlapon' : '', s[3]].filter (Boolean).join (', ')) + '</div></div><select style="width:auto" data-u="' + Esc (e ('szak') + '\u0001' + s[0] + '\u0001mod') + '" data-ujra="1" aria-label="' + s[1] + '">' +
          [['kulon', 'Külön dokumentum'], ['itt', 'Itt leírva'], ['nincs', 'Nem kell']].map (function (o) { return '<option value="' + o[0] + '"' + (o[0] === m ? ' selected' : '') + '>' + o[1] + '</option>'; }).join ('') + '</select></div>' + (m === 'itt' ? '<textarea data-u="' + Esc (e ('szak') + '\u0001' + s[0] + '\u0001szoveg') + '" rows="5">' + Esc (x.szoveg != null ? x.szoveg : s[4]) + '</textarea>' : '') + '</div>';
      }).join ('') + SzovegSzerk (id, 'Kiegészítés');
    case 'tabla': return TablaSzerk (e ('sorok'), f.tabla.fej, st.sorok) + SzovegSzerk (id, 'Megjegyzés');
    case 'foto':
      return '<div class="gsor"><button data-m="fotok">Fényképek hozzáadása…</button></div><div class="kepek">' + (st.kepek || []).map (function (k, i) {
        return '<div><img alt="" src="' + k.src + '">' + Be (U ('fej', id, 'kepek', i, 's'), 'Képaláírás') + '<div class="gsor"><button data-m="fotomozg" data-i="' + i + '" data-d="-1" ' + (i ? '' : 'disabled') + ' aria-label="Előre">←</button><button data-m="fotomozg" data-i="' + i + '" data-d="1" ' + (i < st.kepek.length - 1 ? '' : 'disabled') + ' aria-label="Hátra">→</button><button data-m="fototorol" data-i="' + i + '">Törlés</button></div></div>';
      }).join ('') + '</div>' + SzovegSzerk (id);
    default: return SzovegSzerk (id);
  }
}

function AdatlapSzerk () {
  var cs = {}, h = '<h1>Adatlap</h1><div class="jog">Az értékek a Projektinfóból jönnek. Amit ide beírsz, az csak a műleírásban írja felül; törölve visszaáll.</div><h2>Mi vonatkozik a projektre?</h2>' +
    KAPCSOLOK.map (function (k) { return '<div style="margin:5px 0">' + Pipa (U ('kapcs', k[0]), k[1] + ' <span class="halv">– ' + k[2] + '</span>') + '</div>'; }).join ('');
  ADATMEZOK.forEach (function (m) { (cs[m[3]] = cs[m[3]] || []).push (m); });
  Object.keys (cs).forEach (function (c) {
    h += '<h2>' + c + '</h2>' + Urlap (cs[c].map (function (m) { return [m[1], Be (U ('adat', m[0]), AutoAdat (m[0]).replace (/[\r\n]+/g, ' / ') || 'nincs a Projektinfóban', doc.adat[m[0]] ? 'class="felul"' : '')]; }));
  });
  return h + '<p class="halv">Tervezőnél a kamarai számot perjellel válaszd el: Minta Béla / É 11-0000.</p><h2>Műleírás átvitele</h2><div class="gsor"><button data-m="fajlba">Mentés fájlba…</button><button data-m="fajlbol">Betöltés fájlból…</button></div><div class="halv">A betöltés a mostani műleírás helyére kerül.</div><div id="betoltHely"></div>';
}
var STILUSOK = { 'Letisztult': { betu: 'Calibri', meret: 11, szin: '#2f6f4f', sorkoz: 1.15, sorkizart: false }, 'Klasszikus': { betu: 'Times New Roman', meret: 12, szin: '#222222', sorkoz: 1.2, sorkizart: true }, 'Műszaki': { betu: 'Arial', meret: 10.5, szin: '#1f4e79', sorkoz: 1.15, sorkizart: false } };
function StilusSzerk () {
  var s = doc.stilus, sel = function (k, l) { return '<select data-u="' + Esc (U ('stilus', k)) + '" data-szam="' + (typeof l[0] === 'number' ? 1 : '') + '">' + l.map (function (x) { return '<option' + (String (x) === String (s[k]) ? ' selected' : '') + ' value="' + x + '">' + String (x).replace ('.', ',') + '</option>'; }).join ('') + '</select>'; };
  return '<h1>Stílus</h1><div class="gsor">' + Object.keys (STILUSOK).map (function (k) { return '<button data-m="stilus" data-k="' + k + '">' + k + '</button>'; }).join ('') + '</div>' +
    Urlap ([['Betűtípus', sel ('betu', ['Calibri', 'Arial', 'Segoe UI', 'Times New Roman', 'Georgia', 'Roboto'])], ['Betűméret (pt)', sel ('meret', [10, 10.5, 11, 11.5, 12])], ['Sorköz', sel ('sorkoz', [1, 1.15, 1.2, 1.3, 1.5])], ['Kiemelő szín', '<input type="color" data-u="' + Esc (U ('stilus', 'szin')) + '" value="' + s.szin + '">'],
      ['Címlap', '<select data-u="' + Esc (U ('stilus', 'cimlap')) + '"><option value="kepes"' + (s.cimlap === 'kepes' ? ' selected' : '') + '>Nagy látványképpel</option><option value="szoveges"' + (s.cimlap === 'szoveges' ? ' selected' : '') + '>Csak szöveg</option></select>']]) +
    '<div style="margin-top:12px;display:grid;gap:8px">' + Pipa (U ('stilus', 'sorkizart'), 'Sorkizárt szöveg') + Pipa (U ('stilus', 'fejlec'), 'Élőfej és élőláb oldalszámmal') + Pipa (U ('stilus', 'jog'), 'Jogszabályi hivatkozás a fejezetcímek alatt') + Pipa (U ('stilus', 'ujoldal'), 'Minden fejezet új oldalon') + '</div>';
}
function EllSzerk () {
  var l = Ellenorzes (), nev = { tart: 'Tartalmi eltérések', fej: 'Kötelező részek', terv: 'Tervlapok a jegyzék alapján' };
  return '<h1>Ellenőrzés</h1><div class="jog">281/2024. (IX. 30.) Korm. rendelet 1. és 3. melléklet, valamint a MÉK 2025. június 1-től hatályos szabályzata szerint. Segédlet, a tervező felelősségét nem váltja ki.</div>' +
    ['tart', 'fej', 'terv'].map (function (c) {
      var r = l.filter (function (x) { return x.cs === c; });
      return r.length ? '<h2>' + nev[c] + '</h2>' + r.map (function (x) { return '<div class="ell"><span class="pont ' + x.pont + '"></span><div class="b"><b>' + Esc (x.cim) + '</b><div class="halv">' + Esc (x.megj) + '</div></div><button data-m="lap" data-l="' + x.ugr + '">Megnyitás</button></div>'; }).join ('') : '';
    }).join ('') + '<h2>Jelölések</h2><div class="halv">Zöld: rendben. Sárga: kitöltetlen hely vagy átnézendő. Piros: hiányzik vagy nem felel meg. A szakági tervlapokat és a mellékelt szakvéleményeket nem vizsgálja.</div>';
}

// --- Előnézet ---------------------------------------------------------------------------
function Inline (s) { return Esc (s).replace (/\*\*(.+?)\*\*/g, '<b>$1</b>').replace (/\[[^\]]*\]/g, '<span class="hianyzik">$&</span>').replace (/\n/g, '<br>'); }
function BlokkHtml (b) {
  switch (b.t) {
    case 'h': return '<h3>' + Inline (b.s) + '</h3>';
    case 'p': return '<p' + (doc.stilus.sorkizart ? ' style="text-align:justify"' : '') + '>' + Inline (b.s) + '</p>';
    case 'ul': return '<ul>' + b.l.map (function (x) { return '<li>' + Inline (x) + '</li>'; }).join ('') + '</ul>';
    case 'kep': return '<img alt="" src="' + b.src + '">' + (b.s ? '<div class="kapcs">' + Inline (b.s) + '</div>' : '');
    case 'alairas': return '<div class="alair">' + Inline (b.s) + '</div>';
    case 'oldal': return '<hr>';
    case 'tabla': return '<table><colgroup>' + b.szel.map (function (w) { return '<col style="width:' + w + '%">'; }).join ('') + '</colgroup>' + (b.fej ? '<tr>' + b.fej.map (function (x, i) { return '<th' + (b.ig[i] === 'j' ? ' class="j"' : '') + '>' + Esc (x) + '</th>'; }).join ('') + '</tr>' : '') +
      b.sorok.map (function (r, ri) { return '<tr' + (b.ossz && ri === b.sorok.length - 1 ? ' class="ossz"' : '') + '>' + b.szel.map (function (w, i) { var c = r[i], o = c && typeof c === 'object' ? c : { s: c == null ? '' : c }, k = (b.ig[i] === 'j' ? 'j ' : '') + (o.rossz ? 'rossz' : ''), t = Inline (String (o.s)); return '<td class="' + k + '">' + (b.ig[i] === 'f' || o.vastag ? '<b>' + t + '</b>' : t) + '</td>'; }).join ('') + '</tr>'; }).join ('') + '</table>';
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
function Valtozas (mind) {
  valtozott = true;
  clearTimeout (nezetIdo); nezetIdo = setTimeout (function () { ListaRajz (); NezetRajz (); }, mind ? 0 : 250);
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

function Nyit (id) { akt = id; ListaRajz (); SzerkRajz (); $ ('szerk').scrollTop = 0; NezetRajz (true); }

function ModellBetolt () {
  Allapot ('A modell olvasása…');
  return window.MLE.Adatok ().then (function (j) {
    try { modell = JSON.parse (j); } catch (e) { Allapot ('A modell adatai nem olvashatók.', true); return; }
    Allapot (tiltva ? $ ('allapot').textContent : modell.retegrendek.length + ' rétegrend, ' + modell.zonak.length + ' zóna, ' + modell.tervlapok.filter (function (t) { return t.lap; }).length + ' tervlap beolvasva.');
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
    return ModellBetolt ().then (function () { if (baj) Allapot (baj, true); Nyit (FDef (akt) && (doc.fej[akt] || /adatlap|stilus|ellenorzes/.test (akt)) ? akt : 'adatlap'); });
  });
}
// C++ hívja projektnyitáskor, -záráskor: a másik projekt műleírását tölti be
window.ProjektValtozott = function () { akt = 'adatlap'; Indul (); };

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
function PdfTabla (b) {
  var hatar = function (i, node) { return b.fej && i === 1 ? 1 : i === 0 || i === node.table.body.length ? 0 : 0.5; };
  return { margin: [0, 3, 0, 10], table: { headerRows: b.fej ? 1 : 0, keepWithHeaderRows: b.fej ? 1 : 0, dontBreakRows: true, widths: b.szel.map (function (w) { return w / 100 * LAPSZEL - 8; }), body: (b.fej ? [b.fej.map (function (x, i) { return { text: x, bold: true, alignment: b.ig[i] === 'j' ? 'right' : 'left' }; })] : []).concat (b.sorok.map (function (r, ri) {
    return b.szel.map (function (w, i) { var c = Cella (r[i]); return { text: Darabok (c.s).map (function (d) { return { text: d.s, bold: d.b || undefined }; }), bold: !!(c.vastag || c.rossz || b.ig[i] === 'f' || (b.ossz && ri === b.sorok.length - 1)), color: c.rossz ? '#a32020' : undefined, alignment: b.ig[i] === 'j' ? 'right' : 'left' }; });
  })) }, layout: { hLineWidth: hatar, vLineWidth: function () { return 0; }, hLineColor: function (i) { return b.fej && i === 1 ? '#666666' : '#d0d0d0'; }, paddingLeft: function () { return 4; }, paddingRight: function () { return 4; }, paddingTop: function () { return 3; }, paddingBottom: function () { return 3; } }, fontSize: doc.stilus.meret - 1 };
}
function PdfBlokk (b) {
  var ig = doc.stilus.sorkizart ? 'justify' : 'left', D = function (s) { return Darabok (s).map (function (d) { return { text: d.s, bold: d.b }; }); };
  switch (b.t) {
    case 'h': return { text: b.s, bold: true, fontSize: doc.stilus.meret + 0.5, margin: [0, 8, 0, 3], headlineLevel: 2 };
    case 'p': return { text: D (b.s), margin: [0, 0, 0, 5], alignment: ig };
    case 'ul': return { ul: b.l.map (function (x) { return { text: D (x) }; }), margin: [6, 0, 0, 6] };
    case 'kep': return { unbreakable: true, stack: [{ image: b.src, fit: [LAPSZEL, 300], alignment: 'center' }, b.s ? { text: b.s, alignment: 'center', color: '#555555', fontSize: doc.stilus.meret - 1, margin: [0, 4, 0, 0] } : ''], margin: [0, 4, 0, 12] };
    case 'alairas': return { unbreakable: true, margin: [LAPSZEL / 2, 46, 0, 0], stack: [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: LAPSZEL / 2, y2: 0, lineWidth: 0.7 }] }, { text: b.s, alignment: 'center', margin: [0, 4, 0, 0] }] };
    case 'oldal': return { text: '', pageBreak: 'after' };
    case 'tabla': return PdfTabla (b);
  }
}
// Alcím és rövid táblázata egy lapon marad
function PdfBlokkok (l) {
  var ki = [];
  for (var i = 0; i < l.length; i++) {
    var k = l[i + 1];
    if (l[i].t === 'h' && k && k.t === 'tabla' && k.sorok.length <= 16) { ki.push ({ unbreakable: true, stack: [PdfBlokk (l[i]), PdfBlokk (k)] }); i++; }
    else ki.push (PdfBlokk (l[i]));
  }
  return ki;
}
function PdfAlap (betu, cim, tartalom) {
  var s = doc.stilus, bal = A ('epulet') || A ('targy');
  return { version: '1.7', subset: 'PDF/A-2b', pageSize: 'A4', pageMargins: [71, 62, 57, 57], info: { title: cim, author: A ('ceg') || (Tervezo ('t_felelos') || {}).nev || '', subject: A ('tevekenyseg') || A ('targy'), creator: 'PHN Asszisztens' }, language: 'hu-HU', displayTitle: true,
    defaultStyle: { font: betu, fontSize: s.meret, lineHeight: s.sorkoz, color: '#1a1a1a' }, content: tartalom,
    // cím ne maradjon egyedül a lap alján
    pageBreakBefore: function (n) { return !!n.headlineLevel && n.startPosition.top > (n.headlineLevel === 1 ? 670 : 715); },
    header: function (o) { return s.fejlec && o > 1 ? { margin: [71, 30, 57, 0], columns: [{ text: bal, fontSize: 8.5, color: '#666666' }, { text: [A ('munkaszam'), A ('fazis')].filter (Boolean).join (' – '), alignment: 'right', fontSize: 8.5, color: '#666666' }] } : ''; },
    footer: function (o, db) { return s.fejlec && o > 1 ? { margin: [71, 18, 57, 0], columns: [{ text: A ('ceg'), fontSize: 8.5, color: '#666666' }, { text: o + ' / ' + db, alignment: 'right', fontSize: 8.5, color: '#666666' }] } : ''; } };
}
function PdfKeszit () {
  var s = doc.stilus, c = CimlapAdat (), k = St ('cimlap').kep, sz = Osszeallit ();
  return Konyvtar ('pdfmake.js').then (function () { return Konyvtar ('vfs_fonts.js'); }).then (PdfBetu).then (function (betu) {
    var t = [], elozo = '';
    sz.forEach (function (x, i) {
      var kezd = [];
      if (x.tipus === 'cimlap') {
        if (sablon.logo) kezd.push ({ image: sablon.logo, fit: [170, 48], margin: [0, 0, 0, 16] });
        kezd.push ({ text: c.fo, fontSize: 25, bold: true, color: s.szin, lineHeight: 1.05 }, { text: c.al || '', fontSize: 13.5, margin: [0, 5, 0, 14] });
        if (s.cimlap === 'kepes' && k) kezd.push ({ image: k.src, fit: [LAPSZEL, c.sorok.length > 11 ? 215 : 265], alignment: 'center', margin: [0, 0, 0, 14] });
        kezd.push ({ text: c.tipus, fontSize: 16, bold: true, margin: [0, 4, 0, 0] }, { text: c.fazis, fontSize: 12, margin: [0, 2, 0, 10] }, PdfTabla (T (null, c.sorok, [34, 66], ['f'])));
      } else {
        kezd.push ({ text: (x.szam ? x.szam + '. ' : '') + x.cim, fontSize: 15, bold: true, color: s.szin, margin: [0, x.hely === elozo && x.hely === 'leiras' && !s.ujoldal ? 14 : 0, 0, s.jog && x.jog.length ? 1 : 7], lineHeight: 1.1, tocItem: x.tipus !== 'tartalom', tocMargin: [0, 2, 0, 2], headlineLevel: 1 });
        if (s.jog && x.jog.length) kezd.push ({ text: x.jog.join (', '), fontSize: 8.5, color: '#777777', margin: [0, 0, 0, 7] });
        if (x.tipus === 'tartalom') kezd.push ({ toc: {} }); else kezd = kezd.concat (PdfBlokkok (x.blokkok));
      }
      // a dokumentum eleji részek külön lapon, a leírás fejezetei folyamatosan
      if (i && (x.hely !== 'leiras' || elozo !== 'leiras' || s.ujoldal)) kezd[0].pageBreak = 'before';
      elozo = x.hely; t = t.concat (kezd);
    });
    return pdfMake.createPdf (PdfAlap (betu, c.tipus + ' – ' + c.fo, t)).getBase64 ();
  });
}
function AlairoPdf (kulcs) {
  var t = TervezoLista ().filter (function (x) { return x.kulcs === kulcs; })[0];
  return Futtat ('Aláírólap készül…', function () {
    return Konyvtar ('pdfmake.js').then (function () { return Konyvtar ('vfs_fonts.js'); }).then (PdfBetu).then (function (b) {
      return pdfMake.createPdf (PdfAlap (b, 'Aláírólap – ' + t.nev, [{ text: 'Aláírólap', fontSize: 20, bold: true, color: doc.stilus.szin, margin: [0, 0, 0, 12] }].concat (AlairoBlokk (t).map (PdfBlokk)))).getBase64 ();
    }).then (function (b64) { return window.MLE.FajlMentes (FajlNev ('Alairolap_' + t.nev.replace (/\s+/g, '_'), 'pdf') + '\n' + b64); });
  }).then (function (h) { if (!h) { Utvonal (U ('fej', 'alairo', 'kesz', t.nev), Ma ()); Valtozas (true); } });
}

function WordKeszit () {
  var s = doc.stilus, c = CimlapAdat (), k = St ('cimlap').kep, sz = Osszeallit ();
  return Konyvtar ('docx.js').then (function () {
    var D = window.docx, TW = 9355, szin = s.szin.replace ('#', ''), fel = Math.round (s.meret * 2);
    function Bajt (src) { var b = atob (src.split (',')[1]), u = new Uint8Array (b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt (i); return u; }
    function Kep (src, w, h, mw, mh) { var a = Math.min (mw / w, mh / h); return new D.ImageRun ({ type: /^data:image\/png/.test (src) ? 'png' : 'jpg', data: Bajt (src), transformation: { width: Math.round (w * a), height: Math.round (h * a) } }); }
    function Futam (t, o) { var l = []; String (t).split ('\n').forEach (function (sor, i) { Darabok (sor).forEach (function (d, j) { l.push (new D.TextRun (Object.assign ({}, o, { text: d.s, bold: d.b || (o && o.bold), break: i && !j ? 1 : undefined }))); }); }); return l; }
    function Bek (t, o, r) { return new D.Paragraph (Object.assign ({ children: Futam (t, r) }, o)); }
    var nincs = { style: D.BorderStyle.NONE, size: 0, color: 'auto' };
    function Tabla (b) {
      var w = b.szel.map (function (x) { return Math.round (TW * x / 100); });
      function Sor (r, fej, ossz, egyben) {
        return new D.TableRow ({ tableHeader: fej, cantSplit: true, children: w.map (function (x, i) {
          var o = Cella (r[i]);
          return new D.TableCell ({ width: { size: x, type: D.WidthType.DXA }, margins: { top: 50, bottom: 50, left: 80, right: 80 }, borders: { top: nincs, left: nincs, right: nincs, bottom: ossz ? nincs : { style: D.BorderStyle.SINGLE, size: fej ? 8 : 4, color: fej ? '666666' : 'D0D0D0' } },
            children: [Bek (o.s, { style: 'Tablazat', keepNext: !!egyben, alignment: b.ig[i] === 'j' ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT }, { bold: !!(fej || ossz || o.vastag || o.rossz || b.ig[i] === 'f'), color: o.rossz ? 'A32020' : undefined })] });
        }) });
      }
      return new D.Table ({ width: { size: TW, type: D.WidthType.DXA }, columnWidths: w, layout: D.TableLayoutType.FIXED, borders: { top: nincs, bottom: nincs, left: nincs, right: nincs, insideHorizontal: nincs, insideVertical: nincs },
        rows: (b.fej ? [Sor (b.fej, true, false, true)] : []).concat (b.sorok.map (function (r, i) { var u = i === b.sorok.length - 1; return Sor (r, false, b.ossz && u, !u && b.sorok.length <= 16); })) });
    }
    function Blokk (b) {
      switch (b.t) {
        case 'h': return [Bek (b.s, { heading: D.HeadingLevel.HEADING_2 })];
        case 'p': return [Bek (b.s, { alignment: s.sorkizart ? D.AlignmentType.JUSTIFIED : undefined })];
        case 'ul': return b.l.map (function (x) { return Bek (x, { bullet: { level: 0 }, spacing: { after: 40 } }); });
        case 'kep': return [new D.Paragraph ({ alignment: D.AlignmentType.CENTER, keepNext: !!b.s, children: [Kep (b.src, b.w, b.h, 600, 400)] })].concat (b.s ? [Bek (b.s, { alignment: D.AlignmentType.CENTER, spacing: { after: 240 } }, { color: '555555' })] : []);
        case 'alairas': return [Bek (b.s, { alignment: D.AlignmentType.CENTER, indent: { left: TW / 2 }, spacing: { before: 1000 }, border: { top: { style: D.BorderStyle.SINGLE, size: 6, space: 4, color: '444444' } } })];
        case 'oldal': return [new D.Paragraph ({ children: [new D.PageBreak ()] })];
        case 'tabla': return [Tabla (b), new D.Paragraph ({ spacing: { after: 60, line: 200, lineRule: D.LineRuleType.AUTO }, children: [] })];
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
        x.blokkok.forEach (function (b) { t = t.concat (Blokk (b)); });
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
        paragraphStyles: [{ id: 'Tablazat', name: 'Táblázat', basedOn: 'Normal', run: { size: fel - 2 }, paragraph: { spacing: { after: 0, line: 252, lineRule: D.LineRuleType.AUTO } } }] },
      sections: [sec] });
    return D.Packer.toBase64String (d);
  });
}

// --- Események --------------------------------------------------------------------------------
function RFel (k) { var st = St ('retegrendek'); if (k.indexOf ('sajat|') === 0) return st.sajat[+k.split ('|')[1]]; st.felul = st.felul || {}; return st.felul[k] = st.felul[k] || {}; }
function RRetegek (k) { var f = RFel (k); if (!f.retegek) f.retegek = Klon (Retegrendek ().filter (function (r) { return r.k === k; })[0].retegek); return f.retegek; }

var MUVELET = {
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
  ertekhozza: function () { St ('ertek').sorok.push ({ nev: '', kat: 'pince', m: '' }); Valtozas (true); },
  auto: function () { delete St (akt).kezi; Valtozas (true); },
  kezi: function () { var st = St (akt); if (st.kezi) return; st.kezi = akt === 'tervjegyzek' ? TervSorok () : Array.prototype.concat.apply ([], ZonaCsoportok ().map (function (c) { return c.zonak.map (function (z) { return [c.id, SzintNev (z.szint), z.szam, z.nev, F (ZTer (z)) + ' m²']; }); })); Valtozas (true); },
  szak: function (g) { Utvonal (U ('fej', 'szakkerdes', 'valasz', g.dataset.k), +g.dataset.v); Valtozas (true); },
  tobbinem: function () { SZAKKERDESEK.forEach (function (s) { var u = U ('fej', 'szakkerdes', 'valasz', s[0]); if (Utvonal (u) == null) Utvonal (u, 0); }); Valtozas (true); },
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
  fajlbol: function () { FajlValaszt ('.json', false, function (l) { if (l[0]) Olvas (l[0], true).then (function (s) { var d; try { d = JSON.parse (s); } catch (e) { d = null; } if (!d || !d.phn_muleiras || !d.doc || !d.doc.fej) { Allapot ('Ez nem műleírásfájl.', true); return; } doc = d.doc; Kiegeszit (doc); Valtozas (true); }); }); }
};

document.addEventListener ('click', function (ev) {
  var g = ev.target.closest ('button[data-m]');
  if (g) { MUVELET[g.dataset.m] (g); return; }
  var l = ev.target.closest ('#sav [data-lap]'); if (l) { Nyit (l.dataset.lap); return; }
  var t = ev.target.closest ('.tetel');
  if (t && ev.target.type !== 'checkbox') Nyit (t.dataset.id);
});
document.addEventListener ('keydown', function (ev) {
  if (!ev.target.classList || !ev.target.classList.contains ('tetel')) return;
  if (ev.key === 'Enter') Nyit (ev.target.dataset.id);
  if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) { ev.preventDefault (); Mozgat (ev.target.dataset.id, ev.key === 'ArrowUp' ? -1 : 1); }
});
document.addEventListener ('input', function (ev) {
  var e = ev.target;
  if (e.dataset.u && e.type !== 'checkbox' && e.tagName !== 'SELECT') { Utvonal (e.dataset.u, e.value === '' && !/\u0001\d+\u0001|szoveg$/.test (e.dataset.u) ? null : e.value); Valtozas (); }
  else if (e.dataset.m === 'rmezo') { RFel (e.dataset.k)[e.dataset.f] = e.value; Valtozas (); }
  else if (e.dataset.m === 'rreteg') { RRetegek (e.dataset.k)[+e.dataset.i][e.dataset.f] = e.value; Valtozas (); }
});
document.addEventListener ('change', function (ev) {
  var e = ev.target, d = e.dataset;
  if (e.id === 'beszur' && e.value) { var t = document.querySelector ('#szerk textarea[data-u$="' + akt + '\u0001szoveg"]'); t.setRangeText ('{' + e.value + '}', t.selectionStart, t.selectionEnd, 'end'); t.dispatchEvent (new Event ('input', { bubbles: true })); e.value = ''; t.focus (); return; }
  if (e.closest && e.closest ('.tetel')) { St (e.closest ('.tetel').dataset.id).be = e.checked; Valtozas (true); return; }
  if (d.u && (e.type === 'checkbox' || e.tagName === 'SELECT')) { Utvonal (d.u, e.type === 'checkbox' ? e.checked : d.szam ? +e.value : e.value); Valtozas (!!d.ujra || d.u.indexOf ('kapcs') === 0); }
  else if (d.m === 'tervmappa') { St ('tervjegyzek').mappa = e.value; Valtozas (true); }
  else if (d.m === 'tervki') { Utvonal (U ('fej', 'tervjegyzek', 'kihagy', d.k), !e.checked); Valtozas (); }
  else if (d.m === 'egyseg') { Utvonal (U ('fej', 'helyisegek', 'egyseg', d.k), e.checked); Valtozas (); }
  else if (d.m === 'hasznos') { Utvonal (U ('fej', 'helyisegek', 'nemhasznos', d.k), !e.checked); Valtozas (); }
  else if (d.m === 'rbe') { RFel (d.k).be = e.checked; Valtozas (true); }
});
// Húzás a listában
document.addEventListener ('dragstart', function (e) { var t = e.target.closest && e.target.closest ('.tetel'); if (t) { huzott = t.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData ('text/plain', huzott); } });
document.addEventListener ('dragover', function (e) { var t = e.target.closest && e.target.closest ('.tetel'); if (!huzott || !t || FDef (t.dataset.id).hely !== FDef (huzott).hely) return; e.preventDefault (); document.querySelectorAll ('.tetel.cel').forEach (function (x) { x.classList.remove ('cel'); }); t.classList.add ('cel'); });
document.addEventListener ('drop', function (e) { var t = e.target.closest && e.target.closest ('.tetel'); if (huzott && t) { e.preventDefault (); var h = huzott; huzott = null; Athelyez (h, t.dataset.id); } });
document.addEventListener ('dragend', function () { huzott = null; document.querySelectorAll ('.tetel.cel').forEach (function (x) { x.classList.remove ('cel'); }); });

$ ('frissGomb').onclick = function () { ModellBetolt ().then (function () { ListaRajz (); SzerkRajz (); NezetRajz (); }); };
$ ('nezetGomb').onclick = function () { var k = $ ('fo').classList.toggle ('keskeny'); this.textContent = k ? 'Előnézet' : 'Előnézet elrejtése'; };
$ ('pdfGomb').onclick = function () { Futtat ('PDF készül…', function () { return PdfKeszit ().then (function (b) { return window.MLE.FajlMentes (FajlNev ('Muszaki_leiras', 'pdf') + '\n' + b); }); }); };
$ ('wordGomb').onclick = function () { Futtat ('Word készül…', function () { return WordKeszit ().then (function (b) { return window.MLE.FajlMentes (FajlNev ('Muszaki_leiras', 'docx') + '\n' + b); }); }); };

Indul ();
