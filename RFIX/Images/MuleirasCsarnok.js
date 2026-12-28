// PHN Asszisztens – csarnoktervező: hosszból és szélességből (vagy alapterületből) raszter, pillérek, keretek, alapok, burkolat.
// Menet: doc.auto.csarnok (amit megadtál) → CnTerv () (minden méret) → CnAlaprajz, CnMetszet… (rajz) és CnElemek () (modell, a Csarnok.cpp teszi le).
// Az alapértékek a komáromi Racemark raktár kiviteli modelljéből valók: 50,20 × 19,80 m, 5,00 m raszter, 18° hajlás, 12 cm szendvicspanel.
// Saját rendszer: a csarnok közepe a (0, 0), a hossz x irányú; oldalak az óramutatóval ellentétesen: 0 elöl (−y), 1 jobb, 2 hátul, 3 bal.
var cnAll = { k: null, pr: null, fut: false, uz: '', jo: '', eszk: 'kapu', T: null, kep: null };
var CN_VAZ = [['acel', 'Acélkeret, hengerelt'], ['racsos', 'Acélpillér, rácsos tartó'], ['vb', 'Előregyártott vasbeton'], ['fa', 'Vasbeton pillér, ragasztott fa']];
var CN_ALAP = [['pont', 'Pontalap'], ['kehely', 'Kehelyalap'], ['sav', 'Sávalap'], ['lemez', 'Lemezalap']];
var CN_SZEL = [['z', 'Szelemen'], ['nincs', 'Szelemen nélkül, trapézlemez']], CN_TETO = [['nyereg', 'Nyeregtető'], ['fel', 'Félnyereg'], ['lapos', 'Lapostető, attikával']];
var CN_FV = [['sav', 'Sáv a tetősíkban'], ['gerinc', 'Gerincsáv'], ['kupola', 'Kupola'], ['nincs', 'Nincs']];
var CN_ESZK = [['kapu', 'Kapu'], ['ajto', 'Ajtó'], ['ablak', 'Ablak'], ['bf', 'Belső fal'], ['pil', 'Pillér'], ['mv', 'Merevítés'], ['torol', 'Törlés']], CN_SUGO = { kapu: 'kapu a mező közepére, újra kattintva törlés', ajto: 'ajtó a mező közepére, újra kattintva törlés', ablak: 'ablak a mező közepére, újra kattintva törlés', bf: 'belső fal a legközelebbi számozott vagy betűs tengelyen', pil: 'kattints egy pillérre: kihagyás, újra kattintva visszatétel', mv: 'kattints arra a mezőre, ahová a merevítés kerüljön', torol: 'nyílás vagy belső fal törlése' };
var CN_KERET = 'Automatikus: 80 × 80, kapunál 100 × 100', CN_KERETN = 'Nincs kiváltás';
var CN_LAB = [['mono', 'Monolit fagykizáró gerenda'], ['elo', 'Előregyártott lábazati gerenda']], CN_FOK = { acel: 18, racsos: 6, vb: 5, fa: 6 }, CN_MAXFOK = { vb: 6, fa: 10 };
var CN_KG = { HEA100: 16.7, HEA120: 19.9, HEA140: 24.7, HEA160: 30.4, HEA180: 35.5, HEA200: 42.3, HEA220: 50.5, HEA240: 60.3, HEA260: 68.2, HEA280: 76.4, HEA300: 88.3, HEB100: 20.4, HEB120: 26.7, HEB140: 33.7, HEB160: 42.6, HEB180: 51.2, HEB200: 61.3, HEB220: 71.5, HEB240: 83.2, HEB260: 93, HEB280: 103, HEB300: 117, IPE100: 8.1, IPE120: 10.4, IPE140: 12.9, IPE160: 15.8, IPE180: 18.8, IPE200: 22.4, IPE220: 26.2, IPE240: 30.7, IPE270: 36.1, IPE300: 42.2, IPE330: 49.1, IPE360: 57.1, IPE400: 66.3, IPE450: 77.6, IPE500: 90.7 };
var CN_HIBA = { '#hibas': 'A csarnok adatai hibásak.', '#masik_projekt': 'Közben másik projekt nyílt meg.', '#valtas': 'Az alaprajz ablakát nem lehetett megnyitni.', '#rajz': 'Az Archicad egyetlen elemet sem hozott létre.' };
var CN_TIPUS = { racs: 'raszterelem', pil: 'pillér', rud: 'gerenda', fal: 'fal', lem: 'lemez', teto: 'tető', nyil: 'nyílászáró', vagas: 'elem méretre vágása', reteg: 'rétegrend', profil: 'saját profil' };

var CN_SAROK = [['vag', 'Vágott, átlós homloklemez'], ['ero', 'Kiékelt, erősített']], CN_TOLD = [['sarok', 'A sarokban'], ['ger', 'A főtartón'], ['pil', 'A pilléren']], CN_GPROF = [['tegl', 'Téglalap'], ['t', 'T keresztmetszet'], ['i', 'I keresztmetszet']], CN_IRANY = [['', 'Vízszintes'], ['fug', 'Függőleges']], CN_SZEGK = [['', 'Automatikus'], ['nincs', 'Nincs']];
function Cn () { return AvAll ('csarnok'); }
// --- Több csarnok, lehelyezési pont ----------------------------------------------------------------------------------------------------------------
// Az éppen szerkesztett csarnok a doc.auto.csarnok, a többi a doc.csarnokok listában vár; mindegyiknek sorszáma van (cs), az elsőé elhagyható.
var CN_PONT = [['', 'Középpont'], ['be', 'Bal elülső sarok'], ['je', 'Jobb elülső sarok'], ['bh', 'Bal hátsó sarok'], ['jh', 'Jobb hátsó sarok'], ['A1', 'A–1 tengelymetszet']], CN_MODELLE = ['volt', 'kulcs', 'belyeg', 'csere', 'vissza', 'torolt', 'lap'];
function CnSorsz () { return Cn ().cs || 1; }
function CnTobbi () { return doc.csarnokok = doc.csarnokok || []; }
function CnMind () { return CnTobbi ().concat ([Cn ()]).sort (function (a, b) { return (a.cs || 1) - (b.cs || 1); }); }
function CnCsere (uj) { var l = CnTobbi (), i = l.indexOf (uj), most = Cn (); if (!most.cs) most.cs = 1; if (i >= 0) l[i] = most; else l.push (most); doc.auto.csarnok = uj; CnUres (); $ ('szerk').scrollTop = 0; }
function CnUres () { cnAll.elo = []; cnAll.utolso = null; cnAll.all = null; cnAll.allIdo = 0; cnAll.biztos = 0; cnAll.torolB = 0; delete avAll.rajz.csarnok; CnFriss (); }
function CnPontja (st) { var m = st.me || [0, 0, 0, 0], x = m[0] / 2, y = m[1] / 2; return { be: [-x, -y], je: [x, -y], bh: [-x, y], jh: [x, y], A1: [m[2], m[3]] }[st.pont || ''] || [0, 0]; } // a csarnok saját rendszerében
function CnForgat (st, p) { var f = (Szam (st.forg) || 0) * Math.PI / 180; return [p[0] * Math.cos (f) - p[1] * Math.sin (f), p[0] * Math.sin (f) + p[1] * Math.cos (f)]; }
function CnKozep (st) { var q = CnForgat (st, CnPontja (st)); return [(Szam (st.x0) || 0) - q[0], (Szam (st.y0) || 0) - q[1]]; }
function CnKozepre (st, k) { var q = CnForgat (st, CnPontja (st)); st.x0 = CnKer (k[0] + q[0]); st.y0 = CnKer (k[1] + q[1]); }
function CnFedi (a, b) { // két elforgatott téglalap átfedése, elválasztó egyenessel
  function Sarok (st) { var k = CnKozep (st), x = st.me[0] / 2, y = st.me[1] / 2; return [[-x, -y], [x, -y], [x, y], [-x, y]].map (function (p) { var q = CnForgat (st, p); return [k[0] + q[0], k[1] + q[1]]; }); } if (!a.me || !b.me) return false; var A = Sarok (a), B = Sarok (b);
  return ![a, a, b, b].some (function (st, i) { var t = CnForgat (st, i % 2 ? [0, 1] : [1, 0]), v = function (l) { return l.map (function (p) { return p[0] * t[0] + p[1] * t[1]; }); }, u = v (A), w = v (B); return Math.max.apply (null, u) <= Math.min.apply (null, w) + 0.01 || Math.max.apply (null, w) <= Math.min.apply (null, u) + 0.01; });
}
function CnUj () { // másolat a mostaniról, 10 m közzel a legközelebbi szabad helyen a hosszoldala mellett
  var A = Cn (), uj = JSON.parse (JSON.stringify (A)), k = CnKozep (A), mind = CnMind (), W = (A.me || [0, 20])[1]; CN_MODELLE.forEach (function (x) { delete uj[x]; }); uj.cs = Math.max.apply (null, mind.map (function (x) { return x.cs || 1; })) + 1;
  for (var i = 1; i < 40; i++) { var q = CnForgat (A, [0, -i * (W + 10)]); CnKozepre (uj, [k[0] + q[0], k[1] + q[1]]); if (!mind.some (function (x) { return CnFedi (x, uj); })) break; } CnCsere (uj); Allapot ('Új csarnok a mostani mellett, 10 m közzel. A beállításai a mostani másolatai.');
}
// A böngészős csarnoktervező tervfájlja: { phn_csarnok: 1, csarnok: {döntések} }. Ha a mostani csarnok már a modellben van, új csarnokként jön be mellé.
function CnFajlbol (s) {
  var d; try { d = JSON.parse (s); } catch (e) { d = null; } if (!d || !d.phn_csarnok || !d.csarnok || typeof d.csarnok !== 'object' || Array.isArray (d.csarnok)) { Allapot ('Ez nem csarnok tervfájl. A böngészős Csarnoktervező „Tervfájl az Archicadhez” gombja menti.', true); return; }
  var uj = d.csarnok, most = Cn (), melle = !!most.volt; CN_MODELLE.concat (['cs', 'x0', 'y0', 'pont', 'forg', 'me', 'papir']).forEach (function (x) { delete uj[x]; }); if (melle) { CnUj (); most = Cn (); } Object.keys (most).forEach (function (x) { if (['cs', 'x0', 'y0', 'pont', 'forg', 'me', 'papir'].concat (CN_MODELLE).indexOf (x) < 0) delete most[x]; }); Object.keys (uj).forEach (function (x) { most[x] = uj[x]; });
  CnUres (); if (cnAll.T.baj) { Allapot (cnAll.T.baj, true); return; } var nincs = Object.keys (uj.val || {}).filter (function (k) { return CN_KAT[k] && !CnLista (k).some (function (x) { return x.n === uj.val[k]; }); }).map (function (k) { return uj.val[k]; }); Allapot ('A terv betöltve' + (melle ? ', új csarnokként a meglévő mellé' : '') + '.' + (nincs.length ? ' A projektben nincs meg, helyette az irodai alapértelmezés: ' + nincs.join (', ') + '.' : ''), !!nincs.length);
}
function CnTorolCs () {
  var st = Cn (), n = CnSorsz (); if (!cnAll.torolB) { cnAll.torolB = 1; SzerkRajz (); setTimeout (function () { if (cnAll.torolB) { cnAll.torolB = 0; if (akt === 'csarnok') SzerkRajz (); } }, 5000); return Promise.resolve (); } cnAll.torolB = 0; cnAll.epul = 1;
  return (st.volt && window.MLE.CsarnokEpit ? window.MLE.CsarnokEpit (projekt + '\n' + JSON.stringify ({ cs: n, torles: 1, l: [] })) : Promise.resolve ('{}')).then (function (v) {
    cnAll.epul = 0; if (!v || v[0] === '#') throw new Error ('A csarnok elemei nem törölhetők' + (/\|/.test (v) ? ' (hibakód: ' + v.split ('|')[1] + ')' : '') + '.'); v = JSON.parse (v); var l = CnTobbi (), kov = l.splice (0, 1)[0]; doc.auto.csarnok = kov; CnUres (); Valtozas (true);
    Allapot (n + '. csarnok törölve' + (v.torolt ? ', a modellből ' + v.torolt + ' elem' : '') + '.' + (st.lap ? ' A munkalapja megmaradt.' : '') + (v.maradt ? ' ' + v.maradt + ' elem rejtett vagy zárolt fólián maradt.' : ''), !!v.maradt);
  }, function (e) { cnAll.epul = 0; throw e; });
}
function CnPontKer (mod) { // kattintás az Archicad alaprajzán; az eredményt kérdezgetni kell, mert a bekérés az Archicad saját menetében fut
  if (cnAll.pontVar) return; var pr = projekt, st = Cn (); if (!window.MLE.CsarnokPont) { Allapot ('A bővítmény régebbi, frissítsd.', true); return; } cnAll.pontVar = mod; SzerkRajz (); Allapot (mod === 'irany' ? 'Kattints az alaprajzon a lehelyezési pontra, majd a csarnok hosszának irányára. Esc: mégse.' : 'Kattints az alaprajzon a lehelyezési pontra. Esc: mégse.');
  function Vege (sz, baj) { cnAll.pontVar = ''; Allapot (sz, baj); if (akt === 'csarnok') SzerkRajz (); }
  function Kap (v) {
    if (v === '?') { setTimeout (function () { window.MLE.CsarnokPont ('?').then (Kap).catch (function () { Vege ('A pont nem olvasható.', true); }); }, 350); return; } if (pr !== projekt || st !== Cn ()) { Vege ('A pont megadása megszakadt.', true); return; }
    var l = (v || '').split (';').map (Number); if (v && v[0] === '#') { Vege (v === '#valtas' ? 'Az alaprajz nem nyitható meg.' : 'A pont nem kérhető be. (' + v.slice (1) + ')', true); return; } if (l.length < 2 || !l.every (isFinite)) { Vege ('Nem adtál meg pontot.'); return; }
    st.x0 = CnKer (l[0], 1000); st.y0 = CnKer (l[1], 1000); if (l.length > 2) st.forg = CnKer (l[2], 1000); cnAll.pontVar = ''; CnFriss (); Allapot ('Lehelyezési pont: ' + F (l[0]) + '; ' + F (l[1]) + (l.length > 2 ? ', irány ' + F (l[2]) + '°' : '') + '. A modell frissítésekor kerül oda.');
  }
  window.MLE.CsarnokPont (mod).then (Kap).catch (function () { Vege ('A pont nem kérhető be.', true); });
}
function CnSz (k, alap) { var n = Szam (Cn ()[k]); return isFinite (n) && Cn ()[k] !== '' && Cn ()[k] != null ? n : alap; }
function CnX (k, alap) { return Cn ()[k] || alap; }
function CnKer (n, t) { return Math.round (n * (t || 100)) / (t || 100); }

// --- Választható szerkezetek: a projekt profiljai, rétegrendjei, kedvencei ----------------------------------------------------------------
// [melyik profil, melyik rétegrend, alapértelmezés sorrendben]
var CN_KAT = {
  kf: [function (p) { return p.f && /szendv|panel/i.test (p.n) && !/bels|attika|indító|oromsz|eresz|oromfal/i.test (p.n); }, function (r) { return r.f && /^KH |szendv|SZP|^VBP/i.test (r.n); }, [/szendv.*12 ?cm.*9007/i, /szendv.*12 ?cm/i, /szendv/i]],
  bf: [function (p) { return p.f && /(szendv|panel).*bels/i.test (p.n); }, function (r) { return r.f && /^BH |^BT /.test (r.n); }, [/PIR.*bels/i, /bels/i, /tartófal/i]],
  lab: [function (p) { return p.f && /fagyk|lábazat/i.test (p.n) && !/hőszig|xps|profil|hsz/i.test (p.n); }, null, [/fagyk.*monolit/i, /fagyk/i, /./]],
  labe: [function (p) { return p.f && /lábazati gerenda/i.test (p.n); }, function (r) { return r.f && /lábazati.*ger|egy\. ?ger/i.test (r.n); }, [/egy\. ?ger/i, /./]],
  heja: [null, function (r) { return r.t && /szendv|panel|trap|^TT /i.test (r.n) && !/-----|lapostet/i.test (r.n); }, [/szendv/i, /panel/i, /trap/i, /./]],
  hejal: [null, function (r) { return r.t && /^LT |lapostet|pvc/i.test (r.n) && !/-----/.test (r.n); }, []],
  padlo: [null, function (r) { return r.l && /ipari|aljzat|lemezalap/i.test (r.n); }, [/ipari/i, /15 cm.*aljzat/i, /aljzat/i, /./]],
  pil: [function (p) { return p.o && /^HE[AB] ?\d+$/.test (p.n); }], ger: [function (p) { return p.g && /^(IPE|HEA|HEB) ?\d+$/.test (p.n); }], bel: [function (p) { return p.o && /^HE[AB] ?\d+$/.test (p.n); }], kiv: [function (p) { return p.g && /^HE[AB] ?\d+$/.test (p.n); }], ros: [function (p) { return p.o && /^(IPE|HEA) ?\d+$/.test (p.n); }],
  keret: [function (p) { return p.g && /^K ?(60|80|100|120|140|150)\/\d+$/.test (p.n); }],
  fg: [function (p) { return p.g && /^([ZC] ?\d{2,3}\b|K ?(80|100|120|140|150)\/\d+$)/.test (p.n); }, null, [/Z ?150.*1[.,]5/, /Z ?150/, /Z ?200/, /./]],
  szel: [function (p) { return p.g && /^[ZC] ?\d{2,3}\b/.test (p.n); }, null, [/Z ?200.*2[.,]0/, /Z ?200/, /./]], rr: [function (p) { return p.g && /^K ?(50|60|70|80|90|100|120)\/\d+$/.test (p.n); }], ov: [function (p) { return p.g && /^K ?\d+\/\d+$/.test (p.n) && /^K ?(80|100|120|140|150)\//.test (p.n); }, null, [/^K ?100\/5/, /^K ?100/, /./]]
};
var CN_SOR = /, ?\d+-\d+ m$/; // a nyújtható panelsor tagja, például „…, 5-6 m”: a program választ belőle a fal magassága szerint
function CnLista (kat) {
  var K = cnAll.k || {}, d = CN_KAT[kat], l = []; if (d[0]) (K.profil || []).filter (d[0]).filter (function (p) { return !CN_SOR.test (p.n); }).forEach (function (p) { l.push ({ n: p.n, pr: p.n, b: p.x1 - p.x0, h: p.h, x0: p.x0, x1: p.x1, nyu: p.ny }); });
  if (d[1]) (K.reteg || []).filter (d[1]).forEach (function (r) { l.push ({ n: r.n, ko: r.n, v: r.v }); }); return CnSzabvany (kat, l);
}
function CnValasztott (kat, tartalek) { // a kiválasztott, különben az első illő; ha a projektben nincs ilyen, egyrétegű szerkezet
  var l = CnLista (kat), n = (Cn ().val || {})[kat] || (cnAll.aj || {})[kat], x = l.filter (function (q) { return q.n === n; })[0], re = CN_KAT[kat][2] || []; for (var i = 0; !x && i < re.length; i++) x = l.filter (function (q) { return re[i].test (q.n); })[0]; return x || tartalek || null;
}
function CnAnyag (re) { var l = (cnAll.k || {}).anyag || [], r = null; re.some (function (x) { return r = l.filter (function (n) { return x.test (n); })[0]; }); return r || l[0] || ''; }
function CnAny (k) {
  return CnAnyag ({ acel: [/^acél - tartószerkezet$/i, /^acél/i], alap: [/vasbeton alapozás - monolit$/i, /vasbeton alap/i, /vasbeton/i, /beton/i], elo: [/vasbeton tart.*előregy/i, /vasbeton/i, /beton/i], fa: [/^fa tartó/i, /^fa/i], panel: [/homlokzati szendvics/i, /szendvics/i, /hőszig/i], lemez: [/tetőfedés - lemezf/i, /horganyz/i, /^acél/i], uveg: [/polikarb/i, /^üveg/i, /műanyag/i] }[k]);
}
// Lapostető rétegrendje trapézlemezen: a hiányzó rétegrendet a program egyszer létrehozza a projektben
function CnLapos (o) {
  var K = (cnAll.k || {}).anyag || [], cm = Math.max (5, Math.min (50, CnSz ('hosz', 20))), pir = CnX ('hoszf', 'gyapot') === 'pir', tl = o.sz ? 0.05 : 0.15, A = function (l) { var x = ''; l.some (function (re) { return x = K.filter (function (n) { return re.test (n); })[0] || ''; }); return x; };
  var a = { pvc: A ([/^pvc víz/i, /^műanyag víz/i, /^víz elleni/i]), ho: A (pir ? [/^hőszigetelés - PIR$/i, /hőszig.*PIR/i] : [/^hőszigetelés - kőzetgyapot$/i, /hőszig.*gyapot/i]), pz: A ([/párazáró/i]), tl: A ([/^acél - trapézlemez$/i, /trapézlemez/i]) }, hi = [['pvc', 'PVC vízszigetelés'], ['ho', 'hőszigetelés'], ['pz', 'párazáró fólia'], ['tl', 'trapézlemez']].filter (function (x) { return !a[x[0]]; });
  if (hi.length) { if (K.length) o.figy.push ('A lapostető rétegrendjéhez hiányzik építőanyag a projektből: ' + hi.map (function (x) { return x[1]; }).join (', ') + '.'); return null; }
  var n = 'LT Trapézlemezes lapostető 0,2PVC+' + CnSzoveg (cm) + (pir ? 'PIR' : 'KGY') + '+0,2PZ+' + Math.round (tl * 100) + 'TL'; return { n: n, ko: n, v: CnKer (0.004 + cm / 100 + tl, 10000), an: a.ho, uj: { n: n, r: [[a.pvc, 0.002, 0], [a.ho, cm / 100, 0], [a.pz, 0.002, 0], [a.tl, tl, 1]] } };
}
// Nem nyújtható profilnál a fal magassága a profilé: a legkisebb elég magas testvérprofil kell, különben több sor egymáson; a fölösleget a tető vagy az attikalefedés vágja le
function CnFalMag (kf, z0, z1) {
  if (!kf.pr || kf.nyu || !(kf.h > 0.3)) return [{ kf: kf, z0: z0, z1: z1 }]; var sor = ((cnAll.k || {}).profil || []).filter (function (p) { return p.f && p.ny && p.hmin && p.n.indexOf (kf.n + ',') === 0 && CN_SOR.test (p.n); }).sort (function (a, b) { return a.h - b.h; }); // csak a legfelső elem nyúlik, a többi pontosan 1 m marad
  var cs = ((cnAll.k || {}).profil || []).filter (function (p) { return p.f && !p.ny && p.h > 0.3 && (p.n === kf.n || p.n === kf.n + ' oromfal'); }).sort (function (a, b) { return a.h - b.h; }), l = [], z = z0; if (!cs.length) cs = [{ n: kf.n, h: kf.h }];
  while (z < z1 - 0.02 && l.length < 12) { var H = z1 - z, ny = sor.filter (function (q) { return H >= q.hmin - 0.001 && H <= q.h + 0.05; })[0]; if (ny) { l.push ({ kf: { pr: ny.n }, z0: z, z1: z1, ny: 1 }); break; } var p = cs.filter (function (q) { return q.h >= z1 - z - 0.01; })[0] || cs[cs.length - 1], m = p.h > 1.5 ? Math.floor (p.h + 0.02) : p.h; l.push ({ kf: { pr: p.n }, z0: z, z1: z + p.h }); z += m; if (p.h >= z1 - (z - m) - 0.01) break; } return l;
}
function CnKedv (k) { // kapu, ajtó, ablak kedvence
  var K = cnAll.k || {}, l = (k === 'ablak' ? K.ablak : K.ajto) || [], re = { kapu: [/ipari kapu/i, /garázs|szekcion|kapu/i], ajto: [/acél.*egysz/i, /kültéri|bejárati/i], ablak: [/egyszárny|fix/i, /ablak/i] }[k], n = (Cn ().val || {})[k];
  if (k === 'kapu') l = l.filter (function (x) { return /kapu|garázs|szekcion/i.test (x) && !/kerít/i.test (x); }); else if (k === 'ajto') l = l.filter (function (x) { return !/kapu|garázs|szekcion|kerít/i.test (x); });
  var x = l.indexOf (n) >= 0 ? n : ''; re.some (function (r) { return x = x || l.filter (function (q) { return r.test (q); })[0] || ''; }); return { l: l, n: x };
}
// A rácsrúd zártszelvénye: a választott vagy számolt, különben az övnél eggyel kisebb
function CnRacsrud (ov) { var l = CnLista ('rr').filter (function (q) { return CnSzelveny (q.n) < CnSzelveny (ov.n) || CnSzelveny (ov.n) <= 80 && CnSzelveny (q.n) <= 80; }), n = (Cn ().val || {}).rr || (cnAll.aj || {}).rr, x = CnLista ('rr').filter (function (q) { return q.n === n; })[0] || l.sort (function (a, b) { return CnSzelveny (b.n) - CnSzelveny (a.n) || CnKmAdat (a.n).A - CnKmAdat (b.n).A; })[0]; return x ? { n: x.n, pr: x.pr, b: x.b, h: x.h, std: x.std } : ov; }
function CnSzelveny (n) { return +(/(\d+)/.exec (n) || [0, 0])[1]; }
// A szükséges magassághoz a legkisebb elegendő szelvény; ha nincs, a legnagyobb, és szól
function CnSzelv (kat, csalad, kell) {
  var l = CnLista (kat), n = (Cn ().val || {})[kat] || (cnAll.aj || {})[kat], x = l.filter (function (q) { return q.n === n; })[0], cs = l.filter (function (q) { return csalad.test (q.n); }).sort (function (a, b) { return CnSzelveny (a.n) - CnSzelveny (b.n); }), jo; cs = cs.filter (function (q) { return CnSzelveny (q.n) <= Math.max (120, kell * 1.6); }); jo = cs.filter (function (q) { return CnSzelveny (q.n) >= kell * 0.95; })[0] || cs[cs.length - 1]; x = x || jo || null;
  return x ? { n: x.n, pr: x.pr, b: x.b > 0.01 ? x.b : CnSzelveny (x.n) / 1000, h: x.h > 0.01 ? x.h : CnSzelveny (x.n) / 1000, std: x.std, kicsi: !(cnAll.aj || {})[kat] && CnSzelveny (x.n) < kell * 0.95 } : null;
}

// --- Javaslat alapterületből: 12–48 m széles változatok egész raszterrel ----------------------------------------------------------------------
function CnJavaslat (ter, r) {
  return [12, 15, 18, 20, 24, 30, 36, 40, 48].map (function (W) {
    var bk = W > 30 ? 1 : 0, n = Math.max (2, Math.ceil ((ter / W - 0.2) / r - 0.02)), L = n * r + 0.2, A = L * W, f = W / (bk + 1), ar = L / W;
    // pont: homlokzat az alapterülethez, a fesztávval növő szerkezet, a kért fölötti terület, elnyúlt vagy kocka arány
    return { W: W, L: L, n: n, A: A, bk: bk, ar: ar, hom: 2 * (L + W), p: 2 * (L + W) / A * 6 + Math.pow (f / 20, 2) * 0.45 + (A - ter) / ter * 1.2 + Math.max (0, 1.3 - ar) * 1.2 + Math.max (0, ar - 3) * 0.8 + bk * 0.35 };
  }).sort (function (a, b) { return a.p - b.p; }).slice (0, 4);
}

// Mezők felsorolása: „4,83; 8×5; 4,83” → [4.83, 5, …]; hibás szövegnél null
function CnMezoLista (t) {
  var l = [], jo = true; String (t || '').split (/[;\n+]|\s+(?![×x*])(?<![×x*]\s)/i).forEach (function (d) { d = d.trim (); if (!d) return; var m = /^(?:(\d+)\s*[×x*]\s*)?(\d+(?:[.,]\d+)?)$/i.exec (d); if (!m) { jo = false; return; } var v = parseFloat (m[2].replace (',', '.')); if (!(v >= 0.8 && v <= 20) || +(m[1] || 1) > 200) { jo = false; return; } for (var i = 0; i < +(m[1] || 1); i++) l.push (v); }); return jo && l.length ? l : null;
}
function CnMezoSzoveg (x) { var o = [], d = x.slice (1).map (function (b, i) { return CnKer (Math.abs (b - x[i])); }); d.forEach (function (v) { var u = o[o.length - 1]; if (u && u[0] === v) u[1]++; else o.push ([v, 1]); }); return o.map (function (u) { return (u[1] > 1 ? u[1] + '×' : '') + CnSzoveg (u[0]); }).join ('; '); }
function CnMeretBe (k, alap) { var b = CnSz (k + 'b', 0) / 100, h = CnSz (k + 'h', 0) / 100; return [b >= 0.1 && b <= 1.5 ? b : alap[0], h >= 0.1 && h <= 3 ? h : alap[1]]; } // cm-ben megadott keresztmetszet

// --- Minden méret: a szelvények az arányokból vagy a számított ajánlásból (cnAll.aj, lásd MuleirasCsarnokStat.js: CnTerv) -------------------------
function CnTervAl () {
  var st = Cn (), aj = cnAll.aj || {}, o = { figy: [], vaz: CnX ('vaz', 'acel'), alap: CnX ('alap', /^(vb|fa)$/.test (CnX ('vaz', '')) ? 'kehely' : 'pont'), teto: CnX ('teto', 'nyereg'), fv: CnX ('fv', 'sav') }, acel = o.vaz === 'acel' || o.vaz === 'racsos';
  o.r0 = CnSz ('r', 0); var r = o.r0 || (acel && o.vaz === 'acel' ? 5 : 6);
  if (st.mod === 'ter') { o.ter = CnSz ('ter', 1000); if (!(o.ter >= 60 && o.ter <= 30000)) return { baj: 'Az alapterület 60 és 30 000 m² között lehet.' }; o.jav = CnJavaslat (o.ter, r); var ki = o.jav.filter (function (j) { return j.W === st.javW; })[0] || o.jav[0]; o.L = ki.L; o.W = ki.W; o.javW = ki.W; o.bk = ki.bk; }
  else { o.L = CnSz ('L', 50.2); o.W = CnSz ('W', 19.8); o.bk = o.W > 30 ? Math.ceil (o.W / 30) - 1 : 0; }
  // egyedi mezők: a méret a tengelytávokból és a szélső pillérekből adódik
  if (st.mezx != null) { o.mx = CnMezoLista (st.mezx); if (!o.mx || o.mx.length < 2) return { baj: 'A hosszanti mezőket így írd: 4,83; 8×5; 4,83. Legalább két mező kell, egy mező 0,8–20 m.' }; o.L = o.mx.reduce (function (a, b) { return a + b; }, 0) + 0.54; delete o.jav; } if (st.mezy != null) { o.my = CnMezoLista (st.mezy); if (!o.my || o.my.length < 1) return { baj: 'A keresztirányú mezőket így írd: 4×4,82. Egy mező 0,8–20 m.' }; o.W = o.my.reduce (function (a, b) { return a + b; }, 0) + 0.53; if (o.jav) delete o.jav; }
  if (st.bk != null && st.bk !== '') o.bk = Math.max (0, Math.min (4, Math.round (CnSz ('bk', 0))));
  if (!(o.L >= 8 && o.L <= 400 && o.W >= 6 && o.W <= 150)) return { baj: 'A hossz 8–400 m, a szélesség 6–150 m lehet.' }; if (o.W > o.L) o.figy.push ('A szélesség nagyobb a hossznál: a keretek a hosszabbik irányban állnak. Ha nem ezt akarod, cseréld fel a két méretet.');
  if (r < 3 || r > 12) return { baj: 'A raszter 3 és 12 m között lehet.' }; o.r = r;
  o.hb = CnSz ('hb', 6); if (!(o.hb >= 2.5 && o.hb <= 20)) return { baj: 'A belmagasság 2,5 és 20 m között lehet.' };
  o.fok = o.teto === 'lapos' ? 1.15 : CnSz ('fok', CN_FOK[o.vaz]); if (!(o.fok >= 1 && o.fok <= 45)) return { baj: 'A tetőhajlás 1 és 45° között lehet.' }; 

  // burkolat, belső sík
  o.kf = CnValasztott ('kf', { n: 'Homlokzati panel, 12 cm', an: CnAny ('panel'), v: 0.12 }); o.v = CnKer (o.kf.v || (o.kf.x1 > 0.03 ? o.kf.x1 : 0.12), 1000); o.panel = /szendv|panel/i.test (o.kf.n); o.fug = o.panel && CnX ('kfir', '') === 'fug'; if (o.fug && o.kf.pr) o.kf = { n: o.kf.n, an: CnAny ('panel'), v: o.v }; o.ujp = {}; o.xi = o.L / 2 - o.v; o.yi = o.W / 2 - o.v; o.lab = CnSz ('labm', 0.35); o.fagy = -0.8;
  // vázszerkezet, közelítő méretek
  if (o.my) o.bk = Math.min (o.bk, o.my.length - 1); o.fesz = 2 * o.yi / (o.bk + 1); if (o.my && o.bk) o.fesz = CnBelsoSor (o.my, o.bk).max + 0.3;
  // alátámasztja-e pillér a gerincet; vasbeton és fa főtartó alátámasztás nélkül csak egy darabban, vízszintes alsó síkkal készülhet
  o.gt = o.teto === 'fel' || (o.my ? (function () { var S = o.my.reduce (function (a, b) { return a + b; }, 0), t = 0, b = CnBelsoSor (o.my, o.bk).l; return o.my.some (function (d, i) { t += d; return b.indexOf (i + 1) >= 0 && Math.abs (t - S / 2) < 0.4; }); }) () : o.bk % 2 === 1); o.nyt = !acel && !o.gt;
  if (o.nyt && o.fok > CN_MAXFOK[o.vaz] + 0.01) { o.figy.push ((o.vaz === 'vb' ? 'Vasbeton' : 'Ragasztott fa') + ' főtartó a gerinc alatti pillér nélkül egy darab, kéttámaszú: a hajlás legfeljebb ' + CN_MAXFOK[o.vaz] + '°, ezért ennyi lett. Meredekebb tetőhöz tegyél pillérsort a gerinc alá, vagy válassz acélkeretet.'); o.fok = CN_MAXFOK[o.vaz]; }
  o.al = o.fok * Math.PI / 180; o.tg = Math.tan (o.al); o.co = Math.cos (o.al); o.viz = o.vaz === 'racsos' && !o.gt && o.fok <= 12;
  if (acel) { var kh = o.fesz / 65 * 1000; o.pil = CnSzelv ('pil', /^HEA/, o.vaz === 'racsos' ? Math.max (240, o.hb / 22 * 1000) : kh) || { n: 'acél 300 × 300', an: CnAny ('acel'), b: 0.3, h: 0.3 }; if (o.vaz === 'acel') o.ger = CnSzelv ('ger', /^IPE/, kh) || { n: 'acél 150 × 300', an: CnAny ('acel'), b: 0.15, h: 0.3 }; o.kell = Math.ceil (kh / 10) * 10; }
  else { var pm = Math.max (o.fesz > 22 ? 0.5 : 0.4, Math.ceil (o.hb / 15 * 20) / 20), vp = CnMeretBe ('pil', aj.pilm || [pm, pm]); o.pil = CnVb (vp); if (o.vaz === 'vb') o.gprof = CnX ('gprof', o.fesz > 15 ? 'i' : 'tegl'); var gm = CnMeretBe ('ger', [o.vaz === 'vb' ? o.gprof === 'tegl' ? 0.3 : 0.4 : aj.gerb || 0.2, 0]), kozep = o.fesz / (o.vaz === 'vb' ? 18 : 15), emel = o.fesz / 2 * o.tg; if (!CnSz ('gerh', 0)) gm[1] = aj.gerh || Math.ceil ((o.nyt ? Math.max (kozep * 0.6, kozep - emel, 0.5) : o.fesz / (o.vaz === 'vb' ? 20 : 17)) * 20) / 20; o.ger = o.vaz === 'vb' ? CnVbTarto (o, gm) : { n: 'ragasztott fa ' + Math.round (gm[0] * 100) + ' × ' + Math.round (gm[1] * 100) + ' cm', an: CnAny ('fa'), b: gm[0], h: gm[1] }; }
  o.bel = acel ? CnSzelv ('bel', /^HEA/, CnSzelveny (o.pil.n)) || o.pil : CnVb (CnMeretBe ('bel', aj.belm || [o.pil.b, o.pil.h])); if (acel && !(st.val || {}).bel && !aj.bel) o.bel = o.pil;
  if (o.vaz === 'racsos') { o.ov = CnValasztott ('ov') || { n: 'zártszelvény 100 × 100', an: CnAny ('acel'), b: 0.1, h: 0.1 }; o.ov = { n: o.ov.n, pr: o.ov.pr, an: o.ov.an, b: o.ov.b > 0.01 ? o.ov.b : 0.1, h: o.ov.h > 0.01 ? o.ov.h : 0.1 }; o.dv = aj.dv || Math.max (0.8, Math.ceil (o.fesz / 16 * 20) / 20); o.ov.std = (CnValasztott ('ov') || {}).std; o.rr = CnRacsrud (o.ov); o.dv = Math.max (o.dv, 0.8); } else o.dv = o.nyt ? o.ger.h : o.ger.h / o.co; if (o.nyt) o.ger.n = o.ger.n.replace (/ cm$/, '–' + Math.round ((o.ger.h + emel) * 100) + ' cm, nyeregtartó');
  if (o.vaz === 'acel' && o.ger.kicsi && !(st.val || {}).ger) o.figy.push (F (o.fesz, 1) + ' m fesztávhoz kb. ' + o.kell + ' mm magas gerenda kellene, a projekt legnagyobb ilyen profilja ' + o.ger.n + '. Válassz rácsos tartót, adj hozzá belső pillérsort, vagy töltsd be a nagyobb IPE profilt a projektbe.');
  if (o.vaz === 'acel' && o.fesz > 26) o.figy.push ('26 m fölött a hengerelt keret általában nem gazdaságos, a rácsos tartó jobban illik ide.');
  var rk = Math.max (120, o.hb / 28 * 1000); o.ros = acel ? CnSzelv ('ros', /^IPE/, rk) || { n: 'acél 110 × 220', an: CnAny ('acel'), b: 0.11, h: 0.22 } : CnVb (CnMeretBe ('ros', aj.rosm || [o.pil.b, o.pil.h]));
  o.sz = CnX ('szel', 'z') === 'z' ? CnValasztott ('szel') || { n: 'acél szelemen 200', an: CnAny ('acel'), b: 0.08, h: 0.2 } : null; if (o.sz) o.sz = { n: o.sz.n, pr: o.sz.pr, an: o.sz.an, b: o.sz.b > 0.01 ? o.sz.b : 0.12, h: o.sz.h > 0.05 ? o.sz.h : 0.2 }; o.hs = o.sz ? o.sz.h / o.co : 0; if (o.sz) o.sz.std = (CnValasztott ('szel') || {}).std;
  var la = o.teto === 'lapos' ? CnLapos (o) : null; o.lapuj = la; o.heja = o.teto === 'lapos' && (CnValasztott ('hejal') || la) || CnValasztott ('heja', { n: 'Tetőpanel, 12 cm', an: CnAny ('panel'), v: 0.12 }); o.tv = o.heja.v || 0.12; o.tvf = o.tv / o.co;

  // raszter: a közbensők egész raszterben, a szélső keret a homlokfal belső síkjához tolva
  var bp = o.pil.b; if (o.mx) { o.L = CnKer (o.mx.reduce (function (a, b) { return a + b; }, 0) + bp + 2 * o.v, 1000); o.xi = o.L / 2 - o.v; } if (o.my) { o.W = CnKer (o.my.reduce (function (a, b) { return a + b; }, 0) + o.pil.h + 2 * o.v, 1000); o.yi = o.W / 2 - o.v; } var X = o.xi - bp / 2, Lt = 2 * X, n = Math.max (2, Math.ceil ((Lt - 0.35) / r)), veg = (Lt - (n - 2) * r) / 2; if (veg < 0.6 * r && n > 2) { n--; o.kioszt = 1; } o.n = n; o.xt = []; if (o.mx) { o.kioszt = 0; n = o.n = o.mx.length; }
  if (o.mx) { o.xt.push (-X); for (var i = 0; i < n; i++) o.xt.push (o.xt[i] + o.mx[i]); o.r = Math.max.apply (null, o.mx); } else if (o.kioszt) { for (i = 0; i <= n; i++) o.xt.push (-X + Lt / n * i); o.r = Lt / n; } else { for (i = 0; i <= n; i++) o.xt.push (i === 0 ? -X : i === n ? X : -X + veg + (i - 1) * r); } o.veg = o.xt[1] - o.xt[0];
  if (o.kioszt && o.r > r * 1.12) { n++; o.n = n; o.xt = []; for (i = 0; i <= n; i++) o.xt.push (-X + Lt / n * i); o.r = Lt / n; o.veg = o.r; } if (o.kioszt) { var fel = Math.ceil ((o.L - 0.2) / r - 1e-6) * r + 0.2, le = fel - r; o.figy.push ('Ez a hossz nem egész számú ' + F (r) + ' m-es mező, ezért egyenlő, ' + F (o.r) + ' m-es mezők lettek. Egész raszter: ' + F (le) + ' vagy ' + F (fel) + ' m hosszal.'); }
  // keresztirány: szélső pillérek, belső pillérsorok, oromfali oszlopok
  o.yp = o.yi - o.pil.h / 2; o.yb = []; if (o.my) { o.yo = [o.yp]; o.my.forEach (function (d, i) { o.yo.push (o.yo[i] - d); }); o.yb = CnBelsoSor (o.my, o.bk).l.map (function (j) { return o.yo[j]; }); } else { for (i = 1; i <= o.bk; i++) o.yb.push (o.yp - 2 * o.yp / (o.bk + 1) * i); var m = Math.max (o.bk + 1, Math.ceil (2 * o.yp / 5.5)); if (o.bk) m = Math.ceil (m / (o.bk + 1)) * (o.bk + 1); o.yo = []; for (i = 0; i <= m; i++) o.yo.push (o.yp - 2 * o.yp / m * i); } // fentről lefelé: A, B, C…

  // tetősík: a tartó felső síkja a belső pillérövnél a belmagasság + tartómagasság
  var yk = o.yi - o.pil.h; o.zF = function (y) { return o.hb + o.dv + (o.teto === 'fel' ? y + yk : yk - Math.abs (y)) * o.tg; }; o.zT = function (y) { return o.zF (y) + o.hs; };
  // a főtartó darabjai a támaszok között: { y0, y1 (y0 < y1), ny: nyeregtartó, za: vízszintes alsó sík }
  var ta = [-o.yi].concat (o.yb.slice ().sort (function (a, b) { return a - b; }), [o.yi]); o.gsz = ta.slice (1).map (function (y1, i) { var y0 = ta[i], g = { y0: y0, y1: y1 }; if (o.nyt && y0 < -0.3 && y1 > 0.3) { g.ny = 1; g.za = Math.min (i ? o.zF (y0) - o.dv : o.hb, i < ta.length - 2 ? o.zF (y1) - o.dv : o.hb); } return g; });
  o.zA = function (y) { if (o.viz) return o.hb; var g = o.gsz.filter (function (q) { return q.ny && y > q.y0 && y < q.y1; })[0]; return g ? g.za : o.zF (y) - o.dv; }; // a főtartó alsó síkja
  o.felek = o.teto === 'fel' ? [{ y0: -o.yi, y1: o.yi, s: 1 }] : [{ y0: -o.yi, y1: 0, s: 1 }, { y0: o.yi, y1: 0, s: -1 }]; o.ytet = o.teto === 'fel' ? o.yi : 0; o.att = o.teto === 'lapos'; o.tul = o.att ? 0 : 0.05;
  o.felek.forEach (function (f) { // szelemenek és a tető széle
    f.e = o.att ? f.y0 : -f.s * (o.W / 2 + o.tul); f.g = o.teto === 'fel' ? o.W / 2 + o.tul : 0; var a = f.y0 + f.s * 0.08, b = o.teto === 'fel' ? f.y1 - 0.08 : f.y1 - f.s * 0.19, d = Math.abs (b - a), k = Math.max (1, Math.ceil (d / (aj.szk || 1.4) - 0.001)); f.sz = []; for (var i = 0; o.sz && i <= k; i++) f.sz.push (a + (b - a) / k * i); o.szk = d / k;
  });
  o.zer = o.zT (-o.W / 2 - o.tul) + o.tvf; o.zger = o.zT (o.ytet) + o.tvf; o.zatt = o.att ? o.zger + 0.3 : 0; o.zmax = o.att ? o.zatt : o.teto === 'fel' ? o.zT (o.W / 2) + o.tvf : o.zger;

  // alapok
  o.labt = CnX ('labt', acel ? 'mono' : 'elo'); if (o.alap === 'lemez') o.labt = 'mono'; o.zap = o.alap === 'lemez' ? -0.25 : o.labt === 'elo' ? o.fagy : -0.2; var kell = o.alap === 'kehely' ? 1.1 - o.zap : o.alap === 'lemez' ? 0.6 : Math.max (1.2, 0.5 - o.zap), adott = CnSz ('zal', 0) !== 0; o.zal = -Math.abs (CnSz ('zal', kell)); if (o.zal > -kell + 0.005 && (o.alap === 'kehely' || o.zal > o.fagy || o.zal > o.zap - 0.45)) { var legk = o.alap === 'kehely' ? kell : Math.max (-o.fagy, 0.5 - o.zap); if (-o.zal < legk - 0.005) { if (adott) o.figy.push ('Ehhez az alaphoz és lábazathoz legalább ' + F (legk) + ' m mély alapsík kell, ezért −' + F (legk) + ' m.'); o.zal = -legk; } }
  var am = o.fesz <= 20 ? [0.8, 1.8] : o.fesz <= 26 ? [1, 2.2] : [1.2, 2.6]; if (o.alap === 'kehely') am = [Math.max (1.6, am[1]), Math.max (1.6, am[1])]; if (aj.am && (o.alap === 'kehely') === (aj.am[0] === aj.am[1])) am = aj.am; o.am = am; o.zpil = o.alap === 'kehely' ? o.zal + 0.55 : o.zap;
  if (!acel && o.alap !== 'kehely') o.figy.push ('Az előregyártott pillér a csarnokot az alul befogott talpával merevíti: ehhez kehelyalap illik, más alapnál a befogást külön meg kell oldani.');
  // lábazat: be a belső síkja a külső síktól; a Racemark profilja a panel belső síkjára van szerkesztve
  var lp = o.labt === 'elo' ? CnValasztott ('labe', { n: 'Előregyártott gerenda, 20 cm', an: CnAny ('elo'), v: 0.2 }) : CnValasztott ('lab', { n: 'Monolit vasbeton, 30 cm', an: CnAny ('alap'), v: 0.3 }); o.lb = { x: lp, sajat: o.labt === 'mono' && !!lp.pr, v: lp.v || (lp.x1 - lp.x0) || 0.3 }; o.lbe = o.lb.sajat ? o.v - Math.min (0, lp.x0) : 0.02 + o.lb.v;
  o.padlo = CnValasztott ('padlo', { n: 'Ipari padló, 20 cm', an: CnAny ('alap'), v: 0.2 }); o.bf = CnValasztott ('bf', { n: 'Belső panel, 10 cm', an: CnAny ('panel'), v: 0.1 }); o.bv = o.bf.v || (o.bf.x1 - o.bf.x0 > 0.03 ? o.bf.x1 - o.bf.x0 : 0.1);

  o.modell = CnVazModell (o); if (o.vaz === 'racsos') { o.rg = CnRacsGeo (o, { hp: o.pil.h, c: o.ov.h, w: o.rr.h, dv: o.dv }); if (o.teto === 'fel' && o.fesz > 13.6) o.figy.push ('A félnyereg rácsos tartó ' + F (o.fesz, 1) + ' m hosszú, a szokásos 13,6 m-es rakfelülethez szállítási toldást kell betervezni.'); } CnPillerek (o); CnSarkok (o); CnNyilasok (o); CnKivalt (o); CnFalvaz (o); CnMerev (o); CnFelul (o); CnSzegesek (o); CnMenny (o); [o.pil, o.ger, o.bel, o.ros, o.ov, o.rr, o.sz, o.fgs, o.kg].forEach (function (x) { CnSzabvUj (o, x); }); return o;
}
// A választott váz statikai modellje; ehhez igazodik a főtartó alakja, az alap, a hajlás határa és a merevítés
function CnVazModell (o) {
  var b = o.bk > 0; if (o.vaz === 'acel') return 'Kétcsuklós, sarokmerev acélkeret: a talp csuklós, a keretsarok és a gerinc nyomatékbíró.' + (b ? ' A belső pillér ingaoszlop.' : '') + ' Hosszirányban szélrács merevít.';
  if (o.vaz === 'racsos') return 'Alul befogott pillér, rajta ' + (b ? 'pillérről pillérre támaszkodó' : 'kéttámaszú') + ' rácsos tartó, ' + (o.viz ? 'vízszintes alsó övvel.' : 'párhuzamos övekkel.') + ' Hosszirányban szélrács merevít.';
  return 'Alul befogott pillér, rajta csuklós, ' + (o.nyt ? 'egydarabos, kéttámaszú nyeregtartó vízszintes alsó síkkal' : b ? 'pillérről pillérre támaszkodó, kéttámaszú gerendák' : 'egydarabos, kéttámaszú gerenda') + '. Mindkét irányban a pillérek befogása merevít' + (o.vaz === 'fa' ? ', a tetősíkban szélrács.' : '.');
}
function CnVb (m) { return { n: 'vasbeton ' + Math.round (m[0] * 100) + ' × ' + Math.round (m[1] * 100) + ' cm', an: CnAny ('elo'), b: m[0], h: m[1] }; }
// Vasbeton főtartó keresztmetszete: téglalap, T vagy I; bw: gerinc, tf: öv vastagsága, al: a körvonal a súlyvonal körül
function CnVbTarto (o, m) {
  var g = CnVb (m), b = m[0], h = m[1]; if (o.gprof === 'tegl') return g; var i = o.gprof === 'i', x = b / 2, y = h / 2; g.bw = CnKer (Math.min (b, i ? Math.max (0.12, b * 0.35) : Math.max (0.16, b * 0.45))); g.tf = CnKer (Math.min (h / 3, Math.max (0.1, Math.min (0.18, h * 0.18)))); var w = g.bw / 2, c = Math.min ((x - w) * 0.4, h * 0.08), f = g.tf; g.n = 'vasbeton ' + (i ? 'I ' : 'T ') + Math.round (b * 100) + ' × ' + Math.round (h * 100) + ' cm';
  g.al = (i ? [[-x, -y], [x, -y], [x, -y + f], [w, -y + f + c]] : [[-w, -y], [w, -y]]).concat ([[w, y - f - c], [x, y - f], [x, y], [-x, y], [-x, y - f], [-w, y - f - c]], i ? [[-w, -y + f + c], [-x, -y + f]] : []); return g;
}
// Saját profil: ha a projektben nincs ilyen nevű, a bővítmény egyszer létrehozza; al: a körvonal a böngészőben
function CnProfil (o, n, an, p) { var X = p.map (function (q) { return q[0]; }), Y = p.map (function (q) { return q[1]; }), mm = function (a) { return Math.max.apply (null, a) - Math.min.apply (null, a); }; p = p.map (function (q) { return [CnKer (q[0], 1e5), CnKer (q[1], 1e5)]; }); o.ujp[n] = { n: n, an: an, p: p }; return { pr: n, b: CnKer (mm (X), 1e5), h: CnKer (mm (Y), 1e5), al: p }; }
// Acélkeret sarka és toldása. A vágott sarok síkja a külső felső és a belső alsó sarokponton megy át; a kiékelés a főtartóból vágott ék.
// o.sk = { mod, told, tp: homloklemez vastagsága, vl, vm: a kiékelés hossza, mélysége, tav: a toldás távolsága a saroktól, l: { '-1', '1': oldalanként a sarokpontok } }
function CnSarkok (o) {
  o.sk = null; if (o.vaz !== 'acel') return; var h = o.pil.h, k = o.sk = { mod: CnX ('sarok', o.fesz >= 15 ? 'ero' : 'vag'), told: CnX ('told', 'sarok'), tp: 0.02, vl: 0, vm: 0, l: {} }, fel = o.felek[0]; if (k.mod === 'ero') { k.vl = Math.max (0.5, Math.min (o.fesz * 0.3, CnSz ('vutl', CnKer (o.fesz / 10, 10)))); k.vm = CnKer (o.ger.h * 0.95, 1000); }
  var fl = Math.abs (fel.y1 - fel.y0) - h, aut = k.told === 'ger' ? Math.max (1, CnKer (k.vl + 0.3, 10)) : 0.3, legk = k.told === 'ger' ? k.vl + 0.15 : 0.1, legn = k.told === 'ger' ? fl / (o.teto === 'fel' ? 2 : 1) - 0.5 : o.hb - k.vm - 1; k.tav = Math.max (legk, Math.min (legn, CnSz ('toldt', aut)));
  [-1, 1].forEach (function (s) { var yo = s * o.yi, yb = s * (o.yi - h); k.l[s] = { s: s, yo: yo, yb: yb, zo: o.zF (yo), zb: o.zF (yb) - o.dv, ye: yb - s * k.vl, yt: yb - s * k.tav, zt: o.zF (yb) - o.dv - k.vm - k.tav }; });
  // a szállítási darabok hossza
  var P = k.l[-1], ph = k.told === 'pil' ? P.zt - o.zpil : P.zo - o.zpil, gh = (fl + h) / o.co, cs = k.told === 'ger' ? k.tav + h : 0, H = Math.max (ph, k.l[1].zo - o.zpil - (k.told === 'pil' ? k.l[1].zo - k.l[1].zt : 0)), G = gh - (o.teto === 'fel' ? 2 : 1) * cs / o.co; k.oszt = Math.max (1, Math.ceil (G / 13.6 - 0.001)); k.db = [H, G / k.oszt]; // a szokásos 13,6 m-es rakfelületnél hosszabb főtartó egyenlő darabokból
  if (H > 13.6) o.figy.push ('A pillér ' + F (H, 1) + ' m-es darabja a szokásos 13,6 m-es rakfelületnél hosszabb: tedd a toldást a pillérre.');
}
function CnSarokNev (o) { return o.sk.mod === 'ero' ? 'kiékelt, ' + F (o.sk.vl, 1) + ' m hosszan, a sarokban ' + F (o.sk.vm) + ' m mély' : 'vágott, átlós homloklemezzel'; }
function CnToldNev (o) { var k = o.sk; return (k.told === 'sarok' ? 'a sarokban' : k.told === 'ger' ? 'a főtartón, a pillértől ' + F (k.tav) + ' m-re' : 'a pilléren, ' + F (k.tav) + ' m-rel ' + (k.vm ? 'a kiékelés' : 'a sarok') + ' alatt') + (o.teto === 'fel' ? '' : ' és a gerincen') + (k.oszt > 1 ? ', a főtartó ' + k.oszt + ' darabból' : '') + '; leghosszabb darab ' + F (Math.max (k.db[0], k.db[1]), 1) + ' m'; }
// A főtartó alsó síkja a kiékeléssel együtt
function CnAlja (o, y) { var a = o.zA (y), k = o.sk; if (k && k.vm) { var t = o.yi - o.pil.h - Math.abs (y); if (t < k.vl) a -= k.vm * (1 - Math.max (0, t) / k.vl); } return a; }
// Egy keret darabjai a keret síkjában: { f: 'pil' | 'ger' | 'vuta' | 'lem', ku, g: körvonal [[y, z]], a, v: tengely, v0, v1: vágósík [[y, z], [ny, nz]], fel, le: a vágó lemez kulcsa }
function CnKeret (o, i) {
  var k = o.sk, l = [], h = o.pil.h, tp = k.tp, dv = o.dv, M = {}; function Van (s) { return CnVan (o, i, s < 0 ? 'e' : 'h'); }
  function Lem (ku, c, d, H, t, w, q) { var e = Math.sqrt (d[0] * d[0] + d[1] * d[1]), n; d = [d[0] / e, d[1] / e]; n = [-d[1] * t / 2, d[0] * t / 2]; var a = [c[0] - d[0] * H / 2, c[1] - d[1] * H / 2], b = [c[0] + d[0] * H / 2, c[1] + d[1] * H / 2]; l.push (Object.assign ({ f: 'lem', ku: ku, c: c, d: d, H: H, t: t, w: w, g: [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]] }, q || {})); }
  function Metsz (y, q, sik) { // a tetővel párhuzamos egyenes (q-val a felső sík alatt) és a sík metszése, y környezetében
    var z0 = o.zF (y) - q, m = (o.zF (y + 0.001) - o.zF (y - 0.001)) / 0.002, p = sik[0], n = sik[1], u = y + (n[0] * (p[0] - y) + n[1] * (p[1] - z0)) / (n[0] + n[1] * m); return [u, z0 + m * (u - y)]; }
  var bw = Math.max (o.pil.b, o.ger.b) + 0.01; // a vágó lemez kicsit szélesebb, hogy ne maradjon szilánk
  [-1, 1].forEach (function (s) {
    if (!Van (s)) return; var q = k.l[s], ku = i + (s < 0 ? 'e' : 'h'), sar = k.told === 'sarok', pg, sik = null, z1 = q.zo, fel;
    if (k.mod === 'vag') {
      var D = [q.yo - q.yb, q.zo - q.zb], H = Math.sqrt (D[0] * D[0] + D[1] * D[1]), d = [D[0] / H, D[1] / H], N = [s * d[1], -s * d[0]], t = sar ? tp : 0.015, c = [(q.yo + q.yb) / 2, (q.zo + q.zb) / 2]; // N: a pillér felé
      if (sar) { Lem ('HL' + ku + '.0', [c[0] + N[0] * t / 2, c[1] + N[1] * t / 2], d, H - t, t, bw); Lem ('HL' + ku + '.1', [c[0] - N[0] * t / 2, c[1] - N[1] * t / 2], d, H - t, t, bw); } else Lem ('HL' + ku + '.0', c, d, H - t, t, bw);
      var e = sar ? t : t / 2; sik = [[q.yo + N[0] * e, q.zo + N[1] * e], [-N[0], -N[1]]]; M[s] = { sik: [[q.yo - N[0] * e, q.zo - N[1] * e], N], le: 'HL' + ku + (sar ? '.1' : '.0') }; fel = 'HL' + ku + '.0';
      var zf = function (y) { return sik[0][1] - sik[1][0] * (y - sik[0][0]) / sik[1][1]; }; pg = [[q.yo, zf (q.yo)], [q.yb, zf (q.yb)]];
    } else {
      var a0 = q.yo, b0 = q.yb, ct = 0.015 / o.co, cy = (a0 + b0) / 2, cz = o.zF (cy) - ct / 2, m2 = (o.zF (b0) - o.zF (a0)) / (b0 - a0); Lem ('FL' + ku, [cy, cz], [1, m2], h / o.co, 0.015, o.pil.b + 0.01); fel = 'FL' + ku; z1 = Math.max (o.zF (a0), o.zF (b0)); sik = [[a0, o.zF (a0) - ct], [m2, -1]]; pg = [[a0, o.zF (a0) - ct], [b0, o.zF (b0) - ct]];
      Lem ('BL' + ku, [cy, q.zb - k.vm - 0.0075], [1, 0], h - 0.03, 0.015, o.pil.b - 0.01); // merevítőborda a kiékelés alsó övénél
      M[s] = { y: q.yb - (sar ? s * tp : 0) }; if (sar) { var zh = o.zF (q.yb) - 0.005, zl = q.zb - k.vm - 0.02; Lem ('HL' + ku + '.0', [q.yb - s * tp / 2, (zh + zl) / 2], [0, 1], zh - zl, tp, Math.max (o.ger.b, 0.2)); }
    }
    var z0 = o.zpil; if (k.told === 'pil') { l.push ({ f: 'pil', ku: 'P' + ku, y: s * o.yp, z0: z0, z1: q.zt - tp, g: [[q.yo, z0], [q.yo, q.zt - tp], [q.yb, q.zt - tp], [q.yb, z0]] }); [-1, 1].forEach (function (j) { Lem ('TL' + ku + '.' + (j + 1) / 2, [s * o.yp - s * 0.015, q.zt + j * tp / 2], [1, 0], h + 0.03, tp, o.pil.b); }); z0 = q.zt + tp; }
    l.push ({ f: 'pil', ku: (k.told === 'pil' ? 'PF' : 'P') + ku, y: s * o.yp, z0: z0, z1: z1, g: [[q.yo, z0]].concat (pg, [[q.yb, z0]]), v1: sik, fel: fel });
  });
  o.felek.forEach (function (f, j) {
    var fel = o.teto === 'fel', veg = [f.s < 0 ? 1 : -1, fel ? 1 : 0], ir = f.s, V = [], ku = i + '.' + j; // veg: melyik saroknál van az eleje és a vége; 0: gerinc
    veg.forEach (function (s, e) { var be = e ? -ir : ir; if (!s) { V.push ({ y: f.y1 - ir * tp }); if (!j) [-1, 1].forEach (function (x) { Lem ('GL' + i + '.' + (x + 1) / 2, [x * tp / 2, o.zF (0) - dv / 2 - 0.015], [0, 1], dv + 0.02, tp, Math.max (o.ger.b, 0.18)); }); } else if (!Van (s)) V.push ({ y: e ? f.y1 : f.y0 }); else V.push ({ y: M[s].sik ? k.l[s].yo : M[s].y, m: M[s].sik ? M[s] : null, s: s, be: be }); });
    function Ger (ku, A, B) { // A, B: a két vég
      var P = function (E) { return E.m ? [Metsz (k.l[E.s].yb, dv, E.m.sik), Metsz (k.l[E.s].yo, 0, E.m.sik)] : [[E.y, o.zF (E.y) - dv], [E.y, o.zF (E.y)]]; }, p = P (A), q = P (B), ya = A.y + (A.m ? A.be * 0.03 : 0), yb = B.y + (B.m ? B.be * 0.03 : 0), T = function (y) { return [y, o.zF (y) - dv / 2]; };
      l.push ({ f: 'ger', ku: ku, a: T (ya), v: T (yb), g: [p[0], q[0], q[1], p[1]], v0: A.m ? A.m.sik : null, v1: B.m ? B.m.sik : null, le: [A, B].filter (function (E) { return E.m; }).map (function (E) { return E.m.le; }) }); }
    var A = V[0], B = V[1], fo = 'G' + ku, eleje = fo, vege = fo; if (k.told === 'ger') {
      [[A, 0], [B, 1]].forEach (function (x) { var E = x[0], y; if (!E.s) return; y = k.l[E.s].yt; var K = { y: y - E.be * tp }, n = 'GS' + ku + '.' + x[1]; if (x[1]) { Ger (n, K, E); B = { y: y + E.be * tp }; vege = n; } else { Ger (n, E, K); A = { y: y + E.be * tp }; eleje = n; }
        [-1, 1].forEach (function (j2) { Lem ('TG' + ku + '.' + x[1] + (j2 + 1) / 2, [y + j2 * tp / 2, o.zF (y) - dv / 2 - 0.015], [0, 1], dv + 0.02, tp, Math.max (o.ger.b, 0.18)); }); }); }
    for (var c = k.oszt - 1, ty = A.y, dy = (B.y - A.y) / k.oszt; c > 0; c--) { var cy = ty + dy * c; Ger (fo + '.' + c, { y: cy + ir * tp }, B); if (vege === fo) vege = fo + '.' + c; B = { y: cy - ir * tp }; [-1, 1].forEach (function (j3) { Lem ('TG' + ku + '.m' + c + (j3 + 1) / 2, [cy + j3 * tp / 2, o.zF (cy) - dv / 2 - 0.015], [0, 1], dv + 0.02, tp, Math.max (o.ger.b, 0.18)); }); } Ger (fo, A, B);
    if (k.vm) V.forEach (function (E, e) { if (!E.s) return; var q = k.l[E.s], y0 = E.y, z = function (y) { return o.zF (y) - dv - k.vm * (1 - Math.abs (y - q.yb) / k.vl); }, m = (z (q.ye) - z (y0)) / (q.ye - y0), hv = o.ger.h * Math.sqrt (1 + m * m); l.push ({ f: 'vuta', ku: 'VU' + ku + '.' + e, a: [y0, z (y0) + hv / 2], v: [q.ye, z (q.ye) + hv / 2], also: [[y0, z (y0)], [q.ye, z (q.ye)]], g: [[y0, z (y0)], [q.ye, z (q.ye)], [y0, o.zF (y0) - dv]], fel: e ? vege : eleje }); });
  }); return l;
}
// Belső pillérsorok a megadott keresztmezők tengelyein, a lehető legegyenletesebben: { l: [tengely], max: a legnagyobb köz }
function CnBelsoSor (my, bk) { var t = [0], l = []; my.forEach (function (d) { t.push (t[t.length - 1] + d); }); var S = t[t.length - 1]; for (var i = 1; i <= bk; i++) { var c = S * i / (bk + 1), j = 0; t.forEach (function (v, q) { if (q && q < t.length - 1 && l.indexOf (q) < 0 && (!j || Math.abs (v - c) < Math.abs (t[j] - c))) j = q; }); if (j) l.push (j); } l.sort (function (a, b) { return a - b; }); var h = [0].concat (l.map (function (j) { return t[j]; }), [S]); return { l: l, max: Math.max.apply (null, h.slice (1).map (function (v, i) { return v - h[i]; })) }; }
// Pillérek egyenként: o.pl a keretekben, o.ol az oromfalban: { k: kulcs, i, x, y, s: 'h' hátsó, 'e' elülső, 'b1'… belső sor, m: szelvény, ki: kihagyva }
function CnPillerek (o) {
  var ki = Cn ().kihagy || [], K = function (p) { p.ki = ki.indexOf (p.k) >= 0; return p; }; o.pl = []; o.xt.forEach (function (x, i) { [['h', o.yp, o.pil], ['e', -o.yp, o.pil]].concat (o.yb.map (function (y, j) { return ['b' + (j + 1), y, o.bel]; })).forEach (function (q) { o.pl.push (K ({ k: 'P' + i + q[0], i: i, x: x, y: q[1], s: q[0], m: q[2] })); }); }); o.pl.forEach (function (p) { if (p.ki && p.s.length === 1 && (p.i === 0 || p.i === o.n)) p.ki = false; });
  o.ol = []; [-1, 1].forEach (function (s) { o.yo.slice (1, -1).forEach (function (y, j) { if (o.yb.some (function (b) { return Math.abs (b - y) < 0.3; })) return; o.ol.push (K ({ k: 'O' + (s < 0 ? 'b' : 'j') + (j + 1), i: s < 0 ? 0 : o.n, x: s * (o.xi - o.ros.h / 2), y: y, s: 'o', m: o.ros })); }); });
  // a kihagyott pillér helyén kiváltó gerenda a két szomszéd között
  o.kiv = []; var volt = {}; o.pl.filter (function (p) { return p.ki; }).forEach (function (p) { var sor = o.pl.filter (function (q) { return q.s === p.s; }), a = p.i, b = p.i; while (a > 0 && sor[a].ki) a--; while (b < o.n && sor[b].ki) b++; if (sor[a].ki || sor[b].ki) { p.nincs = 1; return; } var k = p.s + a; if (volt[k]) return; volt[k] = 1; o.kiv.push ({ s: p.s, a: a, b: b, y: p.y, h: sor[b].x - sor[a].x }); });
  if (o.pl.some (function (p) { return p.nincs; })) o.figy.push ('A szélső keretben lévő belső pillér mellett nincs kire kiváltani: ott az oromfali szerkezetnek kell tartania a főtartót.'); if (o.kiv.length) { var kh = Math.max.apply (null, o.kiv.map (function (q) { return q.h; })), acel = o.vaz === 'acel' || o.vaz === 'racsos'; o.kg = acel ? CnSzelv ('kiv', /^HEB/, kh / 20 * 1000) || CnSzelv ('ger', /^HE|^IPE/, kh / 20 * 1000) || o.pil : CnVb ([Math.min (0.4, o.pil.b), Math.ceil (kh / 12 * 20) / 20]); o.figy.push ('Kihagyott pillér: a főtartót ' + F (kh) + ' m-es kiváltó gerenda tartja (' + o.kg.n + (o.kg.kicsi ? '; kb. ' + Math.ceil (kh * 5) * 10 + ' mm magas kellene, ilyen profil nincs a projektben' : '') + '). Statikus méretezze, és ott a falpanelt is meg kell támasztani.'); }
}
function CnVan (o, i, s) { return !o.pl.some (function (p) { return p.i === i && p.s === s && p.ki; }); }
// Mezők egy oldalon, az oldal kezdőpontjától mérve: [{ a, b }]; 10 + i: belső fal az i. számozott tengelynél, hátulról előre; 200 + j: a j. betűs tengelynél, balról jobbra
function CnMezok (o, old) {
  var t; if (old >= 200 || old === 0) t = o.xt.map (function (x) { return x + o.xi; }); else if (old === 2) t = o.xt.map (function (x) { return o.xi - x; }).reverse (); else if (old === 1) t = o.yo.map (function (y) { return y + o.yi; }).reverse (); else t = o.yo.map (function (y) { return o.yi - y; }); var l = t.slice (1).map (function (b, i) { return { a: t[i], b: b, n: i }; }); // kihagyott pillérnél a két mező egybenyílik
  function Ki (j) { if (old === 0) return !CnVan (o, j, 'e'); if (old === 2) return !CnVan (o, o.n - j, 'h'); if (old === 1 || old === 3) { var y = old === 1 ? t[j] - o.yi : o.yi - t[j]; return o.ol.concat (o.pl).some (function (p) { return p.ki && p.i === (old === 1 ? o.n : 0) && Math.abs (p.y - y) < 0.05; }); } return false; }
  for (var j = 1; j < t.length - 1; j++) if (Ki (j)) { var e = l[j - 1]; e.b = l[j].b; l[j] = e; } return l;
}
function CnAlapNyil (o) { return [{ o: 0, m: Math.min (1, o.n - 1), t: 'kapu' }, { o: 1, m: 0, t: 'ajto' }]; }
// Belső falak: st.bszak = { 'k3.1': 1 } a 3. számozott tengelyen a 2. betűköz, { 'h2.4': 1 } a 2. betűs tengelyen az 5. mező. A régi bfal teljes keresztfal.
function CnSzakaszok (o) { var st = Cn (), b = {}; if (st.bszak) Object.keys (st.bszak).forEach (function (k) { b[k] = 1; }); else (st.bfal || []).forEach (function (i) { for (var j = 0; j < o.yo.length - 1; j++) b['k' + i + '.' + j] = 1; }); return b; }
function CnBelso (o) { // összefüggő szakaszonként egy fal: { t, i: tengely, a, b: szakaszok, o: oldalkód, ta, tb: a mezők mérése szerinti két vége, x vagy y: a bal, illetve alsó síkja }
  var b = CnSzakaszok (o), l = [], m = o.yo.length - 1, xk = function (i) { return o.xt[i] + o.pil.b / 2 + 0.03; }, van = function (i, j) { return b['k' + i + '.' + j]; };
  function Fuz (t, i, n) { for (var a = 0; a < n; a++) { if (!b[t + i + '.' + a]) continue; var z = a; while (z + 1 < n && b[t + i + '.' + (z + 1)]) z++; l.push ({ t: t, i: i, a: a, b: z, o: (t === 'k' ? 10 : 200) + i }); a = z; } }
  for (var i = 1; i < o.n; i++) Fuz ('k', i, m); for (var j = 1; j < m; j++) Fuz ('h', j, o.n);
  l.forEach (function (w) {
    if (w.t === 'k') { w.x = xk (w.i); w.ta = w.a ? o.yi - o.yo[w.a] : 0; w.tb = w.b < m - 1 ? o.yi - o.yo[w.b + 1] : 2 * o.yi; return; }
    var sor = o.yb.some (function (y) { return Math.abs (y - o.yo[w.i]) < 0.3; }), mell = function (i) { return van (i, w.i - 1) || van (i, w.i); }; w.y = o.yo[w.i] + (sor ? o.bel.h / 2 + 0.03 : -o.bv / 2); w.ta = w.a ? xk (w.a) + (mell (w.a) ? o.bv : 0) + o.xi : 0; w.tb = w.b < o.n - 1 ? xk (w.b + 1) + o.xi : 2 * o.xi; });
  return l;
}
// Az oldal t helyén álló pillér fél szélessége a fal irányában
function CnFel (o, old, t) { if (old === 0 || old === 2) return o.pil.b / 2; var y = old === 1 ? t - o.yi : o.yi - t, p = o.ol.concat (o.pl).filter (function (p) { return !p.ki && p.i === (old === 1 ? o.n : 0) && Math.abs (p.y - y) < 0.05; })[0]; return p ? (p.s === 'o' ? p.m.b : p.m.h) / 2 : 0; }
function CnBfPont (w, o, t, be) { return w.t === 'k' ? [w.x + be, o.yi - t] : [-o.xi + t, w.y + be]; }
function CnNyilasok (o) {
  var st = Cn (), be = CnBelso (o); o.mer = { kapu: [CnSz ('kapub', 4.4), CnSz ('kapuh', 5)], ajto: [CnSz ('ajtob', 1), CnSz ('ajtoh', 2.1)], ablak: [CnSz ('ablakb', 2.4), CnSz ('ablakh', 1), CnSz ('ablakp', 1.5)] };
  var foglalt = {}; o.ny = (st.ny || CnAlapNyil (o)).filter (function (q) { return q.o < 10 || be.some (function (w) { return w.o === q.o && q.m >= w.a && q.m <= w.b; }); }).map (function (q) {
    var mz = CnMezok (o, q.o)[q.m]; if (!mz || foglalt[q.o + ':' + mz.n]) return null; foglalt[q.o + ':' + mz.n] = 1; var hossz = q.o === 0 || q.o === 2, sz = q.o >= 10 ? 0.25 : 2 * Math.max (CnFel (o, q.o, mz.a), CnFel (o, q.o, mz.b)) + (q.t === 'kapu' ? 0.2 : 0.16), hely = mz.b - mz.a - sz, b = o.mer[q.t][0], h = o.mer[q.t][1], alj = q.t === 'ablak' ? o.mer.ablak[2] : 0;
    if (b > hely + 0.005) { if (q.t !== 'ablak') o.figy.push ((q.t === 'kapu' ? 'A kapu' : 'Az ajtó') + ' szélesebb a mező szabad nyílásánál, ezért ott ' + F (hely) + ' m lett.'); b = CnKer (hely); }
    var fent = o.hb - 0.1; if (!hossz && o.vaz === 'acel' && q.o < 200) { var tk = (mz.a + mz.b) / 2; fent = CnKer (Math.min (CnAlja (o, o.yi - tk + b / 2), CnAlja (o, o.yi - tk - b / 2)) - 0.12); } if (alj + h > fent) { o.figy.push ({ kapu: 'A kapu', ajto: 'Az ajtó', ablak: 'Az ablak' }[q.t] + ' magasabb a falnál, ezért alacsonyabb lett.'); h = CnKer (fent - alj); }
    return { o: q.o, m: q.m, t: q.t, k: (mz.a + mz.b) / 2, b: b, h: h, alj: alj };
  }).filter (Boolean); var volt = {}; o.figy = o.figy.filter (function (f) { return volt[f] ? false : volt[f] = 1; }); o.be = be;
}
// Nyílászáró-kiváltás zártszelvényből a panel mögött: a nyílás fölött (ablaknál alatta is) pillértől pillérig vízszintes, két szélén függőleges; belső falnál padlóra álló keret
// o.kt = [{ q: nyílás, w: szelvény, s: mérete, a, b: a két függőleges tengelye, z0, z1: a függőlegesek, va, vb: a vízszintes két vége, zf: a felső, zl: az alsó vízszintes tengelye, P (t): hely }]
function CnKivalt (o) {
  o.kt = []; var l = CnLista ('keret'), n = (Cn ().val || {}).keret, sajat = l.filter (function (x) { return x.n === n; })[0]; o.keretn = sajat ? n : n === CN_KERETN ? n : CN_KERET; if (n === CN_KERETN) return;
  function Szelv (m) { var x = sajat; [new RegExp ('^K ?' + m + '/4'), new RegExp ('^K ?' + m + '/')].forEach (function (re) { x = x || l.filter (function (q) { return re.test (q.n); })[0]; }); return x ? { n: x.n, pr: x.pr, b: x.b > 0.01 ? x.b : m / 1000, h: x.h > 0.01 ? x.h : m / 1000 } : { n: 'zártszelvény ' + m + ' × ' + m, an: CnAny ('acel'), b: m / 1000, h: m / 1000 }; }
  o.ny.forEach (function (q) {
    var bel = q.o >= 10; if (!/szendv|panel/i.test ((bel ? o.bf : o.kf).n)) return; var w = Szelv (q.t === 'kapu' || q.b > 3 ? 100 : 80), s = w.h, mz = CnMezok (o, q.o)[q.m], fal = bel ? o.be.filter (function (x) { return x.o === q.o && q.m >= x.a && q.m <= x.b; })[0] : null, a = q.k - q.b / 2 - s / 2, b = q.k + q.b / 2 + s / 2, be = s / 2 + 0.005;
    o.kt.push ({ q: q, w: w, s: s, a: a, b: b, z0: q.t === 'ablak' ? q.alj : bel ? 0 : -0.2, z1: q.alj + q.h, va: bel ? a - s / 2 : mz.a + CnFel (o, q.o, mz.a), vb: bel ? b + s / 2 : mz.b - CnFel (o, q.o, mz.b), zf: q.alj + q.h + s / 2, zl: q.t === 'ablak' && q.alj > 0.3 ? q.alj - s / 2 : null, P: bel ? function (t) { return CnBfPont (fal, o, t, o.bv + be); } : function (t) { return CnPont (o, q.o, t, be); } });
  });
}
// Falvázgerenda függőleges panelhez: vízszintes sorok legfeljebb 2 m-enként a pillérek között, a külső síkjuk a panel belső síkja; nyílásnál megszakad, a kiváltás síkjában elmarad
function CnFalvaz (o) {
  o.fg = []; if (!o.fug) return; var x = CnValasztott ('fg') || { n: 'acél falvázgerenda 150', an: CnAny ('acel') }, w = o.fgs = { std: x.std, n: x.n, pr: x.pr, an: x.an, b: x.b > 0.01 ? x.b : 0.08, h: x.h > 0.05 ? x.h : 0.15 }, ac = o.vaz === 'acel' || o.vaz === 'racsos';
  function Fej (s) { var y = (s ? 1 : -1) * o.yi; return ac ? o.zF (y) - 0.25 : o.zA (y) - 0.12; } var z0 = o.lab + 0.15, zt = Math.min (Fej (0), Fej (2)), n = Math.max (1, Math.ceil ((zt - z0) / 2 - 0.01)), d = o.fgk = (zt - z0) / n;
  [0, 1, 2, 3].forEach (function (s) {
    var orom = s % 2, mz = CnMezok (o, s), volt = null, zl = []; for (var j = 0; j < 40; j++) { var z = z0 + j * d; if (!orom && z > Fej (s) + 0.01) break; zl.push (z); } if (!orom && Fej (s) - zl[zl.length - 1] > 0.4) zl.push (Fej (s));
    mz.forEach (function (q, m) { if (q === volt) return; volt = q; var A = q.a + CnFel (o, s, q.a), B = q.b - CnFel (o, s, q.b), ny = o.ny.filter (function (e) { return e.o === s && mz[e.m] === q; });
      zl.forEach (function (z, j) {
        var a = A, b = B; if (orom) { var jo = function (t) { return CnAlja (o, o.yi - t) - w.b / 2 - 0.05 >= z; }; while (a < b && !jo (a)) a += 0.02; while (b > a && !jo (b)) b -= 0.02; } var t0 = a, db = 0, kih = false; function Ad (u, v) { if (v - u > 0.4) o.fg.push ({ s: s, z: z, a: u, b: v, ku: 'FG' + s + '.' + m + '.' + j + '.' + db++ }); }
        ny.forEach (function (e) { var k = o.kt.filter (function (y) { return y.q === e; })[0], p = k ? k.s : 0; if (k && (Math.abs (z - k.zf) < 0.3 || k.zl != null && Math.abs (z - k.zl) < 0.3)) { kih = true; return; } if (z < e.alj - 0.1 || z > e.alj + e.h + 0.1) return; Ad (t0, Math.min (b, e.k - e.b / 2 - p)); t0 = Math.max (t0, e.k + e.b / 2 + p); }); if (!kih) Ad (t0, b);
      }); });
  });
}
// A panelek bordái az oldal síkjában: [{ a: [t, z], b: [t, z], fo: panelillesztés }]; t a mezők mérése szerint, a nyílásoknál megszakítva; fo nélkül a panel saját bordázata
function CnBordak (o, s, csakFo) {
  var l = [], len = s % 2 ? 2 * o.yi : 2 * o.xi, t0 = -o.v, t1 = len + o.v, orom = s % 2 && !o.att, k0 = o.hb + o.dv + o.hs, yk = o.yi - o.pil.h, ny = o.ny.filter (function (q) { return q.o === s; }); if (!o.panel) return l;
  function Y (t) { return s === 1 ? t - o.yi : o.yi - t; } function Top (t) { return o.att ? o.zatt : orom ? o.zT (Y (t)) : o.zT ((s ? 1 : -1) * o.W / 2); }
  function Szel (a, b, ki, P, fo) { ki.sort (function (x, y) { return x[0] - y[0]; }); ki.forEach (function (x) { if (x[0] > a + 0.02) l.push ({ a: P (a), b: P (Math.min (x[0], b)), fo: fo }); a = Math.max (a, x[1]); }); if (b > a + 0.02) l.push ({ a: P (a), b: P (b), fo: fo }); }
  if (o.fug) { for (var i = 1; t0 + i * 0.25 < t1 - 0.02; i++) { if (csakFo && i % 4) continue; (function (t) { Szel (o.lab, Top (t), ny.filter (function (q) { return Math.abs (t - q.k) < q.b / 2; }).map (function (q) { return [q.alj, q.alj + q.h]; }), function (z) { return [t, z]; }, i % 4 === 0); }) (t0 + i * 0.25); } return l; }
  var zm = orom ? Math.max (o.zT (o.ytet), o.zT (o.W / 2)) : Top (0); for (i = 1; o.lab + i * 0.25 < zm - 0.02; i++) { if (csakFo && i % 4) continue; (function (z) {
    var a = t0, b = t1; if (orom) { var e = (z - k0) / o.tg; if (o.teto === 'fel') { var ym = e - yk; if (s === 1) a = Math.max (a, ym + o.yi); else b = Math.min (b, o.yi - ym); } else { a = Math.max (a, o.yi - (yk - e)); b = Math.min (b, o.yi + (yk - e)); } }
    Szel (a, b, ny.filter (function (q) { return z > q.alj && z < q.alj + q.h; }).map (function (q) { return [q.k - q.b / 2, q.k + q.b / 2]; }), function (t) { return [t, z]; }, i % 4 === 0); }) (o.lab + i * 0.25); } return l;
}
// Lemezszegések, mindegyik a saját profiljából: sarok, pillér (vízszintes panelnél), nyílás, eresz, orom, gerinc, indító. o.szl: a kész elemek, o.szm: { fajta: m }
var CN_SZEG = { s: 'Sarok', p: 'Pillér', n: 'Nyílások kerete', v: 'Ablakpárkány', e: 'Eresz', o: 'Orom', g: 'Gerinc', i: 'Indító, vízorr' };
function CnSzegesek (o) {
  var l = o.szl = [], m = o.szm = {}, T = 0.002, an = CnAny ('lemez'); if (CnX ('szeg', '') === 'nincs') return; function Hossz (f, h) { m[f] = (m[f] || 0) + h; }
  function Szog (n) { return [[-T, -T], [n, -T], [n, 0], [0, 0], [0, n], [-T, n]]; } var cm = CnSzoveg (CnKer (o.tv * 100, 10)), sz = CnSzoveg (CnKer (o.fok, 100)) + '°', P = function (n, p) { return CnProfil (o, 'Csarnok szegés - ' + n, an, p); };
  function Rud (f, ku, x, a, v, pf) { Hossz (f, Math.sqrt (Math.pow (a[0] - v[0], 2) + Math.pow (a[1] - v[1], 2) + Math.pow (a[2] - v[2], 2))); l.push ({ t: 'rud', a: a, v: v, pf: pf || 0, pr: x.pr, b: x.b, h: x.h, al: x.al, fo: 'fal', sz: a[2] > o.hb ? 't' : 'f', id: 'CS-SG', ku: ku }); }
  function All (f, ku, x, p, z0, z1, fg) { if (z1 - z0 < 0.05) return; Hossz (f, z1 - z0); l.push ({ t: 'pil', x: p[0], y: p[1], z0: z0, z1: z1, f: fg, pr: x.pr, b: x.b, h: x.h, al: x.al, fo: 'fal', sz: 'f', id: /^TL/.test (ku) ? 'CS-TL' : 'CS-SG', ku: ku }); }
  if (o.panel) {
    var ze = o.att ? o.zatt : o.zT (-o.W / 2), zh = o.att ? o.zatt : o.zT (o.W / 2), lz = (cnAll.k || {}).profil || [], la = lz.filter (function (p) { return p.o && /takaróliz[áé]na.*ált/i.test (p.n); })[0], ls = lz.filter (function (p) { return p.o && /takaróliz[áé]na.*sarok/i.test (p.n); })[0], kx = o.L / 2, ky = o.W / 2;
    var Ir = function (p, x, y) { var ly = (p.y0 == null ? -p.h : 2 * p.y0 + p.h) / 2, lx = (p.x0 + p.x1) / 2, sar = Math.min (p.x1 - p.x0, p.h) > 0.1; return Math.atan2 (y, x) - Math.atan2 (ly, sar ? lx : 0); }, Irodai = function (p) { return { pr: p.n, b: p.x1 - p.x0, h: p.h }; };
    // sarok: a panel a szögacél belső negyedében
    var S = ls ? Irodai (ls) : P ('sarok', Szog (0.12)); [[-1, 1], [-1, -1], [1, -1], [1, 1]].forEach (function (q, i) { All ('s', 'TLs' + i, S, ls ? [q[0] * (kx - 0.0025), q[1] * (ky - 0.005)] : [q[0] * kx, q[1] * ky], o.lab, q[1] > 0 ? zh : ze, ls ? Ir (ls, -q[0], -q[1]) : q[0] < 0 ? q[1] < 0 ? 0 : -Math.PI / 2 : q[1] < 0 ? Math.PI / 2 : Math.PI); });
    // pillér: a vízszintes panelek függőleges illesztése; függőleges panelnél nincs
    if (!o.fug) {
      var K = la ? Irodai (la) : P ('pillér', [[-0.1, -0.003], [-0.075, -0.003], [-0.06, -0.02], [0.06, -0.02], [0.075, -0.003], [0.1, -0.003], [0.1, -0.001], [0.0741, -0.001], [0.0591, -0.018], [-0.0591, -0.018], [-0.0741, -0.001], [-0.1, -0.001]]), ax = la ? kx - 0.0025 : kx, ay = la ? ky - 0.005 : ky, fo = function (x, y) { return la ? Ir (la, x, y) : Math.atan2 (y, x) + Math.PI / 2; };
      var Pl = function (s, t, p, z1, f, ku) { var d = 0.15; o.ny.filter (function (q) { return q.o === s && Math.abs (t - q.k) < q.b / 2 + d; }).length || All ('p', 'TL' + ku, K, p, o.lab, z1, f); };
      o.xt.slice (1, -1).forEach (function (x, i) { if (CnVan (o, i + 1, 'e')) Pl (0, x + o.xi, [x, -ay], ze, fo (0, -1), '0.' + i); if (CnVan (o, i + 1, 'h')) Pl (2, o.xi - x, [x, ay], zh, fo (0, 1), '2.' + i); }); o.yo.slice (1, -1).forEach (function (y, i) { var z = o.att ? o.zatt : o.zT (y) - 0.1 / o.co - (o.att ? 0 : 0.12 * o.tg); Pl (1, y + o.yi, [ax, y], z, fo (1, 0), '1.' + i); Pl (3, o.yi - y, [-ax, y], z, fo (-1, 0), '3.' + i); });
    }
    // nyílások: két oldalt és fölül szögszegés, ablaknál alul vízorros párkány
    var N = P ('nyílás', Szog (0.06)), A = P ('párkány', [[-0.06, 0], [0.028, 0], [0.028, -0.03], [0.03, -0.03], [0.03, T], [-0.06, T]]), I = P ('indító', [[-0.015, -T], [0.023, -T], [0.023, -0.03], [0.025, -0.03], [0.025, 0], [-0.015, 0]]);
    [0, 1, 2, 3].forEach (function (s) {
      var H = s % 2 ? 2 * o.yi : 2 * o.xi, Q = function (t, z) { var p = CnPont (o, s, t, -o.v); return z == null ? p : p.concat ([z]); }, ir = s * Math.PI / 2, t0 = -o.v, j = 0; // ir: a növekvő t iránya
      o.ny.filter (function (q) { return q.o === s; }).sort (function (a, b) { return a.k - b.k; }).forEach (function (q) {
        var a = q.k - q.b / 2, b = q.k + q.b / 2, f = q.alj + q.h, ku = 'SGn' + s + '.' + q.m + '.', ab = q.t === 'ablak'; All ('n', ku + 0, N, Q (a), q.alj, f, ir + Math.PI / 2); All ('n', ku + 1, N, Q (b), q.alj, f, ir); Rud ('n', ku + 2, N, Q (a - 0.06, f), Q (b + 0.06, f), Math.PI / 2); if (ab && q.alj > 0.3) Rud ('v', ku + 3, A, Q (a - 0.02, q.alj), Q (b + 0.02, q.alj));
        if (q.alj < o.lab + 0.02) { if (a - t0 > 0.05) Rud ('i', 'SGi' + s + '.' + j++, I, Q (t0, o.lab), Q (a, o.lab)); t0 = b; } }); if (H + o.v - t0 > 0.05) Rud ('i', 'SGi' + s + '.' + j, I, Q (t0, o.lab), Q (H + o.v, o.lab)); });
  }
  if (o.att) return; // lapostetőn az attikalefedés zárja a falat
  var X = o.L / 2, tv = o.tvf; function Eresz (tg) { return [[0, -0.04], [T, -0.04], [T, tv + T], [-0.12, tv + T + 0.12 * tg], [-0.12, tv + 0.12 * tg], [0, tv]]; }
  var E = P ('eresz ' + cm + ' cm, ' + sz, Eresz (o.tg)), O = P ('orom ' + cm + ' cm', [[0, -0.1], [T, -0.1], [T, o.tv + T], [-0.15, o.tv + T], [-0.15, o.tv], [0, o.tv]]);
  o.felek.forEach (function (f, k) { var y = f.e, z = o.zT (y); Rud ('e', 'SGe' + k, E, f.s > 0 ? [-X, y, z] : [X, y, z], f.s > 0 ? [X, y, z] : [-X, y, z]); [1, -1].forEach (function (s) { var a = [s * X, f.e, o.zT (f.e)], b = [s * X, f.g, o.zT (f.g)], fw = (b[1] - a[1]) * s > 0; Rud ('o', 'SGo' + k + (s > 0 ? 'j' : 'b'), O, fw ? a : b, fw ? b : a); }); });
  if (o.teto === 'fel') { var g = o.felek[0].g, zg = o.zT (g); Rud ('o', 'SGo2', P ('magas eresz ' + cm + ' cm, ' + sz, Eresz (-o.tg)), [X, g, zg], [-X, g, zg]); }
  else { var ge = P ('gerinc ' + sz, [[-0.2, -0.2 * o.tg], [0, 0], [0.2, -0.2 * o.tg], [0.2, T - 0.2 * o.tg], [0, T], [-0.2, T - 0.2 * o.tg]]), gz = o.zT (0) + tv, gs = o.fv === 'gerinc' && o.fl[0]; (gs ? [[-X, gs.x0], [gs.x1, X]] : [[-X, X]]).forEach (function (q, i) { Rud ('g', 'SGg' + i, ge, [q[0], 0, gz], [q[1], 0, gz]); }); }
}
// Szélrács: a két végső mezőben, vagy ha ott kapu, ajtó van, a hozzá legközelebbi szabad mezőben; kézzel áthelyezve st.mvk = { n: mezőszám, l: [mező] }
// o.mvt[i] = { e, h }: azon az oldalon nyílás vagy kihagyott pillér miatt nem fér el a falrács
function CnMerev (o) {
  o.mv = []; o.mvt = {}; if (o.vaz === 'vb') return; var m0 = CnMezok (o, 0), m2 = CnMezok (o, 2), st = Cn (), fal = o.vaz !== 'fa';
  function Tele (i, s) { return !CnVan (o, i, s) || !CnVan (o, i + 1, s) || o.ny.some (function (q) { return s === 'e' ? q.o === 0 && m0[q.m] === m0[i] : q.o === 2 && m2[q.m] === m2[o.n - 1 - i]; }); } function Szab (i) { return !Tele (i, 'e') && !Tele (i, 'h'); }
  if (st.mvk && st.mvk.n === o.n) {
    o.mv = st.mvk.l.filter (function (i) { return i >= 0 && i < o.n; }).sort (function (a, b) { return a - b; }); var ut = fal ? o.mv.filter (function (i) { return !Szab (i); }) : [];
    if (!o.mv.length) o.figy.push ('Nincs merevítő mező: a csarnok hosszirányban merevítetlen.'); else if (o.mv[0] > 1 || o.mv[o.mv.length - 1] < o.n - 2) o.figy.push ('A merevítő mező messze van az egyik oromfaltól. Az oromfal szélterhét általában a szélső vagy a második mezőben lévő tetőrács veszi fel.');
    if (ut.length) o.figy.push ('Nyílás vagy kihagyott pillér van a merevítő mezőben (' + ut.map (CnTengKoz).join (', ') + '. tengely között): azon az oldalon a falrács elmarad, helyette merevítő keret kell.');
  } else {
    if (st.mvk) o.figy.push ('A mezők száma megváltozott, ezért a merevítő mezők újra automatikus helyen vannak.'); var b = 0, j = o.n - 1; while (b < o.n && !Szab (b)) b++; while (j > b && !Szab (j)) j--; if (b < o.n) o.mv.push (b); if (j > b) o.mv.push (j); if (!o.mv.length) o.figy.push ('Minden mezőben nyílás van, a hosszanti szélrácsnak nem maradt hely.'); for (var i = b + 5; o.n > 10 && i < j - 3; i += 5) if (Szab (i)) o.mv.push (i); o.mv.sort (function (a, b) { return a - b; });
  }
  o.mv.forEach (function (i) { o.mvt[i] = { e: Tele (i, 'e'), h: Tele (i, 'h') }; });
}
function CnTengKoz (i) { return i + 1 + '–' + (i + 2); }
function CnMvNev (o) { return o.vaz === 'vb' ? 'nem kell, a befogott pillérek merevítenek' : o.mv.length ? o.mv.map (CnTengKoz).join (', ') + '. tengely között' + (o.vaz === 'fa' ? ', csak a tetősíkban' : '') : 'nincs'; }
function CnEszkAl () { // a kiválasztott rajzeszköz saját kapcsolója
  if (cnAll.eszk === 'bf') return CnVag ('!bfm', [['', 'Teljes hossz'], ['szakasz', 'Egy szakasz']], cnAll.bfm || ''); if (cnAll.eszk === 'mv' && cnAll.T.vaz !== 'vb') return CnVag ('!mvm', [['', 'Áthelyezés'], ['valt', 'Hozzáadás, törlés']], cnAll.mvm || '') + (Cn ().mvk ? ' <button class="ikon" data-cng="mvk" data-s="">Automatikus helyre</button>' : ''); return '';
}
function CnMvKatt (x) {
  var o = cnAll.T, i = 0, l = o.mv.slice (), kozel = 0; if (o.vaz === 'vb') { Allapot ('Vasbeton váznál nincs szélrács, a befogott pillérek merevítenek.', true); return; } while (i < o.n - 1 && x > o.xt[i + 1]) i++; var van = l.indexOf (i);
  if (cnAll.mvm === 'valt') { if (van >= 0) l.splice (van, 1); else l.push (i); } else if (van >= 0) { Allapot ('Itt már van merevítés. Kattints arra a mezőre, ahová kerüljön.'); return; } else if (!l.length) l.push (i); else { l.forEach (function (m, k) { if (Math.abs (m - i) < Math.abs (l[kozel] - i)) kozel = k; }); l[kozel] = i; }
  Cn ().mvk = { n: o.n, l: l }; CnFriss (); Allapot ('Merevítés: ' + CnMvNev (cnAll.T) + '.');
}
function CnFelul (o) { // felülvilágítók: [{ f: melyik tetőfél, x0, x1, y0, y1 }], y0 az eresz felőli
  o.fl = []; if (o.fv === 'nincs') return; o.felek.forEach (function (f, k) {
    if (o.fv === 'gerinc') { if (o.teto === 'fel') return; o.fl.push ({ f: k, x0: o.xt[1], x1: o.xt[o.n - 1], y0: -f.s * Math.min (1.2, o.yi * 0.2), y1: 0 }); return; }
    for (var i = 1; i < o.n - 1; i++) { var c = (o.xt[i] + o.xt[i + 1]) / 2, ya, yb; if (o.fv === 'kupola') { var q = (f.y0 + f.y1) / 2; ya = q - f.s * 0.6; yb = q + f.s * 0.6; o.fl.push ({ f: k, x0: c - 0.6, x1: c + 0.6, y0: ya, y1: yb }); continue; } var s = f.sz.length > 3 ? f.sz : [0, 1, 2, 3, 4, 5, 6, 7].map (function (j) { return f.y0 + (f.y1 - f.y0) * (0.02 + j * 0.137); }); ya = s[1]; yb = s[s.length - 2]; o.fl.push ({ f: k, x0: c - 0.5, x1: c + 0.5, y0: ya, y1: yb }); }
  }); if (o.fv === 'gerinc' && o.teto === 'fel') { o.fv = 'nincs'; o.figy.push ('Félnyeregtetőn nincs gerinc, ezért gerincsáv sem.'); }
}
// --- Mennyiségek ---------------------------------------------------------------------------------------------------------------------------
function CnMenny (o) {
  var m = o.m = {}, belter = 2 * o.xi * 2 * o.yi; m.br = o.L * o.W; m.ha = belter; m.fel = o.fl.reduce (function (s, x) { return s + (x.x1 - x.x0) * Math.abs (x.y1 - x.y0) / o.co; }, 0); m.felsz = m.fel / belter * 100; var ny = function (t) { return o.ny.filter (function (q) { return q.t === t && q.o < 10; }).reduce (function (s, q) { return s + q.b * q.h; }, 0); }; m.nyil = ny ('kapu') + ny ('ajto') + ny ('ablak');
  var zf = function (y) { return (o.att ? o.zatt : o.zT (y)) - o.lab; }, oh = 0, N = 40; for (var i = 0; i < N; i++) oh += zf (-o.W / 2 + (i + 0.5) * o.W / N) * o.W / N; m.hom = o.L * (zf (-o.W / 2) + zf (o.W / 2)) + 2 * oh - m.nyil; m.tet = o.felek.reduce (function (s, f) { return s + Math.abs (f.e - f.g) / o.co * o.L; }, 0) - (o.fv === 'nincs' ? 0 : m.fel);
  var bel = 0; for (i = 0; i < N; i++) { var y = -o.yi + (i + 0.5) * 2 * o.yi / N; bel += o.zF (y) * 2 * o.yi / N * 2 * o.xi; } m.lm = bel;
  var van = o.pl.filter (function (p) { return !p.ki; }), ov = o.ol.filter (function (p) { return !p.ki; }); m.pil = van.filter (function (p) { return p.s.length === 1; }).length; m.bel = van.length - m.pil; m.ros = ov.length; m.hger = o.felek.reduce (function (s, f) { return s + Math.abs (f.y1 - f.y0) / o.co; }, 0); m.szel = o.sz ? o.felek.reduce (function (s, f) { return s + f.sz.length; }, 0) : 0;
  m.alap = o.alap === 'lemez' ? 0 : m.pil + m.bel + m.ros; m.fg = o.fg.reduce (function (s, q) { return s + q.b - q.a; }, 0); m.szeg = Object.keys (o.szm).reduce (function (s, k) { return s + o.szm[k]; }, 0); if (o.vaz === 'vb') { var gl = Math.max.apply (null, o.gsz.map (function (g) { return g.y1 - g.y0; })), g0 = o.gsz[0], hk = g0.ny ? ((o.zF (g0.y0) - g0.za) + (o.zF (0) - g0.za)) / 2 : o.dv, G = o.ger, te = G.al ? (o.gprof === 'i' ? 2 : 1) * G.b * G.tf + G.bw * (hk - (o.gprof === 'i' ? 2 : 1) * G.tf) : G.b * hk; m.gt = te * gl * 2.5; }
  var kg = 0, ism = true; if (o.vaz === 'acel' || o.vaz === 'racsos') { van.map (function (p) { return [p.m, CnTet (o, p.y) - o.zpil]; }).concat (ov.map (function (p) { return [p.m, o.zA (p.y) + 0.05 - o.zpil]; }), o.kiv.map (function (q) { return [o.kg, q.h]; })).concat (o.vaz === 'acel' ? [[o.ger, (o.n + 1) * m.hger]] : o.rg.r.map (function (r) { return [r.k === 'fo' || r.k === 'al' ? o.ov : o.rr, (o.n + 1) * Tav (r.a, r.v)]; })).forEach (function (x) { var q = CnKg (x[0].pr); if (q) kg += q * x[1]; else ism = false; }); m.kg = ism ? kg : 0; }
}
function CnTet (o, y) { // pillér teteje
  if (o.vaz === 'racsos' && Math.abs (Math.abs (y) - o.yp) < 0.01) return Math.min (o.zF (y - o.pil.h / 2), o.zF (y + o.pil.h / 2)); return Math.max (o.zA (y - o.pil.h / 2), o.zA (y + o.pil.h / 2));
}

// --- Az elemek a modellbe, saját rendszerben -----------------------------------------------------------------------------------------------------
function CnMint (x, extra) { var o = {}; ['pr', 'ko', 'an', 'b', 'h'].forEach (function (k) { if (x[k]) o[k] = x[k]; }); if (x.v) o.vt = x.v; Object.keys (extra).forEach (function (k) { o[k] = extra[k]; }); return o; }
function CnOldal (o, s, be) { // az oldal vonala a külső síktól be m-re, az óramutatóval ellentétesen
  var x = o.L / 2 - be, y = o.W / 2 - be; return [[[-x, -y], [x, -y]], [[x, -y], [x, y]], [[x, y], [-x, y]], [[-x, y], [-x, -y]]][s];
}
// A rácsos tartó egy keretben, a csomópontokkal együtt: ebből készül a rajz, a modell és a statikai váz is. P: { hp: pillér, c: öv, w: rácsrúd magassága, dv: tartómagasság }
// Vissza: r: rudak { k: fo | al | rr | osz, ku, a, v: tengely, g: körvonal [[y, z]], s0, s1: vágósík az öv belső lapján }, l: lemezek, cs: csavarsorok, cl: hosszlyukas csavarok, vr: varratok, di: rácsrudak elméleti végei, os: oszlopok
function CnRacsGeo (o, P) {
  var c = P.c, w = P.w, dv = P.dv, hp = P.hp, tg = o.tg, co = o.co, fel = o.teto === 'fel', tp = 0.02, yk = o.yi - hp, vz = o.viz ? 1 : co, G = { r: [], l: [], cs: [], cl: [], vr: [], di: [], os: [], to: !fel && o.fesz > 13.6, fo: 0, al: 0 };
  function zF (y) { return o.hb + dv + (fel ? y + yk : yk - Math.abs (y)) * tg; } function fz (y) { return zF (y) - c / 2 / co; } function az (y) { return (o.viz ? o.hb : zF (y) - dv) + c / 2 / vz; } G.fz = fz; G.az = az;
  function Lap (y, fo) { var h = 0.01, F = fo ? function (q) { return fz (q) - c / 2 / co; } : function (q) { return az (q) + c / 2 / vz; }, b = Math.abs (y) < h * 1.5 && !fel ? 0 : (F (y + h) - F (y - h)) / 2 / h; return { y: y, z: F (y), m: b }; } // az öv belső lapja az y körül
  function Met (p, d, L) { var t = (L.z + L.m * (p[0] - L.y) - p[1]) / (d[1] - L.m * d[0]); return [p[0] + d[0] * t, p[1] + d[1] * t]; }
  function Rud (k, ku, a, v, w, L0, L1) { // két lapra vágott rúd, a végein varrattal
    var H = Tav (a, v), d = [(v[0] - a[0]) / H, (v[1] - a[1]) / H], n = [-d[1] * w / 2, d[0] * w / 2], p = [a[0] + n[0], a[1] + n[1]], q = [a[0] - n[0], a[1] - n[1]], g = [Met (p, d, L0), Met (p, d, L1), Met (q, d, L1), Met (q, d, L0)], N = function (L) { return [[L.y, L.z], [-L.m, 1]]; }; G.r.push ({ k: k, ku: ku, a: a, v: v, g: g, s0: N (L0), s1: N (L1) });
    [[g[0], g[3], d], [g[3], g[0], d], [g[1], g[2], [-d[0], -d[1]]], [g[2], g[1], [-d[0], -d[1]]]].forEach (function (x) { var e = Tav (x[0], x[1]) || 1, u = [(x[0][0] - x[1][0]) / e, (x[0][1] - x[1][1]) / e], m = 0.007; G.vr.push ([x[0], [x[0][0] + u[0] * m, x[0][1] + u[1] * m], [x[0][0] + x[2][0] * m, x[0][1] + x[2][1] * m]]); });
  }
  function Lem (ku, c, d, H, t, b) { var n = [-d[1] * t / 2, d[0] * t / 2], a = [c[0] - d[0] * H / 2, c[1] - d[1] * H / 2], e = [c[0] + d[0] * H / 2, c[1] + d[1] * H / 2]; G.l.push ({ ku: ku, c: c, d: d, H: H, t: t, b: b, g: [[a[0] + n[0], a[1] + n[1]], [e[0] + n[0], e[1] + n[1]], [e[0] - n[0], e[1] - n[1]], [a[0] - n[0], a[1] - n[1]]] }); }
  function Ov (k, ku, y0, y1) { var F = k === 'fo' ? fz : az, h = k === 'fo' ? c / 2 / co : c / 2 / vz; G.r.push ({ k: k, ku: ku, a: [y0, F (y0)], v: [y1, F (y1)], g: [[y0, F (y0) - h], [y1, F (y1) - h], [y1, F (y1) + h], [y0, F (y0) + h]] }); }
  function Fej (ku, y, s) { var za = fz (y) - c / 2 / co, H = c / co + 0.165; Lem ('RH' + ku, [y + s * tp / 2, za - 0.165 + H / 2], [0, 1], H, tp, Math.max (c, 0.18)); [0.05, 0.12].forEach (function (d) { G.cs.push ([[y + s * tp / 2, za - d], [0, 1], 0, tp]); }); } // a felső öv homloklemeze lefelé nyúlik túl, a csavarok így a pillér teteje alatt vannak
  function Alveg (ku, y, s) { // az alsó öv vége: zárólemez és nyelv, a pilléren csomólemez, hosszlyukas csavarokkal, hogy a tartó kéttámaszú maradjon
    var z = az (y + s * 0.2); Lem ('RZ' + ku, [y + s * 0.215, z], [0, 1], c + 0.02, 0.01, c + 0.02); G.l.push ({ ku: 'RN' + ku, sik: 1, xo: 0.007, y0: y + s * 0.04, y1: y + s * 0.21, z: z, h: 0.1, t: 0.012 }, { ku: 'RC' + ku, sik: 1, xo: -0.007, y0: y, y1: y + s * 0.17, z: z, h: 0.14, t: 0.012 }); [-0.028, 0.028].forEach (function (d) { G.cl.push ([y + s * 0.105, z + d]); }); }
  o.felek.forEach (function (f, j) {
    var s = f.s, ya = f.y0 + s * hp, yb = fel ? f.y1 - hp : 0, ve = fel || G.to ? yb - s * tp : 0, tam = o.yb.filter (function (y) { return (y - ya) * s > 0.5 && (yb - y) * s > 0.5; }).sort (function (a, b) { return (a - b) * s; }), pt = [ya].concat (tam, [yb]);
    Ov ('fo', 'F' + j, ya + s * tp, ve); if (o.viz && !G.to && !fel) { if (!j) Ov ('al', 'A0', ya + 0.22, -ya - 0.22); } else Ov ('al', 'A' + j, ya + s * 0.22, fel ? yb - s * 0.22 : ve);
    Fej (j + '.0', ya, s); Alveg (j + '.0', ya, s); if (fel) { Fej (j + '.1', yb, -s); Alveg (j + '.1', yb, -s); }
    if (G.to) { Lem ('RG' + j + '.f', [-s * tp / 2, fz (0)], [0, 1], c / co + 0.16, tp, c + 0.08); Lem ('RG' + j + '.a', [-s * tp / 2, az (0)], [0, 1], c / vz + 0.16, tp, c + 0.08); if (!j) { [[fz (0), c / co], [az (0), c / vz]].forEach (function (q) { [-1, 1].forEach (function (m) { G.cs.push ([[0, q[0] + m * (q[1] / 2 + 0.045)], [0, 1], 0, 2 * tp]); }); }); } }
    var db = 0; pt.slice (1).forEach (function (q, i) {
      var p = pt[i], D = Math.abs (q - p), k = Math.max (2, 2 * Math.round (D / Math.max (1.1, Math.min (1.6, dv * 0.8)) / 2)), ym = (p + q) / 2, ta = (fz (ym) - az (ym)) / (D / k), si = ta / Math.sqrt (1 + ta * ta), e = Math.max (0, Math.min (0.3 * c, ta * (0.012 + w / 2 / si) - c / 2)), talp = w / 2 / si - (c / 2 + e) / ta, d0 = Math.max (0, (i ? w / 2 : tp + 0.035) + 0.02 + talp), d1 = Math.max (0, (q !== yb ? w / 2 : fel ? tp + 0.035 : G.to ? tp + 0.09 + w : w / 2) + 0.02 + talp), Y = function (n) { return p + s * (d0 + (D - d0 - d1) * n / k); };
      G.fo = Math.max (G.fo, 2 * (D - d0 - d1) / k / co); G.al = Math.max (G.al, 2 * (D - d0 - d1) / k); for (var n = 0; n < k; n++) { var fo = n % 2 === 0, a = Y (n), b = Y (n + 1), A1 = [a, fo ? fz (a) + e : az (a) - e], B1 = [b, fo ? az (b) - e : fz (b) + e], x0 = a + s * (c / 2 + e) / ta, x1 = b - s * (c / 2 + e) / ta; Rud ('rr', 'R' + j + '.' + db++, A1, B1, w, Lap (x0, fo), Lap (x1, !fo)); G.di.push ([[p + (q - p) * n / k, fo], [p + (q - p) * (n + 1) / k, !fo]]); } // a számításban a rudak tengelye a csomópontban találkozik
     
      if (q !== yb) { Rud ('osz', 'O' + j + '.' + i, [q, az (q)], [q, fz (q)], w, Lap (q, false), Lap (q, true)); G.os.push (q); }
    });
    if (!fel && (G.to || !j)) { var yo = G.to ? -s * (tp + 0.09 + w / 2) : 0; Rud ('osz', 'O' + j + '.g', [yo, az (yo)], [yo, fz (yo)], w, Lap (yo, false), Lap (yo, true)); if (!j) G.os.push (0); }
  }); return G;
}
function CnRacsTarto (o, x, l, ku) { // egy rácsos tartó modellelemei; a rácsrudakat és az oszlopokat a két öv vágja méretre
  var G = o.rg, an = CnAny ('acel'), hol = {}, K = { fo: 'acel', sz: 't', id: 'CS-RT' }; ['fo', 'al', 'rr', 'osz'].forEach (function (t) { G.r.forEach (function (r) {
    if (r.k !== t) return; var kul = { ku: ku + '.' + r.ku }, S = function (q) { return [[x, q[0][0], q[0][1]], [0, q[1][0], q[1][1]]]; }, e = CnMint (t === 'fo' || t === 'al' ? o.ov : o.rr, t === 'osz' ? Object.assign ({ t: 'pil', x: x, y: r.a[0], z0: r.a[1], z1: r.v[1], f: 0 }, K, kul) : Object.assign ({ t: 'rud', a: [x, r.a[0], r.a[1]], v: [x, r.v[0], r.v[1]] }, K, kul)); hol[r.ku] = l.length;
    if (t === 'rr' || t === 'osz') { var j = r.ku.slice (1, 2); e.vag = [hol['F' + j]]; e.vagle = [hol['A' + j] != null ? hol['A' + j] : hol.A0]; if (t === 'rr') { e.s0 = S (r.s0); e.s1 = S (r.s1); } else e.s1 = S (r.s1); } l.push (e); }); });
  G.l.forEach (function (q) { var L = { an: an, fo: 'acel', sz: 't', id: 'CS-HL', ku: ku + '.' + q.ku }; l.push (Object.assign (L, q.sik ? { t: 'rud', b: q.t, h: q.h, a: [x + q.xo, Math.min (q.y0, q.y1), q.z], v: [x + q.xo, Math.max (q.y0, q.y1), q.z] } : { t: 'pil', b: q.b, h: q.t, x: x, y: q.c[0], z0: q.c[1] - q.H / 2, z1: q.c[1] + q.H / 2, f: 0 })); });
}
// A keret darabjai modellelemként; a függőleges lemez lapos pillér, a többi lapos gerenda a lemez síkjában; ezek vágják méretre a pillért, a főtartót és a kiékelést
function CnKeretEl (o, i, x, l) {
  var hely = {}, D = CnKeret (o, i), an = CnAny ('acel'), S = function (q) { return [[x, q[0][0], q[0][1]], [0, q[1][0], q[1][1]]]; }, P = function (p) { return [x, p[0], p[1]]; };
  D.forEach (function (d) { hely[d.ku] = l.length; if (d.f === 'lem') { var L = { an: an, b: d.w, h: d.t, fo: 'acel', sz: d.c[1] > o.hb - 1 ? 't' : 'f', id: 'CS-HL', ku: d.ku }, dy = d.d[0] * d.H / 2, dz = d.d[1] * d.H / 2; l.push (Object.assign (L, Math.abs (d.d[0]) < 1e-6 ? { t: 'pil', x: x, y: d.c[0], z0: d.c[1] - d.H / 2, z1: d.c[1] + d.H / 2, f: 0 } : { t: 'rud', a: P ([d.c[0] - dy, d.c[1] - dz]), v: P ([d.c[0] + dy, d.c[1] + dz]) })); return; }
    var e = d.f === 'pil' ? CnMint (o.pil, { t: 'pil', x: x, y: d.y, z0: d.z0, z1: d.z1, f: 0, fo: 'acel', sz: 'f', id: 'CS-P1', ku: d.ku }) : CnMint (o.ger, { t: 'rud', a: P (d.a), v: P (d.v), fo: 'acel', sz: 't', id: d.f === 'vuta' ? 'CS-VU' : 'CS-G1', ku: d.ku }); if (d.v0) e.s0 = S (d.v0); if (d.v1) e.s1 = S (d.v1); if (d.also) e.also = d.also.map (P); e.fel_ = d.fel; e.le_ = d.le; l.push (e); });
  D.forEach (function (d) { var e = l[hely[d.ku]]; if (e.fel_) e.vag = [hely[e.fel_]]; if (e.le_ && e.le_.length) e.vagle = e.le_.map (function (k) { return hely[k]; }); delete e.fel_; delete e.le_; });
}
// T és I keresztmetszetű vasbeton főtartó: állandó magassággal profilból; nyeregtartónál a gerinc változó magasságú, az övek külön gerendák
function CnVbEl (o, g, x, ku, l) {
  var G = o.ger, i = o.gprof === 'i', an = G.an, A = { fo: 'ger', sz: 't', id: 'CS-G1' }; function Ad (e, b, h, k, id) { l.push (Object.assign ({ t: 'rud', an: an, b: b, h: CnKer (h, 1000), ku: ku + k }, A, e, id ? { id: id } : {})); }
  if (!g.ny) { var hv = CnKer (o.dv * o.co, 1000), p = CnProfil (o, 'Csarnok ' + G.n, an, G.al.map (function (q) { return [q[0], q[1] * hv / G.h]; })); l.push (Object.assign ({ t: 'rud', a: [x, g.y0, o.zF (g.y0) - o.dv / 2], v: [x, g.y1, o.zF (g.y1) - o.dv / 2], pr: p.pr, b: p.b, h: p.h, al: p.al, vb: 1, ku: ku }, A)); return; }
  var tf = G.tf, tv = tf / o.co, z0 = g.za + (i ? tf : 0), ar = -g.y0 / (g.y1 - g.y0); Ad ({ a: [x, g.y0, z0], v: [x, g.y1, z0], h2: CnKer (o.zF (0) - tv - z0, 1000), ar: ar }, G.bw, o.zF (g.y0) - tv - z0, '');
  if (i) Ad ({ a: [x, g.y0, g.za + tf / 2], v: [x, g.y1, g.za + tf / 2] }, G.b, tf, '.a', 'CS-GO'); [[g.y0, 0], [0, g.y1]].forEach (function (q, j) { Ad ({ a: [x, q[0], o.zF (q[0]) - tv / 2], v: [x, q[1], o.zF (q[1]) - tv / 2] }, G.b, tf, '.f' + j, 'CS-GO'); });
}
function CnElemek (o) {
  var l = [], acel = o.vaz !== 'vb', fpil = o.vaz === 'acel' || o.vaz === 'racsos' ? 'acel' : 'pil', fger = o.vaz === 'acel' || o.vaz === 'racsos' ? 'acel' : 'ger', beton = CnAny ('alap'), y1 = o.yi, R = 3.6;
  // raszter: számok balról jobbra, betűk hátulról előre
  o.xt.forEach (function (x, i) { l.push ({ t: 'racs', a: [x, y1 + R], v: [x, -y1 - R], nev: String (i + 1), fo: 'racs', sz: 'a', ku: 'R' + (i + 1) }); }); o.yo.forEach (function (y, i) { l.push ({ t: 'racs', a: [o.xi + R, y], v: [-o.xi - R, y], nev: String.fromCharCode (65 + i), fo: 'racs', sz: 'a', ku: 'R' + String.fromCharCode (65 + i) }); });
  // pillérek, tartók
  o.pl.forEach (function (p) { if (!p.ki && !(o.sk && p.s.length === 1)) l.push (CnMint (p.m, { t: 'pil', x: p.x, y: p.y, z0: o.zpil, z1: CnTet (o, p.y), f: 0, fo: fpil, sz: 'f', id: p.s.length > 1 ? 'CS-P2' : 'CS-P1', ku: p.k })); });
  o.kiv.forEach (function (q) { var z = CnTet (o, q.y) - (o.vaz === 'racsos' && q.s.length === 1 ? o.dv : 0) - o.kg.h / 2; l.push (CnMint (o.kg, { t: 'rud', a: [o.xt[q.a], q.y, z], v: [o.xt[q.b], q.y, z], fo: fger, sz: 'f', id: 'CS-G2', ku: 'KG' + q.s + q.a })); });
  o.xt.forEach (function (x, i) {
    if (o.vaz === 'racsos') CnRacsTarto (o, x, l, 'RT' + i); else if (o.sk) CnKeretEl (o, i, x, l);
    else o.gsz.forEach (function (g, k) { if (o.ger.al) { CnVbEl (o, g, x, 'G' + i + '.' + k, l); return; } var G = { t: 'rud', fo: fger, sz: 't', id: 'CS-G1', ku: 'G' + i + '.' + k }; if (g.ny) { G.a = [x, g.y0, g.za]; G.v = [x, g.y1, g.za]; G.h2 = CnKer (o.zF (0) - g.za, 1000); G.ar = -g.y0 / (g.y1 - g.y0); } else { G.a = [x, g.y0, o.zF (g.y0) - o.dv / 2]; G.v = [x, g.y1, o.zF (g.y1) - o.dv / 2]; } var e = CnMint (o.ger, G); e.h = g.ny ? CnKer (o.zF (g.y0) - g.za, 1000) : CnKer (o.dv * o.co, 1000); l.push (e); });
  });
  o.ol.forEach (function (p) { if (!p.ki) l.push (CnMint (p.m, { t: 'pil', x: p.x, y: p.y, z0: o.zpil, z1: o.zA (p.y) + (o.vaz === 'acel' ? 0.05 : 0), f: Math.PI / 2, fo: fpil, sz: 'f', id: 'CS-P3', ku: p.k })); });
  if (o.sz) o.felek.forEach (function (f, k) { f.sz.forEach (function (y, j) { l.push (CnMint (o.sz, { t: 'rud', a: [-o.xi, y, o.zF (y) + o.hs / 2], v: [o.xi, y, o.zF (y) + o.hs / 2], pf: -f.s * o.al, fo: 'acel', sz: 't', id: 'CS-SZ1', ku: 'SZ' + k + '.' + j })); }); });
  // szélrács
  var mdb = 0, mke = ''; function Sz (a, b) { l.push ({ t: 'rud', a: a, v: b, an: CnAny ('acel'), b: 0.03, h: 0.03, kor: 1, fo: 'acel', sz: 'f', id: 'CS-M1', ku: mke + mdb++ }); }
  if (acel) o.mv.forEach (function (i) {
    mke = 'M' + i + '.'; mdb = 0;
    var a = o.xt[i], b = o.xt[i + 1]; if (o.vaz !== 'fa') [-1, 1].forEach (function (s) { if (o.mvt[i][s < 0 ? 'e' : 'h']) return; var y = s * (o.yi - 0.05 - (o.fug ? o.fgs.h : 0)), z = CnTet (o, s * o.yp) - 0.15; Sz ([a, y, 0.15], [b, y, z]); Sz ([a, y, z], [b, y, 0.15]); });
    o.felek.forEach (function (f) { var k = Math.max (1, Math.round (Math.abs (f.y1 - f.y0) / 5)); for (var j = 0; j < k; j++) { var p = f.y0 + (f.y1 - f.y0) / k * j, q = f.y0 + (f.y1 - f.y0) / k * (j + 1), zp = o.zF (p) - 0.03, zq = o.zF (q) - 0.03; Sz ([a, p, zp], [b, q, zq]); Sz ([a, q, zq], [b, p, zp]); } });
  });
  // alapok
  function Lap (cx, cy, sx, sy, zf, za, id, ku) { l.push ({ t: 'lem', p: [[cx - sx / 2, cy - sy / 2], [cx + sx / 2, cy - sy / 2], [cx + sx / 2, cy + sy / 2], [cx - sx / 2, cy + sy / 2]], z: zf, vt: zf - za, an: beton, fo: 'alap', sz: 'a', id: id, ku: ku }); }
  if (o.alap === 'lemez') Lap (0, 0, o.L - 0.04, o.W - 0.04, -0.25, Math.min (-0.6, o.zal), 'CS-A1', 'AL');
  else CnAlapok (o).forEach (function (a) { if (o.alap === 'kehely') { Lap (a.x, a.y, a.sx, a.sy, o.zal + 0.5, o.zal, a.id, 'A' + a.k); Lap (a.cx, a.cy, Math.max (1, o.pil.b + 0.6), Math.max (1, o.pil.h + 0.6), o.zap, o.zal + 0.5, a.id + 'k', 'AK' + a.k); } else Lap (a.x, a.y, a.sx, a.sy, o.zap, o.zal, a.id, 'A' + a.k); });
  if (o.alap === 'sav' && o.zal < o.fagy - 0.05) { var kx = o.L / 2 + 0.2, ky = o.W / 2 + 0.2, bx = o.L / 2 - 0.6, by = o.W / 2 - 0.6; l.push ({ t: 'lem', p: [[-kx, -ky], [kx, -ky], [kx, ky], [-kx, ky]], ly: [[[-bx, -by], [-bx, by], [bx, by], [bx, -by]]], z: o.fagy, vt: o.fagy - o.zal, an: beton, fo: 'sav', sz: 'a', id: 'CS-A3', ku: 'AS' }); }
  // lábazat: monolit körbefutó, vagy előregyártott, tengelyenként illesztett gerenda; kapunál, ajtónál a padlóig
  var za = o.alap === 'lemez' ? -0.25 : o.fagy, zl = o.lab + 0.05, bb = o.lbe - o.v, LB = o.lb, elo = o.labt === 'elo';
  [0, 1, 2, 3].forEach (function (s) {
    var nyl = o.ny.filter (function (q) { return q.o === s && q.alj < zl; }).sort (function (a, b) { return a.k - b.k; }), be = LB.sajat ? o.v : o.lbe, e = CnOldal (o, s, be), h = Tav (e[0], e[1]), elt = o.v - be, ldb = 0; // elt: a mezők mérése a belső síkon kezdődik
    function Darab (a, b, zf, kapu) {
      if (b - a < 0.05) return; var P = function (t) { return [e[0][0] + (e[1][0] - e[0][0]) * t / h, e[0][1] + (e[1][1] - e[0][1]) * t / h]; }, ku = 'L' + s + '.' + ldb++, id = kapu ? 'CS-L2' : elo ? 'CS-L3' : 'CS-L1';
      if (LB.x.pr && !kapu) l.push (CnMint (LB.x, { t: 'fal', a: P (a), v: P (b), tuk: 1, z0: za, z1: zf, fo: 'lab', sz: 'a', id: id, ku: ku })); else { var vt = LB.sajat ? 0.3 : LB.v, u = LB.sajat ? CnEltol (P (a), P (b), 0.32 - o.v) : [P (a), P (b)], x = kapu ? { an: elo ? CnAny ('elo') : beton } : LB.x; l.push (CnMint (x, { t: 'fal', a: u[1], v: u[0], vt: vt, z0: za, z1: zf, fo: 'lab', sz: 'a', id: id, ku: ku })); }
    }
    var tor = [0, h]; if (elo) CnMezok (o, s).slice (0, -1).forEach (function (m) { tor.push (m.b + elt); }); tor.sort (function (a, b) { return a - b; });
    for (var i = 1; i < tor.length; i++) { var A = tor[i - 1] + (elo && i > 1 ? 0.01 : 0), B = tor[i] - (elo && i < tor.length - 1 ? 0.01 : 0), t0 = A; nyl.forEach (function (q) { var a = q.k - q.b / 2 + elt, b = q.k + q.b / 2 + elt; if (b <= A || a >= B) return; Darab (t0, Math.max (a, A), zl); Darab (Math.max (a, A), Math.min (b, B), -0.02, 1); t0 = Math.min (b, B); }); Darab (t0, B, zl); }
  });
  l.push (CnMint (o.padlo, { t: 'lem', p: [[-o.xi + bb, -o.yi + bb], [o.xi - bb, -o.yi + bb], [o.xi - bb, o.yi - bb], [-o.xi + bb, o.yi - bb]], z: 0, vt: o.padlo.v || 0.2, fo: 'padlo', sz: 'f', id: 'CS-PD1', ku: 'PD' }));
  // tető; a felülvilágító helyén kivágva
  var tetok = [], tetfv = []; o.felek.forEach (function (f, k) {
    var x = o.att ? o.xi : o.L / 2, fl = o.fl.filter (function (q) { return q.f === k; }), p = [[-x, f.e], [x, f.e], [x, f.g], [-x, f.g]], ly = [];
    if (o.fv === 'gerinc' && fl[0]) p = [[-x, f.e], [x, f.e], [x, f.g], [fl[0].x1, f.g], [fl[0].x1, fl[0].y0], [fl[0].x0, fl[0].y0], [fl[0].x0, f.g], [-x, f.g]]; else ly = fl.map (function (q) { return [[q.x0, q.y0], [q.x0, q.y1], [q.x1, q.y1], [q.x1, q.y0]]; });
    function Alap (e) { return f.s > 0 ? [[-x, e], [x, e]] : [[x, e], [-x, e]]; } var b = Alap (f.e); tetok.push (l.length); l.push (CnMint (o.heja, { t: 'teto', p: p, ly: ly, a: b[0], v: b[1], z: o.zT (f.e), fok: o.al, fo: o.att ? 'lapos' : 'teto', sz: 't', id: 'CS-T1', ku: 'T' + k }));
    var mb = CnPolik (), em = CnFvEm (o); fl.forEach (function (q, j) { var c = Alap (q.y0); l.push (CnMint (mb.sz || { an: CnAny ('uveg'), v: 0.04 }, { t: 'teto', p: [[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]], a: c[0], v: c[1], z: o.zT (q.y0) + em, fok: o.al, fe: mb.fe, fo: 'fv', sz: 't', id: 'CS-FV1', ku: 'FV' + k + '.' + j })); if (o.fv === 'gerinc') tetfv.push (l.length - 1); });
  });
  // attikalefedés: egyben ez vágja le a fal tetejét
  var vago = tetok; if (o.att) { vago = [l.length]; var ax = o.L / 2 + 0.03, ay = o.W / 2 + 0.03, cx = o.xi - 0.03, cy = o.yi - 0.03; l.push ({ t: 'lem', p: [[-ax, -ay], [ax, -ay], [ax, ay], [-ax, ay]], ly: [[[-cx, -cy], [-cx, cy], [cx, cy], [cx, -cy]]], z: o.zatt + 0.02, vt: 0.02, an: CnAny ('lemez'), fo: 'attika', sz: 't', id: 'CS-AT', ku: 'AT' }); }
  // külső falak nyílásokkal; a tetejüket a tető, illetve az attikalefedés vágja le
  [0, 1, 2, 3].forEach (function (s) {
    var e = CnOldal (o, s, o.v), h = Tav (e[0], e[1]), prof = !!o.kf.pr, orom = s % 2 === 1, fent = o.att ? o.zatt + 0.1 : orom ? Math.max (o.zT (o.ytet), o.zT (o.W / 2)) + 0.1 : o.zT (s ? o.yi : -o.yi) + 0.05, sor = CnFalMag (o.kf, o.lab, fent);
    sor.forEach (function (d, i) { var ny = o.ny.filter (function (q) { return q.o === s && q.alj < d.z1 - 0.05 && (!i || q.alj >= sor[i - 1].z1 - 0.05); }); ny.forEach (function (q) { if (q.alj + q.h > d.z1) o.falhiba = 1; }); l.push (CnMint (d.kf, { t: 'fal', a: e[prof ? 0 : 1], v: e[prof ? 1 : 0], tuk: 1, vt: o.v, z0: d.z0, z1: d.z1, vag: vago, ny: ny.map (function (q) { return CnNyilEl (q, d.z0, prof ? q.k : h - q.k); }), fo: 'fal', sz: 'f', id: orom ? 'CS-F2' : 'CS-F1', ku: 'F' + s + (i ? '.' + i : '') })); });
  });
  // nyílászáró-kiváltás zártszelvényből
  o.kt.forEach (function (k) { var ku = 'K' + k.q.o + '.' + k.q.m + '.'; [k.a, k.b].forEach (function (t, j) { var p = k.P (t); l.push (CnMint (k.w, { t: 'pil', x: p[0], y: p[1], z0: k.z0, z1: k.z1, f: 0, fo: 'acel', sz: 'f', id: 'CS-K1', ku: ku + j })); }); [k.zf, k.zl].forEach (function (z, j) { if (z != null) l.push (CnMint (k.w, { t: 'rud', a: k.P (k.va).concat ([z]), v: k.P (k.vb).concat ([z]), fo: 'acel', sz: 'f', id: 'CS-K1', ku: ku + (2 + j) })); }); });
  // falvázgerendák, lemezszegések
  o.fg.forEach (function (q) { l.push (CnMint (o.fgs, { t: 'rud', a: CnPont (o, q.s, q.a, o.fgs.h / 2).concat ([q.z]), v: CnPont (o, q.s, q.b, o.fgs.h / 2).concat ([q.z]), pf: Math.PI / 2, fo: 'acel', sz: 'f', id: 'CS-FG', ku: q.ku })); });
  o.szl.forEach (function (e) { l.push (Object.assign ({}, e)); });
  // panelillesztések lécként, ha a fal nem a panelek saját profiljából készül
  if (o.panel && !o.kf.pr) [0, 1, 2, 3].forEach (function (s) { CnBordak (o, s, 1).forEach (function (q, j) { var a = CnPont (o, s, q.a[0], -o.v - 0.002), b = CnPont (o, s, q.b[0], -o.v - 0.002), e = { an: CnAny ('lemez'), fo: 'fal', sz: 'f', id: 'CS-FB', ku: 'PB' + s + '.' + j }; l.push (Object.assign (e, o.fug ? { t: 'pil', x: a[0], y: a[1], z0: q.a[1], z1: q.b[1], f: 0, b: s % 2 ? 0.004 : 0.02, h: s % 2 ? 0.02 : 0.004 } : { t: 'rud', a: a.concat ([q.a[1]]), v: b.concat ([q.b[1]]), b: 0.004, h: 0.02 })); }); });
  // belső falak a tető alsó síkjáig
  o.be.forEach (function (w) { // a fal a haladási iránytól balra van; keresztfal hátulról előre, hosszfal balról jobbra
    var pe = o.bf.pr ? Math.max (0, -o.bf.x0) : 0, a = CnBfPont (w, o, w.ta, w.t === 'k' ? pe : 0), b = CnBfPont (w, o, w.tb, w.t === 'k' ? pe : 0); if (w.t === 'h' && o.bf.pr) { a[1] += Math.max (0, -o.bf.x0); b[1] = a[1]; }
    var ym = w.t === 'k' ? [o.yi - w.ta, o.yi - w.tb] : [w.y, w.y + o.bv], zz = Math.max (o.zT (ym[0]), o.zT (ym[1]), w.t === 'k' && ym[0] > 0 && ym[1] < 0 ? o.zT (0) : 0) + 0.05;
    CnFalMag (o.bf, 0, zz).forEach (function (d, i, sor) { l.push (CnMint (d.kf, { t: 'fal', a: a, v: b, tuk: 0, vt: o.bv, z0: d.z0, z1: d.z1, vag: tetok.concat (tetfv), ny: o.ny.filter (function (q) { return q.o === w.o && q.m >= w.a && q.m <= w.b && q.alj < d.z1 - 0.05 && (!i || q.alj >= sor[i - 1].z1 - 0.05); }).map (function (q) { return CnNyilEl (q, d.z0, q.k - w.ta); }), fo: 'bf', sz: 'f', id: 'CS-F3', ku: 'B' + (w.t === 'k' ? 'F' : 'H') + (w.i + 1) + '.' + w.a + (i ? '.' + i : '') })); });
  });
  return l;
}
function CnEltol (a, b, d) { var h = Tav (a, b), nx = -(b[1] - a[1]) / h * d, ny = (b[0] - a[0]) / h * d; return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]]; } // balra (befelé)
function CnNyilEl (q, falalj, hol) { return { ajto: q.t === 'ablak' ? 0 : 1, kedv: CnKedv (q.t).n, hol: CnKer (hol, 1000), b: q.b, h: q.h, alj: CnKer (q.alj - falalj, 1000) }; }
function CnFvEm (o) { return o.fv === 'sav' && !o.att ? 0 : Math.max (0.2, o.tv + 0.08); } // ennyivel van a felülvilágító a tető alsó síkja fölött
function CnPolik () { var K = cnAll.k || {}, r = (K.reteg || []).filter (function (x) { return x.t && /polikarb/i.test (x.n); })[0], f = (K.fel || []); return { sz: r ? { ko: r.n, v: r.v } : null, fe: r ? '' : f.filter (function (n) { return /polikarb/i.test (n); })[0] || f[0] || '' }; }
function CnAlapok (o) { // [{ x, y: az alap közepe, cx, cy: a pilléré, sx, sy, id }]
  var l = [], a = o.am, ki = o.alap === 'kehely' ? 0 : o.alap === 'sav' ? 0.1 : 0.3, sa = o.alap === 'sav' ? [Math.max (0.8, a[0]), 1.2] : a, bb = Math.max (1.4, a[1] * 0.85);
  o.pl.concat (o.ol).forEach (function (p) { if (p.ki) return; var s = p.y > 0 ? 1 : -1; l.push (p.s === 'o' ? { x: p.x, y: p.y, sx: sa[1], sy: sa[0], id: 'CS-A2' } : p.s.length > 1 ? { x: p.x, y: p.y, sx: bb, sy: bb, id: 'CS-A2' } : { x: p.x, y: p.y + s * ki, sx: sa[0], sy: sa[1], id: 'CS-A1' }); var u = l[l.length - 1]; u.cx = p.x; u.cy = p.y; u.k = p.k; u.i = p.i; u.o = p.s === 'o'; }); return l;
}
// A saját rendszerből a projektbe: elforgatás, eltolás, szint, fólia
var CN_FOL = { racs: [/raszter/i, /tengely|háló/i], alap: [/pontalap/i, /alapoz|alap/i], sav: [/sávalap/i, /pontalap/i], lab: [/lábazati gerenda/i, /talpgerenda/i, /lábazat/i], padlo: [/aljzatbeton/i, /padló/i], acel: [/acél tartó/i, /pillér/i], pil: [/pillér-szerk/i, /pillér/i], ger: [/gerenda-szerk/i, /gerenda/i], fal: [/külső határ/i, /külső fal/i], bf: [/belső határ/i, /belső fal/i], teto: [/magastető héj/i, /tető.*héj/i, /tető/i], lapos: [/lapostető/i, /tető/i], fv: [/tető kieg/i, /tető/i], attika: [/attika/i, /lapostető/i] };
function CnFolia (k, l) { var ki = ''; CN_FOL[k].some (function (re) { var j = l.filter (function (x) { return re.test (x.n) && !/-----|külső modul|toll_sz|régi|másolat/i.test (x.n); }); j = j.filter (function (x) { return !x.r && !x.z; })[0] || j[0]; return j ? ki = j.n : ''; }); return ki; }
function CnVilag (o, l, foliak) {
  var st = Cn (), f = CnSz ('forg', 0) * Math.PI / 180, co = Math.cos (f), si = Math.sin (f), ko = CnKozep (st), x0 = ko[0], y0 = ko[1], cs = CnSorsz (), sajat = FkNev ('csarnok'), szi = ((cnAll.k || {}).szint || []), R = function (n) { return Math.round (n * 1e5) / 1e5; };
  function P (p) { return [R (x0 + p[0] * co - p[1] * si), R (y0 + p[0] * si + p[1] * co)].concat (p.length > 2 ? [R (p[2])] : []); }
  function Szint (felt, alap) { var j = szi.filter (felt); return j.length ? j.sort (function (a, b) { return Math.abs (a.z - alap) - Math.abs (b.z - alap); })[0].i : null; } var fsz = Szint (function () { return true; }, 0); if (fsz == null) fsz = 0; var zf = (szi.filter (function (s) { return s.i === fsz; })[0] || { z: 0 }).z, a = Szint (function (s) { return s.i < fsz && s.z > -4.5 && !/terep/i.test (s.n || ''); }, -1), t = Szint (function (s) { return s.i > fsz && s.z > zf + 2 && s.z <= o.hb + o.dv + 0.4; }, 99), sz = { f: fsz, a: a == null ? fsz : a, t: t == null ? fsz : t };
  return l.map (function (e) { var n = {}; Object.keys (e).forEach (function (k) { n[k] = e[k]; }); ['al', 's0', 's1', 'also', 'vb'].forEach (function (k) { delete n[k]; }); ['a', 'v'].forEach (function (k) { if (e[k]) n[k] = P (e[k]); }); if (e.p) n.p = e.p.map (P); if (e.ly) n.ly = e.ly.map (function (g) { return g.map (P); }); if (e.t === 'pil') { var q = P ([e.x, e.y]); n.x = q[0]; n.y = q[1]; n.f = R (e.f + f); n.z0 = R (e.z0); n.z1 = R (e.z1); } n.sz = sz[e.sz]; if (cs > 1 && n.id) n.id = n.id.replace (/^CS-/, 'CS' + cs + '-'); n.fo = sajat || CnFolia (e.fo, foliak); return n; });
}
// --- Kézzel módosított elemek: frissítéskor a helyükön maradnak, hacsak nem kéred a cserét. doc: kulcs, belyeg: az utolsó létrehozás; csere, vissza: { kulcs: 1 }
function CnAllapotKer (mindig) {
  if (!window.MLE.CsarnokAllapot || !Cn ().volt || !mindig && (cnAll.allFut || Date.now () - (cnAll.allIdo || 0) < 4000)) return Promise.resolve (cnAll.all); cnAll.allFut = true; var kie = CnSorsz ();
  return window.MLE.CsarnokAllapot (String (kie)).then (function (j) { if (kie !== CnSorsz ()) return; var volt = JSON.stringify (cnAll.all); cnAll.all = j && j[0] !== '#' ? JSON.parse (j) : null; if (!mindig && akt === 'csarnok' && volt !== JSON.stringify (cnAll.all)) setTimeout (SzerkRajz, 0); }).catch (function () { cnAll.all = null; }).then (function () { cnAll.allFut = false; cnAll.allIdo = Date.now (); return cnAll.all; });
}
function CnKezi (kulcsok) { // [{ k, nev, mi, g, sz, torolt, csere: a program szerinti kell, arva: a mostani csarnokban nincs ilyen elem }]
  var A = cnAll.all, st = Cn (), l = []; if (!A || !A.ossz) return l; var van = {}, most = {}; A.k.forEach (function (k) { van[k] = 1; }); kulcsok.forEach (function (k) { most[k] = 1; });
  A.m.forEach (function (m) { l.push ({ k: m.k, nev: CnKulcsNev (m.k), mi: CnMiValt (m.r, m.u), g: m.g, sz: m.sz, csere: (st.csere || {})[m.k] ? 1 : 0, arva: most[m.k] ? 0 : 1 }); });
  if (st.belyeg && A.belyeg === st.belyeg) (st.kulcs || []).forEach (function (k) { if (!van[k] && most[k]) l.push ({ k: k, nev: CnKulcsNev (k), mi: 'törölve', torolt: 1, csere: (st.vissza || {})[k] ? 1 : 0 }); }); return l;
}
function CnKulcsNev (k) {
  var O = { h: 'hátsó', e: 'elülső' }, old = ['elöl', 'jobb oldal', 'hátul', 'bal oldal'], m; function P (q) { var x = /^P(\d+)(h|e|b\d+)$/.exec (q); if (x) return (+x[1] + 1) + '. tengely, ' + (O[x[2]] || 'belső ' + x[2].slice (1)); x = /^O([bj])(\d+)$/.exec (q); return x ? (x[1] === 'b' ? 'bal' : 'jobb') + ' oromfal, ' + x[2] + '.' : q; }
  if (/^PF?\d/.test (k)) return 'Pillér, ' + P (k.replace ('PF', 'P')); if (/^TL\d+[eh]\.\d$/.test (k) || /^(HL|FL|BL|GL|TG)\d/.test (k)) return 'Homloklemez, ' + (+/\d+/.exec (k)[0] + 1) + '. tengely'; if (/^VU\d/.test (k)) return 'Kiékelés, ' + (+/\d+/.exec (k)[0] + 1) + '. tengely'; if (/^SG[a-z]/.test (k)) return 'Szegés, ' + (CN_SZEG[k[2]] || '').toLowerCase (); if (/^O/.test (k)) return 'Oromfali oszlop, ' + P (k); if (m = /^AK?([PO].*)$/.exec (k)) return 'Alap, ' + P (m[1]); if (m = /^GS?(\d+)/.exec (k)) return 'Főtartó, ' + (+m[1] + 1) + '. tengely'; if (m = /^RT(\d+)/.exec (k)) return 'Rácsos tartó rúdja, ' + (+m[1] + 1) + '. tengely'; if (m = /^F(\d)(\.|$)/.exec (k)) return 'Külső fal, ' + old[+m[1]]; if (m = /^L(\d)/.exec (k)) return 'Lábazat, ' + old[+m[1]]; if (m = /^BF(\d+)/.exec (k)) return 'Belső fal, ' + m[1] + '. tengely'; if (m = /^BH(\d+)/.exec (k)) return 'Belső fal, ' + String.fromCharCode (64 + +m[1]) + ' tengely'; if (m = /^M(\d+)/.exec (k)) return 'Szélrács, ' + (+m[1] + 1) + '. mező'; if (m = /^R(\w+)$/.exec (k)) return 'Raszter, ' + m[1];
  var N = { KG: 'Kiváltó gerenda', SZ: 'Szelemen', AL: 'Lemezalap', AS: 'Sávalap', PD: 'Padló', T: 'Tetősík', FV: 'Felülvilágító', K: 'Nyílászáró-kiváltás', TL: 'Takarólizéna', FG: 'Falvázgerenda', PB: 'Panelborda', AT: 'Attikalefedés' }; m = /^[A-Z]+/.exec (k); return N[m && m[0]] || k;
}
function CnMiValt (r, u) { // a két ujjlenyomat eltérése szavakkal
  function M (t) { var o = {}; String (t).split ('|').forEach (function (x) { o[x[0]] = x.slice (1); }); return o; } var a = M (r), b = M (u), l = [], N = { m: 'méret', s: 'szerkezet', a: 'körvonal', n: 'nyílás', f: 'fólia' };
  if (a.h !== b.h) { var p = a.h.split (';').map (Number), q = b.h.split (';').map (Number), d = Math.sqrt (Math.pow (p[1] - q[1], 2) + Math.pow (p[2] - q[2], 2)) / 1e4, d2 = p.length > 5 ? Math.sqrt (Math.pow (p[4] - q[4], 2) + Math.pow (p[5] - q[5], 2)) / 1e4 : 0; d = Math.max (d, d2 || 0); l.push (d > 0.0005 ? 'eltolva ' + F (d) + ' m' : 'szint'); } Object.keys (N).forEach (function (k) { if ((a[k] || '') !== (b[k] || '')) l.push (N[k]); }); return l.join (', ') || 'módosítva';
}
function CnKeziSzerk () {
  var A = cnAll.all, st = Cn (); if (!st.volt || !A) return ''; if (A.regi) return '<div class="uzi figy">A modellben lévő csarnok az előző kiadással készült, azon a kézi módosítás nem ismerhető fel: a frissítés mind a ' + A.regi + ' elemét lecseréli.</div>';
  var l = CnKezi (cnAll.kulcsok || []); if (!l.length) return ''; var cs = l.filter (function (x) { return x.csere; }).length, sor = {}; l.forEach (function (x) { var k = x.nev + '|' + x.mi + '|' + x.csere; (sor[k] = sor[k] || []).push (x); });
  return Nyilo ('cnkezi', 'Kézzel módosított elemek', (l.length - cs ? l.length - cs + ' marad' : '') + (cs ? (l.length - cs ? ' · ' : '') + cs + ' visszaáll' : ''), '<div class="gsor"><span>Frissítéskor</span><button data-cnk="*" data-s="0">Mind marad</button><button data-cnk="*" data-s="1">Mind visszaáll</button></div><table class="t"><tr><th>Elem</th><th>Változás</th><th>Frissítéskor</th><th></th></tr>' + Object.keys (sor).map (function (k) {
    var g = sor[k], x = g[0], kk = g.map (function (y) { return y.k; }).join (' '), gu = g.filter (function (y) { return y.g; }); return '<tr><td>' + Esc (x.nev) + (g.length > 1 ? ' <span class="halv">' + g.length + ' db</span>' : '') + '</td><td>' + Esc (x.mi) + (x.arva ? ' <span class="halv">a mostani kiosztásban nincs ilyen elem</span>' : '') + '</td><td><span class="vag">' + [[0, 'Marad'], [1, x.torolt ? 'Visszakerül' : x.arva ? 'Törlődik' : 'Visszaáll']].map (function (v) { return '<button data-cnk="' + Esc (kk) + '" data-s="' + v[0] + '" class="' + (x.csere === v[0] ? 'akt' : '') + '">' + v[1] + '</button>'; }).join ('') + '</span></td><td>' + (gu.length ? '<button data-cnm="' + gu[0].sz + '|' + gu.map (function (y) { return y.g; }).join (',') + '">Mutat</button>' : '') + '</td></tr>'; }).join ('') + '</table>', true);
}
function CnKeziBe (kk, v) { var st = Cn (), l = CnKezi (cnAll.kulcsok || []), k = kk === '*' ? null : kk.split (' '); st.csere = st.csere || {}; st.vissza = st.vissza || {}; l.forEach (function (x) { if (k && k.indexOf (x.k) < 0) return; var o = x.torolt ? st.vissza : st.csere; if (v) o[x.k] = 1; else delete o[x.k]; }); Valtozas (true); SzerkRajz (); }
function CnModell () {
  if (!window.MLE.CsarnokEpit) return Promise.reject (new Error ('A bővítmény régebbi, frissítsd.')); var o = CnTerv (), st = Cn (), l, kez, bely = String (Date.now ()); if (o.baj) return Promise.reject (new Error (o.baj)); cnAll.jo = ''; cnAll.epul = 1; st.me = CnMe (o); l = CnElemek (o); var kulcs = l.map (function (e) { return e.ku; });
  return CnAllapotKer (true).then (function () { return window.MLE.Foliak ? window.MLE.Foliak ('') : '[]'; }).then (function (j) {
    kez = CnKezi (kulcs); var ki = {}; kez.forEach (function (x) { if (x.torolt && !x.csere) ki[x.k] = 1; }); st.torolt = Object.keys (ki); // a kézzel törölt elem helye üres marad a listában, így a hivatkozások nem csúsznak el
    return window.MLE.CsarnokEpit (projekt + '\n' + JSON.stringify ({ cs: CnSorsz (), belyeg: bely, csere: kez.filter (function (x) { return !x.torolt && x.csere; }).map (function (x) { return x.k; }), uj: o.heja.uj ? [o.heja.uj] : [], ujp: Object.keys (o.ujp).map (function (n) { return o.ujp[n]; }).filter (function (p) { return l.some (function (e) { return e.pr === p.n; }) && !((cnAll.k || {}).profil || []).some (function (x) { return x.n === p.n; }); }), l: CnVilag (o, l, JSON.parse (j)).map (function (e) { return ki[e.ku] ? null : e; }) }));
  }).then (function (v) {
    if (!v || v[0] === '#') { var h = (v || '').split ('|'); throw new Error ((CN_HIBA[h[0]] || 'A csarnok nem készült el.') + (h[1] ? ' (hibakód: ' + h[1] + ')' : '')); } v = JSON.parse (v); if (!st.mer) st.mer = (o.stat || {}).mod || 'szam'; st.volt = 1; st.belyeg = bely; var ur = o.heja.uj, K = cnAll.k; if (ur && K && !(K.reteg || []).some (function (x) { return x.n === ur.n; }) && !v.rossz.some (function (x) { return x.t === 'reteg'; })) { K.reteg.push ({ n: ur.n, v: o.heja.v, f: false, l: true, t: true }); } st.kulcs = v.kesz.concat (v.marad, st.torolt); var tor = st.torolt.length; delete st.torolt; delete st.csere; delete st.vissza;
    cnAll.jo = (CnMind ().length > 1 ? CnSorsz () + '. csarnok a modellben: ' : 'A csarnok a modellben: ') + v.db + ' elem' + (v.nyil ? ', ' + v.nyil + ' nyílászáró' : '') + (v.torolt ? ', az előző ' + v.torolt + ' eleme lecserélve' : '') + '.' + (v.marad.length ? ' ' + v.marad.length + ' kézzel módosított elem a helyén maradt.' : '') + (tor ? ' ' + tor + ' kézzel törölt elem nem került vissza.' : '') + (v.reteg.length ? ' Fóliák: ' + v.reteg.map (function (n) { return /[a-z]/i.test (n) ? n.replace (/\.[A-Z0-9]{2,5}$/, '') : 'az Archicad saját fóliája'; }).join (', ') + '.' : '') + (v.maradt ? ' ' + v.maradt + ' korábbi elem rejtett vagy zárolt fólián maradt.' : '');
    cnAll.uz = (v.helyett.length ? 'Rejtett vagy zárolt fólia, ezért az Archicad saját fóliájára került: ' + v.helyett.join (', ') + '. ' : '') + (v.hiba ? 'Nem jött létre: ' + v.rossz.map (function (r) { return r.n + ' ' + (CN_TIPUS[r.t] || r.t) + ' (hibakód: ' + r.kod + ')'; }).join (', ') + '.' : ''); Valtozas (true); return CnAllapotKer (true);
  }).then (function () { cnAll.epul = 0; if (akt === 'csarnok') SzerkRajz (); }, function (e) { cnAll.epul = 0; throw e; });
}
function CnMe (o) { return [CnKer (o.L, 1000), CnKer (o.W, 1000), CnKer (o.xt[0], 1000), CnKer (o.yo[0], 1000)]; }

// --- Rajzok: r = AvTabla, (dx, dy) az eltolás -------------------------------------------------------------------------------------------------------
function CnRasztSz (o) { return o.mx ? CnMezoSzoveg (o.xt).replace (/×/g, ' × ') + ' m' : o.kioszt ? o.n + ' × ' + F (o.r) + ' m' : (o.n > 2 ? o.n - 2 + ' × ' + F (o.r) + ' m, ' : '') + 'szélső ' + F (o.veg) + ' m'; }
function CnNev (l, k) { return (l.filter (function (x) { return x[0] === k; })[0] || ['', ''])[1]; }
function CnSzegNev (o) { return Object.keys (CN_SZEG).filter (function (k) { return o.szm[k]; }).map (function (k) { return CN_SZEG[k].toLowerCase () + ' ' + F (o.szm[k], 0) + ' m'; }).join (', '); }
function CnKtHossz (o) { return o.kt.reduce (function (s, k) { return s + 2 * (k.z1 - k.z0) + (k.vb - k.va) * (k.zl == null ? 1 : 2); }, 0); }
function CnKtNev (o) { var v = {}; o.kt.forEach (function (k) { v[k.w.n] = 1; }); return Object.keys (v).join (', '); }
// A rajzok, táblák és a tervlap: MuleirasCsarnokRajz.js

// --- Igényből terv: rendeltetés szerinti nyílások, vázváltozatok, telekhez igazítás. A bővítmény és a böngészős tervező közös része -----------------
var CN_REND = { raktar: ['Raktár', { hb: '7' }, [['kapu', 0, 1], ['kapu', 0, -2], ['ajto', 1, 0]]], gyarto: ['Gyártás', { hb: '6' }, [['kapu', 1, 1], ['ajto', 1, 0], ['ablak', 0, 'mind']]], gep: ['Gépszín', { hb: '5' }, [['kapu', 0, 'minden2'], ['ajto', 1, 0]]] };
function CnTelek (o) { var tm = CnTbe (); if (tm === 'h') return CnHelyen (o); if (tm !== '1') return { nincs: 1, a: o.L + 60, b: o.W + 60, k: [o.L / 2 + 30, o.W / 2 + 30], L: o.L, W: o.W, fer: true, jo: true, ell: [] }; // { a, b: a telek szélessége, mélysége; s: az építési hely [x0, y0, x1, y1]; k: a csarnok közepe; L, W: a csarnok a telek irányaiban; ell: [[mi, mennyi, jó-e]] }
  var a = CnSz ('ta', 90), b = CnSz ('tb', 60), ok = CnSz ('tok', 6), s = [ok, CnSz ('tek', 10), a - ok, b - CnSz ('thk', 6)], f = Cn ().tforg === '90', L = f ? o.W : o.L, W = f ? o.L : o.W, sz = s[2] - s[0], me = s[3] - s[1], pct = CnSz ('tpct', 40), hm = CnSz ('thm', 12), be = o.L * o.W / (a * b) * 100, fer = L <= sz + 0.005 && W <= me + 0.005;
  var ford = !fer && W <= sz + 0.005 && L <= me + 0.005; return { a: a, b: b, s: s, f: f, k: [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2], L: L, W: W, fer: fer, ford: ford, be: be, jo: fer && be <= pct + 0.005 && o.zmax <= hm + 0.005, ell: [['Építési hely ' + F (Math.max (0, sz), 1) + ' × ' + F (Math.max (0, me), 1) + ' m', fer ? 'belefér' : ford ? 'elforgatva belefér' : 'nem fér bele', fer], ['Beépítettség, legfeljebb ' + F (pct, 0) + '%', F (be, 1) + '%', be <= pct + 0.005], ['Legmagasabb pont, legfeljebb ' + F (hm, 1) + ' m', F (o.zmax) + ' m', o.zmax <= hm + 0.005]] };
}
function CnRendelt (k) { var st = Cn (); st.rend = k; st.hb = CN_REND[k][1].hb; delete st.ny; CnNyilaz (); }
function CnNyilaz () { // a rendeltetés szokásos nyílásai a mostani raszteren; amit kézzel átrajzoltak, ahhoz nem nyúl
  var st = Cn (), R = CN_REND[st.rend]; if (!R || st.ny && JSON.stringify (st.ny) !== st.nyk) return; var o = CnTerv (), l = [], v = {}; if (o.baj) return;
  R[2].forEach (function (q) { var n = CnMezok (o, q[1]).length, i; if (q[2] === 'mind') { for (i = 1; i < n - 1; i++) { if (n > 10 && i % 5 === 0 && i < n - 4 && o.vaz !== 'vb') continue; /* itt lesz a közbenső merevítő mező */ l.push ({ o: q[1], m: i, t: q[0] }, { o: q[1] + 2, m: n - 1 - i, t: q[0] }); } } else if (q[2] === 'minden2') { for (i = 1; i < n - 1; i += 2) l.push ({ o: q[1], m: i, t: q[0] }); } else l.push ({ o: q[1], m: q[2] < 0 ? Math.max (0, n + q[2]) : Math.min (n - 1, q[2]), t: q[0] }); });
  st.ny = l.filter (function (q) { var x = q.o + '.' + q.m; return v[x] ? false : v[x] = 1; }); st.nyk = JSON.stringify (st.ny);
}
// Az alapterületből a legkedvezőbb változat; ha a vázat már kiválasztották, azon belül
function CnAjanl () { var st = Cn (), v = CnValtozatok ().filter (function (x) { return !st.kv || x.v[0] === st.kv; }).sort (function (a, b) { return a.p - b.p; })[0]; if (v) doc.auto.csarnok = JSON.parse (JSON.stringify (v.st)); }

// --- Változatok: minden vázfajtára a legkedvezőbb szélesség, amely a telekre is ráfér -----------------------------------------------------------------
function CnValtozatok () {
  var most = JSON.parse (JSON.stringify (Cn ())), ered = Cn (), ki = [], hat = { acel: [12, 24], racsos: [18, 36], vb: [12, 30], fa: [12, 26] }; if (most.av) { most.mod = 'ter'; ['L', 'W', 'javW', 'av'].forEach (function (x) { delete most[x]; }); } // hat: szokásos fesztávtartomány, m
  cnAll.gyors = 1; try { CN_VAZ.forEach (function (v) {
    var jo = null; (most.mod === 'ter' ? [12, 15, 18, 20, 24, 30, 36, 40, 48, 60, 72, 96, 120].filter (function (W) { var a = CnTerulet (most) / W / W; return a > 0.7 && a < 7; }) : [0]).forEach (function (W) { ['0', '1', '2', '3', '4'].forEach (function (bk) { var fe = W / (+bk + 1), hh = hat[v[0]]; if (W && (fe > hh[1] * 1.25 || +bk && fe < hh[0])) return;
      var st = JSON.parse (JSON.stringify (most)); if (v[0] !== CnXv (most)) ['val', 'fok', 'alap', 'labt', 'zal', 'r', 'mezx', 'mezy', 'kihagy', 'bszak', 'mvk'].concat (['pil', 'ger', 'bel', 'ros'].reduce (function (a, x) { return a.concat ([x + 'b', x + 'h']); }, [])).forEach (function (x) { delete st[x]; }); if (most.mezx == null && most.mezy == null) st.bk = bk; else if (+bk) return; st.vaz = v[0]; if (W) st.javW = W; doc.auto.csarnok = st; var o = CnTerv (); if (o.baj) return;
      if (W) { var r = CnSz ('r', 0) || (v[0] === 'acel' ? 5 : 6), n = Math.max (2, Math.ceil ((CnSz ('ter', 1000) / W - 0.2) / r - 0.02)); delete st.mod; delete st.javW; st.av = 1; st.L = CnSzoveg (n * r + 0.2); st.W = CnSzoveg (W); CnNyilaz (); o = CnTerv (); if (o.baj) return; }
      var t = CnTelek (o); if (!t.fer && t.ford) { st.tforg = st.tforg === '90' ? '0' : '90'; t = CnTelek (o); } var h = hat[v[0]], p = o.m.hom / o.m.br * 4 + Math.pow (o.fesz / 20, 2) * 0.45 + (t.jo ? 0 : 6) + (o.fesz < h[0] ? (h[0] - o.fesz) * 0.15 : 0) + (o.fesz > h[1] + 0.5 ? (o.fesz - h[1]) * 0.6 : 0) + o.m.bel * 0.12 + Math.max (0, o.L / o.W - 3.2) * 0.8 + (o.ger && o.ger.kicsi ? 4 : 0) + (most.mod === 'ter' ? (o.m.br / CnSz ('ter', 1000) - 1) * 2 : 0);
      if (!jo || p < jo.p) jo = { p: p, st: st, o: o, t: t, v: v }; }); }); if (jo) { cnAll.gyors = 0; doc.auto.csarnok = jo.st; jo.o = CnTerv (); jo.t = CnTelek (jo.o); cnAll.gyors = 1; ki.push (jo); }
  }); } finally { cnAll.gyors = 0; doc.auto.csarnok = ered; } return ki;
}
// Ugyanekkora csarnok másik arányban vagy vázzal; ha úgy sem megy, a legnagyobb, ami még szabályos
function CnTelekre () {
  var st = Cn (), kert = CnTerulet (st), a = CnSz ('ta', 90), b = CnSz ('tb', 60), hat = CnTbe () === 'h' ? Math.abs (AvTer (CnTerep ().hely)) : Math.min (a * b * CnSz ('tpct', 40) / 100, Math.max (0, a - 2 * CnSz ('tok', 6)) * Math.max (0, b - CnSz ('tek', 10) - CnSz ('thk', 6))), t = kert, mind = JSON.stringify (st);
  function Jo () { return CnTelek (CnTerv ()).jo; } for (var i = 0; i < 40 && t >= 60; i++) { st = Cn (); st.ter = CnSzoveg (Math.round (t)); st.mod = 'ter'; ['L', 'W', 'av', 'javW'].forEach (function (x) { delete st[x]; }); CnAjanl (); if (Jo ()) break; if (!i) t = Math.min (t, hat) / 0.97; t *= 0.97; }
  if (!Jo ()) { doc.auto.csarnok = JSON.parse (mind); CnFriss (); Allapot ('A telek adataival nem fér el szabályos csarnok. Ellenőrizd a kerteket és a magasságot.', true); return; } CnHelyreTesz (); CnFriss (); Allapot (Math.abs (t - kert) < 1 ? 'Ugyanekkora csarnok, a telekhez illő arányban.' : 'A kért ' + F (kert, 0) + ' m² nem fér el szabályosan, a talált legnagyobb megfelelő csarnok ' + F (cnAll.T.m.br, 0) + ' m².');
}
function CnTerulet (st) { return Szam (st.ter) || 1000; }
function CnXv (st) { return st.vaz || 'acel'; }
// Telekvizsgálat: '1' a beírt telekméretekkel, 'h' a jóváhagyott vagy megrajzolt építési helyre (csak a bővítményben), '' nem számít
function CnTerep () { return terepAdat ? AvAlap () : {}; } // a geodéziából és a modellből; amíg nincs beolvasva, üres
function CnTbe () { var t = Cn ().tbe, h = CnTerep ().hely; return t === '1' ? t : t === 'h' || t == null ? h && h.length > 2 ? 'h' : '' : ''; }
function CnHelyIrany (h) { var leg = 0, f = 0; h.forEach (function (p, i) { var q = h[(i + 1) % h.length], t = Tav (p, q); if (t > leg) { leg = t; f = Math.atan2 (q[1] - p[1], q[0] - p[0]) * 180 / Math.PI; } }); while (f > 90) f -= 180; while (f <= -90) f += 180; return f; }
function CnBelefer (h, k, f, L, W) { // a k közepű, f fokkal elforgatott téglalap az építési helyen belül van-e
  var c = Math.cos (f * Math.PI / 180), s = Math.sin (f * Math.PI / 180), x = L / 2 - 0.01, y = W / 2 - 0.01, g = [[-x, -y], [x, -y], [x, y], [-x, y]].map (function (p) { return [k[0] + p[0] * c - p[1] * s, k[1] + p[0] * s + p[1] * c]; });
  return g.every (function (p) { return Benn (p, { p: h, ly: [] }); }) && !g.some (function (p, i) { var q = g[(i + 1) % 4]; return h.some (function (u, j) { return AvMetszi (p, q, u, h[(j + 1) % h.length]); }); });
}
function CnHelyen (o) { // ugyanaz, mint a CnTelek, a valódi építési hellyel; k, szog: ahova elfér
  var a = CnTerep (), h = a.hely, f0 = CnHelyIrany (h), ford = Cn ().tforg === '90', T = a.telek ? Math.abs (AvTer (a.telek)) : 0;
  function Hol (f, L, W) { var c = Math.cos (f * Math.PI / 180), s = Math.sin (f * Math.PI / 180), b = Doboz (h.map (function (p) { return [p[0] * c + p[1] * s, p[1] * c - p[0] * s]; }), 0), n = 12, l = []; if (L > b[2] - b[0] + 0.02 || W > b[3] - b[1] + 0.02) return null;
    for (var i = 0; i <= n; i++) for (var j = 0; j <= n; j++) l.push ([(i / n - 0.5) * Math.max (0, b[2] - b[0] - L), (j / n - 0.5) * Math.max (0, b[3] - b[1] - W)]); l.sort (function (p, q) { return p[0] * p[0] + p[1] * p[1] - q[0] * q[0] - q[1] * q[1]; });
    for (i = 0; i < l.length; i++) { var u = (b[0] + b[2]) / 2 + l[i][0], v = (b[1] + b[3]) / 2 + l[i][1], k = [u * c - v * s, u * s + v * c]; if (CnBelefer (h, k, f, L, W)) return k; } return null; }
  var f = f0 + (ford ? f0 > 0 ? -90 : 90 : 0), k = Hol (f, o.L, o.W), mas = k ? null : Hol (f0 + (ford ? 0 : f0 > 0 ? -90 : 90), o.L, o.W), S = function (x) { return Szam (A (x)); }, ell = [['Építési hely', k ? 'belefér' : mas ? 'elforgatva belefér' : 'nem fér bele', !!k]];
  var el = CnTobbi ().reduce (function (t, x) { return t + (x.me ? x.me[0] * x.me[1] : 0); }, 0), pct = S ('e_felett'), mg = S ('e_mag'), be = T ? (o.L * o.W + el) / T * 100 : NaN, hm = o.m.hom / (2 * (o.L + o.W)) + o.lab; if (isFinite (pct) && T) ell.push (['Beépítettség, legfeljebb ' + F (pct, 1) + '%', F (be, 1) + '%', be <= pct + 0.005]); if (isFinite (mg)) ell.push (['Épületmagasság, legfeljebb ' + F (mg, 1) + ' m', 'kb. ' + F (hm, 1) + ' m', hm <= mg + 0.005]);
  return { k: k, szog: f, fer: !!k, ford: !k && !!mas, be: be, jo: ell.every (function (x) { return x[2]; }), ell: ell, L: o.L, W: o.W };
}
function CnHelyreTesz () { // építési helyhez igazított tervnél a csarnok oda kerül, ahol elfér
  if (CnTbe () !== 'h') return false; var o = CnTerv (), st = Cn (); if (o.baj) return false; var t = CnHelyen (o); if (!t.k) return false; st.me = CnMe (o); st.forg = CnKer (t.szog); CnKozepre (st, t.k); return true;
}
// Visszavonás: a csarnok döntéseinek előző állapotai; a modell állapota (mi készült már el) nem változik vele
function CnDontes (st) { var d = {}; Object.keys (st).forEach (function (k) { if (CN_MODELLE.concat (['me', 'papir', 'cs', 'tsz']).indexOf (k) < 0) d[k] = st[k]; }); return JSON.stringify (d); }
function CnJegyez () { var d = CnDontes (Cn ()); cnAll.elo = cnAll.elo || []; if (cnAll.utolso != null && d !== cnAll.utolso) { cnAll.elo.push (cnAll.utolso); if (cnAll.elo.length > 60) cnAll.elo.shift (); } cnAll.utolso = d; }
function CnVissza () { var d = (cnAll.elo || []).pop (), st = Cn (); if (!d) return; Object.keys (JSON.parse (CnDontes (st))).forEach (function (k) { delete st[k]; }); var r = JSON.parse (d); Object.keys (r).forEach (function (k) { st[k] = r[k]; }); cnAll.utolso = d; CnFriss (); }
// A négy váz a mostani igényre; amíg az igény nem változik, nem számol újra
function CnValtLista () { var st = Cn (), k = CnDontes (st) + JSON.stringify ([CnTbe (), CnTerep ().hely || 0]); if (!cnAll.valt || cnAll.valt.k !== k) cnAll.valt = { k: k, l: CnValtozatok () }; return cnAll.valt.l; }
function CnValaszt (x) { var tsz = Cn ().tsz; doc.auto.csarnok = JSON.parse (JSON.stringify (x.st)); if (tsz) Cn ().tsz = tsz; else delete Cn ().tsz; Cn ().kv = x.v[0]; CnHelyreTesz (); CnFriss (); }

// --- Nézet --------------------------------------------------------------------------------------------------------------------------------------
function CnFriss () { cnAll.jo = ''; cnAll.uz = ''; if (Cn ().rend) CnNyilaz (); CnJegyez (); cnAll.T = CnTerv (); cnAll.kep = null; if (!cnAll.T.baj) { var st = Cn (); st.me = CnMe (cnAll.T); CnTobbi ().forEach (function (x) { if (CnFedi (st, x)) cnAll.T.figy.push ('Ez a csarnok átfedi a(z) ' + (x.cs || 1) + '. csarnokot. Adj meg másik lehelyezési pontot.'); }); CnKep (); cnAll.kulcsok = CnElemek (cnAll.T).map (function (e) { return e.ku; }); } delete avAll.er.csarnok; Valtozas (true); if (akt === 'csarnok') SzerkRajz (); }
function CnTolt () {
  if (cnAll.fut || cnAll.k && cnAll.pr === projekt) return; if (!window.MLE.CsarnokKeszlet) { cnAll.k = {}; cnAll.pr = projekt; cnAll.regi = true; CnFriss (); return; }
  cnAll.fut = true; window.MLE.CsarnokKeszlet ('').then (function (j) { cnAll.k = JSON.parse (j); }).catch (function () { cnAll.k = {}; }).then (function () { cnAll.pr = projekt; cnAll.fut = false; cnAll.elo = []; cnAll.utolso = null; CnFriss (); });
}
function CnVal (kat, l, most, cimke) { return '<select data-cn="val.' + kat + '" aria-label="' + Esc (cimke) + '">' + (l.length ? '' : '<option value="">nincs ilyen a projektben</option>') + l.map (function (x) { var n = x.n || x; return '<option value="' + (x.alap ? '' : Esc (n)) + '"' + (n === most ? ' selected' : '') + '>' + Esc (n) + '</option>'; }).join ('') + '</select>'; }
function CnTip (k, l, most, cimke) { return '<select data-cn="' + k + '" aria-label="' + Esc (cimke) + '">' + l.map (function (x) { return '<option value="' + x[0] + '"' + (x[0] === most ? ' selected' : '') + '>' + Esc (x[1]) + '</option>'; }).join ('') + '</select>'; }
function CnBe (k, ert, w, cim) { return '<input data-cn="' + k + '" inputmode="decimal" value="' + Esc (ert) + '" style="width:' + (w || 58) + 'px"' + (cim ? ' aria-label="' + Esc (cim) + '"' : '') + '>'; }
function CnVag (k, l, most) { return '<span class="vag">' + l.map (function (x) { return '<button data-cng="' + k + '" data-s="' + x[0] + '" class="' + (String (most) === String (x[0]) ? 'akt' : '') + '">' + Esc (x[1]) + '</button>'; }).join ('') + '</span>'; }
function CnSzoveg (n, t) { return n == null || !isFinite (n) ? '' : String (Math.round (n * 1000) / 1000).replace ('.', ','); }
function CnKeretVal (o) { return CnVal ('keret', [{ n: CN_KERET, alap: 1 }].concat (CnLista ('keret'), [{ n: CN_KERETN }]), o.keretn, 'Nyílászáró-kiváltás'); }
function CnFalSor (o) { if (!o.kf.pr || o.kf.nyu) return ''; var m = CnFalMag (o.kf, o.lab, o.att ? o.zatt + 0.1 : Math.max (o.zT (o.ytet), o.zT (o.W / 2)) + 0.1); return m.length > 1 ? ', ' + m.length + ' profil egymáson' : m[0].ny ? ', nyújtható sorból' : ', méretre vágva'; }
function CnValtTabla (o, st) { // a négy váz egy-egy sorban
  var l = CnValtLista (); if (!l.length) return '<div class="uzi figy">Erre az igényre nincs szokásos vázváltozat.</div>';
  return '<table class="t cnt"><tr><th>Váz</th><th>Méret</th><th>Fesztáv</th><th>Pillér</th><th title="Homlokzat az alapterülethez képest: minél kisebb, annál kevesebb a burkolat">Homlokzat/alap</th><th>Legmagasabb pont</th>' + (CnTbe () ? '<th>Telek</th>' : '') + '<th></th></tr>' + l.map (function (x, i) { var q = x.o, ez = o.vaz === x.v[0] && Math.abs (o.L - q.L) < 0.01 && Math.abs (o.W - q.W) < 0.01 && o.yb.length === q.yb.length, rossz = x.t.ell.filter (function (e) { return !e[2]; });
    return '<tr><td><b>' + Esc (x.v[1]) + '</b></td><td>' + F (q.L, 1) + ' × ' + F (q.W, 1) + ' m, ' + F (q.m.br, 0) + ' m²</td><td>' + F (q.fesz, 1) + ' m</td><td>' + (q.m.pil + q.m.bel + q.m.ros) + ' db' + (q.m.bel ? ', ' + q.m.bel + ' belső' : '') + '</td><td>' + F (q.m.hom / q.m.br) + '</td><td>' + CnJel (q.zmax) + '</td>' + (CnTbe () ? '<td>' + (rossz.length ? rossz.map (function (e) { return e[0].split (',')[0].toLowerCase () + ' ' + e[1]; }).join (', ') : 'megfelel') + '</td>' : '') + '<td>' + (ez ? '<span class="halv">ez van most</span>' : '<button data-m="cnvalaszt" data-s="' + i + '">Ezt választom</button>') + '</td></tr>'; }).join ('') + '</table>';
}
function CnTelekSzerk (o, st) { // telekvizsgálat egy lenyílóban
  var m = CnTbe (), t = m ? CnTelek (o) : null, van = !!(CnTerep ().hely), Me = function (c, k, a, w) { return '<label>' + c + ' ' + CnBe (k, CnSzoveg (CnSz (k, a)), w || 44) + '</label>'; };
  return Nyilo ('cntelek', 'Telek', t ? t.ell.map (function (x) { return x[0].split (',')[0].toLowerCase () + ' ' + x[1]; }).join (', ') : 'nem számít', '<div class="gsor">' + CnVag ('tbe', [['0', 'Nem számít']].concat (van ? [['h', 'Az építési helyre']] : [], [['1', 'Telekméretből']]), m || '0') + (m ? CnVag ('tforg', [['', m === 'h' ? 'Hosszában' : 'Hosszában az utcával'], ['90', 'Merőlegesen']], st.tforg === '90' ? '90' : '') : '') + (t && !t.jo ? '<button data-m="cntelekre">Telekhez igazítás</button>' : '') + '</div>'
    + (m === '1' ? '<div class="gsor">' + Me ('Szélesség', 'ta', 90, 52) + Me ('× mélység', 'tb', 60, 52) + '<span>m</span>' + Me ('Előkert', 'tek', 10) + Me ('oldalkert', 'tok', 6) + Me ('hátsókert', 'thk', 6) + '<span>m</span>' + Me ('Beépíthető', 'tpct', 40) + '<span>%</span>' + Me ('magasság', 'thm', 12) + '<span>m</span></div>' : '') + (t ? '<table class="t cnt">' + t.ell.map (function (x) { return '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td><td>' + (x[2] ? 'megfelel' : '<b>nem felel meg</b>') + '</td></tr>'; }).join ('') + '</table>' : '') + (m === '1' ? '<span class="halv">A számok induló példák, írd be a helyi építési szabályzat értékeit.</span>' : '') + (van ? '' : '<span class="halv"> A valódi építési helyhez nyisd meg egyszer az Építési hely nézetet.</span>'), false);
}
function CnSzerk () {
  if (cnAll.pr !== projekt) { setTimeout (CnTolt, 0); } var T0 = AV_TERV.csarnok, st = Cn (), o = cnAll.T, h = '<div class="lapfej">' + Fejlec (T0.cim, T0.leiras, 'A modellbe a saját elemeit teszi le, frissítéskor csak azokat cseréli. A profilok, rétegrendek és nyílászárók a megnyitott projektből jönnek. A szelvényeket statikai előméretezéssel választja (Statika nézet); a végleges szerkezetet statikus méretezi.') + '</div>'; if (!o || cnAll.pr !== projekt) return h + '<p>A projekt profiljainak olvasása…</p>'; setTimeout (CnAllapotKer, 0); var egy = st.mezx != null || st.mezy != null;
  if (cnAll.regi) h += '<div class="uzi figy">A bővítmény régebbi: a projekt profiljait és a modellbe rajzolást csak a frissítés után éri el.</div>';
  var mind = CnMind (); if (mind.length > 1) h += '<div class="gsor"><span class="vag">' + mind.map (function (x) { return '<button data-cnc="' + (x.cs || 1) + '" class="' + (x === st ? 'akt' : '') + '" title="' + (x.volt ? 'a modellben van' : 'még nincs a modellben') + '">' + (x.cs || 1) + '. csarnok' + (x.me ? ', ' + F (x.me[0], 0) + ' × ' + F (x.me[1], 0) + ' m' : '') + '</button>'; }).join ('') + '</span><button data-m="cntorol" title="' + (st.volt ? 'A modellből is törli az elemeit, a kézzel módosítottakat is' : 'A tervezett csarnok törlése') + '">' + (cnAll.torolB ? 'Biztosan törlöd' + (st.volt ? ', a modellből is' : '') + '?' : CnSorsz () + '. csarnok törlése') + '</button></div>';
  var ter = st.av || st.mod === 'ter'; h += '<div class="gsor">' + CnVag ('mod', [['', 'Hossz és szélesség'], ['ter', 'Alapterület']], ter ? 'ter' : '') + (ter ? '<label>' + CnBe ('ter', CnSzoveg (CnSz ('ter', 1000)), 70) + ' m² bruttó' + (st.av ? ', <b>' + F (o.L, 1) + ' × ' + F (o.W, 1) + ' m</b>' : '') + '</label>' : '<label>' + (st.mezx != null ? '<b>' + F (o.L) + '</b>' : CnBe ('L', CnSzoveg (CnSz ('L', 50.2)))) + ' × </label><label>' + (st.mezy != null ? '<b>' + F (o.W) + '</b>' : CnBe ('W', CnSzoveg (CnSz ('W', 19.8)), 58, 'Szélesség')) + ' m</label>')
    + '<label>Raszter <select data-cn="r" style="width:auto">' + ['', 4, 5, 6, 7.5, 10].map (function (x) { return '<option value="' + x + '"' + (!egy && CnSz ('r', 0) === (x || 0) ? ' selected' : '') + '>' + (x ? F (x) + ' m' : 'Automatikus') + '</option>'; }).join ('') + '<option value="egyedi"' + (egy ? ' selected' : '') + '>Egyedi mezők…</option></select></label><label>Belmagasság ' + CnBe ('hb', CnSzoveg (CnSz ('hb', 6)), 48) + ' m</label>' + CnTip ('teto', CN_TETO, CnX ('teto', 'nyereg'), 'Tetőforma').replace ('<select', '<select style="width:auto"') + (CnX ('teto', '') === 'lapos' ? '' : '<label>' + CnBe ('fok', CnSzoveg (o.fok || CnSz ('fok', 18)), 40, 'Tetőhajlás') + '°</label>')
    + '<label title="Belső pillérsorok a két szélső között">Belső pillérsor <select data-cn="bk" style="width:auto">' + ['', 0, 1, 2, 3].map (function (x) { return '<option value="' + x + '"' + (String (st.bk == null ? '' : st.bk) === String (x) ? ' selected' : '') + '>' + (x === '' ? 'Auto' : x) + '</option>'; }).join ('') + '</select></label></div>';
  h += '<div class="gsor"><span title="A szokásos belmagasság és nyílások egy lépésben; a kézzel átrajzolt nyílásokat csak új rendeltetés cseréli le">Rendeltetés</span><span class="vag">' + Object.keys (CN_REND).map (function (k) { return '<button data-m="cnrend" data-s="' + k + '" class="' + (st.rend === k ? 'akt' : '') + '">' + CN_REND[k][0] + '</button>'; }).join ('') + '</span><button data-m="cnvalt" aria-expanded="' + !!cnAll.valtNyit + '">' + (cnAll.valtNyit ? 'Összehasonlítás bezárása' : 'Vázak összehasonlítása') + '</button><button data-m="cnvissza"' + ((cnAll.elo || []).length ? '' : ' disabled') + ' title="Az utolsó módosítás visszavonása; a modellhez nem nyúl">Visszavonás</button></div>';
  if (egy) h += '<div class="gsor"><label>Hosszanti mezők ' + CnBe ('mezx', st.mezx != null ? st.mezx : CnMezoSzoveg (o.xt || []), 250) + '</label><label>Keresztirányú ' + CnBe ('mezy', st.mezy != null ? st.mezy : CnMezoSzoveg (o.yo || []), 170) + ' m</label><span class="halv">tengelytávok pontosvesszővel, ismétlés: 8×5; keresztben hátulról előre</span></div>';
  if (o.baj) return h + '<div class="uzi figy">' + Esc (o.baj) + '</div>';
  if (cnAll.valtNyit) h += CnValtTabla (o, st); h += CnTelekSzerk (o, st);
  if (o.jav && !st.av) h += '<div class="gsor"><span>Javasolt méret</span><span class="vag">' + o.jav.map (function (j) { return '<button data-cng="javW" data-s="' + j.W + '" class="' + (j.W === o.javW ? 'akt' : '') + '" title="' + j.n + ' mező, ' + F (j.A, 0) + ' m², homlokzat ' + F (j.hom, 0) + ' fm' + (j.bk ? ', 1 belső pillérsor' : ', belső pillér nélkül') + '">' + F (j.W, j.W % 1 ? 1 : 0) + ' × ' + F (j.L, 1) + ' m</button>'; }).join ('') + '</span></div>';
  h += AvMutato ([['Bruttó', F (o.m.br, 0) + ' m²'], ['Raszter', CnRasztSz (o)], ['Fesztáv', F (o.fesz, 1) + ' m'], ['Pillér', o.m.pil + o.m.bel + (o.m.ros ? ' + ' + o.m.ros + ' oromfali' : '') + ' db'], ['Eresz', CnJel (o.zer)], [o.att ? 'Attika' : 'Gerinc', CnJel (o.zmax)]].concat (o.m.fel ? [['Felülvilágító', F (o.m.felsz, 1) + '%']] : [], o.stat && o.stat.l.length ? [['Kihasználtság', 'legfeljebb ' + F (Math.min (9.99, o.stat.max) * 100, 0) + '%']] : [], o.m.kg ? [['Pillér, főtartó', 'kb. ' + F (o.m.kg / 1000, 1) + ' t']] : []));
  h += '<div class="gsor"><label>Lehelyezési pont ' + CnTip ('pont', CN_PONT, st.pont || '', 'Lehelyezési pont').replace ('<select', '<select style="width:auto"') + '</label><label>x ' + CnBe ('x0', CnSzoveg (CnSz ('x0', 0)), 70) + '</label><label>y ' + CnBe ('y0', CnSzoveg (CnSz ('y0', 0)), 70) + ' m</label><label>elforgatás ' + CnBe ('forg', CnSzoveg (CnSz ('forg', 0)), 50) + '°</label><button data-m="cnpont" data-s="pont" title="Egy kattintás az Archicad alaprajzán"' + (cnAll.pontVar ? ' disabled' : '') + '>' + (cnAll.pontVar ? 'Kattints az alaprajzon…' : 'Pont az alaprajzon') + '</button>' + (cnAll.pontVar ? '' : '<button data-m="cnpont" data-s="irany" title="Két kattintás: a pont, majd a csarnok hosszának iránya">Pont és irány</button>') + (CnTerep ().hely ? '<button data-m="cnhely">Az építési hely közepére</button>' : '') + '</div>';
  if (cnAll.jo) h += '<div class="uzi">' + Esc (cnAll.jo) + '</div>'; if (cnAll.uz) h += '<div class="uzi figy">' + Esc (cnAll.uz) + '</div>';
  h += '<div class="gsor"><button class="fo" data-m="cnmodell">' + (st.volt ? 'Modell frissítése' : 'Modell létrehozása') + '</button><button data-m="cnuj" title="Új csarnok a mostani mellé, a mostani beállításaival; a meglévő változatlan marad">+ Új csarnok mellé</button><button data-m="cnbe" title="A böngészős Csarnoktervezőből letöltött tervfájl">Terv betöltése…</button><button data-m="avrajz" title="Alaprajz, alapozás, metszet, homlokzatok külön munkalapra">' + (st.lap ? 'Rajz frissítése' : 'Rajz az Archicadbe') + '</button><button data-m="avpdf">Terv, PDF…</button>' + (st.ny || st.bszak || st.bfal || st.val || st.L || st.vaz || st.kihagy || egy ? '<button data-m="cnalap" title="Minden vissza az induló értékekre; a modellhez nem nyúl">' + (cnAll.biztos ? 'Biztosan minden vissza?' : 'Alapértékek') + '</button>' : '') + '</div>';
  h += CnKeziSzerk (); var nl = CnNezLista (), nez = nl.some (function (x) { return x[0] === cnAll.nez; }) ? cnAll.nez : 'alap', faz = CnTsz (); h += '<div class="gsor"><span class="vag" role="group" aria-label="Kidolgozottság">' + CN_TSZ.map (function (x) { return '<button data-m="cntsz" data-s="' + x[0] + '" class="' + (Number (x[0]) === faz ? 'akt' : '') + '"' + (st.tsz || Number (x[0]) !== faz ? '' : ' title="A projekt tervfázisa szerint"') + '>' + x[1] + '</button>'; }).join ('') + '</span><span class="vag" role="group" aria-label="Rajz">' + nl.map (function (x) { return '<button data-m="cnnez" data-s="' + x[0] + '" class="' + (x[0] === nez ? 'akt' : '') + '">' + x[1] + '</button>'; }).join ('') + '</span></div>';
  if (nez === 'alap') h += '<div class="gsor"><span>Kattints a rajzon:</span>' + CnVag ('!eszk', CN_ESZK, cnAll.eszk) + '<span class="halv">' + CN_SUGO[cnAll.eszk] + '</span>' + CnEszkAl () + '</div>'; else h += CnKepHtml (nez);
  var kb = cnAll.kep && cnAll.kep.a.b, ar = kb ? (kb[2] - kb[0]) / (kb[3] - kb[1]) : 1; if (kb && nez === 'alap') h += '<img id="cnKep" alt="A csarnok alaprajza" style="aspect-ratio:' + ar.toFixed (4) + ';width:min(100%,' + Math.round (600 * ar) + 'px);display:block;background:#fff;border:1px solid var(--vonal);cursor:crosshair" src="' + cnAll.kep.a.src + '">';
  o.figy.forEach (function (f) { h += '<div class="uzi figy">' + Esc (f) + '</div>'; });
  // szerkezetek: mi, milyen fajta, melyik elem a projektből, közelítő méret
  var beSz = o.stat && o.stat.mod === 'szam' ? ', számolt' : ', becsült'; function Mer (k, m) { return CnBe (k + 'b', CnSzoveg (m.b * 100), 44, 'Szélesség cm') + ' × ' + CnBe (k + 'h', CnSzoveg (m.h * 100), 44, 'Magasság cm') + ' cm' + (CnSz (k + 'b', 0) || CnSz (k + 'h', 0) ? '' : beSz); } function Sor (a, b, c, d) { return '<tr><td>' + a + '</td><td>' + b + '</td><td>' + c + '</td><td class="halv">' + d + '</td></tr>'; } var acel = o.vaz === 'acel' || o.vaz === 'racsos', auto = function (k) { return (st.val || {})[k] ? '' : beSz; };
  var t = '<table class="t cnt"><tr><th style="width:15%">Szerkezet</th><th style="width:23%">Fajta</th><th style="width:34%">Elem a projektből</th><th>Méret</th></tr>' + '<tr class="cs"><td colspan="4"><b>Tartószerkezet</b> <span class="halv">' + Esc (o.modell) + '</span></td></tr>' + Sor ('Alapozás', CnTip ('alap', CN_ALAP, o.alap, 'Alapozás'), Esc (CnAny ('alap')), (o.alap === 'lemez' ? '' : F (o.am[0]) + ' × ' + F (o.am[1]) + ' m, ') + 'alapsík −' + CnBe ('zal', CnSzoveg (Math.abs (o.zal)), 44, 'Alapsík mélysége') + ' m') + Sor ('Lábazat', CnTip ('labt', CN_LAB, o.labt, 'Lábazat'), o.labt === 'elo' ? CnVal ('labe', CnLista ('labe'), o.lb.x.n, 'Lábazati gerenda') : CnLista ('lab').length ? CnVal ('lab', CnLista ('lab'), o.lb.x.n, 'Lábazat') : Esc (o.lb.x.n), F (o.lb.v * 100, 0) + ' cm, a padló fölött ' + CnBe ('labm', CnSzoveg (o.lab), 44, 'Lábazat magassága') + ' m') + Sor ('Váz', CnTip ('vaz', CN_VAZ, o.vaz, 'Vázszerkezet'), acel ? CnVal ('pil', CnLista ('pil'), o.pil.n, 'Pillér') : Esc (o.pil.n), acel ? 'pillér, ' + F (o.pil.h) + ' m' + auto ('pil') : Mer ('pil', o.pil)) + (o.yb.length ? Sor ('Belső pillér', '', acel ? CnVal ('bel', CnLista ('bel'), o.bel.n, 'Belső pillér') : Esc (o.bel.n), acel ? o.m.bel + ' db' : Mer ('bel', o.bel)) : '') + (o.ol.length ? Sor ('Oromfali oszlop', '', acel ? CnVal ('ros', CnLista ('ros'), o.ros.n, 'Oromfali oszlop') : Esc (o.ros.n), acel ? o.m.ros + ' db' + auto ('ros') : Mer ('ros', o.ros)) : '') + (o.kiv.length ? Sor ('Kiváltó gerenda', '', acel ? CnVal ('kiv', CnLista ('kiv'), o.kg.n, 'Kiváltó gerenda') : Esc (o.kg.n), o.kiv.length + ' db' + auto ('kiv')) : '')
    + Sor ('Főtartó', o.vaz === 'vb' ? CnTip ('gprof', CN_GPROF, o.gprof, 'Főtartó alakja') : '', o.vaz === 'racsos' ? CnVal ('ov', CnLista ('ov'), o.ov.n, 'Rácsos tartó öve') + ' ' + CnVal ('rr', CnLista ('rr'), o.rr.n, 'Rácsrúd') : acel ? CnVal ('ger', CnLista ('ger'), o.ger.n, 'Gerenda') : Esc (o.ger.n), acel ? F (o.fesz, 1) + ' m fesztáv, ' + F (o.vaz === 'racsos' ? o.dv : o.ger.h) + ' m magas' + auto (o.vaz === 'racsos' ? '-' : 'ger') : Mer ('ger', o.ger)) + Sor ('Tetőszerkezet', CnTip ('szel', CN_SZEL, o.sz ? 'z' : 'nincs', 'Tetőszerkezet'), o.sz ? CnVal ('szel', CnLista ('szel'), o.sz.n, 'Szelemen') : '', o.sz ? F (o.szk) + ' m-enként' : 'keretről keretre')
    + (o.sk ? Sor ('Keretsarok', CnTip ('sarok', CN_SAROK, o.sk.mod, 'Keretsarok'), Esc (o.ger.n) + (o.sk.vm ? ' kiékelés' : ''), o.sk.vm ? CnBe ('vutl', CnSzoveg (CnKer (o.sk.vl)), 44, 'Kiékelés hossza') + ' m hosszú, ' + F (o.sk.vm) + ' m mély' : 'átlós homloklemez') + Sor ('Kerettoldás', CnTip ('told', CN_TOLD, o.sk.told, 'Kerettoldás'), '', (o.sk.told === 'sarok' ? '' : CnBe ('toldt', CnSzoveg (CnKer (o.sk.tav)), 44, 'Toldás távolsága') + ' m a saroktól, ') + 'leghosszabb darab ' + F (Math.max (o.sk.db[0], o.sk.db[1]), 1) + ' m') : '')
    + Sor ('Merevítő mezők', '', '', CnMvNev (o)) + '<tr class="cs"><td colspan="4"><b>Burkolat, padló</b></td></tr>' + (o.att ? Sor ('Tetőhéjalás', CnTip ('hoszf', [['gyapot', 'PVC, kőzetgyapot'], ['pir', 'PVC, PIR']], CnX ('hoszf', 'gyapot'), 'Hőszigetelés'), CnVal ('hejal', (o.lapuj ? [{ n: o.lapuj.n, alap: 1 }] : []).concat (CnLista ('hejal').filter (function (x) { return !o.lapuj || x.n !== o.lapuj.n; })), o.heja.n, 'Rétegrend'), (o.heja === o.lapuj ? 'hőszigetelés ' + CnBe ('hosz', CnSzoveg (CnSz ('hosz', 20)), 40, 'Hőszigetelés vastagsága') + ' cm, összesen ' : '') + F (o.tv * 100, 1) + ' cm') : Sor ('Tetőhéjalás', '', CnVal ('heja', CnLista ('heja'), o.heja.n, 'Tetőhéjalás'), F (o.tv * 100, 0) + ' cm, ' + F (o.m.tet, 0) + ' m²')) + Sor ('Külső fal', o.panel ? CnTip ('kfir', CN_IRANY, o.fug ? 'fug' : '', 'Panel iránya') : '', CnVal ('kf', CnLista ('kf'), o.kf.n, 'Külső fal'), F (o.v * 100, 0) + ' cm, ' + F (o.m.hom, 0) + ' m²' + CnFalSor (o)) + (o.fug ? Sor ('Falvázgerenda', '', CnVal ('fg', CnLista ('fg'), o.fgs.n, 'Falvázgerenda'), F (o.fgk) + ' m-enként, ' + F (o.m.fg, 0) + ' m') : '') + Sor ('Szegések', CnTip ('szeg', CN_SZEGK, CnX ('szeg', ''), 'Szegések'), '', CnSzegNev (o)) + Sor ('Belső fal', '', CnVal ('bf', CnLista ('bf'), o.bf.n, 'Belső fal'), o.be.length ? Object.keys (o.be.reduce (function (a, w) { a[w.t === 'k' ? w.i + 1 + '.' : String.fromCharCode (65 + w.i)] = 1; return a; }, {})).join (', ') + ' tengely' : 'nincs, a rajzon tehető le') + Sor ('Padló', '', CnVal ('padlo', CnLista ('padlo'), o.padlo.n, 'Padló'), F ((o.padlo.v || 0.2) * 100, 0) + ' cm')
    + '<tr class="cs"><td colspan="4"><b>Nyílások, bevilágítás</b></td></tr>' + ['kapu', 'ajto', 'ablak'].map (function (k) { var q = CnKedv (k), db = o.ny.filter (function (x) { return x.t === k; }).length; return Sor ({ kapu: 'Kapu', ajto: 'Ajtó', ablak: 'Ablak' }[k], db ? db + ' db' : 'nincs', CnVal (k, q.l, q.n, 'Kedvenc'), CnBe (k + 'b', CnSzoveg (o.mer[k][0]), 44, 'Szélesség') + ' × ' + CnBe (k + 'h', CnSzoveg (o.mer[k][1]), 44, 'Magasság') + ' m' + (k === 'ablak' ? ', parapet ' + CnBe ('ablakp', CnSzoveg (o.mer.ablak[2]), 44) + ' m' : '')); }).join ('') + Sor ('Kiváltás', o.kt.length ? o.kt.length + ' nyílásnál' : '', CnKeretVal (o), o.kt.length ? CnKtNev (o) + ', ' + F (CnKtHossz (o), 0) + ' m' : /szendv|panel/i.test (o.kf.n) ? '' : 'falazott falnál áthidaló kell') + Sor ('Felülvilágító', CnTip ('fv', CN_FV, o.fv, 'Felülvilágító'), '', o.m.fel ? o.fl.length + ' db, ' + F (o.m.fel, 0) + ' m²' : '') + '</table>';
  h += '<h2>Szerkezetek</h2>' + t;
  var pa = (avAll.er.csarnok || {}).papir; h += Nyilo ('cnlap', 'Lap', pa && !pa.baj ? '1:' + pa.lep + ' · ' + AvLapNev (pa.lap) : 'automatikus', AvPapirSzerk ('csarnok', pa || null), false);
  h += Nyilo ('cnhely', 'Fólia', FkNev ('csarnok') || 'irodai fóliák, szerkezetenként', '<div class="gsor">' + FkValaszto ('csarnok') + '<span class="halv">Automatikusan az irodai fóliákra kerül, szerkezetenként.</span></div>', false);
  return h;
}
function CnKatt (p) { // p: a rajz pontja; a legközelebbi falmező vagy tengely
  var o = cnAll.T, st = Cn (), e = cnAll.eszk, l = st.ny || CnAlapNyil (o).slice (), x = p[0], y = p[1];
  if (Math.abs (x) > o.L / 2 + 3 || Math.abs (y) > o.W / 2 + 3) return;
  if (e === 'mv') { CnMvKatt (x); return; }
  if (e === 'pil') { var pj = null, pd = 1.6; o.pl.concat (o.ol).forEach (function (q) { var d = Math.sqrt ((q.x - x) * (q.x - x) + (q.y - y) * (q.y - y)); if (d < pd) { pd = d; pj = q; } }); if (!pj) { Allapot ('Kattints közelebb egy pillérhez.', true); return; } if (pj.s.length === 1 && pj.s !== 'o' && (pj.i === 0 || pj.i === o.n)) { Allapot ('Sarokpillér nem hagyható ki.', true); return; } var kh = (st.kihagy || []).slice (), ix = kh.indexOf (pj.k); if (ix >= 0) kh.splice (ix, 1); else kh.push (pj.k); if (kh.length) st.kihagy = kh; else delete st.kihagy; CnFriss (); return; } var tav = [Math.abs (y + o.yi), Math.abs (x - o.xi), Math.abs (y - o.yi), Math.abs (x + o.xi)], s = 0; tav.forEach (function (t, i) { if (t < tav[s]) s = i; });
  var bsz = CnSzakaszok (o), m0 = o.yo.length - 1, KJ = function (l, v) { var j = -1; for (var i = 0; i < l.length - 1; i++) if (v >= Math.min (l[i], l[i + 1]) && v <= Math.max (l[i], l[i + 1])) j = i; return j; }, si = KJ (o.xt, x), sj = KJ (o.yo, y), vk = null; // a legközelebbi belső tengely szakasza
  for (var i = 1; i < o.n; i++) { var d = Math.abs (o.xt[i] - x); if (sj >= 0 && (!vk || d < vk.d)) vk = { d: d, t: 'k', i: i, s: sj, n: m0 }; } for (i = 1; i < m0; i++) { d = Math.abs (o.yo[i] - y); if (si >= 0 && (!vk || d < vk.d)) vk = { d: d, t: 'h', i: i, s: si, n: o.n }; }
  if (e === 'bf') {
    if (!vk || vk.d > 1.6) { Allapot ('Kattints közelebb egy belső tengelyhez.', true); return; } var kk = []; for (i = 0; i < vk.n; i++) if (cnAll.bfm !== 'szakasz' || i === vk.s) kk.push (vk.t + vk.i + '.' + i); var mind = kk.every (function (k) { return bsz[k]; }); kk.forEach (function (k) { if (mind) delete bsz[k]; else bsz[k] = 1; }); st.bszak = bsz; delete st.bfal; CnFriss (); return;
  }
  var bent = tav[s] > 2.2, bw = null; if (bent) o.be.forEach (function (w) { var t = w.t === 'k' ? o.yi - y : x + o.xi, d = w.t === 'k' ? Math.abs (w.x - x) : Math.abs (w.y - y); if (t > w.ta - 0.3 && t < w.tb + 0.3 && d < 1.3 && (!bw || d < bw.d)) bw = { w: w, d: d, t: t }; });
  if (!bw && tav[s] > 3.5) { Allapot ('Kattints közelebb a falhoz.', true); return; } if (bw) s = bw.w.o; var t = bw ? bw.t : s === 0 ? x + o.xi : s === 2 ? o.xi - x : s === 1 ? y + o.yi : o.yi - y, m = CnMezok (o, s), k = -1; m.forEach (function (q, i) { if (bw && (i < bw.w.a || i > bw.w.b)) return; if (t >= q.a - 0.5 && t <= q.b + 0.5 && (k < 0 || Math.abs ((q.a + q.b) / 2 - t) < Math.abs ((m[k].a + m[k].b) / 2 - t))) k = i; }); if (k < 0) return;
  if (bw && e === 'torol' && !l.some (function (q) { return q.o === s && q.m === k; })) { for (i = bw.w.a; i <= bw.w.b; i++) delete bsz[bw.w.t + bw.w.i + '.' + i]; st.bszak = bsz; delete st.bfal; CnFriss (); return; }
  var van = l.filter (function (q) { return q.o === s && q.m === k; })[0]; l = l.filter (function (q) { return q !== van; }); if (e !== 'torol' && !(van && van.t === e)) l.push ({ o: s, m: k, t: e }); st.ny = l; CnFriss ();
}
function CnHelyre () { // oda, ahol az építési helyen elfér, a közepéhez legközelebb; ha sehol, a közepére, a leghosszabb oldalával párhuzamosan
  var h = CnTerep ().hely, st = Cn (), be = st.tbe; st.tbe = 'h'; var jo = CnHelyreTesz (); if (be == null) delete st.tbe; else st.tbe = be; if (!jo) { st.forg = CnKer (CnHelyIrany (h)); CnKozepre (st, AvBelso ({ p: h, ly: [] })); } CnFriss (); if (!jo) Allapot ('A csarnok így nem fér el az építési helyen, a közepére került.', true);
}
// Újrarajzolás úgy, hogy a kezelt mező a helyén maradjon, és a beviteli fókusz se vesszen el
function CnNyugodt (kiv, fn) {
  var s = $ ('szerk'), e0 = s.querySelector (kiv), y0 = e0 ? e0.getBoundingClientRect ().top : null; setTimeout (function () {
    var f = document.activeElement, fk = f && s.contains (f) ? f.dataset.cn ? '[data-cn="' + f.dataset.cn + '"]' : f.dataset.cng ? '[data-cng="' + f.dataset.cng + '"][data-s="' + f.dataset.s + '"]' : '' : ''; fn ();
    var e1 = s.querySelector (kiv); if (e1 && y0 != null) { var d = e1.getBoundingClientRect ().top - y0; if (Math.abs (d) > 0.5) s.scrollTop += d; } var u = fk && s.querySelector (fk); if (u) { u.focus ({ preventScroll: true }); if (u.select && u.tagName === 'INPUT') u.select (); }
  }, 0);
}
document.addEventListener ('change', function (ev) { var k = (ev.target.dataset || {}).cn, st, k0 = k; if (!k) return; st = Cn (); var v = ev.target.value; if (/^val\./.test (k)) { k = k.slice (4); st.val = st.val || {}; if (v) st.val[k] = v; else delete st.val[k]; } else if (k === 'pont') { var kp = CnKozep (st); if (v) st.pont = v; else delete st.pont; CnKozepre (st, kp); } else if (k === 'r' && v === 'egyedi') { st.mezx = CnMezoSzoveg (cnAll.T.xt || [0, 5, 10]); } else if (v === '') delete st[k]; else st[k] = v; if (k === 'r' && v !== 'egyedi') { delete st.mezx; delete st.mezy; } if (k === 'teto' || k === 'vaz') { /* a javasolt szelvény újra */ if (st.val) ['pil', 'ger', 'bel', 'ros', 'kiv'].forEach (function (x) { delete st.val[x]; }); ['pil', 'ger', 'bel', 'ros'].forEach (function (x) { delete st[x + 'b']; delete st[x + 'h']; }); if (k === 'vaz') ['alap', 'labt', 'fok', 'zal'].forEach (function (x) { delete st[x]; }); } if (k === 'vaz') st.kv = v; if (st.av && (k === 'vaz' || k === 'ter')) { if (k === 'ter') { st.mod = 'ter'; ['L', 'W', 'av'].forEach (function (x) { delete st[x]; }); } CnAjanl (); CnHelyreTesz (); } if (k === 'alap' || k === 'labt') delete st.zal; if (k === 'told') delete st.toldt; if (k === 'gprof') { delete st.gerb; delete st.gerh; } CnNyugodt ('[data-cn="' + k0 + '"]', CnFriss); });
document.addEventListener ('click', function (ev) {
  var t = ev.target; if (t.id === 'cnKep' && cnAll.kep) { var r = t.getBoundingClientRect (), b = cnAll.kep.a.b; CnKatt ([b[0] + (ev.clientX - r.left) / r.width * (b[2] - b[0]), b[3] - (ev.clientY - r.top) / r.height * (b[3] - b[1])]); return; }
  var kz = t.closest && t.closest ('[data-cnk]'), mu = t.closest && t.closest ('[data-cnm]'); if (kz) { CnKeziBe (kz.dataset.cnk, +kz.dataset.s); return; } if (mu) { window.MLE.Mutat (mu.dataset.cnm).then (function (x) { if (x) Allapot ('Az elem nem mutatható meg.', true); }); return; }
  var cv = t.closest && t.closest ('[data-cnc]'); if (cv) { var ki = CnTobbi ().filter (function (x) { return (x.cs || 1) === +cv.dataset.cnc; })[0]; if (ki && !cnAll.epul && !cnAll.pontVar) CnCsere (ki); return; }
  var g = t.closest && t.closest ('[data-cng]'); if (!g) return; var k = g.dataset.cng, s = g.dataset.s; if (k[0] === '!') { cnAll[k.slice (1)] = s; CnNyugodt ('[data-cng="' + k + '"]', SzerkRajz); return; } if (k === 'mod' && cnAll.T && cnAll.T.L && (Cn ().av || (Cn ().mod || '') !== s)) { if (s === '') { Cn ().L = CnSzoveg (cnAll.T.L); Cn ().W = CnSzoveg (cnAll.T.W); } else if (Cn ().av || !Cn ().ter) Cn ().ter = CnSzoveg (Cn ().av && Cn ().ter ? Szam (Cn ().ter) : Math.round (cnAll.T.m ? cnAll.T.m.br : 1000)); delete Cn ().av; } if (s === '') delete Cn ()[k]; else Cn ()[k] = k === 'javW' ? Number (s) : s; if (k === 'mod') delete Cn ().javW; CnNyugodt ('[data-cng="' + k + '"]', CnFriss);
});
