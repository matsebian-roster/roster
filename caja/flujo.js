// foto -> tiras (gira la foto si está tumbada y hace una segunda lectura de lo que no cuadra)
(function (g) {
  const girar = (b, n) => { const c = document.createElement('canvas'); c.width = n % 2 ? b.height : b.width; c.height = n % 2 ? b.width : b.height; const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(n * Math.PI / 2); x.drawImage(b, -b.width / 2, -b.height / 2); return c; };
  const util = T => T.filter(t => t.tipo !== 'pro' && t.tipo !== 'otro');
  g.leerFoto = async (bmp, lado, paso) => {
    const p0 = (a, z) => p => paso && paso(a + (z - a) * p); let src = bmp, L, T;
    const d = await OCR.detectar(src, 1280), v = d.filter(b => Math.max(b.w, b.h) > 3 * Math.min(b.w, b.h)), tumb = v.length > 6 && v.filter(b => b.h > b.w).length > v.length * .6;
    if (tumb) { for (const n of [1, 3]) { src = girar(bmp, n); L = await OCR.pagina(src, lado, p0(n === 1 ? 0 : .42, n === 1 ? .42 : .85)); T = TIRAS.leer(L); if (util(T).length) break; } }
    else { L = await OCR.pagina(src, lado, p0(0, .85)); T = TIRAS.leer(L); if (!util(T).length && L.length > 15) { const s2 = girar(bmp, 2), L2 = await OCR.pagina(s2, lado, p0(.4, .85)), T2 = TIRAS.leer(L2); if (util(T2).length) { src = s2; L = L2; T = T2; } } }
    let R = util(T), mal = R.filter(t => t.err.length || t.avi.length); const n0 = mal.length, peor = t => t.err.length * 2 + t.avi.length;
    // 2.ª pasada: cada tira que no cuadra se recorta y se lee sola, ampliada
    for (let i = 0; i < mal.length; i++) { const t = mal[i], B = t.t.L.concat(t.t.a), x0 = Math.min(...B.map(b => b.cx - b.w / 2)), x1 = Math.max(...B.map(b => b.cx + b.w / 2)), y0 = Math.min(...B.map(b => b.cy - b.h)), y1 = Math.max(...B.map(b => b.cy + b.h)), mx = (x1 - x0) * .14, my = (y1 - y0) * .12;
      const X = Math.max(0, x0 - mx), Y = Math.max(0, y0 - my), W = Math.min(src.width, x1 + mx) - X, H = Math.min(src.height, y1 + my) - Y, e = Math.min(2, 1700 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.round(W * e); c.height = Math.round(H * e); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, X, Y, W, H, 0, 0, c.width, c.height);
      const L2 = await OCR.pagina(c, 1700, p0(.85 + .1 * i / mal.length, .85 + .1 * (i + 1) / mal.length)), cand = util(TIRAS.leer(L2)).filter(q => q.tipo === t.tipo && Math.abs(q.t.a.cx / e + X - t.t.a.cx) < t.t.a.w * .8 && Math.abs(q.t.a.cy / e + Y - t.t.a.cy) < t.t.a.h * 4)[0];
      if (cand && peor(cand) < peor(t)) { R[R.indexOf(t)] = cand; cand.src = c; cand.L2 = L2; } }
    // 3.ª: segunda lectura de los números que siguen sin cuadrar
    mal = R.filter(t => t.err.length || t.avi.length);
    for (let i = 0; i < mal.length; i++) { const t = mal[i], LL = t.L2 || L; await OCR.releer(t.src || src, t.t.L.filter(b => /\d/.test(b.s) && b.s.length < 34), p0(.95 + .05 * i / mal.length, .95 + .05 * (i + 1) / mal.length)); const q = util(TIRAS.leer(LL)).filter(q => q.tipo === t.tipo && Math.abs(q.t.a.cx - t.t.a.cx) < 2 && Math.abs(q.t.a.cy - t.t.a.cy) < 2)[0]; if (q && peor(q) < peor(t)) R[R.indexOf(t)] = q; }
    // 4.ª: fecha y números de factura, por mayoría de lecturas
    for (const t of [...R]) { const bs = t.t.F.filter(f => f.crit).flatMap(f => f.b).filter(b => !b.vot); if (!bs.length) continue; await OCR.votar(t.src || src, bs); const q = util(TIRAS.leer(t.L2 || L)).filter(q => q.tipo === t.tipo && Math.abs(q.t.a.cx - t.t.a.cx) < 2 && Math.abs(q.t.a.cy - t.t.a.cy) < 2)[0]; if (q) { q.src = t.src; q.L2 = t.L2; R[R.indexOf(t)] = q; } }
    // dos lecturas de la misma caja en la misma foto: vale la que cuadra
    R = R.filter((t, i) => !R.some((q, j) => j !== i && t.err.length && !q.err.length && q.tipo === t.tipo && q.loc === t.loc && q.caja === t.caja && q.t.a === t.t.a));
    // número de pedidos de Glovo, Uber y Just Eat: un «1» suelto no se detecta solo, se lee el hueco entre el nombre y el importe
    for (const t of R) if (t.tipo === 'tpv' && !t.err.length) for (const c of t.cobros) { if (c.n || !c.imp || !/glovo|uber|justeat/.test(c.k) || !c.f) continue; const B = c.f.b, z = B[B.length - 1], a = B[B.length - 2]; if (!a || !/\d[.,]?\d\d$/.test(z.s)) continue;
      const q = Math.cos(z.t), m = {u0: a.u + a.w / 2, u1: z.u - z.w / 2}; if (m.u1 - m.u0 < z.h * .5) continue; for (const ex of [.05, .25, -.15]) { const u0 = m.u0 - z.h * ex, u1 = m.u1 + z.h * ex, uc = (u0 + u1) / 2, d = uc - z.u, g = t.t.ang, r = await OCR.leer(t.src || src, {cx: z.cx + d * Math.cos(g), cy: z.cy + d * Math.sin(g), w: u1 - u0, h: z.h, t: g}); const k = r.s.match(/^[^0-9]*([1-9]\d?)[^0-9]*$/); (c.h = c.h || []).push(r.s); if (k && r.c > .6) { c.n = +k[1]; break; } } }
    // comensales de Las Adelitas: un número suelto de una cifra («Barra 3») a veces no se detecta: se lee el hueco entre el nombre y la media
    for (const t of R) if ((t.tipo === 'adx' || t.tipo === 'adz') && t.centros && t.centros.some(c => c.n === undefined)) {
      for (const c of t.centros) { if (c.n !== undefined || !c.f) continue; const B = c.f.b, zi = B.findIndex(b => /\d[.,]\d\d/.test(b.s)), z = B[zi], a = B[zi - 1]; if (!z || !a) continue;
        const m = {u0: a.u + a.w / 2, u1: z.u - z.w / 2}; if (m.u1 - m.u0 < z.h * .5) continue;
        for (const ex of [.05, .25, -.15]) { const u0 = m.u0 - z.h * ex, u1 = m.u1 + z.h * ex, uc = (u0 + u1) / 2, d = uc - z.u, g = t.t.ang, r = await OCR.leer(t.src || src, {cx: z.cx + d * Math.cos(g), cy: z.cy + d * Math.sin(g), w: u1 - u0, h: z.h, t: g}); const k = r.s.match(/^[^0-9]*(\d{1,3})[^0-9]*$/); if (k && (r.c > .6 || r.c > .45 && c.med > 0 && Math.abs(+k[1] / c.med - Math.round(+k[1] / c.med)) < .02) && (+k[1] === 0) === (c.med === 0)) { c.n = +k[1]; break; } } }
      if (t.centros.every(c => c.n !== undefined)) { t.com = t.centros.reduce((a, c) => a + c.n, 0); t.err = t.err.filter(e => e !== 'los comensales'); } }
    return {L, T: R, otras: T.length - util(T).length, repetidas: n0};
  };
})(window);
