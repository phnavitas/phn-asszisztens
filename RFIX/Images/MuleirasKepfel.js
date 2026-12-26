// Az e-közmű közműtérképéről készült képernyőkivágat feldolgozása: a telekhatárokra illesztés és a színes nyomvonalak felismerése.
// A térkép északi tájolású, ezért három ismeretlen van: méter/képpont és az eltolás. Minden a gépen fut, a kép nem megy sehova.
var KF_SZIN = [[165, 42, 42], [0, 0, 255], [255, 255, 0], [255, 0, 0], [0, 128, 0], [238, 130, 238]]; // sorrend: GD_KOZMU (csatorna, víz, gáz, villany, hírközlés, távhő)

// Képpontonként: melyik közmű színe van a háttérre rajzolva (o: 0 semmi, 1–6) és mekkora fedéssel (a: 0–255); f: vékony fekete vonal vagy betű
function KfOsztaly (d, w, h) {
  var n = w * h, o = new Uint8Array (n), a = new Uint8Array (n), f = new Uint8Array (n), s = new Uint8Array (n), H = [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, 3], [3, -3], [-3, -3]];
  function Tiszta (i) { var r = d[i], g = d[i + 1], b = d[i + 2]; for (var c = 0; c < 6; c++) { var k = KF_SZIN[c], x = r - k[0], y = g - k[1], z = b - k[2]; if (x * x + y * y + z * z < 4900) return true; } return false; }
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var p = y * w + x, i = p * 4, r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max (r, g, b), mn = Math.min (r, g, b); if (mx < 150 && mx - mn < 34) f[p] = 1; if (mx - mn < 38) continue;
    var jo = 26 * 26, jc = 0, ja = 0; for (var q = 0; q < 8; q++) {
      var X = x + H[q][0], Y = y + H[q][1]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; var j = (Y * w + X) * 4; if (Tiszta (j)) continue; var br = d[j], bg = d[j + 1], bb = d[j + 2]; if (Math.max (br, bg, bb) < 120) continue;
      for (var c = 0; c < 6; c++) { var k = KF_SZIN[c], u = k[0] - br, v = k[1] - bg, z = k[2] - bb, L = u * u + v * v + z * z; if (L < 3600) continue; var pr = r - br, pg = g - bg, pb = b - bb, t = (pr * u + pg * v + pb * z) / L; if (t < 0.36) continue; if (t > 1) t = 1; var e1 = pr - t * u, e2 = pg - t * v, e3 = pb - t * z, e = e1 * e1 + e2 * e2 + e3 * e3; if (e < jo) { jo = e; jc = c + 1; ja = t; } }
    }
    if (!jc && Tiszta (i)) { var le = 1e9; for (c = 0; c < 6; c++) { k = KF_SZIN[c]; e = (r - k[0]) * (r - k[0]) + (g - k[1]) * (g - k[1]) + (b - k[2]) * (b - k[2]); if (e < le) { le = e; jc = c + 1; } } ja = 1; }
    if (jc) { o[p] = jc; a[p] = Math.round (ja * 255); k = KF_SZIN[jc - 1]; if ((r - k[0]) * (r - k[0]) + (g - k[1]) * (g - k[1]) + (b - k[2]) * (b - k[2]) < 3000) s[p] = 1; }
  } return { o: o, a: a, f: f, s: s, w: w, h: h }; // s: szinte tiszta szín
}

// --- Illesztés a telekhatárokra ------------------------------------------------------------------------------------------------------
// Vékony, hosszú fekete vonalak: a betűk kiesnek, mert rövid, sűrű foltok
function KfHatarvonal (K) {
  var w = K.w, h = K.h, f = K.f, c = new Int32Array (w * h), v = [], ki = new Uint8Array (w * h), id = 0; for (var s = 0; s < w * h; s++) {
    if (!f[s] || c[s]) continue; id++; var l = [s], x0 = w, x1 = 0, y0 = h, y1 = 0; c[s] = id; for (var q = 0; q < l.length; q++) { var p = l[q], x = p % w, y = (p - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (var j = -1; j < 2; j++) for (var i = -1; i < 2; i++) { var X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; var r = Y * w + X; if (f[r] && !c[r]) { c[r] = id; l.push (r); } } }
    if (Math.max (x1 - x0, y1 - y0) > 22) l.forEach (function (p) { ki[p] = 1; });
  } return ki;
}
function KfFft (re, im, n, vissza) { // helyben, 2 hatványa
  for (var i = 1, j = 0; i < n; i++) { var b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (var L = 2; L <= n; L <<= 1) { var s = (vissza ? 2 : -2) * Math.PI / L, wr = Math.cos (s), wi = Math.sin (s); for (i = 0; i < n; i += L) { var cr = 1, ci = 0; for (var k = 0; k < L / 2; k++) { var u = i + k, v = u + L / 2, x = re[v] * cr - im[v] * ci, y = re[v] * ci + im[v] * cr; re[v] = re[u] - x; im[v] = im[u] - y; re[u] += x; im[u] += y; var q = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = q; } } }
}
function KfFft2 (re, im, n, vissza) { var a = new Float64Array (n), b = new Float64Array (n), x, y; for (y = 0; y < n; y++) { a.set (re.subarray (y * n, y * n + n)); b.set (im.subarray (y * n, y * n + n)); KfFft (a, b, n, vissza); re.set (a, y * n); im.set (b, y * n); } for (x = 0; x < n; x++) { for (y = 0; y < n; y++) { a[y] = re[y * n + x]; b[y] = im[y * n + x]; } KfFft (a, b, n, vissza); for (y = 0; y < n; y++) { re[y * n + x] = a[y]; im[y * n + x] = b[y]; } } }
// szak: [[a, b]…] telekhatárok EOV-ban, kozep: a saját telek közepe. Vissza: { m, X, Y (a kép bal felső sarka EOV-ban), hiba (képpont), ar } vagy null
// A térkép léptékei kötöttek: 1:500-nál 0,14 m egy képpont, a többi ennek többszöröse; a képernyő nagyítása (125%, 150%…) osztja. Előbb ezek, aztán minden más
function KfIlleszt (K, szak, kozep) {
  var vo = KfHatarvonal (K), w = K.w, h = K.h, N = 256, z = Math.max (w, h) / 250, x, y, i, W = Math.min (N, Math.ceil (w / z)), Hh = Math.min (N, Math.ceil (h / z)); if (Math.max (w, h) < 200) return null;
  var A = new Float64Array (N * N), Ai = new Float64Array (N * N), db = 0; for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (vo[y * w + x]) { var q0 = Math.min (N - 1, Math.floor (y / z)) * N + Math.min (N - 1, Math.floor (x / z)); if (!A[q0]) db++; A[q0] = 1; } if (db < 60) return null; var atl = db / (W * Hh); for (y = 0; y < Hh; y++) for (x = 0; x < W; x++) A[y * N + x] -= atl; KfFft2 (A, Ai, N, false);
  function Proba (l, kell) {
    var jel = []; l.forEach (function (m) {
      var M = m * z, R = Math.min (N * 0.48 * M, 150), B = new Float64Array (N * N), Bi = new Float64Array (N * N), nb = 0; szak.forEach (function (s) { var hh = Tav (s[0], s[1]), n = Math.max (1, Math.ceil (hh / M * 1.5)); for (var k = 0; k <= n; k++) { var px = s[0][0] + (s[1][0] - s[0][0]) * k / n - kozep[0], py = s[0][1] + (s[1][1] - s[0][1]) * k / n - kozep[1]; if (Math.abs (px) > R || Math.abs (py) > R) continue; var q = ((Math.round (-py / M) % N) + N) % N * N + ((Math.round (px / M) % N) + N) % N; if (!B[q]) { B[q] = 1; nb++; } } }); if (nb < 30) return;
      KfFft2 (B, Bi, N, false); for (i = 0; i < N * N; i++) { var a = A[i], b = Ai[i], c = B[i], d = -Bi[i]; B[i] = a * c - b * d; Bi[i] = a * d + b * c; } KfFft2 (B, Bi, N, true);
      for (var t = 0; t < 2; t++) { var mx = -1, mi = 0; for (y = 0; y < Hh; y++) for (x = 0; x < W; x++) if (B[y * N + x] > mx) { mx = B[y * N + x]; mi = y * N + x; } var cx = mi % N, cy = (mi - cx) / N; jel.push ({ m: m, cx: (cx + 0.5) * z, cy: (cy + 0.5) * z, e: mx / (N * N) / Math.sqrt (nb) }); for (y = -3; y < 4; y++) for (x = -3; x < 4; x++) { var r = (cy + y) * N + cx + x; if (r >= 0 && r < N * N) B[r] = -1; } }
    });
    jel.sort (function (a, b) { return b.e - a.e; }); var legj = null; jel.slice (0, 14).forEach (function (j) { var r = KfFinom (vo, w, h, szak, { m: j.m, X: kozep[0] - j.cx * j.m, Y: kozep[1] + j.cy * j.m }, 9); if (r && r.db > 60 && (!legj || r.ar / (0.3 + r.hiba) > legj.ar / (0.3 + legj.hiba))) legj = r; }); return legj && legj.ar > kell && legj.hiba < 0.62 ? legj : null;
  }
  var l = [], o = []; [0.14, 0.28, 0.224, 0.112, 0.07, 0.35, 0.56, 0.2, 0.42].forEach (function (m) { [1, 1.25, 1.5, 1.75, 2].forEach (function (k) { var v = m / k; if (!l.some (function (u) { return Math.abs (u - v) < 0.002; })) l.push (v); }); }); for (var m = 0.05; m < 0.62; m *= 1.018) o.push (m); return Proba (l, 0.33) || Proba (o, 0.33);
}
// Finomítás: a telekhatár pontjaihoz a legközelebbi fekete képpont a vonalra merőlegesen; m, X, Y legkisebb négyzetekkel, szűkülő sugárral. ar: a látszó határpontok mekkora részén van vonal
function KfFinom (vo, w, h, szak, k0, sug) {
  var k = { m: k0.m, X: k0.X, Y: k0.Y }, r = sug, ar = 0, hiba = 9, db = 0; for (var kor = 0; kor < 14; kor++) {
    var S = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], van = 0, ossz = 0, e2 = 0; szak.forEach (function (s) {
      var a = [(s[0][0] - k.X) / k.m, (k.Y - s[0][1]) / k.m], b = [(s[1][0] - k.X) / k.m, (k.Y - s[1][1]) / k.m], L = Tav (a, b); if (L < 6) return; var nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; for (var t = 2; t < L - 2; t += 3) {
        var px = a[0] + (b[0] - a[0]) * t / L, py = a[1] + (b[1] - a[1]) * t / L; if (px < 2 || py < 2 || px > w - 3 || py > h - 3) continue; ossz++; var jo = null; for (var u = 0; u <= r && jo == null; u += 0.5) for (var g = 0; g < 2; g++) { var v = g ? -u : u, X = Math.floor (px + nx * v), Y = Math.floor (py + ny * v); if (X >= 0 && Y >= 0 && X < w && Y < h && vo[Y * w + X]) { jo = (X + 0.5 - px) * nx + (Y + 0.5 - py) * ny; break; } } if (jo == null) continue; van++; e2 += jo * jo;
        // a képpont-eltolódás deriváltja m, X, Y szerint
        var W = 1 / (1 + jo * jo / 4), dm = (-px * nx - py * ny) / k.m, dx = -nx / k.m, dy = ny / k.m, J = [dm, dx, dy]; for (var i = 0; i < 3; i++) { for (var j = 0; j < 3; j++) S[i][j] += W * J[i] * J[j]; S[i][3] += W * J[i] * jo; }
      } });
    if (van < 30) return null; ar = van / ossz; hiba = Math.sqrt (e2 / van); db = van; for (var c = 0; c < 3; c++) { var p = c; for (i = c + 1; i < 3; i++) if (Math.abs (S[i][c]) > Math.abs (S[p][c])) p = i; var tmp = S[c]; S[c] = S[p]; S[p] = tmp; if (Math.abs (S[c][c]) < 1e-12) return null; for (i = 0; i < 3; i++) if (i !== c) { var q = S[i][c] / S[c][c]; for (j = c; j < 4; j++) S[i][j] -= q * S[c][j]; } }
    k.m += S[0][3] / S[0][0]; k.X += S[1][3] / S[1][1]; k.Y += S[2][3] / S[2][2]; if (!(k.m > 0.02 && k.m < 1.5)) return null; r = Math.max (1.5, r * 0.75);
  } k.ar = ar; k.hiba = hiba; k.db = db; return k;
}

// --- Nyomvonalak ------------------------------------------------------------------------------------------------------------------------
function KfVekonyit (M, w, h) { // Zhang–Suen vékonyítás helyben
  var valt = true, le = [], l = []; for (var i = 0; i < w * h; i++) if (M[i]) l.push (i); while (valt) { valt = false; for (var f = 0; f < 2; f++) { le.length = 0; l = l.filter (function (p) { return M[p]; }); for (var k = 0; k < l.length; k++) { var p = l[k], x = p % w; if (x < 1 || x > w - 2 || p < w || p >= w * (h - 1)) { continue; } var a = M[p - w], b = M[p - w + 1], c = M[p + 1], d = M[p + w + 1], e = M[p + w], g = M[p + w - 1], u = M[p - 1], v = M[p - w - 1], n = a + b + c + d + e + g + u + v; if (n < 2 || n > 6) continue; var s = (!a && b) + (!b && c) + (!c && d) + (!d && e) + (!e && g) + (!g && u) + (!u && v) + (!v && a); if (s !== 1) continue; if (f ? a && c && u || a && e && u : a && c && e || c && e && u) continue; le.push (p); } if (le.length) { valt = true; le.forEach (function (p) { M[p] = 0; }); } } } return l.filter (function (p) { return M[p]; });
}
function KfEgyszer (p, t) { if (p.length < 3) return p; var a = p[0], b = p[p.length - 1], m = -1, k = 0; for (var i = 1; i < p.length - 1; i++) { var d = SzakaszTav (p[i], a, b); if (d > m) { m = d; k = i; } } if (m <= t) return [a, b]; var u = KfEgyszer (p.slice (0, k + 1), t); return u.concat (KfEgyszer (p.slice (k), t).slice (1)); }
function KfHossz (p) { var s = 0; for (var i = 1; i < p.length; i++) s += Tav (p[i - 1], p[i]); return s; }
function KfIrany (p, veg, h) { // a vonal iránya kifelé a végén, h képpontos szakaszból
  var q = veg ? p.slice ().reverse () : p, s = 0, i = 1; while (i < q.length - 1 && (s += Tav (q[i - 1], q[i])) < h) i++; var d = Tav (q[0], q[i]) || 1; return [(q[0][0] - q[i][0]) / d, (q[0][1] - q[i][1]) / d];
}
// Egy szakág vonalai képpontban: [[x, y]…]…; a keresztező vonalak, feliratok és szaggatások hézagai áthidalva
function KfVonalak (K, oszt) {
  var w = K.w, h = K.h, n = w * h, M = new Uint8Array (n), i, x, y; for (i = 0; i < n; i++) if (K.o[i] === oszt) { // csak ahol tiszta színű képpont is van a közelben
    x = i % w; y = (i - x) / w; for (var b = -2; b < 3 && !M[i]; b++) for (var a = -2; a < 3; a++) { if (x + a < 0 || y + b < 0 || x + a >= w || y + b >= h) continue; var t = (y + b) * w + x + a; if (K.s[t] && K.o[t] === oszt) { M[i] = 1; break; } } }
  // a távhő előremenő és visszatérő csöve pár képpontra fut egymástól: tágítás, majd szűkítés, így egy nyomvonal lesz
  function Tag (A, ki, r) { var B = new Uint8Array (n), C = new Uint8Array (n), x, y, u, v; for (y = 0; y < h; y++) for (x = 0; x < w; x++) { v = 0; for (u = -r; u <= r && !v; u++) if (x + u >= 0 && x + u < w && A[y * w + x + u] === ki) v = 1; B[y * w + x] = v; } for (y = 0; y < h; y++) for (x = 0; x < w; x++) { v = 0; for (u = -r; u <= r && !v; u++) if (y + u >= 0 && y + u < h && B[(y + u) * w + x]) v = 1; C[y * w + x] = v ? ki : 1 - ki; } return C; }
  if (oszt === 6) M = Tag (Tag (M, 1, 2), 0, 2);
  // a szorosan párhuzamos csövek közti apró lyukak kitöltve: egy nyomvonal lesz belőlük
  var lat = new Uint8Array (n); for (i = 0; i < n; i++) { if (M[i] || lat[i]) continue; var l = [i], nagy = false; lat[i] = 1; for (var q = 0; q < l.length; q++) { var p = l[q]; x = p % w; if (l.length > 24) nagy = true; [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w].forEach (function (r) { if (r >= 0 && r < n && !M[r] && !lat[r]) { lat[r] = 1; l.push (r); } }); } if (!nagy) l.forEach (function (r) { M[r] = 1; }); }
  var cs = KfVekonyit (M, w, h), S = {}; cs.forEach (function (p) { S[p] = 1; }); function Sz (p) { var o = [], x = p % w; for (var j = -1; j < 2; j++) for (var i = -1; i < 2; i++) { if (!i && !j || x + i < 0 || x + i >= w) continue; var r = p + j * w + i; if (S[r]) { if (i && j && (S[p + i] || S[p + j * w])) continue; o.push (r); } } return o; }
  var fok = {}; cs.forEach (function (p) { fok[p] = Sz (p); }); function Alp (p) { var x = p % w, y = (p - x) / w, sx = 0, sy = 0, s = 0; for (var j = -1; j < 2; j++) for (var i = -1; i < 2; i++) { var X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; var r = Y * w + X; if (oszt === 6 || K.o[r] !== oszt) continue; sx += K.a[r] * X; sy += K.a[r] * Y; s += K.a[r]; } return s ? [sx / s + 0.5, sy / s + 0.5] : [x + 0.5, y + 0.5]; }
  var el = {}, V = []; function Jar (p, q) { var o = [p], e = p, c = q; for (;;) { el[e + '|' + c] = el[c + '|' + e] = 1; o.push (c); if (fok[c].length !== 2) break; var k = fok[c][0] === e ? fok[c][1] : fok[c][0]; if (el[c + '|' + k]) break; e = c; c = k; } V.push (o.map (Alp)); }
  cs.forEach (function (p) { if (fok[p].length !== 2) fok[p].forEach (function (q) { if (!el[p + '|' + q]) Jar (p, q); }); }); cs.forEach (function (p) { if (fok[p].length === 2) fok[p].forEach (function (q) { if (!el[p + '|' + q]) Jar (p, q); }); });
  // egypontos sarkantyúk a vékonyításból
  V = V.filter (function (v) { return v.length > 3 || KfHossz (v) > 2.5; });
  function Takart (a, b) { var d = Tav (a, b), m = Math.max (1, Math.round (d)), t = 0; for (var k = 0; k <= m; k++) { var X = Math.floor (a[0] + (b[0] - a[0]) * k / m), Y = Math.floor (a[1] + (b[1] - a[1]) * k / m), v = 0; for (var j = -1; j < 2 && !v; j++) for (var i = -1; i < 2; i++) { var x = X + i, y = Y + j; if (x >= 0 && y >= 0 && x < w && y < h && (K.o[y * w + x] || K.f[y * w + x])) { v = 1; break; } } t += v; } return t / (m + 1); }
  // végpontok összekötése, a legjobban illeszkedő párral kezdve; három kör növekvő hézaggal
  [4, 9, 16].forEach (function (G) {
    for (var kor = 0; kor < 6; kor++) {
      var P = []; V.forEach (function (v, a) { if (!v) return; [0, 1].forEach (function (g) { P.push ({ a: a, g: g, p: g ? v[v.length - 1] : v[0], d: KfIrany (v, g, 9) }); }); }); var J = [], R = {}; P.forEach (function (u, i) { var k = Math.floor (u.p[0] / G) + '|' + Math.floor (u.p[1] / G); (R[k] = R[k] || []).push (i); });
      P.forEach (function (u, i) { var gx = Math.floor (u.p[0] / G), gy = Math.floor (u.p[1] / G); for (var X = gx - 1; X < gx + 2; X++) for (var Y = gy - 1; Y < gy + 2; Y++) (R[X + '|' + Y] || []).forEach (function (j) { if (j <= i) return; var v = P[j]; if (v.a === u.a) return; var d = Tav (u.p, v.p); if (d > G) return; var sz = -(u.d[0] * v.d[0] + u.d[1] * v.d[1]), t = d < 1.6 ? 1 : ((v.p[0] - u.p[0]) * u.d[0] + (v.p[1] - u.p[1]) * u.d[1]) / d; if (sz < (d < 4 ? 0.75 : 0.93) || t < (d < 4 ? 0.3 : 0.93) || d > 4.5 && Takart (u.p, v.p) < 0.7 && !(KfHossz (V[u.a]) < 16 && KfHossz (V[v.a]) < 16 && d < 9)) return; J.push ([d * 0.1 + (1 - sz) * 6 + (1 - t) * 3, i, j]); }); });
      J.sort (function (a, b) { return a[0] - b[0]; }); var hasz = {}, volt = false; J.forEach (function (e) { var u = P[e[1]], v = P[e[2]]; if (hasz[u.a] || hasz[v.a]) return; hasz[u.a] = hasz[v.a] = 1; var a = V[u.a], b = V[v.a]; if (!u.g) a = a.slice ().reverse (); if (v.g) b = b.slice ().reverse (); V[u.a] = a.concat (b); V[v.a] = null; volt = true; }); V = V.filter (Boolean); if (!volt) break;
    }
  });
  // valódi vezetéken a tiszta szín is megjelenik; az alaptérkép rózsaszín útja, piros pályája csak hasonlít
  function Szines (v) { var t = 0, n = 0; for (var i = 1; i < v.length; i++) for (var u = 0; u < 1; u += 0.34) { var X = Math.floor (v[i - 1][0] + (v[i][0] - v[i - 1][0]) * u), Y = Math.floor (v[i - 1][1] + (v[i][1] - v[i - 1][1]) * u), k = 0; for (var R = oszt === 6 ? 3 : 1, j = -R; j <= R && !k; j++) for (var l = -R; l <= R; l++) { var r = (Y + j) * w + X + l; if (K.o[r] === oszt && K.s[r]) { k = 1; break; } } t += k; n++; } return t / n; }
  return V.filter (function (v) { return Szines (v) > 0.45; }).map (function (v) { return KfEgyszer (v, oszt === 6 ? 1.7 : 0.9); }).filter (function (v) { return KfHossz (v) > 14; }).filter (function (v, i, l) { // a rózsaszín út maradéka: rövid, magában álló darab
    if (oszt !== 6 || KfHossz (v) > 60) return true; return [v[0], v[v.length - 1]].some (function (p) { return l.some (function (u) { if (u === v || KfHossz (u) < 60) return false; for (var k = 1; k < u.length; k++) if (SzakaszTav (p, u[k - 1], u[k]) < 6) return true; return false; }); }); });
}
