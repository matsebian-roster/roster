// Lector de tiras: detección de líneas (PP-OCR det) + lectura (PP-OCR rec) en el propio móvil, sin enviar la foto a ningún sitio.
(function (g) {
  const O = {det: null, rec: null, dic: null};
  async function cargar(o) {
    ort.env.wasm.numThreads = 1; if (o.wasmBin) ort.env.wasm.wasmBinary = o.wasmBin; else ort.env.wasm.wasmPaths = o.wasm;
    const op = {executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false};
    O.det = await ort.InferenceSession.create(o.det, op); o.paso && o.paso(1);
    O.rec = await ort.InferenceSession.create(o.rec, op); o.paso && o.paso(2);
    O.dic = [''].concat(o.dic.split(/\r?\n/)); while (O.dic[O.dic.length - 1] === '') O.dic.pop(); O.dic.push(' ');
  }
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function tensor(img, w, h, media, dt) {
    const n = w * h, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) a[c * n + i] = (img[i * 4 + (2 - c)] / 255 - media[c]) / dt[c];
    return a;
  }
  function casco(p) { p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const L = [], U = [];
    for (const q of p) { while (L.length > 1 && x(L[L.length - 2], L[L.length - 1], q) <= 0) L.pop(); L.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (U.length > 1 && x(U[U.length - 2], U[U.length - 1], q) <= 0) U.pop(); U.push(q); }
    L.pop(); U.pop(); return L.concat(U); }
  function rectMin(h) { let m = null;
    for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], t = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(t), s = Math.sin(t); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of h) { const u = p[0] * c + p[1] * s, v = -p[0] * s + p[1] * c; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
      const A = (x1 - x0) * (y1 - y0); if (!m || A < m.A) { const u = (x0 + x1) / 2, v = (y0 + y1) / 2; m = {A, w: x1 - x0, h: y1 - y0, t, cx: u * c - v * s, cy: u * s + v * c}; } }
    if (!m) return null; let t = m.t * 180 / Math.PI; let {w, h: hh} = m; while (t > 45) { t -= 90; [w, hh] = [hh, w]; } while (t <= -45) { t += 90; [w, hh] = [hh, w]; }
    return {cx: m.cx, cy: m.cy, w, h: hh, t: t * Math.PI / 180}; }
  async function detectar(src, lado) {
    const W = src.width, H = src.height, e = Math.min(1, lado / Math.max(W, H)), w = Math.max(32, Math.round(W * e / 32) * 32), h = Math.max(32, Math.round(H * e / 32) * 32);
    const c = lienzo(w, h), x = c.getContext('2d', {willReadFrequently: true}); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h);
    // por trozos solapados: una foto grande de golpe no cabe en la memoria de un iPhone
    const p = new Float32Array(w * h), M = 96, cortes = n => { const k = Math.ceil((n - 2 * M) / (1152 - 2 * M)); if (n <= 1152 || k < 2) return [[0, n]]; const q = []; const paso = Math.ceil((n - 1152) / (k - 1) / 32) * 32; for (let i = 0; i < k; i++) { const a = i === k - 1 ? n - 1152 : Math.min(n - 1152, i * paso); q.push([a, 1152]); } return q; };
    for (const [ty, th] of cortes(h)) for (const [tx, tw] of cortes(w)) {
      const t = new ort.Tensor('float32', tensor(x.getImageData(tx, ty, tw, th).data, tw, th, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]), [1, 3, th, tw]);
      const r = await O.det.run({[O.det.inputNames[0]]: t}), d = r[O.det.outputNames[0]].data;
      const a0 = tx ? 24 : 0, a1 = tx + tw < w ? tw - 24 : tw, b0 = ty ? 24 : 0, b1 = ty + th < h ? th - 24 : th; for (let y = b0; y < b1; y++) for (let X = a0, i = y * tw + a0, j = (ty + y) * w + tx + a0; X < a1; X++, i++, j++) if (d[i] > p[j]) p[j] = d[i];
      await new Promise(z => setTimeout(z)); }
    const vis = new Uint8Array(w * h), cajas = [], pila = new Int32Array(w * h), ex = W / w, ey = H / h;
    for (let i = 0; i < w * h; i++) { if (vis[i] || p[i] < 0.3) continue; let n = 0, k = 0, s = 0; const bor = []; pila[n++] = i; vis[i] = 1;
      while (n) { const j = pila[--n]; k++; s += p[j]; const X = j % w, Y = (j / w) | 0; let b = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const a = X + dx, q = Y + dy; if (a < 0 || q < 0 || a >= w || q >= h) { b = true; continue; } const z = q * w + a; if (p[z] < 0.3) { b = true; continue; } if (!vis[z]) { vis[z] = 1; pila[n++] = z; } }
        if (b) bor.push([X, Y]); }
      if (k < 12 || s / k < 0.55) continue; const R = rectMin(casco(bor)); if (!R) continue; R.w += 1; R.h += 1; if (Math.min(R.w, R.h) < 3) continue;
      const d = R.w * R.h * 1.6 / (2 * (R.w + R.h)); cajas.push({cx: (R.cx + .5) * ex, cy: (R.cy + .5) * ey, w: (R.w + 2 * d) * ex, h: (R.h + 2 * d) * ey, t: R.t, p: s / k}); }
    return cajas;
  }
  async function leer(src, b) {
    const H = 48, w = Math.max(16, Math.min(1600, Math.round(b.w / b.h * H))), c = lienzo(w, H), x = c.getContext('2d', {willReadFrequently: true}); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, H);
    x.setTransform(w / b.w, 0, 0, H / b.h, w / 2, H / 2); x.rotate(-b.t); x.translate(-b.cx, -b.cy); x.drawImage(src, 0, 0);
    const t = new ort.Tensor('float32', tensor(x.getImageData(0, 0, w, H).data, w, H, [.5, .5, .5], [.5, .5, .5]), [1, 3, H, w]);
    const r = await O.rec.run({[O.rec.inputNames[0]]: t}), o = r[O.rec.outputNames[0]], T = o.dims[1], C = o.dims[2], d = o.data; let s = '', ant = 0, q = 0, n = 0;
    for (let i = 0; i < T; i++) { let m = 0, v = -1; for (let k = 0; k < C; k++) { const z = d[i * C + k]; if (z > v) { v = z; m = k; } } if (m && m !== ant) { s += O.dic[m] || ''; q += v; n++; } ant = m; }
    return {s, c: n ? q / n : 0};
  }
  async function pagina(src, lado, paso) {
    const cj = (await detectar(src, lado)).filter(b => b.w > b.h * 0.6); const out = [];
    for (let i = 0; i < cj.length; i++) { const r = await leer(src, cj[i]); if (r.s) out.push({...cj[i], s: r.s, c: r.c}); if (paso && i % 5 === 0) { paso(i / cj.length); await new Promise(z => setTimeout(z)); } }
    return out;
  }
  async function releer(src, L, paso) {   // segunda lectura con otros recortes: solo para lo que no cuadra
    const V = [[1.0, .82, 0], [1.04, 1.18, 0], [1.02, 1, .06], [1.02, 1, -.06]]; let k = 0;
    for (const b of L) { b.alt = b.alt || []; for (const [w, h, d] of V) { const r = await leer(src, {...b, w: b.w * w, h: b.h * h, cy: b.cy + d * b.h}); if (r.s && r.c > .5 && r.s !== b.s && !b.alt.includes(r.s)) b.alt.push(r.s); } if (paso && ++k % 3 === 0) { paso(k / L.length); await new Promise(z => setTimeout(z)); } }
  }
  async function votar(src, L) {   // lee varias veces los datos que no se pueden comprobar con otra cifra (fecha, números de factura)
    const V = [[1.0, .86, 0], [1.04, 1.15, 0], [1.02, 1, .05], [1.02, 1, -.05]];
    for (const b of L) { if (b.vot) continue; b.vot = []; for (const [w, h, d] of V) { const r = await leer(src, {...b, w: b.w * w, h: b.h * h, cy: b.cy + d * b.h}); b.vot.push(r.s || ''); } }
    await new Promise(z => setTimeout(z)); }
  g.OCR = {votar, releer, cargar, detectar, leer, pagina};
})(window);
