// PHN Asszisztens – automatikus tervek: kitűzés, terület és beépítés, földkiemelés. Csak olvas, a rajz külön munkalapra kerül.
// Közös menet: modelladat (terepAdat) → AV_TERV[id].szamol () → vektoros rajz → kép, PDF-lap, munkalap. A tereprendezés a MuleirasTerep.js-ben van.
var avAll = { uzenet: {}, rajz: {} };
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
function AvAlap () {
  var A0 = terepAdat; if (A0.av) return A0.av;
  var lent = A0.zonak.length ? Math.min.apply (null, A0.zonak.map (function (z) { return z.z; })) : null, belso = A0.fodemek.filter (function (s) { return s.p && s.p.length > 2 && !TrKulteri (s.lay); });
  if (lent == null && belso.length) lent = Math.min.apply (null, belso.map (function (s) { return s.z1; }));
  var alap = lent == null ? [] : belso.filter (function (s) { return s.z1 <= lent + 0.35; });
  var kp = alap.length ? Kozep ([].concat.apply ([], alap.map (function (s) { return s.p; }))) : null;
  function Zart (re, nem) {
    var l = (A0.hatarok || []).filter (function (x) { return re.test (x.lay || '') && !(nem && nem.test (x.lay || '')) && x.p && x.p.length > 1; }), z = [];
    l.forEach (function (x) { var n = x.p.length; if (x.tip === 'folt') z.push (x.p); else if (n > 3 && Tav (x.p[0], x.p[n - 1]) < 0.02) z.push (x.p.slice (0, -1)); });
    AvFuz (l.filter (function (x) { return x.tip !== 'folt' && !(x.p.length > 3 && Tav (x.p[0], x.p[x.p.length - 1]) < 0.02); }).map (function (x) { return x.p; })).forEach (function (p) { z.push (p); });
    // szintenként ismétlődő példányok közül egy; a legkisebb, amelyik az épület közepét tartalmazza
    return z.map (AvTisztit).filter (function (p) { return p.length > 2 && SokTer (p) > 20 && kp && BelulVan (kp, p); }).sort (function (a, b) { return SokTer (a) - SokTer (b); })[0] || null;
  }
  var a = { lent: lent, alap: alap, belso: belso, telek: Zart (/telek/i, /srafoz|felirat|méret/i), hely: Zart (/beépíthet|építési hely/i) }; a.ir = TrIrany (alap); if (a.telek) a.telek = AvSorrend (a.telek, 0);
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
  r.Kor = function (p, su, m, o) { var l = []; for (var i = 0; i < 12; i++) l.push ([p[0] + su * mm * Math.cos (i * Math.PI / 6), p[1] + su * mm * Math.sin (i * Math.PI / 6)]); if (o && o.tele) r.Folt ([l], o.sz || AV_FEK); r.Zart (l, m || 0.18, o); };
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
    r.Vo ([a, b], 0.1, { sz: [60, 60, 60] }); [a, b].forEach (function (p) { r.Vo ([[p[0] - (ux + uy) * 0.7 * mm, p[1] - (uy - ux) * 0.7 * mm], [p[0] + (ux + uy) * 0.7 * mm, p[1] + (uy - ux) * 0.7 * mm]], 0.25); });
    var f = o.f == null ? 0.5 : o.f, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, ra = sz * Math.PI / 180, kint = h < (s.length * 1.1 + 1) * mm;
    x += -Math.sin (ra) * 1.35 * mm; y += Math.cos (ra) * 1.35 * mm; r.foglalt.push ([x, y, (Math.abs (Math.cos (ra)) * s.length * 1.2 + 2) * mm, (Math.abs (Math.sin (ra)) * s.length * 1.2 + 2) * mm]); r.Sz (x, y, s, kint ? 1.5 : 1.7, { hat: true, r: Math.round (sz * 100) / 100 });
  };
  // a rajz egy része kész: a benne lévő elemek és a kerete
  r.Resz = function (b, o) { var e = r.reszek[r.reszek.length - 1] || { nk: 0, nv: 0, nt: 0 }; o = o || {}; r.reszek.push ({ k: r.k.slice (e.nk), v: r.v.slice (e.nv), t: r.t.slice (e.nt), nk: r.k.length, nv: r.v.length, nt: r.t.length, x0: b[0], y0: b[1], x1: b[2], y1: b[3], sor: o.sor || 0 }); };
  return r;
}
// Északjel; ir = az észak iránya a modell x tengelyétől, radián
function AvEszak (r, x, y, ir) {
  var mm = r.mm, u = [Math.cos (ir), Math.sin (ir)], n = [-u[1], u[0]]; function P (a, b) { return [x + (u[0] * a + n[0] * b) * mm, y + (u[1] * a + n[1] * b) * mm]; }
  r.Folt ([[P (5, 0), P (-4, 2.2), P (-2.4, 0)]], AV_FEK); r.Zart ([P (5, 0), P (-4, 2.2), P (-2.4, 0), P (-4, -2.2)], 0.18); var e = P (7.2, 0); r.Sz (e[0], e[1], 'É', 2.5, { f: 1 });
}
function AvLeptek (W, H, w, h) { return [50, 100, 200, 250, 500, 1000, 2000, 5000].filter (function (x) { return W * 1000 / x <= w && H * 1000 / x <= h; })[0] || 10000; }
// A jelmagyarázat jele: kis rajz 8 × 3 mm-es mezőben
function AvJel (r, x, y, j) {
  var mm = r.mm, g = [[[x, y - 1.5 * mm], [x + 8 * mm, y - 1.5 * mm], [x + 8 * mm, y + 1.5 * mm], [x, y + 1.5 * mm]]];
  if (j.t === 'vonal') r.Vo ([[x, y], [x + 8 * mm, y]], j.mm || 0.25, j); else if (j.t === 'pont') r.Kor ([x + 4 * mm, y], j.su || 0.7, 0.18, j); else if (j.t === 'szoveg') r.Sz (x + 4 * mm, y, j.s, 2, { f: 1 });
  else { if (j.sz) r.Folt (g, j.sz); if (j.v) r.Vonalka (g, j.v, j.koz || 1.6); if (j.keret !== 0) r.Zart (g[0], j.keret || 0.18, { szagg: j.szagg, sz: j.szagg ? AV_SZU : null }); }
}
// Cím, táblázatok, jelmagyarázat, megjegyzések a rajz mellé – csak a munkalapon; a PDF ugyanezt szövegként kapja
function AvOldal (r, t, x, y) {
  var mm = r.mm, W = 120 * mm, S = 4.2 * mm;
  t.tablak.forEach (function (b) {
    r.Sz (x, y, b.cim, 3, { h: 'b', f: 1 }); y -= 5.5 * mm; var osz = b.sz || [60, 40], ossz = osz.reduce (function (a, c) { return a + c; }, 0), hx = [0]; osz.forEach (function (o) { hx.push (hx[hx.length - 1] + o / ossz * W); });
    function Sor (s, f) { s.forEach (function (c, i) { if (c === '') return; if (i === 0 && !b.jobb0) r.Sz (x + hx[i], y, c, 1.9, { h: 'b', f: f }); else r.Sz (x + hx[i + 1], y, c, 1.9, { h: 'j', f: f }); }); r.Vo ([[x, y - S / 2], [x + W, y - S / 2]], 0.1, { sz: [190, 190, 190] }); y -= S; }
    if (b.fej) Sor (b.fej, 1); b.sorok.forEach (function (s) { Sor (s, s.f); }); y -= 4 * mm;
  });
  if (t.jelek.length) { r.Sz (x, y, 'Jelmagyarázat', 3, { h: 'b', f: 1 }); y -= 5.5 * mm; t.jelek.forEach (function (j) { AvJel (r, x, y, j[0]); r.Sz (x + 10.5 * mm, y, j[1], 1.9, { h: 'b' }); y -= S; }); y -= 4 * mm; }
  t.megj.forEach (function (s) { var sor = ''; function Ki () { r.Sz (x, y, sor, 1.6, { h: 'b', sz: [85, 85, 85] }); y -= 2.8 * mm; } s.split (' ').forEach (function (w) { if ((sor + ' ' + w).length > 88) { Ki (); sor = w; } else sor = sor ? sor + ' ' + w : w; }); Ki (); y -= 1.2 * mm; });
}

// --- Számítás és tárolás ----------------------------------------------------------------------------------------------------
function AvUjra (id) {
  avAll.uzenet[id] = ''; avAll.rajz[id] = ''; if (!terepAdat) return;
  var t; try { t = AV_TERV[id].szamol (); } catch (e) { t = { baj: 'A számítás nem futott le: ' + e.message }; if (window.console) console.error (e); }
  if (t.baj) { avAll.uzenet[id] = t.baj; return; }
  function Kep (x, m) { var c = TrKirajzol (x, m, t.r.mm); return { src: c.toDataURL ('image/png'), w: c.width, h: c.height, L: x.x1 - x.x0, sor: x.sor }; }
  var jr = AvTabla (1000), jelek = t.jelek.map (function (j) { var x = AvTabla (1000); AvJel (x, 0, 0, j[0]); x.Resz ([-0.3, -2, 8.3, 2]); var c = TrKirajzol (x.reszek[0], 14, 1); return [c.toDataURL ('image/png'), j[1]]; });
  AvAll (id).er = { ideje: new Date ().toISOString (), lep: t.r.lep, kepek: t.r.reszek.map (function (x) { return Kep (x, Math.min (60, 3000 / Math.max (x.x1 - x.x0, x.y1 - x.y0))); }), jelek: jelek, tablak: t.tablak, megj: t.megj, adat: t.adat || {} };
  MemoTorol (); Valtozas ();
}
function AvSorTabla (b) { return '<table class="t">' + (b.fej ? '<tr>' + b.fej.map (function (c, i) { return '<th' + (i || b.jobb0 ? ' class="j"' : '') + '>' + Esc (c) + '</th>'; }).join ('') + '</tr>' : '') + b.sorok.map (function (s) { return '<tr>' + s.map (function (c, i) { return '<td' + (i || b.jobb0 ? ' class="j"' : '') + '>' + (s.f ? '<b>' + Esc (c) + '</b>' : Esc (c)) + '</td>'; }).join ('') + '</tr>'; }).join ('') + '</table>'; }
function AvVag (k, l, most) { return '<span class="vag">' + l.map (function (x) { return '<button data-m="avall" data-k="' + k + '" data-s="' + x[0] + '" class="' + (String (most) === String (x[0]) ? 'akt' : '') + '">' + Esc (x[1]) + '</button>'; }).join ('') + '</span>'; }
function AvBe (k, ert, o) { o = o || {}; return '<input data-av="' + k + '" value="' + Esc (ert == null ? '' : String (ert)) + '" placeholder="' + Esc (o.ph || '') + '" style="width:' + (o.w || 90) + 'px">'; }
function AvSzerk (id) {
  var T0 = AV_TERV[id], st = AvAll (id), e = st.er, h = '<div class="lapfej"><h1>' + Esc (T0.cim) + '</h1><div class="jog">' + JogHtml (T0.leiras + ' A modellhez nem nyúl, a rajz külön munkalapra kerül. Segédlet, a tervező felelősségét nem váltja ki.') + '</div></div>';
  if (trAll.fut) return h + '<p>A modell olvasása: <span id="trHalad">' + Esc (trAll.halad) + '</span></p><p class="halv">Közben dolgozhatsz az Archicadben.</p>';
  if (avAll.rajz[id]) h += '<div class="uzi">' + Esc (avAll.rajz[id]) + '</div>';
  if (avAll.uzenet[id] || trAll.uzenet && !terepAdat) h += '<div class="uzi figy">' + Esc (avAll.uzenet[id] || trAll.uzenet) + '</div>';
  h += '<div class="gsor"><button class="' + (e ? '' : 'fo') + '" data-m="avujra">' + (e || terepAdat ? 'Újraszámolás a modellből' : 'Számítás indítása') + '</button>' + (e ? '<button class="fo" data-m="avpdf">Terv, PDF…</button><button data-m="avrajz" title="Külön munkalapra rajzol. Frissítéskor csak a saját elemeit cseréli.">' + (st.lap ? 'Rajz frissítése az Archicadben' : 'Rajz az Archicadbe') + '</button>' + (T0.gombok ? T0.gombok (st, e) : '') + '<span class="halv">' + new Date (e.ideje).toLocaleString ('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</span>' : '') + '</div>';
  if (terepAdat && T0.beall) h += T0.beall (st, e);
  if (e) {
    h += e.kepek.map (function (k) { return '<img alt="' + Esc (T0.cim) + '" style="width:' + (e.kepek.filter (function (q) { return q.sor === k.sor; }).length > 1 ? 49 : 100) + '%;border:1px solid var(--vonal);margin-bottom:8px" src="' + k.src + '">'; }).join (' ');
    h += '<div class="gsor">' + e.jelek.map (function (j) { return '<span class="halv"><img alt="" style="height:14px;vertical-align:middle" src="' + j[0] + '"> ' + Esc (j[1]) + '</span>'; }).join ('') + '</div>';
    h += e.tablak.map (function (b) { return '<h2>' + Esc (b.cim) + '</h2>' + AvSorTabla (b); }).join ('') + '<ul class="halv">' + e.megj.map (function (x) { return '<li>' + Esc (x) + '</li>'; }).join ('') + '</ul>';
  }
  return h;
}

// --- PDF: egy lap, valódi méretarányban; a legkisebb lap, amelyre minden ráfér ------------------------------------------------
function AvPdf (id) {
  var e = AvAll (id).er, T0 = AV_TERV[id]; if (!e) return Promise.reject (new Error ('nincs'));
  return Konyvtar ('pdfmake.js').then (function () { return Konyvtar ('vfs_fonts.js'); }).then (PdfBetu).then (function (betu) {
    var MM = 72 / 25.4, P = 1000 / e.lep, d = PdfAlap (betu, T0.cim, []), nul = A ('nullaszint'), cw = 92, sorok = {};
    e.kepek.forEach (function (k) { (sorok[k.sor] = sorok[k.sor] || []).push (k); }); sorok = Object.keys (sorok).sort (function (a, b) { return a - b; }).map (function (k) { return sorok[k]; });
    var szel = Math.max.apply (null, sorok.map (function (s) { return s.reduce (function (a, k) { return a + k.L * P + 4; }, -4); })), mag = 9 + sorok.reduce (function (a, s) { return a + Math.max.apply (null, s.map (function (k) { return k.L * P * k.h / k.w; })) + 1; }, 0);
    // az oldalsáv blokkjai becsült magassággal (mm)
    var bl = [[24, { stack: [{ text: A ('targy') || A ('tevekenyseg') || '', bold: true, fontSize: 10 }, { text: [A ('cim'), A ('hrsz') ? 'hrsz. ' + A ('hrsz') : ''].filter (Boolean).join (', '), fontSize: 9, margin: [0, 2, 0, 2] }, { text: 'Építtető: ' + (A ('epitteto') || '–'), fontSize: 9 }, { text: 'Kelt: ' + Kelt (), fontSize: 9, margin: [0, 0, 0, 8] }] }]];
    var vonal = { hLineWidth: function () { return 0.4; }, vLineWidth: function () { return 0; }, hLineColor: function () { return '#cccccc'; }, paddingTop: function () { return 1; }, paddingBottom: function () { return 1; }, paddingLeft: function () { return 2; }, paddingRight: function () { return 2; } };
    e.tablak.forEach (function (b) { bl.push ([0, null, b]); });
    function Tabla (b, sorok, n) {
      var osz = b.sz || [60, 40], ossz = osz.reduce (function (a, c) { return a + c; }, 0); function Cella (s, f) { return s.map (function (c, i) { return { text: c, fontSize: 7.5, bold: f, alignment: i || b.jobb0 ? 'right' : 'left' }; }); }
      return { stack: [{ text: b.cim + (n ? ' (folytatás)' : ''), bold: true, fontSize: 10, margin: [0, 0, 0, 3] }, { table: { widths: osz.map (function (o) { return o / ossz * (cw * MM - osz.length * 4); }), body: (b.fej ? [Cella (b.fej, true)] : []).concat (sorok.map (function (s) { return Cella (s, !!s.f); })) }, layout: vonal, margin: [0, 0, 0, 8] }] };
    }
    function SorMag (b, s) { var osz = b.sz || [60, 40], ossz = osz.reduce (function (a, c) { return a + c; }, 0); return s.some (function (c, i) { return String (c).length * 1.32 > osz[i] / ossz * cw; }) ? 7.4 : 4.15; }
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
    var lapok = [[420, 297, 12], [594, 297, 10], [594, 420, 12], [841, 297, 10], [841, 594, 12], [1189, 841, 12]], lap = null, oszl = null;
    lapok.some (function (l) { var bh = l[1] - 2 * l[2] - 1; oszl = Oszt (bh); lap = l; return mag <= bh && szel + oszl.length * (cw + 7) <= l[0] - 30; });
    d.pageSize = { width: lap[0] * MM, height: lap[1] * MM }; d.pageMargins = [15 * MM, lap[2] * MM, 15 * MM, lap[2] * MM]; delete d.header; delete d.footer; d.defaultStyle.lineHeight = 1.05;
    var rajz = [{ columns: [{ width: 'auto', text: T0.cim, fontSize: 17, bold: true, color: doc.stilus.szin }, { width: '*', text: 'M = 1:' + e.lep + (nul ? '     ±0,00 = ' + nul : ''), fontSize: 10, margin: [14, 7, 0, 0] }], margin: [0, 0, 0, 2] }].concat (sorok.map (function (s) { return s.length === 1 ? { image: s[0].src, width: s[0].L * P * MM } : { columns: s.map (function (k) { return { width: k.L * P * MM, image: k.src }; }), columnGap: 4 * MM }; }));
    d.content = [{ columns: [{ width: '*', stack: rajz }].concat (oszl.map (function (o) { return { width: cw * MM, stack: o }; })), columnGap: 7 * MM }];
    return pdfMake.createPdf (d).getBase64 ();
  });
}

// --- Rajz az Archicadbe ----------------------------------------------------------------------------------------------------------
function AvRajzol (id) {
  if (!window.MLE.TerepRajz) return Promise.reject (new Error ('A bővítmény régebbi, frissítsd.'));
  var T0 = AV_TERV[id], st = AvAll (id);
  return (terepAdat ? Promise.resolve () : TrIndit ()).then (function () {
    if (!terepAdat) throw new Error (trAll.uzenet || 'A modell nem olvasható.'); var t = T0.szamol (); if (t.baj) throw new Error (t.baj);
    var r = t.r, b = r.reszek[0], jx = -Infinity; r.reszek.forEach (function (x) { jx = Math.max (jx, x.x1); });
    r.Sz (b.x0 + 4 * r.mm, b.y1 + 6 * r.mm, T0.cim, 5, { h: 'b', f: 1 }); r.Sz (b.x0 + 90 * r.mm, b.y1 + 6 * r.mm, 'M = 1:' + r.lep + (A ('nullaszint') ? '     ±0,00 = ' + A ('nullaszint') : ''), 2.5, { h: 'b' });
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
    var b = telek[(i + 1) % telek.length], h = Tav (a, b), l = []; if (h < 1) return; var ux = (b[0] - a[0]) / h, uy = (b[1] - a[1]) / h;
    pt.forEach (function (p, n) { var s = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy; if (s < -0.01 || s > h + 0.01) return; var t = [a[0] + ux * s, a[1] + uy * s], d = Tav (p, t), kz = [p[0] + (t[0] - p[0]) * 0.001, p[1] + (t[1] - p[1]) * 0.001]; if (epul.some (function (e) { return e.p.some (function (q, j) { return AvMetszi (kz, t, q, e.p[(j + 1) % e.p.length]); }) || BelulVan ([p[0] + (t[0] - p[0]) / d * 0.03, p[1] + (t[1] - p[1]) / d * 0.03], e.p); })) return; l.push ({ p: p, t: t, d: d, s: s, n: n, o: i }); });
    if (!l.length) return; l.sort (function (x, y) { return x.d - y.d; }); ki.push (l[0]);
    var masik = l.filter (function (x) { return Math.abs (x.s - l[0].s) > Math.max (4, h * 0.2) && x.d < l[0].d + 0.15 * Math.abs (x.s - l[0].s) + 0.3; }).sort (function (x, y) { return Math.abs (y.s - l[0].s) - Math.abs (x.s - l[0].s); })[0]; if (masik) ki.push (masik);
  });
  return ki;
}

// === Kitűzési terv ================================================================================================================
// Két pontból (telek sarka ↔ EOV) eltolás és elforgatás, nyújtás nélkül. Vissza: { f (p) → [Y, X], ir: elforgatás, elt: méteres ellentmondás } vagy { baj }
function AvEov (e, telek) {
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
  return AvKorvonal (l, 4).filter (function (k) { return k.ter > 3; }).map (function (k) { return { p: AvSorrend (k.p, a.ir), ly: k.ly.map (function (y) { return AvSorrend (y, a.ir); }), ter: k.ter }; }).sort (function (x, y) { return y.ter - x.ter; });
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
    var kr = [b[0] - KER * mm, b[1] - KER * mm, b[2] + KER * mm, b[3] + KER * mm], es = eov ? Math.PI / 2 - eov.ir : terepAdat.eszak; if (es != null && isFinite (es)) AvEszak (r, kr[2] - 9 * mm, kr[3] - 9 * mm, es);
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
    megj.push (eov ? 'Az EOV-koordináták a T' + st.eov.a + ' és T' + st.eov.b + ' telekpontra illesztve; a két pont távolsága a modellben és az EOV-ban ' + F (eov.elt * 100, 1) + ' cm-rel tér el.' : 'A koordináták a modell saját rendszerében értendők. EOV-koordinátához a telek két töréspontjának EOV-értékét kell megadni.');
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
    return h + '<h2>EOV-illesztés</h2><p class="halv">A telek két, egymástól távoli töréspontjának EOV-koordinátája a földmérőtől vagy az E-közmű / földhivatali térképről. Enélkül a jegyzék a modell saját koordinátáit adja.</p><div class="gsor">' + Val ('a') + ' Y ' + AvBe ('eov.ay', e.ay, { ph: '6xx xxx,xx', w: 110 }) + ' X ' + AvBe ('eov.ax', e.ax, { ph: '2xx xxx,xx', w: 110 }) + '</div><div class="gsor">' + Val ('b') + ' Y ' + AvBe ('eov.by', e.by, { ph: '6xx xxx,xx', w: 110 }) + ' X ' + AvBe ('eov.bx', e.bx, { ph: '2xx xxx,xx', w: 110 }) + '</div>' + (avAll.eov ? '<div class="uzi figy">' + Esc (avAll.eov) + '</div>' : '');
  } };

// Beállítás módosítása: „a.b” útvonal is lehet; utána újraszámol a már beolvasott modellből
function AvBeir (id, ut, ert) { var o = AvAll (id), k = ut.split ('.'); while (k.length > 1) { var x = k.shift (); o = o[x] = o[x] || {}; } if (ert === '') delete o[k[0]]; else o[k[0]] = ert; if (terepAdat) { AvUjra (id); SzerkRajz (); } else TrIndit (); }
