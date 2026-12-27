// PHN Asszisztens – csarnoktervező: hosszból és szélességből (vagy alapterületből) raszter, pillérek, keretek, alapok, burkolat.
// Menet: doc.auto.csarnok (amit megadtál) → CnTerv () (minden méret) → CnAlaprajz, CnMetszet… (rajz) és CnElemek () (modell, a Csarnok.cpp teszi le).
// Az alapértékek a komáromi Racemark raktár kiviteli modelljéből valók: 50,20 × 19,80 m, 5,00 m raszter, 18° hajlás, 12 cm szendvicspanel.
// Saját rendszer: a csarnok közepe a (0, 0), a hossz x irányú; oldalak az óramutatóval ellentétesen: 0 elöl (−y), 1 jobb, 2 hátul, 3 bal.
var cnAll = { k: null, pr: null, fut: false, uz: '', jo: '', eszk: 'kapu', T: null, kep: null };
var CN_VAZ = [['acel', 'Acélkeret, hengerelt'], ['racsos', 'Acélpillér, rácsos tartó'], ['vb', 'Előregyártott vasbeton'], ['fa', 'Vasbeton pillér, ragasztott fa']];
var CN_ALAP = [['pont', 'Pontalap'], ['kehely', 'Kehelyalap'], ['sav', 'Sávalap'], ['lemez', 'Lemezalap']];
var CN_SZEL = [['z', 'Szelemen'], ['nincs', 'Szelemen nélkül, trapézlemez']], CN_TETO = [['nyereg', 'Nyeregtető'], ['fel', 'Félnyereg'], ['lapos', 'Lapostető, attikával']];
var CN_FV = [['sav', 'Sáv a tetősíkban'], ['gerinc', 'Gerincsáv'], ['kupola', 'Kupola'], ['nincs', 'Nincs']];
var CN_ESZK = [['kapu', 'Kapu'], ['ajto', 'Ajtó'], ['ablak', 'Ablak'], ['bf', 'Belső fal'], ['pil', 'Pillér'], ['torol', 'Törlés']];
var CN_KG = { HEA100: 16.7, HEA120: 19.9, HEA140: 24.7, HEA160: 30.4, HEA180: 35.5, HEA200: 42.3, HEA220: 50.5, HEA240: 60.3, HEA260: 68.2, HEA280: 76.4, HEA300: 88.3, HEB100: 20.4, HEB120: 26.7, HEB140: 33.7, HEB160: 42.6, HEB180: 51.2, HEB200: 61.3, HEB220: 71.5, HEB240: 83.2, HEB260: 93, HEB280: 103, HEB300: 117, IPE100: 8.1, IPE120: 10.4, IPE140: 12.9, IPE160: 15.8, IPE180: 18.8, IPE200: 22.4, IPE220: 26.2, IPE240: 30.7, IPE270: 36.1, IPE300: 42.2, IPE330: 49.1, IPE360: 57.1, IPE400: 66.3, IPE450: 77.6, IPE500: 90.7 };
var CN_HIBA = { '#hibas': 'A csarnok adatai hibásak.', '#masik_projekt': 'Közben másik projekt nyílt meg.', '#valtas': 'Az alaprajz ablakát nem lehetett megnyitni.', '#rajz': 'Az Archicad egyetlen elemet sem hozott létre.' };
var CN_TIPUS = { racs: 'raszterelem', pil: 'pillér', rud: 'gerenda', fal: 'fal', lem: 'lemez', teto: 'tető', nyil: 'nyílászáró', vagas: 'fal vágása a tetővel' };

function Cn () { return AvAll ('csarnok'); }
function CnSz (k, alap) { var n = Szam (Cn ()[k]); return isFinite (n) && Cn ()[k] !== '' && Cn ()[k] != null ? n : alap; }
function CnX (k, alap) { return Cn ()[k] || alap; }
function CnKer (n, t) { return Math.round (n * (t || 100)) / (t || 100); }

// --- Választható szerkezetek: a projekt profiljai, rétegrendjei, kedvencei ----------------------------------------------------------------
// [melyik profil, melyik rétegrend, alapértelmezés sorrendben]
var CN_KAT = {
  kf: [function (p) { return p.f && /szendv|panel/i.test (p.n) && !/bels|attika|indító|oromsz|eresz|oromfal/i.test (p.n); }, function (r) { return r.f && /^KH |szendv|SZP|^VBP/i.test (r.n); }, [/szendv.*12 ?cm.*9007/i, /szendv.*12 ?cm/i, /szendv/i]],
  bf: [function (p) { return p.f && /(szendv|panel).*bels/i.test (p.n); }, function (r) { return r.f && /^BH |^BT /.test (r.n); }, [/PIR.*bels/i, /bels/i, /tartófal/i]],
  lab: [function (p) { return p.f && /fagyk|lábazat/i.test (p.n) && !/hőszig|xps|profil|hsz/i.test (p.n); }, null, [/fagyk.*monolit/i, /fagyk/i, /./]],
  heja: [null, function (r) { return r.t && /szendv|panel|trap|^LT |^TT /i.test (r.n) && !/-----/.test (r.n); }, [/szendv/i, /panel/i, /trap/i, /./]],
  padlo: [null, function (r) { return r.l && /ipari|aljzat|lemezalap/i.test (r.n); }, [/ipari/i, /15 cm.*aljzat/i, /aljzat/i, /./]],
  pil: [function (p) { return p.o && /^HE[AB] ?\d+$/.test (p.n); }], ger: [function (p) { return p.g && /^(IPE|HEA|HEB) ?\d+$/.test (p.n); }], bel: [function (p) { return p.o && /^HE[AB] ?\d+$/.test (p.n); }], kiv: [function (p) { return p.g && /^HE[AB] ?\d+$/.test (p.n); }], ros: [function (p) { return p.o && /^(IPE|HEA) ?\d+$/.test (p.n); }],
  szel: [function (p) { return p.g && /^[ZC] ?\d{2,3}\b/.test (p.n); }, null, [/Z ?200.*2[.,]0/, /Z ?200/, /./]], ov: [function (p) { return p.g && /^K ?\d+\/\d+$/.test (p.n) && /^K ?(80|100|120|140|150)\//.test (p.n); }, null, [/^K ?100\/5/, /^K ?100/, /./]]
};
function CnLista (kat) {
  var K = cnAll.k || {}, d = CN_KAT[kat], l = []; if (d[0]) (K.profil || []).filter (d[0]).forEach (function (p) { l.push ({ n: p.n, pr: p.n, b: p.x1 - p.x0, h: p.h, x0: p.x0, x1: p.x1 }); });
  if (d[1]) (K.reteg || []).filter (d[1]).forEach (function (r) { l.push ({ n: r.n, ko: r.n, v: r.v }); }); return l;
}
function CnValasztott (kat, tartalek) { // a kiválasztott, különben az első illő; ha a projektben nincs ilyen, egyrétegű szerkezet
  var l = CnLista (kat), n = (Cn ().val || {})[kat], x = l.filter (function (q) { return q.n === n; })[0], re = CN_KAT[kat][2] || []; for (var i = 0; !x && i < re.length; i++) x = l.filter (function (q) { return re[i].test (q.n); })[0]; return x || tartalek || null;
}
function CnAnyag (re) { var l = (cnAll.k || {}).anyag || [], r = null; re.some (function (x) { return r = l.filter (function (n) { return x.test (n); })[0]; }); return r || l[0] || ''; }
function CnAny (k) {
  return CnAnyag ({ acel: [/^acél - tartószerkezet$/i, /^acél/i], alap: [/vasbeton alapozás - monolit$/i, /vasbeton alap/i, /vasbeton/i, /beton/i], elo: [/vasbeton tart.*előregy/i, /vasbeton/i, /beton/i], fa: [/^fa tartó/i, /^fa/i], panel: [/homlokzati szendvics/i, /szendvics/i, /hőszig/i], uveg: [/polikarb/i, /^üveg/i, /műanyag/i] }[k]);
}
function CnKedv (k) { // kapu, ajtó, ablak kedvence
  var K = cnAll.k || {}, l = (k === 'ablak' ? K.ablak : K.ajto) || [], re = { kapu: [/ipari kapu/i, /garázs|szekcion|kapu/i], ajto: [/acél.*egysz/i, /kültéri|bejárati/i], ablak: [/egyszárny|fix/i, /ablak/i] }[k], n = (Cn ().val || {})[k];
  if (k === 'kapu') l = l.filter (function (x) { return /kapu|garázs|szekcion/i.test (x) && !/kerít/i.test (x); }); else if (k === 'ajto') l = l.filter (function (x) { return !/kapu|garázs|szekcion|kerít/i.test (x); });
  var x = l.indexOf (n) >= 0 ? n : ''; re.some (function (r) { return x = x || l.filter (function (q) { return r.test (q); })[0] || ''; }); return { l: l, n: x };
}
function CnSzelveny (n) { return +(/(\d+)/.exec (n) || [0, 0])[1]; }
// A szükséges magassághoz a legkisebb elegendő szelvény; ha nincs, a legnagyobb, és szól
function CnSzelv (kat, csalad, kell) {
  var l = CnLista (kat), n = (Cn ().val || {})[kat], x = l.filter (function (q) { return q.n === n; })[0], cs = l.filter (function (q) { return csalad.test (q.n); }).sort (function (a, b) { return CnSzelveny (a.n) - CnSzelveny (b.n); }), jo; cs = cs.filter (function (q) { return CnSzelveny (q.n) <= Math.max (120, kell * 1.6); }); jo = cs.filter (function (q) { return CnSzelveny (q.n) >= kell * 0.95; })[0] || cs[cs.length - 1]; x = x || jo || null;
  return x ? { n: x.n, pr: x.pr, b: x.b > 0.01 ? x.b : CnSzelveny (x.n) / 1000, h: x.h > 0.01 ? x.h : CnSzelveny (x.n) / 1000, kicsi: CnSzelveny (x.n) < kell * 0.95 } : null;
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

// --- Minden méret -----------------------------------------------------------------------------------------------------------------------------
function CnTerv () {
  var st = Cn (), o = { figy: [], vaz: CnX ('vaz', 'acel'), alap: CnX ('alap', 'pont'), teto: CnX ('teto', 'nyereg'), fv: CnX ('fv', 'sav') }, acel = o.vaz === 'acel' || o.vaz === 'racsos';
  o.r0 = CnSz ('r', 0); var r = o.r0 || (acel && o.vaz === 'acel' ? 5 : 6);
  if (st.mod === 'ter') { o.ter = CnSz ('ter', 1000); if (!(o.ter >= 60 && o.ter <= 30000)) return { baj: 'Az alapterület 60 és 30 000 m² között lehet.' }; o.jav = CnJavaslat (o.ter, r); var ki = o.jav.filter (function (j) { return j.W === st.javW; })[0] || o.jav[0]; o.L = ki.L; o.W = ki.W; o.javW = ki.W; o.bk = ki.bk; }
  else { o.L = CnSz ('L', 50.2); o.W = CnSz ('W', 19.8); o.bk = o.W > 30 ? Math.ceil (o.W / 30) - 1 : 0; }
  // egyedi mezők: a méret a tengelytávokból és a szélső pillérekből adódik
  if (st.mezx != null) { o.mx = CnMezoLista (st.mezx); if (!o.mx || o.mx.length < 2) return { baj: 'A hosszanti mezőket így írd: 4,83; 8×5; 4,83. Legalább két mező kell, egy mező 0,8–20 m.' }; o.L = o.mx.reduce (function (a, b) { return a + b; }, 0) + 0.54; delete o.jav; } if (st.mezy != null) { o.my = CnMezoLista (st.mezy); if (!o.my || o.my.length < 1) return { baj: 'A keresztirányú mezőket így írd: 4×4,82. Egy mező 0,8–20 m.' }; o.W = o.my.reduce (function (a, b) { return a + b; }, 0) + 0.53; if (o.jav) delete o.jav; }
  if (st.bk != null && st.bk !== '') o.bk = Math.max (0, Math.min (4, Math.round (CnSz ('bk', 0))));
  if (!(o.L >= 8 && o.L <= 400 && o.W >= 6 && o.W <= 150)) return { baj: 'A hossz 8–400 m, a szélesség 6–150 m lehet.' }; if (o.W > o.L) o.figy.push ('A szélesség nagyobb a hossznál: a keretek a hosszabbik irányban állnak. Ha nem ezt akarod, cseréld fel a két méretet.');
  if (r < 3 || r > 12) return { baj: 'A raszter 3 és 12 m között lehet.' }; o.r = r;
  o.hb = CnSz ('hb', 6); if (!(o.hb >= 2.5 && o.hb <= 20)) return { baj: 'A belmagasság 2,5 és 20 m között lehet.' };
  o.fok = o.teto === 'lapos' ? 1.15 : CnSz ('fok', 18); if (!(o.fok >= 1 && o.fok <= 45)) return { baj: 'A tetőhajlás 1 és 45° között lehet.' }; o.al = o.fok * Math.PI / 180; o.tg = Math.tan (o.al); o.co = Math.cos (o.al);

  // burkolat, belső sík
  o.kf = CnValasztott ('kf', { n: 'Homlokzati panel, 12 cm', an: CnAny ('panel'), v: 0.12 }); o.v = CnKer (o.kf.v || (o.kf.x1 > 0.03 ? o.kf.x1 : 0.12), 1000); o.xi = o.L / 2 - o.v; o.yi = o.W / 2 - o.v; o.lab = CnSz ('labm', 0.35); o.fagy = -0.8;
  // vázszerkezet, közelítő méretek
  if (o.my) o.bk = Math.min (o.bk, o.my.length - 1); o.fesz = 2 * o.yi / (o.bk + 1); if (o.my && o.bk) o.fesz = CnBelsoSor (o.my, o.bk).max + 0.3;
  if (acel) { var kh = o.fesz / 65 * 1000; o.pil = CnSzelv ('pil', /^HEA/, o.vaz === 'racsos' ? Math.max (200, kh * 0.7) : kh) || { n: 'acél 300 × 300', an: CnAny ('acel'), b: 0.3, h: 0.3 }; if (o.vaz === 'acel') o.ger = CnSzelv ('ger', /^IPE/, kh) || { n: 'acél 150 × 300', an: CnAny ('acel'), b: 0.15, h: 0.3 }; o.kell = Math.ceil (kh / 10) * 10; }
  else { var pm = o.hb > 8 || o.fesz > 22 ? 0.5 : 0.4, vp = CnMeretBe ('pil', [pm, pm]); o.pil = CnVb (vp); var gm = CnMeretBe ('ger', [o.vaz === 'vb' ? 0.3 : 0.2, Math.ceil (o.fesz / (o.vaz === 'vb' ? 20 : 17) * 20) / 20]); o.ger = o.vaz === 'vb' ? CnVb (gm) : { n: 'ragasztott fa ' + Math.round (gm[0] * 100) + ' × ' + Math.round (gm[1] * 100) + ' cm', an: CnAny ('fa'), b: gm[0], h: gm[1] }; }
  o.bel = acel ? CnSzelv ('bel', /^HEA/, CnSzelveny (o.pil.n)) || o.pil : CnVb (CnMeretBe ('bel', [o.pil.b, o.pil.h])); if (acel && !(st.val || {}).bel) o.bel = o.pil;
  if (o.vaz === 'racsos') { o.ov = CnValasztott ('ov') || { n: 'zártszelvény 100 × 100', an: CnAny ('acel'), b: 0.1, h: 0.1 }; o.ov = { n: o.ov.n, pr: o.ov.pr, an: o.ov.an, b: o.ov.b > 0.01 ? o.ov.b : 0.1, h: o.ov.h > 0.01 ? o.ov.h : 0.1 }; o.dv = Math.max (0.8, Math.ceil (o.fesz / 16 * 20) / 20); } else o.dv = o.ger.h / o.co;
  if (o.vaz === 'acel' && o.ger.kicsi && !(st.val || {}).ger) o.figy.push (F (o.fesz, 1) + ' m fesztávhoz kb. ' + o.kell + ' mm magas gerenda kellene, a projekt legnagyobb ilyen profilja ' + o.ger.n + '. Válassz rácsos tartót, adj hozzá belső pillérsort, vagy töltsd be a nagyobb IPE profilt a projektbe.');
  if (o.vaz === 'acel' && o.fesz > 26) o.figy.push ('26 m fölött a hengerelt keret általában nem gazdaságos, a rácsos tartó jobban illik ide.');
  var rk = Math.max (120, o.hb / 28 * 1000); o.ros = acel ? CnSzelv ('ros', /^IPE/, rk) || { n: 'acél 110 × 220', an: CnAny ('acel'), b: 0.11, h: 0.22 } : CnVb (CnMeretBe ('ros', [o.pil.b, o.pil.h]));
  o.sz = CnX ('szel', 'z') === 'z' ? CnValasztott ('szel') || { n: 'acél szelemen 200', an: CnAny ('acel'), b: 0.08, h: 0.2 } : null; if (o.sz) o.sz = { n: o.sz.n, pr: o.sz.pr, an: o.sz.an, b: o.sz.b > 0.01 ? o.sz.b : 0.12, h: o.sz.h > 0.05 ? o.sz.h : 0.2 }; o.hs = o.sz ? o.sz.h / o.co : 0;
  o.heja = CnValasztott ('heja', { n: 'Tetőpanel, 12 cm', an: CnAny ('panel'), v: 0.12 }); o.tv = o.heja.v || 0.12; o.tvf = o.tv / o.co;

  // raszter: a közbensők egész raszterben, a szélső keret a homlokfal belső síkjához tolva
  var bp = o.pil.b; if (o.mx) { o.L = CnKer (o.mx.reduce (function (a, b) { return a + b; }, 0) + bp + 2 * o.v, 1000); o.xi = o.L / 2 - o.v; } if (o.my) { o.W = CnKer (o.my.reduce (function (a, b) { return a + b; }, 0) + o.pil.h + 2 * o.v, 1000); o.yi = o.W / 2 - o.v; } var X = o.xi - bp / 2, Lt = 2 * X, n = Math.max (2, Math.ceil ((Lt - 0.35) / r)), veg = (Lt - (n - 2) * r) / 2; if (veg < 0.6 * r && n > 2) { n--; o.kioszt = 1; } o.n = n; o.xt = []; if (o.mx) { o.kioszt = 0; n = o.n = o.mx.length; }
  if (o.mx) { o.xt.push (-X); for (var i = 0; i < n; i++) o.xt.push (o.xt[i] + o.mx[i]); o.r = Math.max.apply (null, o.mx); } else if (o.kioszt) { for (i = 0; i <= n; i++) o.xt.push (-X + Lt / n * i); o.r = Lt / n; } else { for (i = 0; i <= n; i++) o.xt.push (i === 0 ? -X : i === n ? X : -X + veg + (i - 1) * r); } o.veg = o.xt[1] - o.xt[0];
  if (o.kioszt && o.r > r * 1.12) { n++; o.n = n; o.xt = []; for (i = 0; i <= n; i++) o.xt.push (-X + Lt / n * i); o.r = Lt / n; o.veg = o.r; } if (o.kioszt) { var fel = Math.ceil ((o.L - 0.2) / r - 1e-6) * r + 0.2, le = fel - r; o.figy.push ('Ez a hossz nem egész számú ' + F (r) + ' m-es mező, ezért egyenlő, ' + F (o.r) + ' m-es mezők lettek. Egész raszter: ' + F (le) + ' vagy ' + F (fel) + ' m hosszal.'); }
  // keresztirány: szélső pillérek, belső pillérsorok, oromfali oszlopok
  o.yp = o.yi - o.pil.h / 2; o.yb = []; if (o.my) { o.yo = [o.yp]; o.my.forEach (function (d, i) { o.yo.push (o.yo[i] - d); }); o.yb = CnBelsoSor (o.my, o.bk).l.map (function (j) { return o.yo[j]; }); } else { for (i = 1; i <= o.bk; i++) o.yb.push (o.yp - 2 * o.yp / (o.bk + 1) * i); var m = Math.max (o.bk + 1, Math.ceil (2 * o.yp / 5.5)); if (o.bk) m = Math.ceil (m / (o.bk + 1)) * (o.bk + 1); o.yo = []; for (i = 0; i <= m; i++) o.yo.push (o.yp - 2 * o.yp / m * i); } // fentről lefelé: A, B, C…

  // tetősík: a tartó felső síkja a belső pillérövnél a belmagasság + tartómagasság
  var yk = o.yi - o.pil.h; o.zF = function (y) { return o.hb + o.dv + (o.teto === 'fel' ? y + yk : yk - Math.abs (y)) * o.tg; }; o.zT = function (y) { return o.zF (y) + o.hs; };
  o.felek = o.teto === 'fel' ? [{ y0: -o.yi, y1: o.yi, s: 1 }] : [{ y0: -o.yi, y1: 0, s: 1 }, { y0: o.yi, y1: 0, s: -1 }]; o.ytet = o.teto === 'fel' ? o.yi : 0; o.att = o.teto === 'lapos'; o.tul = o.att ? 0 : 0.05;
  o.felek.forEach (function (f) { // szelemenek és a tető széle
    f.e = o.att ? f.y0 : -f.s * (o.W / 2 + o.tul); f.g = o.teto === 'fel' ? o.W / 2 + o.tul : 0; var a = f.y0 + f.s * 0.08, b = o.teto === 'fel' ? f.y1 - 0.08 : f.y1 - f.s * 0.19, d = Math.abs (b - a), k = Math.max (1, Math.ceil (d / 1.4)); f.sz = []; for (var i = 0; o.sz && i <= k; i++) f.sz.push (a + (b - a) / k * i); o.szk = d / k;
  });
  o.zer = o.zT (-o.W / 2 - o.tul) + o.tvf; o.zger = o.zT (o.ytet) + o.tvf; o.zatt = o.att ? o.zger + 0.3 : 0; o.zmax = o.att ? o.zatt : o.teto === 'fel' ? o.zT (o.W / 2) + o.tvf : o.zger;

  // alapok
  o.zal = -Math.abs (CnSz ('zal', 1.2)); if (o.zal > o.fagy) { o.figy.push ('Az alapsík nem lehet a fagykizáró gerenda alja (' + F (o.fagy) + ') fölött, ezért ' + F (o.fagy) + ' m.'); o.zal = o.fagy; } var am = o.fesz <= 20 ? [0.8, 1.8] : o.fesz <= 26 ? [1, 2.2] : [1.2, 2.6]; if (o.alap === 'kehely') am = [Math.max (1.6, am[1]), Math.max (1.6, am[1])]; o.am = am; o.zap = o.alap === 'lemez' ? -0.25 : -0.2; o.zpil = o.alap === 'kehely' ? o.zal + 0.55 : o.zap;
  if (o.alap === 'kehely' && o.zal > -1.3) { o.zal = -1.3; o.zpil = -0.75; o.figy.push ('Kehelyalaphoz legalább 1,30 m mély alapsík kell, ezért −1,30 m.'); }
  o.labg = CnValasztott ('lab'); o.padlo = CnValasztott ('padlo', { n: 'Ipari padló, 20 cm', an: CnAny ('alap'), v: 0.2 }); o.bf = CnValasztott ('bf', { n: 'Belső panel, 10 cm', an: CnAny ('panel'), v: 0.1 }); o.bv = o.bf.v || (o.bf.x1 - o.bf.x0 > 0.03 ? o.bf.x1 - o.bf.x0 : 0.1);

  CnPillerek (o); CnNyilasok (o); CnMerev (o); CnFelul (o); CnMenny (o); return o;
}
function CnVb (m) { return { n: 'vasbeton ' + Math.round (m[0] * 100) + ' × ' + Math.round (m[1] * 100) + ' cm', an: CnAny ('elo'), b: m[0], h: m[1] }; }
// Belső pillérsorok a megadott keresztmezők tengelyein, a lehető legegyenletesebben: { l: [tengely], max: a legnagyobb köz }
function CnBelsoSor (my, bk) { var t = [0], l = []; my.forEach (function (d) { t.push (t[t.length - 1] + d); }); var S = t[t.length - 1]; for (var i = 1; i <= bk; i++) { var c = S * i / (bk + 1), j = 0; t.forEach (function (v, q) { if (q && q < t.length - 1 && l.indexOf (q) < 0 && (!j || Math.abs (v - c) < Math.abs (t[j] - c))) j = q; }); if (j) l.push (j); } l.sort (function (a, b) { return a - b; }); var h = [0].concat (l.map (function (j) { return t[j]; }), [S]); return { l: l, max: Math.max.apply (null, h.slice (1).map (function (v, i) { return v - h[i]; })) }; }
// Pillérek egyenként: o.pl a keretekben, o.ol az oromfalban: { k: kulcs, i, x, y, s: 'h' hátsó, 'e' elülső, 'b1'… belső sor, m: szelvény, ki: kihagyva }
function CnPillerek (o) {
  var ki = Cn ().kihagy || [], K = function (p) { p.ki = ki.indexOf (p.k) >= 0; return p; }; o.pl = []; o.xt.forEach (function (x, i) { [['h', o.yp, o.pil], ['e', -o.yp, o.pil]].concat (o.yb.map (function (y, j) { return ['b' + (j + 1), y, o.bel]; })).forEach (function (q) { o.pl.push (K ({ k: 'P' + i + q[0], i: i, x: x, y: q[1], s: q[0], m: q[2] })); }); }); o.pl.forEach (function (p) { if (p.ki && p.s.length === 1 && (p.i === 0 || p.i === o.n)) p.ki = false; });
  o.ol = []; [-1, 1].forEach (function (s) { o.yo.slice (1, -1).forEach (function (y, j) { if (o.yb.some (function (b) { return Math.abs (b - y) < 0.3; })) return; o.ol.push (K ({ k: 'O' + (s < 0 ? 'b' : 'j') + (j + 1), i: s < 0 ? 0 : o.n, x: s * (o.xi - o.ros.h / 2), y: y, s: 'o', m: o.ros })); }); });
  // a kihagyott pillér helyén kiváltó gerenda a két szomszéd között
  o.kiv = []; var volt = {}; o.pl.filter (function (p) { return p.ki; }).forEach (function (p) { var sor = o.pl.filter (function (q) { return q.s === p.s; }), a = p.i, b = p.i; while (a > 0 && sor[a].ki) a--; while (b < o.n && sor[b].ki) b++; if (sor[a].ki || sor[b].ki) { p.nincs = 1; return; } var k = p.s + a; if (volt[k]) return; volt[k] = 1; o.kiv.push ({ s: p.s, a: a, b: b, y: p.y, h: sor[b].x - sor[a].x }); });
  if (o.pl.some (function (p) { return p.nincs; })) o.figy.push ('A szélső keretben lévő belső pillér mellett nincs kire kiváltani: ott az oromfali szerkezetnek kell tartania a főtartót.'); if (o.kiv.length) { var kh = Math.max.apply (null, o.kiv.map (function (q) { return q.h; })), acel = o.vaz === 'acel' || o.vaz === 'racsos'; o.kg = acel ? CnSzelv ('kiv', /^HEB/, kh / 20 * 1000) || CnSzelv ('ger', /^HE|^IPE/, kh / 20 * 1000) || o.pil : CnVb ([Math.min (0.4, o.pil.b), Math.ceil (kh / 12 * 20) / 20]); o.figy.push ('Kihagyott pillér: a főtartót ' + F (kh) + ' m-es kiváltó gerenda tartja (' + o.kg.n + (o.kg.kicsi ? '; kb. ' + Math.ceil (kh * 5) * 10 + ' mm magas kellene, ilyen profil nincs a projektben' : ', becsült') + '). Statikus méretezze, és ott a falpanelt is meg kell támasztani.'); }
}
function CnVan (o, i, s) { return !o.pl.some (function (p) { return p.i === i && p.s === s && p.ki; }); }
// Mezők egy oldalon, az oldal kezdőpontjától mérve: [{ a, b }]; 10 + i: belső fal az i. raszternél, fentről (hátulról) lefelé
function CnMezok (o, old) {
  var t; if (old === 0) t = o.xt.map (function (x) { return x + o.xi; }); else if (old === 2) t = o.xt.map (function (x) { return o.xi - x; }).reverse (); else if (old === 1) t = o.yo.map (function (y) { return y + o.yi; }).reverse (); else t = o.yo.map (function (y) { return o.yi - y; }); var l = t.slice (1).map (function (b, i) { return { a: t[i], b: b, n: i }; }); // kihagyott pillérnél a két mező egybenyílik
  function Ki (j) { if (old === 0) return !CnVan (o, j, 'e'); if (old === 2) return !CnVan (o, o.n - j, 'h'); if (old === 1 || old === 3) { var y = old === 1 ? t[j] - o.yi : o.yi - t[j]; return o.ol.concat (o.pl).some (function (p) { return p.ki && p.i === (old === 1 ? o.n : 0) && Math.abs (p.y - y) < 0.05; }); } return false; }
  for (var j = 1; j < t.length - 1; j++) if (Ki (j)) { var e = l[j - 1]; e.b = l[j].b; l[j] = e; } return l;
}
function CnAlapNyil (o) { return [{ o: 0, m: Math.min (1, o.n - 1), t: 'kapu' }, { o: 1, m: 0, t: 'ajto' }]; }
function CnBelso (o) { return (Cn ().bfal || []).filter (function (i) { return i > 0 && i < o.n; }); }
function CnNyilasok (o) {
  var st = Cn (), be = CnBelso (o); o.mer = { kapu: [CnSz ('kapub', 4.4), CnSz ('kapuh', 5)], ajto: [CnSz ('ajtob', 1), CnSz ('ajtoh', 2.1)], ablak: [CnSz ('ablakb', 2.4), CnSz ('ablakh', 1), CnSz ('ablakp', 1.5)] };
  var foglalt = {}; o.ny = (st.ny || CnAlapNyil (o)).filter (function (q) { return q.o < 10 || be.indexOf (q.o - 10) >= 0; }).map (function (q) {
    var mz = CnMezok (o, q.o)[q.m]; if (!mz || foglalt[q.o + ':' + mz.n]) return null; foglalt[q.o + ':' + mz.n] = 1; var hossz = q.o === 0 || q.o === 2, sz = q.o >= 10 ? 0.1 : (hossz ? o.pil.b : o.ros.b) + (q.t === 'kapu' ? 0.2 : 0.1), hely = mz.b - mz.a - sz, b = o.mer[q.t][0], h = o.mer[q.t][1], alj = q.t === 'ablak' ? o.mer.ablak[2] : 0;
    if (b > hely + 0.005) { if (q.t !== 'ablak') o.figy.push ((q.t === 'kapu' ? 'A kapu' : 'Az ajtó') + ' szélesebb a mező szabad nyílásánál, ezért ott ' + F (hely) + ' m lett.'); b = CnKer (hely); }
    var fent = hossz ? o.hb - 0.1 : o.hb + o.dv - 0.1; if (alj + h > fent) { o.figy.push ({ kapu: 'A kapu', ajto: 'Az ajtó', ablak: 'Az ablak' }[q.t] + ' magasabb a falnál, ezért alacsonyabb lett.'); h = CnKer (fent - alj); }
    return { o: q.o, m: q.m, t: q.t, k: (mz.a + mz.b) / 2, b: b, h: h, alj: alj };
  }).filter (Boolean); var volt = {}; o.figy = o.figy.filter (function (f) { return volt[f] ? false : volt[f] = 1; }); o.be = be;
}
// Szélrács: a két végső mezőben, vagy ha ott kapu, ajtó van, a hozzá legközelebbi szabad mezőben
function CnMerev (o) {
  o.mv = []; if (o.vaz === 'vb') return; var m0 = CnMezok (o, 0), m2 = CnMezok (o, 2); function Szab (i) { return CnVan (o, i, 'e') && CnVan (o, i + 1, 'e') && CnVan (o, i, 'h') && CnVan (o, i + 1, 'h') && !o.ny.some (function (q) { return q.o === 0 && m0[q.m] === m0[i] || q.o === 2 && m2[q.m] === m2[o.n - 1 - i]; }); } var b = 0, j = o.n - 1; while (b < o.n && !Szab (b)) b++; while (j > b && !Szab (j)) j--; if (b < o.n) o.mv.push (b); if (j > b) o.mv.push (j); if (!o.mv.length) o.figy.push ('Minden mezőben nyílás van, a hosszanti szélrácsnak nem maradt hely.'); for (var i = b + 5; o.n > 10 && i < j - 3; i += 5) if (Szab (i)) o.mv.push (i);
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
  m.alap = o.alap === 'lemez' ? 0 : m.pil + m.bel + m.ros;
  var kg = 0, ism = true; if (o.vaz === 'acel' || o.vaz === 'racsos') { van.map (function (p) { return [p.m, CnTet (o, p.y) - o.zpil]; }).concat (ov.map (function (p) { return [p.m, o.zF (p.y) - o.dv + 0.05 - o.zpil]; }), o.kiv.map (function (q) { return [o.kg, q.h]; })).concat (o.vaz === 'acel' ? [[o.ger, (o.n + 1) * m.hger]] : []).forEach (function (x) { var q = CN_KG[(x[0].pr || '').replace (' ', '')]; if (q) kg += q * x[1]; else ism = false; }); m.kg = ism ? kg : 0; }
}
function CnTet (o, y) { // pillér teteje
  var a = o.zF (y - o.pil.h / 2), b = o.zF (y + o.pil.h / 2), szel = Math.abs (Math.abs (y) - o.yp) < 0.01; if (o.vaz === 'racsos' && szel) return Math.min (a, b); return Math.max (a, b) - o.dv;
}

// --- Az elemek a modellbe, saját rendszerben -----------------------------------------------------------------------------------------------------
function CnMint (x, extra) { var o = {}; ['pr', 'ko', 'an', 'b', 'h'].forEach (function (k) { if (x[k]) o[k] = x[k]; }); if (x.v) o.vt = x.v; Object.keys (extra).forEach (function (k) { o[k] = extra[k]; }); return o; }
function CnOldal (o, s, be) { // az oldal vonala a külső síktól be m-re, az óramutatóval ellentétesen
  var x = o.L / 2 - be, y = o.W / 2 - be; return [[[-x, -y], [x, -y]], [[x, -y], [x, y]], [[x, y], [-x, y]], [[-x, y], [-x, -y]]][s];
}
function CnRacsTarto (o, x, f, l, ku) { // rácsos tartó egy tetőfélen: övek, oszlopok, rácsrudak
  var c = o.ov.h, ya = f.y0 + f.s * o.pil.h, yb = f.y1 - (o.teto === 'fel' ? o.pil.h : 0), D = Math.abs (yb - ya), k = Math.max (2, Math.round (D / Math.max (1.3, o.dv * 1.1))), fz = function (y) { return o.zF (y) - c / 2 / o.co; }, lz = function (y) { return o.zF (y) - o.dv + c / 2 / o.co; };
  function R (y1, z1, y2, z2) { l.push (CnMint (o.ov, { t: 'rud', a: [x, y1, z1], v: [x, y2, z2], fo: 'acel', sz: 't', id: 'CS-RT', ku: ku + '.' + db++ })); } var db = 0; R (ya, fz (ya), yb, fz (yb)); R (ya, lz (ya), yb, lz (yb));
  for (var i = 0; i < k; i++) { var a = ya + (yb - ya) / k * i, b = ya + (yb - ya) / k * (i + 1); if (i % 2) R (a, lz (a), b, fz (b)); else R (a, fz (a), b, lz (b)); }
}
function CnElemek (o) {
  var l = [], acel = o.vaz !== 'vb', fpil = o.vaz === 'acel' || o.vaz === 'racsos' ? 'acel' : 'pil', fger = o.vaz === 'acel' || o.vaz === 'racsos' ? 'acel' : 'ger', beton = CnAny ('alap'), y1 = o.yi, R = 3.6;
  // raszter: számok balról jobbra, betűk hátulról előre
  o.xt.forEach (function (x, i) { l.push ({ t: 'racs', a: [x, y1 + R], v: [x, -y1 - R], nev: String (i + 1), fo: 'racs', sz: 'a', ku: 'R' + (i + 1) }); }); o.yo.forEach (function (y, i) { l.push ({ t: 'racs', a: [o.xi + R, y], v: [-o.xi - R, y], nev: String.fromCharCode (65 + i), fo: 'racs', sz: 'a', ku: 'R' + String.fromCharCode (65 + i) }); });
  // pillérek, tartók
  o.pl.forEach (function (p) { if (!p.ki) l.push (CnMint (p.m, { t: 'pil', x: p.x, y: p.y, z0: o.zpil, z1: CnTet (o, p.y), f: 0, fo: fpil, sz: 'f', id: p.s.length > 1 ? 'CS-P2' : 'CS-P1', ku: p.k })); });
  o.kiv.forEach (function (q) { var z = CnTet (o, q.y) - (o.vaz === 'racsos' && q.s.length === 1 ? o.dv : 0) - o.kg.h / 2; l.push (CnMint (o.kg, { t: 'rud', a: [o.xt[q.a], q.y, z], v: [o.xt[q.b], q.y, z], fo: fger, sz: 'f', id: 'CS-G2', ku: 'KG' + q.s + q.a })); });
  o.xt.forEach (function (x, i) {
    if (o.vaz === 'racsos') o.felek.forEach (function (f, k) { CnRacsTarto (o, x, f, l, 'RT' + i + '.' + k); }); else o.felek.forEach (function (f, k) { l.push (CnMint (o.ger, { t: 'rud', a: [x, f.y0, o.zF (f.y0) - o.dv / 2], v: [x, f.y1, o.zF (f.y1) - o.dv / 2], fo: fger, sz: 't', id: 'CS-G1', ku: 'G' + i + '.' + k })); });
  });
  o.ol.forEach (function (p) { if (!p.ki) l.push (CnMint (p.m, { t: 'pil', x: p.x, y: p.y, z0: o.zpil, z1: o.zF (p.y) - o.dv + (o.vaz === 'racsos' ? 0 : 0.05), f: Math.PI / 2, fo: fpil, sz: 'f', id: 'CS-P3', ku: p.k })); });
  if (o.sz) o.felek.forEach (function (f, k) { f.sz.forEach (function (y, j) { l.push (CnMint (o.sz, { t: 'rud', a: [-o.xi, y, o.zF (y) + o.hs / 2], v: [o.xi, y, o.zF (y) + o.hs / 2], pf: -f.s * o.al, fo: 'acel', sz: 't', id: 'CS-SZ1', ku: 'SZ' + k + '.' + j })); }); });
  // szélrács
  var mdb = 0, mke = ''; function Sz (a, b) { l.push ({ t: 'rud', a: a, v: b, an: CnAny ('acel'), b: 0.03, h: 0.03, kor: 1, fo: 'acel', sz: 'f', id: 'CS-M1', ku: mke + mdb++ }); }
  if (acel) o.mv.forEach (function (i) {
    mke = 'M' + i + '.'; mdb = 0;
    var a = o.xt[i], b = o.xt[i + 1]; [-1, 1].forEach (function (s) { var y = s * (o.yi - 0.05), z = CnTet (o, s * o.yp) - 0.15; Sz ([a, y, 0.15], [b, y, z]); Sz ([a, y, z], [b, y, 0.15]); });
    o.felek.forEach (function (f) { var k = Math.max (1, Math.round (Math.abs (f.y1 - f.y0) / 5)); for (var j = 0; j < k; j++) { var p = f.y0 + (f.y1 - f.y0) / k * j, q = f.y0 + (f.y1 - f.y0) / k * (j + 1), zp = o.zF (p) - 0.03, zq = o.zF (q) - 0.03; Sz ([a, p, zp], [b, q, zq]); Sz ([a, q, zq], [b, p, zp]); } });
  });
  // alapok
  function Lap (cx, cy, sx, sy, zf, za, id, ku) { l.push ({ t: 'lem', p: [[cx - sx / 2, cy - sy / 2], [cx + sx / 2, cy - sy / 2], [cx + sx / 2, cy + sy / 2], [cx - sx / 2, cy + sy / 2]], z: zf, vt: zf - za, an: beton, fo: 'alap', sz: 'a', id: id, ku: ku }); }
  if (o.alap === 'lemez') Lap (0, 0, o.L - 0.04, o.W - 0.04, -0.25, Math.min (-0.6, o.zal), 'CS-A1', 'AL');
  else CnAlapok (o).forEach (function (a) { if (o.alap === 'kehely') { Lap (a.x, a.y, a.sx, a.sy, o.zal + 0.5, o.zal, a.id, 'A' + a.k); Lap (a.cx, a.cy, Math.max (1, o.pil.b + 0.6), Math.max (1, o.pil.h + 0.6), -0.2, o.zal + 0.5, a.id + 'k', 'AK' + a.k); } else Lap (a.x, a.y, a.sx, a.sy, -0.2, o.zal, a.id, 'A' + a.k); });
  if (o.alap === 'sav' && o.zal < o.fagy - 0.05) { var kx = o.L / 2 + 0.2, ky = o.W / 2 + 0.2, bx = o.L / 2 - 0.6, by = o.W / 2 - 0.6; l.push ({ t: 'lem', p: [[-kx, -ky], [kx, -ky], [kx, ky], [-kx, ky]], ly: [[[-bx, -by], [-bx, by], [bx, by], [bx, -by]]], z: o.fagy, vt: o.fagy - o.zal, an: beton, fo: 'sav', sz: 'a', id: 'CS-A3', ku: 'AS' }); }
  // fagykizáró, lábazati gerenda; kapunál, ajtónál a padlóig
  var za = o.alap === 'lemez' ? -0.25 : o.fagy, zl = o.lab + 0.05, bb = o.labg ? -Math.min (0, o.labg.x0) : 0.32 - o.v;
  [0, 1, 2, 3].forEach (function (s) {
    var nyl = o.ny.filter (function (q) { return q.o === s && q.alj < zl; }).sort (function (a, b) { return a.k - b.k; }), be = o.labg ? o.v : 0.32, e = CnOldal (o, s, be), h = Tav (e[0], e[1]), elt = o.v - be, t0 = 0, ldb = 0; // elt: a mezők mérése a belső síkon kezdődik
    function Darab (a, b, zf, kapu) { if (b - a < 0.05) return; var P = function (t) { return [e[0][0] + (e[1][0] - e[0][0]) * t / h, e[0][1] + (e[1][1] - e[0][1]) * t / h]; }; if (o.labg && !kapu) l.push (CnMint (o.labg, { t: 'fal', a: P (a), v: P (b), tuk: 1, z0: za, z1: zf, fo: 'lab', sz: 'a', id: 'CS-L1', ku: 'L' + s + '.' + ldb++ })); else { var u = o.labg ? CnEltol (P (a), P (b), 0.32 - o.v) : [P (a), P (b)]; l.push ({ t: 'fal', a: u[1], v: u[0], an: beton, vt: 0.3, z0: za, z1: zf, fo: 'lab', sz: 'a', id: 'CS-L2', ku: 'L' + s + '.' + ldb++ }); } }
    nyl.forEach (function (q) { var a = q.k - q.b / 2 + elt, b = q.k + q.b / 2 + elt; Darab (t0, a, zl); Darab (a, b, -0.02, 1); t0 = b; }); Darab (t0, h, zl);
  });
  l.push (CnMint (o.padlo, { t: 'lem', p: [[-o.xi + bb, -o.yi + bb], [o.xi - bb, -o.yi + bb], [o.xi - bb, o.yi - bb], [-o.xi + bb, o.yi - bb]], z: 0, vt: o.padlo.v || 0.2, fo: 'padlo', sz: 'f', id: 'CS-PD1', ku: 'PD' }));
  // tető; a felülvilágító helyén kivágva
  var tetok = []; o.felek.forEach (function (f, k) {
    var x = o.att ? o.xi : o.L / 2, fl = o.fl.filter (function (q) { return q.f === k; }), p = [[-x, f.e], [x, f.e], [x, f.g], [-x, f.g]], ly = [];
    if (o.fv === 'gerinc' && fl[0]) p = [[-x, f.e], [x, f.e], [x, f.g], [fl[0].x1, f.g], [fl[0].x1, fl[0].y0], [fl[0].x0, fl[0].y0], [fl[0].x0, f.g], [-x, f.g]]; else ly = fl.map (function (q) { return [[q.x0, q.y0], [q.x0, q.y1], [q.x1, q.y1], [q.x1, q.y0]]; });
    function Alap (e) { return f.s > 0 ? [[-x, e], [x, e]] : [[x, e], [-x, e]]; } var b = Alap (f.e); tetok.push (l.length); l.push (CnMint (o.heja, { t: 'teto', p: p, ly: ly, a: b[0], v: b[1], z: o.zT (f.e), fok: o.al, fo: o.att ? 'lapos' : 'teto', sz: 't', id: 'CS-T1', ku: 'T' + k }));
    var mb = CnPolik (), em = o.fv === 'sav' ? 0 : 0.2; fl.forEach (function (q, j) { var c = Alap (q.y0); l.push (CnMint (mb.sz || o.heja, { t: 'teto', p: [[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]], a: c[0], v: c[1], z: o.zT (q.y0) + em, fok: o.al, fe: mb.fe, fo: 'fv', sz: 't', id: 'CS-FV1', ku: 'FV' + k + '.' + j })); });
  });
  // külső falak nyílásokkal
  [0, 1, 2, 3].forEach (function (s) {
    var e = CnOldal (o, s, o.v), h = Tav (e[0], e[1]), prof = !!o.kf.pr, kf = o.kf, orom = s % 2 === 1, magas = orom || o.teto === 'fel' && s === 2; if (prof && orom) { var op = ((cnAll.k || {}).profil || []).filter (function (p) { return p.f && p.n === kf.n + ' oromfal'; })[0]; if (op) kf = { pr: op.n }; }
    var z1 = o.att ? o.zatt : magas ? Math.max (o.zT (o.ytet), o.zT (o.W / 2)) + 0.3 : o.zT (-o.W / 2);
    l.push (CnMint (kf, { t: 'fal', a: e[prof ? 0 : 1], v: e[prof ? 1 : 0], tuk: 1, vt: o.v, z0: o.lab, z1: z1, vag: !o.att && magas ? tetok : [], ny: o.ny.filter (function (q) { return q.o === s; }).map (function (q) { return CnNyilEl (q, o.lab, prof ? q.k : h - q.k); }), fo: 'fal', sz: 'f', id: orom ? 'CS-F2' : 'CS-F1', ku: 'F' + s }));
  });
  // kapukeret zártszelvényből
  if (fpil === 'acel') { var ov = CnValasztott ('ov') || { an: CnAny ('acel') }; ov = { pr: ov.pr, an: ov.an, b: ov.b > 0.01 ? ov.b : 0.1, h: ov.h > 0.01 ? ov.h : 0.1 }; o.ny.filter (function (q) { return q.o < 4 && q.t === 'kapu'; }).forEach (function (q) { var e = CnOldal (o, q.o, o.v + ov.h / 2 + 0.005), i = q.o % 2, sg = q.o < 2 ? 1 : -1, P = function (t) { var c = -(i ? o.yi : o.xi) + t; return i ? [e[0][0], sg * c] : [sg * c, e[0][1]]; }, a = P (q.k - q.b / 2 - ov.b / 2), b = P (q.k + q.b / 2 + ov.b / 2); [a, b].forEach (function (p, j) { l.push (CnMint (ov, { t: 'pil', x: p[0], y: p[1], z0: -0.2, z1: q.h, f: 0, fo: 'acel', sz: 'f', id: 'CS-K1', ku: 'K' + q.o + '.' + q.m + '.' + j })); }); l.push (CnMint (ov, { t: 'rud', a: [a[0], a[1], q.h + ov.h / 2], v: [b[0], b[1], q.h + ov.h / 2], fo: 'acel', sz: 'f', id: 'CS-K1', ku: 'K' + q.o + '.' + q.m + '.2' })); }); }
  // takarólizéna a tengelyekben és a sarkokon, ha van ilyen profil
  var lz = (cnAll.k || {}).profil || [], la = lz.filter (function (p) { return p.o && /takaróliz[áé]na.*ált/i.test (p.n); })[0], ls = lz.filter (function (p) { return p.o && /takaróliz[áé]na.*sarok/i.test (p.n); })[0]; if (la && o.kf.pr && CnX ('liz', 'igen') === 'igen') {
    var K = function (x, y, z1, f, p, ku) { l.push ({ t: 'pil', x: x, y: y, z0: o.lab, z1: z1, f: f, pr: p.n, b: p.x1 - p.x0, h: p.h, fo: 'fal', sz: 'f', id: 'CS-TL', ku: 'TL' + ku }); }, kx = o.L / 2 - 0.0025, ky = o.W / 2 - 0.005, ze = o.att ? o.zatt : o.zT (-o.W / 2), zh = o.att ? o.zatt : o.zT (o.W / 2), Nyil = function (s, t) { return o.ny.some (function (q) { return q.o === s && Math.abs (t - q.k) < q.b / 2 + 0.12; }); };
    o.xt.slice (1, -1).forEach (function (x, i) { if (!Nyil (0, x + o.xi) && CnVan (o, i + 1, 'e')) K (x, -ky, ze, Math.PI, la, '0.' + i); if (!Nyil (2, o.xi - x) && CnVan (o, i + 1, 'h')) K (x, ky, zh, 0, la, '2.' + i); }); o.yo.slice (1, -1).forEach (function (y, i) { var z = o.att ? o.zatt : o.zT (y); if (!Nyil (1, y + o.yi)) K (kx, y, z, -Math.PI / 2, la, '1.' + i); if (!Nyil (3, o.yi - y)) K (-kx, y, z, Math.PI / 2, la, '3.' + i); });
    if (ls) [[-1, 1, 0], [-1, -1, Math.PI / 2], [1, -1, Math.PI], [1, 1, -Math.PI / 2]].forEach (function (q, i) { K (q[0] * kx, q[1] * ky, q[1] > 0 ? zh : ze, q[2], ls, 's' + i); });
  }
  // belső falak a tető alsó síkjáig
  o.be.forEach (function (i) { var x = o.xt[i] + o.pil.b / 2 + 0.03 + (o.bf.pr ? Math.max (0, -o.bf.x0) : 0), a = [x, o.yi], b = [x, -o.yi]; // jobbra eső fal: profilosnál hátulról előre tükrözés nélkül, rétegrendesnél is balra van a fal
    l.push (CnMint (o.bf, { t: 'fal', a: a, v: b, tuk: 0, vt: o.bv, z0: 0, z1: Math.max (o.zT (o.ytet), o.zT (o.yi)) + 0.3, vag: tetok, ny: o.ny.filter (function (q) { return q.o === 10 + i; }).map (function (q) { return CnNyilEl (q, 0, q.k); }), fo: 'bf', sz: 'f', id: 'CS-F3', ku: 'BF' + (i + 1) })); });
  return l;
}
function CnEltol (a, b, d) { var h = Tav (a, b), nx = -(b[1] - a[1]) / h * d, ny = (b[0] - a[0]) / h * d; return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]]; } // balra (befelé)
function CnNyilEl (q, falalj, hol) { return { ajto: q.t === 'ablak' ? 0 : 1, kedv: CnKedv (q.t).n, hol: CnKer (hol, 1000), b: q.b, h: q.h, alj: CnKer (q.alj - falalj, 1000) }; }
function CnPolik () { var K = cnAll.k || {}, r = (K.reteg || []).filter (function (x) { return x.t && /polikarb/i.test (x.n); })[0], f = (K.fel || []); return { sz: r ? { ko: r.n, v: r.v } : null, fe: r ? '' : f.filter (function (n) { return /polikarb/i.test (n); })[0] || f[0] || '' }; }
function CnAlapok (o) { // [{ x, y: az alap közepe, cx, cy: a pilléré, sx, sy, id }]
  var l = [], a = o.am, ki = o.alap === 'kehely' ? 0 : o.alap === 'sav' ? 0.1 : 0.3, sa = o.alap === 'sav' ? [Math.max (0.8, a[0]), 1.2] : a, bb = Math.max (1.4, a[1] * 0.85);
  o.pl.concat (o.ol).forEach (function (p) { if (p.ki) return; var s = p.y > 0 ? 1 : -1; l.push (p.s === 'o' ? { x: p.x, y: p.y, sx: sa[1], sy: sa[0], id: 'CS-A2' } : p.s.length > 1 ? { x: p.x, y: p.y, sx: bb, sy: bb, id: 'CS-A2' } : { x: p.x, y: p.y + s * ki, sx: sa[0], sy: sa[1], id: 'CS-A1' }); var u = l[l.length - 1]; u.cx = p.x; u.cy = p.y; u.k = p.k; u.i = p.i; u.o = p.s === 'o'; }); return l;
}
// A saját rendszerből a projektbe: elforgatás, eltolás, szint, fólia
var CN_FOL = { racs: [/raszter/i, /tengely|háló/i], alap: [/pontalap/i, /alapoz|alap/i], sav: [/sávalap/i, /pontalap/i], lab: [/lábazati gerenda/i, /talpgerenda/i, /lábazat/i], padlo: [/aljzatbeton/i, /padló/i], acel: [/acél tartó/i, /pillér/i], pil: [/pillér-szerk/i, /pillér/i], ger: [/gerenda-szerk/i, /gerenda/i], fal: [/külső határ/i, /külső fal/i], bf: [/belső határ/i, /belső fal/i], teto: [/magastető héj/i, /tető.*héj/i, /tető/i], lapos: [/lapostető/i, /tető/i], fv: [/tető kieg/i, /tető/i] };
function CnFolia (k, l) { var ki = ''; CN_FOL[k].some (function (re) { var j = l.filter (function (x) { return re.test (x.n) && !/-----|külső modul|toll_sz|régi|másolat/i.test (x.n); }); j = j.filter (function (x) { return !x.r && !x.z; })[0] || j[0]; return j ? ki = j.n : ''; }); return ki; }
function CnVilag (o, l, foliak) {
  var st = Cn (), f = CnSz ('forg', 0) * Math.PI / 180, co = Math.cos (f), si = Math.sin (f), x0 = CnSz ('x0', 0), y0 = CnSz ('y0', 0), sajat = FkNev ('csarnok'), szi = ((cnAll.k || {}).szint || []), R = function (n) { return Math.round (n * 1e5) / 1e5; };
  function P (p) { return [R (x0 + p[0] * co - p[1] * si), R (y0 + p[0] * si + p[1] * co)].concat (p.length > 2 ? [R (p[2])] : []); }
  function Szint (felt, alap) { var j = szi.filter (felt); return j.length ? j.sort (function (a, b) { return Math.abs (a.z - alap) - Math.abs (b.z - alap); })[0].i : null; } var fsz = Szint (function () { return true; }, 0); if (fsz == null) fsz = 0; var zf = (szi.filter (function (s) { return s.i === fsz; })[0] || { z: 0 }).z, a = Szint (function (s) { return s.i < fsz && s.z > -4.5 && !/terep/i.test (s.n || ''); }, -1), t = Szint (function (s) { return s.i > fsz && s.z > zf + 2 && s.z <= o.hb + o.dv + 0.4; }, 99), sz = { f: fsz, a: a == null ? fsz : a, t: t == null ? fsz : t };
  return l.map (function (e) { var n = {}; Object.keys (e).forEach (function (k) { n[k] = e[k]; }); ['a', 'v'].forEach (function (k) { if (e[k]) n[k] = P (e[k]); }); if (e.p) n.p = e.p.map (P); if (e.ly) n.ly = e.ly.map (function (g) { return g.map (P); }); if (e.t === 'pil') { var q = P ([e.x, e.y]); n.x = q[0]; n.y = q[1]; n.f = R (e.f + f); n.z0 = R (e.z0); n.z1 = R (e.z1); } n.sz = sz[e.sz]; n.fo = sajat || CnFolia (e.fo, foliak); return n; });
}
// --- Kézzel módosított elemek: frissítéskor a helyükön maradnak, hacsak nem kéred a cserét. doc: kulcs, belyeg: az utolsó létrehozás; csere, vissza: { kulcs: 1 }
function CnAllapotKer (mindig) {
  if (!window.MLE.CsarnokAllapot || !Cn ().volt || !mindig && (cnAll.allFut || Date.now () - (cnAll.allIdo || 0) < 4000)) return Promise.resolve (cnAll.all); cnAll.allFut = true;
  return window.MLE.CsarnokAllapot ('').then (function (j) { var volt = JSON.stringify (cnAll.all); cnAll.all = j && j[0] !== '#' ? JSON.parse (j) : null; if (!mindig && akt === 'csarnok' && volt !== JSON.stringify (cnAll.all)) setTimeout (SzerkRajz, 0); }).catch (function () { cnAll.all = null; }).then (function () { cnAll.allFut = false; cnAll.allIdo = Date.now (); return cnAll.all; });
}
function CnKezi (kulcsok) { // [{ k, nev, mi, g, sz, torolt, csere: a program szerinti kell, arva: a mostani csarnokban nincs ilyen elem }]
  var A = cnAll.all, st = Cn (), l = []; if (!A || !A.ossz) return l; var van = {}, most = {}; A.k.forEach (function (k) { van[k] = 1; }); kulcsok.forEach (function (k) { most[k] = 1; });
  A.m.forEach (function (m) { l.push ({ k: m.k, nev: CnKulcsNev (m.k), mi: CnMiValt (m.r, m.u), g: m.g, sz: m.sz, csere: (st.csere || {})[m.k] ? 1 : 0, arva: most[m.k] ? 0 : 1 }); });
  if (st.belyeg && A.belyeg === st.belyeg) (st.kulcs || []).forEach (function (k) { if (!van[k] && most[k]) l.push ({ k: k, nev: CnKulcsNev (k), mi: 'törölve', torolt: 1, csere: (st.vissza || {})[k] ? 1 : 0 }); }); return l;
}
function CnKulcsNev (k) {
  var O = { h: 'hátsó', e: 'elülső' }, old = ['elöl', 'jobb oldal', 'hátul', 'bal oldal'], m; function P (q) { var x = /^P(\d+)(h|e|b\d+)$/.exec (q); if (x) return (+x[1] + 1) + '. tengely, ' + (O[x[2]] || 'belső ' + x[2].slice (1)); x = /^O([bj])(\d+)$/.exec (q); return x ? (x[1] === 'b' ? 'bal' : 'jobb') + ' oromfal, ' + x[2] + '.' : q; }
  if (/^P\d/.test (k)) return 'Pillér, ' + P (k); if (/^O/.test (k)) return 'Oromfali oszlop, ' + P (k); if (m = /^AK?([PO].*)$/.exec (k)) return 'Alap, ' + P (m[1]); if (m = /^G(\d+)/.exec (k)) return 'Főtartó, ' + (+m[1] + 1) + '. tengely'; if (m = /^RT(\d+)/.exec (k)) return 'Rácsos tartó rúdja, ' + (+m[1] + 1) + '. tengely'; if (m = /^F(\d)$/.exec (k)) return 'Külső fal, ' + old[+m[1]]; if (m = /^L(\d)/.exec (k)) return 'Lábazat, ' + old[+m[1]]; if (m = /^BF(\d+)/.exec (k)) return 'Belső fal, ' + m[1] + '. tengely'; if (m = /^M(\d+)/.exec (k)) return 'Szélrács, ' + (+m[1] + 1) + '. mező'; if (m = /^R(\w+)$/.exec (k)) return 'Raszter, ' + m[1];
  var N = { KG: 'Kiváltó gerenda', SZ: 'Szelemen', AL: 'Lemezalap', AS: 'Sávalap', PD: 'Padló', T: 'Tetősík', FV: 'Felülvilágító', K: 'Kapukeret', TL: 'Takarólizéna' }; m = /^[A-Z]+/.exec (k); return N[m && m[0]] || k;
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
  if (!window.MLE.CsarnokEpit) return Promise.reject (new Error ('A bővítmény régebbi, frissítsd.')); var o = CnTerv (), st = Cn (), l, kez, bely = String (Date.now ()); if (o.baj) return Promise.reject (new Error (o.baj)); cnAll.jo = ''; l = CnElemek (o); var kulcs = l.map (function (e) { return e.ku; });
  return CnAllapotKer (true).then (function () { return window.MLE.Foliak ? window.MLE.Foliak ('') : '[]'; }).then (function (j) {
    kez = CnKezi (kulcs); var ki = {}; kez.forEach (function (x) { if (x.torolt && !x.csere) ki[x.k] = 1; }); st.torolt = Object.keys (ki); // a kézzel törölt elem helye üres marad a listában, így a hivatkozások nem csúsznak el
    return window.MLE.CsarnokEpit (projekt + '\n' + JSON.stringify ({ belyeg: bely, csere: kez.filter (function (x) { return !x.torolt && x.csere; }).map (function (x) { return x.k; }), l: CnVilag (o, l, JSON.parse (j)).map (function (e) { return ki[e.ku] ? null : e; }) }));
  }).then (function (v) {
    if (!v || v[0] === '#') { var h = (v || '').split ('|'); throw new Error ((CN_HIBA[h[0]] || 'A csarnok nem készült el.') + (h[1] ? ' (hibakód: ' + h[1] + ')' : '')); } v = JSON.parse (v); st.volt = 1; st.belyeg = bely; st.kulcs = v.kesz.concat (v.marad, st.torolt); var tor = st.torolt.length; delete st.torolt; delete st.csere; delete st.vissza;
    cnAll.jo = 'A csarnok a modellben: ' + v.db + ' elem' + (v.nyil ? ', ' + v.nyil + ' nyílászáró' : '') + (v.torolt ? ', az előző ' + v.torolt + ' eleme lecserélve' : '') + '.' + (v.marad.length ? ' ' + v.marad.length + ' kézzel módosított elem a helyén maradt.' : '') + (tor ? ' ' + tor + ' kézzel törölt elem nem került vissza.' : '') + (v.reteg.length ? ' Fóliák: ' + v.reteg.map (function (n) { return /[a-z]/i.test (n) ? n.replace (/\.[A-Z0-9]{2,5}$/, '') : 'az Archicad saját fóliája'; }).join (', ') + '.' : '') + (v.maradt ? ' ' + v.maradt + ' korábbi elem rejtett vagy zárolt fólián maradt.' : '');
    cnAll.uz = (v.helyett.length ? 'Rejtett vagy zárolt fólia, ezért az Archicad saját fóliájára került: ' + v.helyett.join (', ') + '. ' : '') + (v.hiba ? 'Nem jött létre: ' + v.rossz.map (function (r) { return r.n + ' ' + (CN_TIPUS[r.t] || r.t) + ' (hibakód: ' + r.kod + ')'; }).join (', ') + '.' : ''); Valtozas (true); return CnAllapotKer (true);
  }).then (function () { if (akt === 'csarnok') SzerkRajz (); });
}

// --- Rajzok: r = AvTabla, (dx, dy) az eltolás -------------------------------------------------------------------------------------------------------
var CN_ACEL = [70, 78, 88], CN_FAL = [196, 200, 204], CN_BETON = [214, 210, 200], CN_KEK = [90, 150, 190];
function CnTeglalap (x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
function CnRaszterRajz (r, o, dx, dy, felir) { // tengelyek, körök, méretláncok; vissza: a befoglaló
  var mm = r.mm, k = 3.4 * mm, X = o.L / 2 + 14 * mm, Y = o.W / 2 + 14 * mm, sz = [120, 120, 120];
  o.xt.forEach (function (x, i) { r.Vo ([[dx + x, dy - o.W / 2 - 3 * mm], [dx + x, dy + Y + 3 * mm]], 0.09, { sz: sz, szagg: 1 }); r.Kor ([dx + x, dy + Y + 3 * mm + k], 3.4, 0.18); r.Sz (dx + x, dy + Y + 3 * mm + k, String (i + 1), 2.6, { f: 1 }); });
  o.yo.forEach (function (y, i) { r.Vo ([[dx - X - 3 * mm, dy + y], [dx + o.L / 2 + 3 * mm, dy + y]], 0.09, { sz: sz, szagg: 1 }); r.Kor ([dx - X - 3 * mm - k, dy + y], 3.4, 0.18); r.Sz (dx - X - 3 * mm - k, dy + y, String.fromCharCode (65 + i), 2.6, { f: 1 }); });
  function Lanc (l, y) { for (var i = 1; i < l.length; i++) if (l[i] - l[i - 1] > 0.02) r.Meret ([dx + l[i - 1], y], [dx + l[i], y], F (l[i] - l[i - 1])); } Lanc (o.xt, dy + o.W / 2 + 5.5 * mm); Lanc ([-o.L / 2, o.L / 2], dy + o.W / 2 + 11 * mm);
  function LancY (l, x) { for (var i = 1; i < l.length; i++) if (l[i] - l[i - 1] > 0.02) r.Meret ([x, dy + l[i - 1]], [x, dy + l[i]], F (l[i] - l[i - 1])); } LancY (o.yo.slice ().reverse (), dx - o.L / 2 - 5.5 * mm); LancY ([-o.W / 2, o.W / 2], dx - o.L / 2 - 11 * mm);
  if (felir) r.Sz (dx - X - 9 * mm, dy + Y + 14 * mm, felir, 3.2, { h: 'b', f: 1 }); return [dx - X - 11 * mm, dy - o.W / 2 - 6 * mm, dx + o.L / 2 + 6 * mm, dy + Y + (felir ? 17 : 11) * mm];
}
function CnPont (o, s, t, be) { // az oldal t helyén, a belső síktól befelé be
  return s === 0 ? [-o.xi + t, -o.yi + be] : s === 1 ? [o.xi - be, -o.yi + t] : s === 2 ? [o.xi - t, o.yi - be] : s === 3 ? [-o.xi + be, o.yi - t] : [o.xt[s - 10] + o.pil.b / 2 + 0.03 + be, o.yi - t];
}
function CnAlaprajz (r, o, dx, dy, felir) {
  var mm = r.mm, D = function (p) { return [dx + p[0], dy + p[1]]; }, lt = CnRaszterRajz (r, o, dx, dy, felir);
  o.fl.forEach (function (q) { r.Folt ([CnTeglalap (q.x0, q.y0, q.x1, q.y1).map (D)], [226, 238, 246]); r.Zart (CnTeglalap (q.x0, q.y0, q.x1, q.y1).map (D), 0.1, { sz: CN_KEK, szagg: 1 }); });
  o.mv.forEach (function (i) { o.felek.forEach (function (f) { var k = Math.max (1, Math.round (Math.abs (f.y1 - f.y0) / 5)); for (var j = 0; j < k; j++) { var p = f.y0 + (f.y1 - f.y0) / k * j, q = f.y0 + (f.y1 - f.y0) / k * (j + 1); r.Vo ([D ([o.xt[i], p]), D ([o.xt[i + 1], q])], 0.09, { sz: [150, 150, 150], szagg: 1 }); r.Vo ([D ([o.xt[i], q]), D ([o.xt[i + 1], p])], 0.09, { sz: [150, 150, 150], szagg: 1 }); } }); });
  if (o.teto !== 'fel') r.Vo ([D ([-o.L / 2, 0]), D ([o.L / 2, 0])], 0.18, { sz: [160, 60, 60], szagg: 1 });
  // falak a nyílások között
  [0, 1, 2, 3].concat (o.be.map (function (i) { return 10 + i; })).forEach (function (s) {
    var h = s % 2 && s < 10 || s >= 10 ? 2 * o.yi : 2 * o.xi, v = s >= 10 ? -o.bv : o.v, tul = s >= 10 ? 0 : s % 2 ? 0 : o.v, t = -tul, l = o.ny.filter (function (q) { return q.o === s; }).sort (function (a, b) { return a.k - b.k; }), P = function (t, be) { return D (CnPont (o, s, t, be)); };
    function Da (a, b) { if (b - a < 0.01) return; var g = [P (a, 0), P (b, 0), P (b, -v), P (a, -v)]; r.Folt ([g], s >= 10 ? [222, 222, 214] : CN_FAL); r.Zart (g, 0.25); }
    l.forEach (function (q) {
      var a = q.k - q.b / 2, b = q.k + q.b / 2; Da (t, a); t = b;
      if (q.t === 'ablak') { r.Zart ([P (a, 0), P (b, 0), P (b, -v), P (a, -v)], 0.13); r.Vo ([P (a, -v / 2), P (b, -v / 2)], 0.13, { sz: CN_KEK }); }
      else if (q.t === 'kapu') { r.Vo ([P (a, 0.02), P (b, 0.02)], 0.35, { sz: CN_ACEL }); r.Vo ([P (a, -v), P (b, -v)], 0.1); }
      else { var iv = []; for (var i = 0; i <= 8; i++) iv.push (P (a + q.b * Math.cos (i * Math.PI / 16), q.b * Math.sin (i * Math.PI / 16) - v)); r.Vo ([P (a, -v), iv[8]], 0.25); r.Vo (iv, 0.1); }
      var c = P (q.k, q.t === 'ajto' ? q.b + 1.6 * mm : 2.4 * mm), all = s % 2 === 1 || s >= 10; r.Sz (c[0], c[1], { kapu: 'kapu ', ajto: 'ajtó ', ablak: 'ablak ' }[q.t] + F (q.b) + ' × ' + F (q.h), 1.8, { hat: 1, r: all ? 90 : 0 });
    }); Da (t, h + tul);
  });
  function Szelv (x, y, b, h, f, an) { var g = f ? CnTeglalap (x - h / 2, y - b / 2, x + h / 2, y + b / 2) : CnTeglalap (x - b / 2, y - h / 2, x + b / 2, y + h / 2); r.Folt ([g.map (D)], an ? [150, 146, 136] : CN_ACEL); r.Zart (g.map (D), 0.18); }
  var be = o.vaz === 'vb' || o.vaz === 'fa'; o.kiv.forEach (function (q) { var w = Math.max (0.1, o.kg.b / 2); r.Zart (CnTeglalap (o.xt[q.a], q.y - w, o.xt[q.b], q.y + w).map (D), 0.13, { sz: [160, 60, 60], szagg: 1 }); r.Sz (dx + (o.xt[q.a] + o.xt[q.b]) / 2, dy + q.y + (q.y > 0.1 ? -1 : 1) * 4.6 * mm, 'kiváltó ' + o.kg.n, 1.7, { hat: 1, sz: [160, 60, 60] }); });
  o.pl.concat (o.ol).forEach (function (p) { if (p.ki) { var w = 0.9 * mm; r.Vo ([D ([p.x - w, p.y - w]), D ([p.x + w, p.y + w])], 0.2, { sz: [160, 60, 60] }); r.Vo ([D ([p.x - w, p.y + w]), D ([p.x + w, p.y - w])], 0.2, { sz: [160, 60, 60] }); } else Szelv (p.x, p.y, p.m.b, p.m.h, p.s === 'o', be); });
  var ko = o.n > 4 ? (o.xt[Math.floor (o.n / 2)] + o.xt[Math.floor (o.n / 2) + 1]) / 2 : 0, yk = o.teto === 'fel' || o.fv === 'gerinc' ? -o.yi * 0.45 : o.yi * 0.07 + 2.5 * mm; r.Sz (dx + ko, dy + yk + 1.7 * mm, 'Csarnok', 3, { f: 1, hat: 1 }); r.Sz (dx + ko, dy + yk - 2 * mm, F (o.m.ha) + ' m²', 2.4, { hat: 1 });
  o.felek.forEach (function (f) { var x = dx + (o.xt[0] + o.xt[1]) / 2, y = dy + (f.y0 * 0.72 + f.y1 * 0.28), s = f.s * 6 * mm; r.Vo ([[x, y + s], [x, y]], 0.18); r.Vo ([[x - 0.8 * mm, y + f.s * 1.6 * mm], [x, y], [x + 0.8 * mm, y + f.s * 1.6 * mm]], 0.18); r.Sz (x + 1.6 * mm, y + s / 2, F (o.fok, o.fok % 1 ? 1 : 0) + '°', 1.9, { h: 'b', hat: 1 }); }); return lt;
}
function CnSzint (r, x, y, s, jobb) { var mm = r.mm, i = jobb ? 1 : -1; r.Vo ([[x, y], [x + i * 12 * mm, y]], 0.1); r.Folt ([[[x + i * 2 * mm, y], [x + i * 1 * mm, y + 1.7 * mm], [x + i * 3 * mm, y + 1.7 * mm]]], AV_FEK); r.Sz (x + i * 7.9 * mm, y + 1.5 * mm, s, 1.9); }
function CnJel (z) { return (Math.abs (z) < 0.005 ? '±' : z > 0 ? '+' : '−') + F (Math.abs (z)); }
function CnMetszet (r, o, dx, dy, felir) { // keresztmetszet egy közbenső keretnél; y vízszintesen
  var mm = r.mm, D = function (p) { return [dx + p[0], dy + p[1]]; }, Te = function (a, b, c, d) { return CnTeglalap (a, b, c, d).map (D); }, be = o.vaz === 'vb' || o.vaz === 'fa', im = 1; while (im < o.n - 1 && o.pl.some (function (p) { return p.i === im && p.ki; })) im++; function Test (g, sz, v) { r.Folt ([g], sz); r.Zart (g, v || 0.25); }
  r.Vo ([[dx - o.W / 2 - 14 * mm, dy - 0.15], [dx - o.W / 2, dy - 0.15]], 0.35); r.Vo ([[dx + o.W / 2, dy - 0.15], [dx + o.W / 2 + 14 * mm, dy - 0.15]], 0.35);
  if (o.alap === 'lemez') Test (Te (-o.W / 2 + 0.02, Math.min (-0.6, o.zal), o.W / 2 - 0.02, -0.25), CN_BETON); else CnAlapok (o).filter (function (a) { return a.i === im && !a.o; }).forEach (function (a) { if (o.alap === 'kehely') { Test (Te (a.y - a.sy / 2, o.zal, a.y + a.sy / 2, o.zal + 0.5), CN_BETON); var w = Math.max (1, o.pil.h + 0.6) / 2; Test (Te (a.cy - w, o.zal + 0.5, a.cy + w, -0.2), CN_BETON); } else Test (Te (a.y - a.sy / 2, o.zal, a.y + a.sy / 2, -0.2), CN_BETON); });
  Test (Te (-o.yi + 0.3, -(o.padlo.v || 0.2), o.yi - 0.3, 0), [228, 226, 220], 0.18); [-1, 1].forEach (function (s) { var a = s * (o.W / 2 - 0.02), b = s * (o.W / 2 - 0.32); Test (Te (Math.min (a, b), o.alap === 'lemez' ? -0.25 : o.fagy, Math.max (a, b), o.lab + 0.05), CN_BETON, 0.25); });
  o.pl.forEach (function (p) { if (p.i === im && !p.ki) Test (Te (p.y - p.m.h / 2, o.zpil, p.y + p.m.h / 2, CnTet (o, p.y)), be ? [200, 196, 186] : [206, 212, 218]); });
  o.felek.forEach (function (f) {
    if (o.vaz === 'racsos') { var l = []; CnRacsTarto (o, 0, f, l); l.forEach (function (e, i) { var a = [e.a[1], e.a[2]], b = [e.v[1], e.v[2]], h = Tav (a, b), w = o.ov.h / 2 * (i < 2 ? 1 : 0.8), nx = -(b[1] - a[1]) / h * w, ny = (b[0] - a[0]) / h * w; Test ([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]].map (D), [206, 212, 218], 0.13); }); }
    else Test ([[f.y0, o.zF (f.y0) - o.dv], [f.y1, o.zF (f.y1) - o.dv], [f.y1, o.zF (f.y1)], [f.y0, o.zF (f.y0)]].map (D), o.vaz === 'fa' ? [226, 206, 170] : be ? [200, 196, 186] : [206, 212, 218]);
    f.sz.forEach (function (y) { var h = o.sz.h, w = Math.min (0.07, o.sz.b / 2), u = [o.co, f.s * o.co * o.tg], n = [-u[1], u[0]], z = o.zF (y); Test ([[-w, 0], [w, 0], [w, h], [-w, h]].map (function (q) { return D ([y + u[0] * q[0] + n[0] * q[1], z + u[1] * q[0] + n[1] * q[1]]); }), CN_ACEL, 0.1); });
    var fl = o.fl.filter (function (q) { return f === o.felek[q.f]; })[0], T = function (a, b, sz) { Test ([[a, o.zT (a)], [b, o.zT (b)], [b, o.zT (b) + o.tvf], [a, o.zT (a) + o.tvf]].map (D), sz, 0.25); }; T (f.e, f.g, CN_FAL); if (fl) T (fl.y0, fl.y1, [226, 238, 246]);
  });
  [-1, 1].forEach (function (s) { var a = s * o.yi, b = s * o.W / 2; Test (Te (Math.min (a, b), o.lab, Math.max (a, b), o.att ? o.zatt : o.zT (b)), CN_FAL); });
  var xs = dx + o.W / 2 + 3 * mm, zz = [o.zal, 0, o.zer].concat (Math.abs (o.zmax - o.zer) > 0.3 ? [o.zmax] : []); zz.forEach (function (z) { CnSzint (r, xs, dy + z, CnJel (z), 1); }); var yb = o.yb.length ? (o.yp + o.yb[0]) / 2 : o.W * 0.18; r.Meret ([dx + yb, dy], [dx + yb, dy + CnSzab (o, yb)], F (CnSzab (o, yb)));
  var ye = dx - o.yi + o.pil.h + 3.5 * mm; r.Meret ([ye, dy], [ye, dy + o.hb], F (o.hb)); r.Meret ([dx - o.W / 2, dy + o.zal - 5 * mm], [dx + o.W / 2, dy + o.zal - 5 * mm], F (o.W)); var tg = [o.yp].concat (o.yb, [-o.yp]).reverse (); for (var i = 1; i < tg.length; i++) r.Meret ([dx + tg[i - 1], dy + o.zal - 10.5 * mm], [dx + tg[i], dy + o.zal - 10.5 * mm], F (tg[i] - tg[i - 1]));
  var yf = dx - o.W * 0.25, zf = o.zT (yf - dx) + o.tvf + 2.6 * mm; r.Sz (yf, dy + zf, F (o.fok, o.fok % 1 ? 1 : 0) + '°', 2, { r: Math.round (o.fok * 10) / 10 }); if (felir) r.Sz (dx - o.W / 2 - 12 * mm, dy + o.zmax + 7 * mm, felir, 3.2, { h: 'b', f: 1 });
  return [dx - o.W / 2 - 15 * mm, dy + o.zal - 14 * mm, dx + o.W / 2 + 15 * mm, dy + o.zmax + (felir ? 10 : 4) * mm];
}
function CnSzab (o, y) { return o.zF (y) - o.dv; }
function CnAlapterv (r, o, dx, dy, felir) {
  var D = function (p) { return [dx + p[0], dy + p[1]]; }, lt = CnRaszterRajz (r, o, dx, dy, felir), mm = r.mm; if (o.alap === 'lemez') { var g0 = CnTeglalap (-o.L / 2, -o.W / 2, o.L / 2, o.W / 2).map (D); r.Folt ([g0], CN_BETON); r.Zart (g0, 0.35); r.Sz (dx, dy, 'lemezalap, alsó sík ' + CnJel (Math.min (-0.6, o.zal)), 2.4, { hat: 1 }); return lt; }
  var K = CnTeglalap (-o.L / 2 + 0.02, -o.W / 2 + 0.02, o.L / 2 - 0.02, o.W / 2 - 0.02).map (D), B = CnTeglalap (-o.L / 2 + 0.32, -o.W / 2 + 0.32, o.L / 2 - 0.32, o.W / 2 - 0.32).map (D);
  if (o.alap === 'sav') { var k1 = CnTeglalap (-o.L / 2 - 0.2, -o.W / 2 - 0.2, o.L / 2 + 0.2, o.W / 2 + 0.2).map (D), k2 = CnTeglalap (-o.L / 2 + 0.6, -o.W / 2 + 0.6, o.L / 2 - 0.6, o.W / 2 - 0.6).map (D); r.Folt ([k1, k2.slice ().reverse ()], [230, 228, 220]); r.Zart (k1, 0.18, { szagg: 1 }); r.Zart (k2, 0.18, { szagg: 1 }); }
  var volt = {}; CnAlapok (o).forEach (function (a) { var g = CnTeglalap (a.x - a.sx / 2, a.y - a.sy / 2, a.x + a.sx / 2, a.y + a.sy / 2).map (D); r.Folt ([g], CN_BETON); r.Zart (g, 0.35); if (o.alap === 'kehely') r.Zart (CnTeglalap (a.cx - 0.5, a.cy - 0.5, a.cx + 0.5, a.cy + 0.5).map (D), 0.18); });
  r.Folt ([K, B.slice ().reverse ()], [190, 186, 176]); r.Zart (K, 0.25); r.Zart (B, 0.25); CnAlapok (o).forEach (function (a) { var k = F (Math.min (a.sx, a.sy)) + ' × ' + F (Math.max (a.sx, a.sy)); if (volt[a.id + k]) return; volt[a.id + k] = 1; var s = a.y > 0 ? -1 : 1; r.Sz (dx + a.x + (Math.abs (a.x) > o.xi - 2 ? -Math.sign (a.x) * (a.sx / 2 + 12 * mm) : 0), dy + a.y + (Math.abs (a.y) > o.yi * 0.8 ? s * (a.sy / 2 + 2 * mm) : a.sy / 2 + 2 * mm), k + ', alsó sík ' + CnJel (o.zal), 1.8, { hat: 1 }); }); return lt;
}
function CnHomlok (r, o, s, dx, dy, felir) { // homlokzat kívülről: 0 elölről, 1 jobbról
  var mm = r.mm, D = function (p) { return [dx + p[0], dy + p[1]]; }, w = s % 2 ? o.W : o.L, F0 = function (t) { return -w / 2 + o.v + t; }, felso = function (u) { return o.att ? o.zatt : s % 2 ? o.zT (u) : o.zT (-o.W / 2); };
  var fal = s % 2 && !o.att ? [[-w / 2, o.lab], [w / 2, o.lab], [w / 2, felso (w / 2)]].concat (o.teto === 'fel' ? [] : [[0, felso (0)]], [[-w / 2, felso (-w / 2)]]) : [[-w / 2, o.lab], [w / 2, o.lab], [w / 2, felso (w / 2)], [-w / 2, felso (-w / 2)]]; r.Folt ([fal.map (D)], [232, 234, 236]); r.Zart (fal.map (D), 0.25);
  var also = CnTeglalap (-w / 2 + 0.02, -0.15, w / 2 - 0.02, o.lab).map (D); r.Folt ([also], CN_BETON); r.Zart (also, 0.18); var mz = CnMezok (o, s); mz.slice (0, -1).forEach (function (m) { var u = F0 (m.b); if (!o.ny.some (function (q) { return q.o === s && Math.abs (q.k - m.b) < q.b / 2; })) r.Vo ([D ([u, o.lab]), D ([u, felso (u)])], 0.18, { sz: [130, 130, 130] }); });
  if (!o.att) { if (s % 2) o.felek.forEach (function (f) { var g = [[f.e, o.zT (f.e)], [f.g, o.zT (f.g)], [f.g, o.zT (f.g) + o.tvf], [f.e, o.zT (f.e) + o.tvf]].map (D); r.Folt ([g], [176, 182, 188]); r.Zart (g, 0.25); }); else { var z0 = o.zT (-o.W / 2 - o.tul), t = [[-w / 2, z0], [w / 2, z0], [w / 2, o.zmax], [-w / 2, o.zmax]].map (D); r.Folt ([t], [190, 196, 202]); r.Zart (t, 0.25); o.fl.filter (function (q) { return q.f === 0; }).forEach (function (q) { var e = o.fv === 'sav' ? 0 : 0.2, g = [[q.x0, o.zT (q.y0) + o.tvf + e], [q.x1, o.zT (q.y0) + o.tvf + e], [q.x1, o.zT (q.y1) + o.tvf + e], [q.x0, o.zT (q.y1) + o.tvf + e]].map (D); r.Folt ([g], [226, 238, 246]); r.Zart (g, 0.13, { sz: CN_KEK }); }); } }
  o.ny.filter (function (q) { return q.o === s; }).forEach (function (q) { var a = F0 (q.k - q.b / 2), b = F0 (q.k + q.b / 2), g = CnTeglalap (a, q.alj, b, q.alj + q.h).map (D); r.Folt ([g], q.t === 'ablak' ? [214, 232, 242] : [206, 210, 214]); r.Zart (g, 0.3); if (q.t === 'kapu') for (var i = 1; i < 8; i++) r.Vo ([D ([a, q.alj + q.h * i / 8]), D ([b, q.alj + q.h * i / 8])], 0.09, { sz: [140, 140, 140] }); });
  r.Vo ([D ([-w / 2 - 6 * mm, -0.15]), D ([w / 2 + 6 * mm, -0.15])], 0.4); [0, o.zer].concat (Math.abs (o.zmax - o.zer) > 0.3 ? [o.zmax] : []).forEach (function (z) { CnSzint (r, dx + w / 2 + 3 * mm, dy + z, CnJel (z), 1); }); if (felir) r.Sz (dx - w / 2 - 5 * mm, dy + o.zmax + 7 * mm, felir, 3.2, { h: 'b', f: 1 }); return [dx - w / 2 - 7 * mm, dy - 4 * mm, dx + w / 2 + 14 * mm, dy + o.zmax + 10 * mm];
}
function CnRasztSz (o) { return o.mx ? CnMezoSzoveg (o.xt).replace (/×/g, ' × ') + ' m' : o.kioszt ? o.n + ' × ' + F (o.r) + ' m' : (o.n > 2 ? o.n - 2 + ' × ' + F (o.r) + ' m, ' : '') + 'szélső ' + F (o.veg) + ' m'; }
function CnNev (l, k) { return (l.filter (function (x) { return x[0] === k; })[0] || ['', ''])[1]; }
function CnTablak (o) {
  var m = o.m, sz = [['Külső méret', F (o.L) + ' × ' + F (o.W) + ' m'], ['Raszter', CnRasztSz (o)], ['Bruttó alapterület', F (m.br) + ' m²'], ['Belső alapterület', F (m.ha) + ' m²'], ['Belmagasság az eresznél', F (o.hb) + ' m'], ['Eresz, legmagasabb pont', CnJel (o.zer) + ', ' + CnJel (o.zmax)], ['Belső légtér', F (m.lm, 0) + ' m³']].concat (m.fel ? [['Felülvilágító', F (m.fel) + ' m², ' + F (m.felsz, 1) + '%']] : []);
  var st = [['Alapozás', CnNev (CN_ALAP, o.alap) + (o.alap === 'lemez' ? '' : ', alsó sík ' + CnJel (o.zal))], ['Pillér', o.pil.n]].concat (o.yb.length && o.bel.n !== o.pil.n ? [['Belső pillér', o.bel.n]] : [], o.kiv.length ? [['Kiváltó gerenda', o.kg.n]] : [], o.vaz === 'racsos' ? [['Főtartó', 'rácsos tartó, ' + F (o.dv) + ' m, ' + o.ov.n]] : [['Főtartó', o.ger.n]], [['Oromfali oszlop', o.ros.n]], o.sz ? [['Szelemen', o.sz.n + ', ' + F (o.szk) + ' m-enként']] : [['Szelemen', 'nincs, a héjalás keretről keretre']], [['Tetőhéjalás', o.heja.n], ['Külső fal', o.kf.n]], o.be.length ? [['Belső fal', o.bf.n]] : [], [['Padló', o.padlo.n]]);
  var me = [['Pillér', m.pil + m.bel + ' db', '']].concat (m.ros ? [['Oromfali oszlop', m.ros + ' db', '']] : [], [['Főtartó', o.n + 1 + ' db', F ((o.n + 1) * m.hger, 0) + ' m']], m.szel ? [['Szelemen', m.szel + ' sor', F (m.szel * 2 * o.xi, 0) + ' m']] : [], m.alap ? [['Alaptest', m.alap + ' db', '']] : [], [['Tetőhéjalás', '', F (m.tet, 0) + ' m²'], ['Külső fal', '', F (m.hom, 0) + ' m²']], m.kg ? [[o.vaz === 'racsos' ? 'Pillérek tömege' : 'Pillér, gerenda tömege', 'kb.', F (m.kg / 1000, 1) + ' t']] : []);
  return [{ cim: 'Fő adatok', sorok: sz, sz: [45, 55] }, { cim: 'Szerkezetek', sorok: st, bal: true, sz: [32, 68] }, { cim: 'Mennyiségek', fej: ['', 'db', 'összesen'], sorok: me, sz: [46, 24, 30] }];
}
AV_TERV.csarnok = { cim: 'Csarnok', ref: 'CS', fajl: 'Csarnok', onallo: true, leiras: 'Hosszból és szélességből vagy alapterületből raszter, pillérek, szerkezetek; rajz és modell a projekt profiljaiból.',
  szamol: function () {
    var o = CnTerv (); if (o.baj) return o; var lep = AvLeptek (2 * o.L + 14, o.W + o.zmax + 12, 800, 420), r = AvTabla (lep), mm = r.mm, b = CnAlaprajz (r, o, 0, 0, 'Alaprajz'), b2, b3; r.Resz (b, { sor: 0 });
    b2 = CnAlapterv (r, o, b[2] + 4 * mm + o.L / 2 + 25 * mm, 0, 'Alapozási terv'); r.Resz (b2, { sor: 0 }); var y = b[1] - 6 * mm - (o.zmax + 10 * mm); b2 = CnMetszet (r, o, b[0] + o.W / 2 + 15 * mm, y, 'Keresztmetszet'); r.Resz (b2, { sor: 1 });
    b3 = CnHomlok (r, o, 1, b2[2] + 4 * mm + o.W / 2 + 7 * mm, y, 'Oromhomlokzat'); r.Resz (b3, { sor: 1 }); b = CnHomlok (r, o, 0, b3[2] + 4 * mm + o.L / 2 + 7 * mm, y, 'Hosszhomlokzat'); r.Resz (b, { sor: 1 });
    var jel = [[{ sz: CN_FAL }, 'Panel, fal'], [{ sz: o.vaz === 'vb' || o.vaz === 'fa' ? [150, 146, 136] : CN_ACEL }, 'Pillér'], [{ sz: CN_BETON }, 'Beton, vasbeton']].concat (o.fl.length ? [[{ sz: [226, 238, 246], keret: 0.13 }, 'Felülvilágító']] : [], o.mv.length ? [[{ t: 'vonal', sz: [150, 150, 150], szagg: 1 }, 'Szélrács']] : []);
    return { r: r, jelek: jel, tablak: CnTablak (o), megj: ['Méretek méterben. A csarnok ±0,00 szintje a padló felső síkja.', 'A pillérek, tartók és alapok mérete a fesztávból és a magasságból becsült kiinduló méret, nem méretezett. A szerkezetet statikus méretezi, az alapozást talajvizsgálati jelentés alapján.'].concat (o.figy), adat: { o: 1 } };
  } };

// --- Nézet --------------------------------------------------------------------------------------------------------------------------------------
function CnKep () { // a képernyőre nagyobb betűvel, külön készül
  var o = cnAll.T, r = AvTabla (Math.max (40, (o.L + 6) / 200 * 1000, (o.W + 6) / 90 * 1000)), b = CnAlaprajz (r, o, 0, 0), m = 2000 / (b[2] - b[0]), c = TrKirajzol ({ k: r.k, v: r.v, t: r.t, x0: b[0], y0: b[1], x1: b[2], y1: b[3] }, m, r.mm), r2 = AvTabla (Math.max (40, (o.W + 4) / 105 * 1000)), d = CnMetszet (r2, o, 0, 0), c2 = TrKirajzol ({ k: r2.k, v: r2.v, t: r2.t, x0: d[0], y0: d[1], x1: d[2], y1: d[3] }, 1300 / (d[2] - d[0]), r2.mm);
  cnAll.kep = { a: { src: c.toDataURL ('image/png'), b: b }, m: { src: c2.toDataURL ('image/png') } };
}
function CnFriss () { cnAll.jo = ''; cnAll.uz = ''; cnAll.T = CnTerv (); cnAll.kep = null; if (!cnAll.T.baj) { CnKep (); cnAll.kulcsok = CnElemek (cnAll.T).map (function (e) { return e.ku; }); } delete avAll.er.csarnok; Valtozas (true); if (akt === 'csarnok') SzerkRajz (); }
function CnTolt () {
  if (cnAll.fut || cnAll.k && cnAll.pr === projekt) return; if (!window.MLE.CsarnokKeszlet) { cnAll.k = {}; cnAll.pr = projekt; cnAll.regi = true; CnFriss (); return; }
  cnAll.fut = true; window.MLE.CsarnokKeszlet ('').then (function (j) { cnAll.k = JSON.parse (j); }).catch (function () { cnAll.k = {}; }).then (function () { cnAll.pr = projekt; cnAll.fut = false; CnFriss (); });
}
function CnVal (kat, l, most, cimke) { return '<select data-cn="val.' + kat + '" aria-label="' + Esc (cimke) + '">' + (l.length ? '' : '<option value="">nincs ilyen a projektben</option>') + l.map (function (x) { var n = x.n || x; return '<option value="' + Esc (n) + '"' + (n === most ? ' selected' : '') + '>' + Esc (n) + '</option>'; }).join ('') + '</select>'; }
function CnTip (k, l, most, cimke) { return '<select data-cn="' + k + '" aria-label="' + Esc (cimke) + '">' + l.map (function (x) { return '<option value="' + x[0] + '"' + (x[0] === most ? ' selected' : '') + '>' + Esc (x[1]) + '</option>'; }).join ('') + '</select>'; }
function CnBe (k, ert, w, cim) { return '<input data-cn="' + k + '" inputmode="decimal" value="' + Esc (ert) + '" style="width:' + (w || 58) + 'px"' + (cim ? ' aria-label="' + Esc (cim) + '"' : '') + '>'; }
function CnVag (k, l, most) { return '<span class="vag">' + l.map (function (x) { return '<button data-cng="' + k + '" data-s="' + x[0] + '" class="' + (String (most) === String (x[0]) ? 'akt' : '') + '">' + Esc (x[1]) + '</button>'; }).join ('') + '</span>'; }
function CnSzoveg (n, t) { return n == null || !isFinite (n) ? '' : String (Math.round (n * 1000) / 1000).replace ('.', ','); }
function CnSzerk () {
  if (cnAll.pr !== projekt) { setTimeout (CnTolt, 0); } var T0 = AV_TERV.csarnok, st = Cn (), o = cnAll.T, h = '<div class="lapfej">' + Fejlec (T0.cim, T0.leiras, 'A modellbe a saját elemeit teszi le, frissítéskor csak azokat cseréli. A profilok, rétegrendek és nyílászárók a megnyitott projektből jönnek. A méretek becsült kiinduló értékek, a szerkezetet statikus méretezi.') + '</div>'; if (!o || cnAll.pr !== projekt) return h + '<p>A projekt profiljainak olvasása…</p>'; setTimeout (CnAllapotKer, 0); var egy = st.mezx != null || st.mezy != null;
  if (cnAll.regi) h += '<div class="uzi figy">A bővítmény régebbi: a projekt profiljait és a modellbe rajzolást csak a frissítés után éri el.</div>';
  h += '<div class="gsor">' + CnVag ('mod', [['', 'Hossz és szélesség'], ['ter', 'Alapterület']], st.mod || '') + (st.mod === 'ter' ? '<label>' + CnBe ('ter', CnSzoveg (CnSz ('ter', 1000)), 70) + ' m² bruttó</label>' : '<label>' + (st.mezx != null ? '<b>' + F (o.L) + '</b>' : CnBe ('L', CnSzoveg (CnSz ('L', 50.2)))) + ' × </label><label>' + (st.mezy != null ? '<b>' + F (o.W) + '</b>' : CnBe ('W', CnSzoveg (CnSz ('W', 19.8)), 58, 'Szélesség')) + ' m</label>')
    + '<label>Raszter <select data-cn="r" style="width:auto">' + ['', 4, 5, 6, 7.5, 10].map (function (x) { return '<option value="' + x + '"' + (!egy && CnSz ('r', 0) === (x || 0) ? ' selected' : '') + '>' + (x ? F (x) + ' m' : 'Automatikus') + '</option>'; }).join ('') + '<option value="egyedi"' + (egy ? ' selected' : '') + '>Egyedi mezők…</option></select></label><label>Belmagasság ' + CnBe ('hb', CnSzoveg (CnSz ('hb', 6)), 48) + ' m</label>' + CnTip ('teto', CN_TETO, CnX ('teto', 'nyereg'), 'Tetőforma').replace ('<select', '<select style="width:auto"') + (CnX ('teto', '') === 'lapos' ? '' : '<label>' + CnBe ('fok', CnSzoveg (CnSz ('fok', 18)), 40, 'Tetőhajlás') + '°</label>')
    + '<label title="Belső pillérsorok a két szélső között">Belső pillérsor <select data-cn="bk" style="width:auto">' + ['', 0, 1, 2, 3].map (function (x) { return '<option value="' + x + '"' + (String (st.bk == null ? '' : st.bk) === String (x) ? ' selected' : '') + '>' + (x === '' ? 'Auto' : x) + '</option>'; }).join ('') + '</select></label></div>';
  if (egy) h += '<div class="gsor"><label>Hosszanti mezők ' + CnBe ('mezx', st.mezx != null ? st.mezx : CnMezoSzoveg (o.xt || []), 250) + '</label><label>Keresztirányú ' + CnBe ('mezy', st.mezy != null ? st.mezy : CnMezoSzoveg (o.yo || []), 170) + ' m</label><span class="halv">tengelytávok pontosvesszővel, ismétlés: 8×5; keresztben hátulról előre</span></div>';
  if (o.baj) return h + '<div class="uzi figy">' + Esc (o.baj) + '</div>';
  if (o.jav) h += '<div class="gsor"><span>Javasolt méret</span><span class="vag">' + o.jav.map (function (j) { return '<button data-cng="javW" data-s="' + j.W + '" class="' + (j.W === o.javW ? 'akt' : '') + '" title="' + j.n + ' mező, ' + F (j.A, 0) + ' m², homlokzat ' + F (j.hom, 0) + ' fm' + (j.bk ? ', 1 belső pillérsor' : ', belső pillér nélkül') + '">' + F (j.W, j.W % 1 ? 1 : 0) + ' × ' + F (j.L, 1) + ' m</button>'; }).join ('') + '</span></div>';
  h += AvMutato ([['Bruttó', F (o.m.br, 0) + ' m²'], ['Raszter', CnRasztSz (o)], ['Fesztáv', F (o.fesz, 1) + ' m'], ['Pillér', o.m.pil + o.m.bel + (o.m.ros ? ' + ' + o.m.ros + ' oromfali' : '') + ' db'], ['Eresz', CnJel (o.zer)], [o.att ? 'Attika' : 'Gerinc', CnJel (o.zmax)]].concat (o.m.fel ? [['Felülvilágító', F (o.m.felsz, 1) + '%']] : [], o.m.kg ? [[o.vaz === 'racsos' ? 'Pillérek' : 'Pillér, gerenda', 'kb. ' + F (o.m.kg / 1000, 1) + ' t']] : []));
  o.figy.forEach (function (f) { h += '<div class="uzi figy">' + Esc (f) + '</div>'; }); if (cnAll.jo) h += '<div class="uzi">' + Esc (cnAll.jo) + '</div>'; if (cnAll.uz) h += '<div class="uzi figy">' + Esc (cnAll.uz) + '</div>';
  h += '<div class="gsor"><button class="fo" data-m="cnmodell">' + (st.volt ? 'Modell frissítése' : 'Modell létrehozása') + '</button><button data-m="avrajz" title="Alaprajz, alapozás, metszet, homlokzatok külön munkalapra">' + (st.lap ? 'Rajz frissítése' : 'Rajz az Archicadbe') + '</button><button data-m="avpdf">Terv, PDF…</button>' + (st.ny || st.bfal || st.val || st.L || st.vaz || st.kihagy || egy ? '<button data-m="cnalap" title="Minden vissza az induló értékekre; a modellhez nem nyúl">' + (cnAll.biztos ? 'Biztosan minden vissza?' : 'Alapértékek') + '</button>' : '') + '</div>';
  h += CnKeziSzerk (); h += '<div class="gsor"><span>Kattints a rajzon:</span>' + CnVag ('!eszk', CN_ESZK, cnAll.eszk) + '<span class="halv">' + { kapu: 'kapu a mező közepére, újra kattintva törlés', ajto: 'ajtó a mező közepére, újra kattintva törlés', ablak: 'ablak a mező közepére, újra kattintva törlés', bf: 'belső fal a kattintott tengelynél', pil: 'kattints egy pillérre: kihagyás, újra kattintva visszatétel', torol: 'nyílás vagy belső fal törlése' }[cnAll.eszk] + '</span></div>';
  if (cnAll.kep) h += '<img id="cnKep" alt="A csarnok alaprajza" style="width:min(100%,' + Math.round (640 * (cnAll.kep.a.b[2] - cnAll.kep.a.b[0]) / (cnAll.kep.a.b[3] - cnAll.kep.a.b[1])) + 'px);display:block;border:1px solid var(--vonal);cursor:crosshair" src="' + cnAll.kep.a.src + '">';
  // szerkezetek: mi, milyen fajta, melyik elem a projektből, közelítő méret
  function Mer (k, m) { return CnBe (k + 'b', CnSzoveg (m.b * 100), 44, 'Szélesség cm') + ' × ' + CnBe (k + 'h', CnSzoveg (m.h * 100), 44, 'Magasság cm') + ' cm' + (CnSz (k + 'b', 0) || CnSz (k + 'h', 0) ? '' : ', becsült'); } function Sor (a, b, c, d) { return '<tr><td>' + a + '</td><td>' + b + '</td><td>' + c + '</td><td class="halv">' + d + '</td></tr>'; } var acel = o.vaz === 'acel' || o.vaz === 'racsos', auto = function (k) { return (st.val || {})[k] ? '' : ', becsült'; };
  var t = '<table class="t cnt"><tr><th style="width:15%">Szerkezet</th><th style="width:23%">Fajta</th><th style="width:34%">Elem a projektből</th><th>Méret</th></tr>' + '<tr class="cs"><td colspan="4"><b>Tartószerkezet</b></td></tr>' + Sor ('Alapozás', CnTip ('alap', CN_ALAP, o.alap, 'Alapozás'), Esc (CnAny ('alap')), (o.alap === 'lemez' ? '' : F (o.am[0]) + ' × ' + F (o.am[1]) + ' m, ') + 'alapsík −' + CnBe ('zal', CnSzoveg (Math.abs (o.zal)), 44, 'Alapsík mélysége') + ' m') + Sor ('Váz', CnTip ('vaz', CN_VAZ, o.vaz, 'Vázszerkezet'), acel ? CnVal ('pil', CnLista ('pil'), o.pil.n, 'Pillér') : Esc (o.pil.n), acel ? 'pillér, ' + F (o.pil.h) + ' m' + auto ('pil') : Mer ('pil', o.pil)) + (o.yb.length ? Sor ('Belső pillér', '', acel ? CnVal ('bel', CnLista ('bel'), o.bel.n, 'Belső pillér') : Esc (o.bel.n), acel ? o.m.bel + ' db' : Mer ('bel', o.bel)) : '') + (o.ol.length ? Sor ('Oromfali oszlop', '', acel ? CnVal ('ros', CnLista ('ros'), o.ros.n, 'Oromfali oszlop') : Esc (o.ros.n), acel ? o.m.ros + ' db' + auto ('ros') : Mer ('ros', o.ros)) : '') + (o.kiv.length ? Sor ('Kiváltó gerenda', '', acel ? CnVal ('kiv', CnLista ('kiv'), o.kg.n, 'Kiváltó gerenda') : Esc (o.kg.n), o.kiv.length + ' db' + auto ('kiv')) : '')
    + Sor ('Főtartó', '', o.vaz === 'racsos' ? CnVal ('ov', CnLista ('ov'), o.ov.n, 'Rácsos tartó szelvénye') : acel ? CnVal ('ger', CnLista ('ger'), o.ger.n, 'Gerenda') : Esc (o.ger.n), F (o.fesz, 1) + ' m fesztáv, ' + F (o.vaz === 'racsos' ? o.dv : o.ger.h) + ' m magas' + (acel ? auto (o.vaz === 'racsos' ? '-' : 'ger') : ', ' + Mer ('ger', o.ger))) + Sor ('Tetőszerkezet', CnTip ('szel', CN_SZEL, o.sz ? 'z' : 'nincs', 'Tetőszerkezet'), o.sz ? CnVal ('szel', CnLista ('szel'), o.sz.n, 'Szelemen') : '', o.sz ? F (o.szk) + ' m-enként' : 'keretről keretre')
    + '<tr class="cs"><td colspan="4"><b>Burkolat, padló</b></td></tr>' + Sor ('Tetőhéjalás', '', CnVal ('heja', CnLista ('heja'), o.heja.n, 'Tetőhéjalás'), F (o.tv * 100, 0) + ' cm, ' + F (o.m.tet, 0) + ' m²') + Sor ('Külső fal', '', CnVal ('kf', CnLista ('kf'), o.kf.n, 'Külső fal'), F (o.v * 100, 0) + ' cm, ' + F (o.m.hom, 0) + ' m²') + Sor ('Belső fal', '', CnVal ('bf', CnLista ('bf'), o.bf.n, 'Belső fal'), o.be.length ? o.be.map (function (i) { return i + 1 + '. tengely'; }).join (', ') : 'nincs, a rajzon tehető le') + Sor ('Padló', '', CnVal ('padlo', CnLista ('padlo'), o.padlo.n, 'Padló'), F ((o.padlo.v || 0.2) * 100, 0) + ' cm')
    + '<tr class="cs"><td colspan="4"><b>Nyílások, bevilágítás</b></td></tr>' + ['kapu', 'ajto', 'ablak'].map (function (k) { var q = CnKedv (k), db = o.ny.filter (function (x) { return x.t === k; }).length; return Sor ({ kapu: 'Kapu', ajto: 'Ajtó', ablak: 'Ablak' }[k], db ? db + ' db' : 'nincs', CnVal (k, q.l, q.n, 'Kedvenc'), CnBe (k + 'b', CnSzoveg (o.mer[k][0]), 44, 'Szélesség') + ' × ' + CnBe (k + 'h', CnSzoveg (o.mer[k][1]), 44, 'Magasság') + ' m' + (k === 'ablak' ? ', parapet ' + CnBe ('ablakp', CnSzoveg (o.mer.ablak[2]), 44) + ' m' : '')); }).join ('') + Sor ('Felülvilágító', CnTip ('fv', CN_FV, o.fv, 'Felülvilágító'), '', o.m.fel ? o.fl.length + ' db, ' + F (o.m.fel, 0) + ' m²' : '') + '</table>';
  h += '<h2>Szerkezetek</h2>' + t; if (cnAll.kep) h += '<h2>Keresztmetszet</h2><img alt="Keresztmetszet" style="width:min(100%,760px);display:block;border:1px solid var(--vonal)" src="' + cnAll.kep.m.src + '">';
  var pa = (avAll.er.csarnok || {}).papir; h += Nyilo ('cnlap', 'Lap', pa && !pa.baj ? '1:' + pa.lep + ' · ' + AvLapNev (pa.lap) : 'automatikus', AvPapirSzerk ('csarnok', pa || null), false);
  h += Nyilo ('cnhely', 'Hely a modellben', 'közép: ' + F (CnSz ('x0', 0)) + '; ' + F (CnSz ('y0', 0)) + (CnSz ('forg', 0) ? ', elforgatva ' + F (CnSz ('forg', 0), 1) + '°' : ''), '<div class="gsor"><label>A csarnok közepe x ' + CnBe ('x0', CnSzoveg (CnSz ('x0', 0)), 70) + '</label><label>y ' + CnBe ('y0', CnSzoveg (CnSz ('y0', 0)), 70) + ' m</label><label>elforgatás ' + CnBe ('forg', CnSzoveg (CnSz ('forg', 0)), 50) + '°</label>' + (terepAdat && AvAlap ().hely ? '<button data-m="cnhely">Az építési hely közepére</button>' : '') + '</div><div class="gsor">' + FkValaszto ('csarnok') + '<span class="halv">Automatikusan az irodai fóliákra kerül, szerkezetenként.</span></div>', false);
  return h;
}
function CnKatt (p) { // p: a rajz pontja; a legközelebbi falmező vagy tengely
  var o = cnAll.T, st = Cn (), e = cnAll.eszk, l = st.ny || CnAlapNyil (o).slice (), x = p[0], y = p[1];
  if (Math.abs (x) > o.L / 2 + 3 || Math.abs (y) > o.W / 2 + 3) return;
  if (e === 'pil') { var pj = null, pd = 1.6; o.pl.concat (o.ol).forEach (function (q) { var d = Math.sqrt ((q.x - x) * (q.x - x) + (q.y - y) * (q.y - y)); if (d < pd) { pd = d; pj = q; } }); if (!pj) { Allapot ('Kattints közelebb egy pillérhez.', true); return; } if (pj.s.length === 1 && pj.s !== 'o' && (pj.i === 0 || pj.i === o.n)) { Allapot ('Sarokpillér nem hagyható ki.', true); return; } var kh = (st.kihagy || []).slice (), ix = kh.indexOf (pj.k); if (ix >= 0) kh.splice (ix, 1); else kh.push (pj.k); if (kh.length) st.kihagy = kh; else delete st.kihagy; CnFriss (); return; } var tav = [Math.abs (y + o.yi), Math.abs (x - o.xi), Math.abs (y - o.yi), Math.abs (x + o.xi)], s = 0; tav.forEach (function (t, i) { if (t < tav[s]) s = i; });
  function Tengely () { var j = 0; o.xt.forEach (function (q, i) { if (Math.abs (q - x) < Math.abs (o.xt[j] - x)) j = i; }); return j; } var be = o.be.filter (function (i) { return Math.abs (o.xt[i] - x) < 1.2; })[0], bent = tav[s] > 2.2;
  if (e === 'bf' || e === 'torol' && bent && be != null) { var j = e === 'bf' ? Tengely () : be, b = (st.bfal || []).slice (), i = b.indexOf (j); if (j < 1 || j > o.n - 1) { Allapot ('A két szélső tengelyben az oromfal van.', true); return; } if (i >= 0) { b.splice (i, 1); st.ny = l.filter (function (q) { return q.o !== 10 + j; }); } else if (e === 'bf') b.push (j); st.bfal = b; CnFriss (); return; }
  if (bent && be != null) s = 10 + be; else if (tav[s] > 3.5) { Allapot ('Kattints közelebb a falhoz.', true); return; } var t = s === 0 ? x + o.xi : s === 2 ? o.xi - x : s === 1 ? y + o.yi : o.yi - y, m = CnMezok (o, s), k = -1; m.forEach (function (q, i) { if (t >= q.a - 0.5 && t <= q.b + 0.5 && (k < 0 || Math.abs ((q.a + q.b) / 2 - t) < Math.abs ((m[k].a + m[k].b) / 2 - t))) k = i; }); if (k < 0) return;
  var van = l.filter (function (q) { return q.o === s && q.m === k; })[0]; l = l.filter (function (q) { return q !== van; }); if (e !== 'torol' && !(van && van.t === e)) l.push ({ o: s, m: k, t: e }); st.ny = l; CnFriss ();
}
function CnHelyre () { // az építési hely közepére, a leghosszabb oldalával párhuzamosan
  var h = AvAlap ().hely, st = Cn (), k = AvBelso ({ p: h, ly: [] }), leg = 0, f = 0; h.forEach (function (p, i) { var q = h[(i + 1) % h.length], t = Tav (p, q); if (t > leg) { leg = t; f = Math.atan2 (q[1] - p[1], q[0] - p[0]) * 180 / Math.PI; } }); while (f > 90) f -= 180; while (f <= -90) f += 180; st.x0 = CnKer (k[0]); st.y0 = CnKer (k[1]); st.forg = CnKer (f); CnFriss ();
}
document.addEventListener ('change', function (ev) { var k = (ev.target.dataset || {}).cn, st; if (!k) return; st = Cn (); var v = ev.target.value; if (/^val\./.test (k)) { k = k.slice (4); st.val = st.val || {}; if (v) st.val[k] = v; else delete st.val[k]; } else if (k === 'r' && v === 'egyedi') { st.mezx = CnMezoSzoveg (cnAll.T.xt || [0, 5, 10]); } else if (v === '') delete st[k]; else st[k] = v; if (k === 'r' && v !== 'egyedi') { delete st.mezx; delete st.mezy; } if (k === 'teto' || k === 'vaz') { /* a javasolt szelvény újra */ if (st.val) ['pil', 'ger', 'bel', 'ros', 'kiv'].forEach (function (x) { delete st.val[x]; }); ['pil', 'ger', 'bel', 'ros'].forEach (function (x) { delete st[x + 'b']; delete st[x + 'h']; }); } CnFriss (); });
document.addEventListener ('click', function (ev) {
  var t = ev.target; if (t.id === 'cnKep' && cnAll.kep) { var r = t.getBoundingClientRect (), b = cnAll.kep.a.b; CnKatt ([b[0] + (ev.clientX - r.left) / r.width * (b[2] - b[0]), b[3] - (ev.clientY - r.top) / r.height * (b[3] - b[1])]); return; }
  var kz = t.closest && t.closest ('[data-cnk]'), mu = t.closest && t.closest ('[data-cnm]'); if (kz) { CnKeziBe (kz.dataset.cnk, +kz.dataset.s); return; } if (mu) { window.MLE.Mutat (mu.dataset.cnm).then (function (x) { if (x) Allapot ('Az elem nem mutatható meg.', true); }); return; }
  var g = t.closest && t.closest ('[data-cng]'); if (!g) return; var k = g.dataset.cng, s = g.dataset.s; if (k === '!eszk') { cnAll.eszk = s; SzerkRajz (); return; } if (s === '') delete Cn ()[k]; else Cn ()[k] = k === 'javW' ? Number (s) : s; if (k === 'mod') delete Cn ().javW; CnFriss ();
});
