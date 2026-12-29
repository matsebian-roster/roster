// Entiende las tiras: separa las de una misma foto, sabe de qué local, día y turno son y saca venta y transacciones.
// Cada cifra se comprueba con otra de la propia tira; si no cuadra, no se da por buena.
(function (g) {
  const r2 = x => Math.round(x * 100) / 100, ig = (a, b, t = .011) => Math.abs(a - b) <= t;
  const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/：/g, ':').replace(/，/g, ',').replace(/[^A-Z0-9%:,./-]/g, '');
  const lev = (a, b) => { const d = Array.from({length: b.length + 1}, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
  const empieza = (s, e, tol = 1) => { const a = s.slice(0, e.length); return a.length >= e.length - tol && lev(a, e) <= tol; };
  const contiene = (s, e, tol = 1) => { for (let i = 0; i + e.length - tol <= s.length; i++) if (lev(s.substr(i, e.length), e) <= tol) return true; return false; };
  const dinero = s => { const o = []; const t = s.replace(/：/g, ':').replace(/，/g, ',').replace(/(\d)\s*([.,])\s*(\d{2})(?!\d)/g, '$1$2$3'); const re = /(\d{1,3}(?:\.\d{3})+(?=[.,]\d\d(?!\d))|\d+)[.,](\d{2})(?!\/)/g; let m; while ((m = re.exec(t))) o.push(+(m[1].replace(/\./g, '') + '.' + m[2])); return o; };
  const fechaHora = s => { const m = s.replace(/\s/g, '').replace(/：/g, ':').match(/([0-3]?\d)\/([01]\d)\/(20\d\d)(?:,?(?:HORA:)?([0-2]\d)[:.]?([0-5]\d))?/i); return m ? {f: `${m[3]}-${m[2]}-${m[1].padStart(2, '0')}`, h: m[4] ? +m[4] + +m[5] / 60 : null, hora: m[4] ? m[4] + ':' + m[5] : ''} : null; };
  const diaAntes = f => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };

  // ---------- separar las tiras de una foto
  const ANC = [['tpv', s => /ERM[I1L]NAL.?\d/.test(s) || contiene(s, 'TERMINAL:', 1) && /\d{2,3}-?\d\d/.test(s)], ['kio', s => contiene(s, 'CIERREDECAJA', 2)], ['adx', s => contiene(s, 'INFORMEDEVENTAS', 3) || /^.?IN[A-Z]{2,6}DEVENTAS/.test(s)], ['adz', s => contiene(s, 'INFORMEDECAJAGLOBAL', 4) || /INF[A-Z]{0,4}DECAJAG/.test(s) || contiene(s, 'CAJAGLOBAL', 2)],
    ['pro', s => lev(s, 'PROSEGUR') <= 2], ['otro', s => contiene(s, 'FACTURASIMPLIFICADA', 3)], ['otro', s => s === 'BBVA' || s === 'BBVN']];
  const IZQ = {tpv: ['CALCULADO', 'CONTADO', 'APERTURA', 'FALTAN', 'SOBRAN', 'CLIENTES', 'FACTURAS', 'REIMPRESIONES', 'FORMACOBRO', 'EFECTIVO', 'TARJETA', 'GLOVOTARJ', 'UBEREATS', 'DETALLES'],
    kio: ['KIOSCO:', 'N.CIERRE', 'MAQUINA', 'FRAS.ANUL', 'PRIMERAFAC', 'ULTIMAFAC', '%IVA', 'TOTALKIOSCOS'], pro: ['DEPOSITO', 'NOMBRE:', 'DENOMINA', 'TOTAL', 'BILLETES', 'GRACIAS', 'USUARIO:', 'ORGANIZACION', 'DISPOSITIVO'], otro: [],
    adx: ['APERTURA', 'MOVIMIENTOS', 'COBROS', 'AGORAPAY', 'EFECTIVO', 'TARJETA', 'COMENSALES', 'DEVOLUCIONES', 'CANCELACIONES', 'OPERACIONES', 'IMPRESION'],
    adz: ['PUNTODE', 'FECHADE', 'INICIODE', 'USUARIO', 'SALDO', 'COBROS', 'AGORAPAY', 'EFECTIVO', 'TARJETA', 'TOTALFACTURAS', 'IMPUESTOS', 'PROPINAS', 'TOTALALBARANES', 'COMENSALES', 'BEBIDAS', 'DEVOLUCIONES', 'PRODUCTO']};
  function separar(L) {
    L.forEach(b => { b.n = plano(b.s); b.x0 = b.cx - b.w / 2 * Math.cos(b.t); b.x1 = b.cx + b.w / 2 * Math.cos(b.t); });
    const T = [];
    for (const b of L) { const a = ANC.find(([, f]) => f(b.n)); if (a) T.push({tipo: a[0], a: a[0] === 'kio' ? {...b, w: Math.max(b.w, b.h * 11.5)} : b, L: [], arriba: /^BBV/.test(b.n)}); }
    // 28-12: el título («Informe de caja global» / «Informe de ventas») a veces no se lee: vale la línea de la empresa, que va justo debajo
    if (!T.some(t => t.tipo === 'adx' || t.tipo === 'adz')) { const b = L.find(b => contiene(b.n, 'SABORESADELITAS', 3)); if (b) { const tipo = L.some(q => contiene(q.n, 'PUNTODEVENTA', 3) || contiene(q.n, 'SALDOINICIAL', 3)) ? 'adz' : L.some(q => contiene(q.n, 'MOVIMIENTOSDECAJA', 4)) ? 'adx' : null; if (tipo) T.push({tipo, a: {...b, w: b.w * 1.6}, L: [], arriba: false}); } }
    // 29-12: tira de cierre fotografiada entera, oscura o movida: no se leen ni el título ni la empresa. Se reconoce por sus otras líneas y el título se coloca donde le toca
    if (!T.some(t => ['adx', 'adz', 'tpv', 'kio'].includes(t.tipo))) {
      const tol = e => e.length > 13 ? 4 : e.length > 9 ? 3 : 2, busca = E => E.map(e => L.find(b => b.w > b.h * 2 && b.n.length >= e.length - tol(e) && lev(b.n.slice(0, e.length), e) <= tol(e))).filter(Boolean);
      const Z = busca(['PUNTODEVENTA', 'FECHADENEGOCIO', 'INICIODEJORNADA', 'USUARIOAPERTURA', 'USUARIOCIERRE', 'SALDOINICIAL', 'COBROSREGISTRADOS', 'INGRESOSENCAJA', 'GASTOSDECAJA', 'SALDOFINAL', 'TOTALFACTURAS', 'IMPUESTOSTOTALES', 'COBROSTOTALES', 'PROPINASREGISTRADAS', 'TOTALALBARANES', 'TOTALPEDIDOS', 'ARQUEODECAJA']), X = busca(['MOVIMIENTOSDECAJA', 'COBROS', 'INCIDENCIAAGORAPAY', 'COMENSALESPORCENTRODEVENTA', 'DEVOLUCIONESPORPRODUCTO', 'CANCELACIONESPORUSUARIO']), mov = X.length && contiene(X[0].n, 'MOVIMIENTOSDECAJA', 4);
      const tipo = Z.length > 2 ? 'adz' : mov && X.length > 2 ? 'adx' : null;
      if (tipo) { const E = (tipo === 'adz' ? Z : X).sort((a, b) => a.cy - b.cy), h = E.map(b => b.h).sort((a, b) => a - b)[E.length >> 1], t = E.map(b => b.t).sort((a, b) => a - b)[E.length >> 1], y = E[0].cy - h * 5; T.push({tipo, a: {cx: E[0].x0 + h * 6.5 - Math.tan(t) * (y - E[0].cy), cy: y, w: h * (tipo === 'adz' ? 9.2 : 7), h: h * 1.45, t, n: '', s: '', c: 1}, L: [], arriba: false}); } }
    for (const t of T) {
      const cand = L.filter(b => b.cy > t.a.cy - t.a.h && Math.abs(b.cx - t.a.cx) < t.a.w * 1.3), an = cand.filter(b => b.w > b.h * 4 && b.w > t.a.h * 4).map(b => b.t).sort((a, b) => a - b);
      t.ang = an.length ? an[an.length >> 1] : t.a.t;
      const pts = cand.filter(b => b.x0 < t.a.cx - t.a.w * .12 && IZQ[t.tipo].some(e => empieza(b.n, e, e.length > 7 ? 2 : 1))).map(b => [b.cy, b.x0]);
      if (pts.length > 2) { let mejor = null;   // recta del borde izquierdo (la que más etiquetas toca)
        for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { if (Math.abs(pts[j][0] - pts[i][0]) < t.a.h * 2) continue; const m = (pts[j][1] - pts[i][1]) / (pts[j][0] - pts[i][0]); if (Math.abs(m) > .5) continue; const c = pts[i][1] - m * pts[i][0]; const n = pts.filter(p => Math.abs(m * p[0] + c - p[1]) < t.a.h * .6).length; if (!mejor || n > mejor.n) mejor = {m, c, n}; }
        if (mejor) t.izq = y => mejor.m * y + mejor.c; }
      if (!t.izq) { const m = -Math.tan(t.ang), d = {tpv: .62, kio: .85, adx: .95, adz: .8, pro: .6, otro: .9}[t.tipo] * (t.arriba ? .67 : 1); t.izq = y => t.a.cx - t.a.w * d + m * (y - t.a.cy); }
    }
    for (const b of L) { if (b.h > b.w * 1.3) continue; let m = null, d = 1e9; for (const t of T) { if (b.cy < t.a.cy - t.a.h * 6 || t.arriba && b.cy < t.a.cy - t.a.h) continue;   // 19-12: el tique del datáfono (BBVA) empieza en su logo: no se queda lo que hay encima (Z Princesa 18-12: se llevaba la columna de importes)
       const z = b.x0 - t.izq(b.cy); if (z > -t.a.h * 1.1 && z < d && z < t.a.w * ({tpv: 1.36, kio: 1.85, pro: 2, adx: 2.1, adz: 2.1}[t.tipo] || 9)) { d = z; m = t; } } if (m) m.L.push(b); }
    // 28-12: en las tiras largas de Adelitas el giro cambia de arriba abajo (foto en perspectiva): con un solo giro cada etiqueta se emparejaba con el importe de la fila de al lado
    for (const t of T) if ((t.tipo === 'adx' || t.tipo === 'adz') && t.L.length > 20) { const w = t.L.filter(b => b.w > b.h * 5), med = q => q.sort((a, b) => a - b)[q.length >> 1]; if (w.length < 8) continue;
      const pend = []; for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) if (Math.abs(w[j].cy - w[i].cy) > t.a.h * 8) pend.push((w[j].t - w[i].t) / (w[j].cy - w[i].cy));
      const m = pend.length ? med(pend) : 0, n0 = med(w.map(b => b.t - m * b.cy)), k = med(t.L.map(b => b.h)) * .2; let mejor = null;
      for (let d = -.024; d <= .0241; d += .004) { const v = t.L.map(b => b.cy - (b.cx - t.a.cx) * Math.tan(n0 + d + m * b.cy)), o = v.slice().sort((x, y) => x - y); let n = -Math.abs(d) * 100;
        for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length && o[j] - o[i] < 3 * k; j++) n += Math.exp(-(((o[j] - o[i]) / k) ** 2)); if (!mejor || n > mejor.n) mejor = {v, n}; }
      t.v = new Map(t.L.map((b, i) => [b, mejor.v[i]])); }
    for (const t of T) { const c = Math.cos(t.ang), s = Math.sin(t.ang); t.L.forEach(b => { b.v = t.v ? t.v.get(b) : -b.cx * s + b.cy * c; b.u = b.cx * c + b.cy * s; }); t.L.sort((a, b) => a.v - b.v);
      t.F = []; for (const b of t.L) { const f = t.F[t.F.length - 1]; if (f && Math.abs(b.v - f.v) < Math.min(b.h, f.h) * .5) { f.b.push(b); f.v = f.b.reduce((a, q) => a + q.v * q.w, 0) / f.b.reduce((a, q) => a + q.w, 0); f.h = Math.max(f.h, b.h); } else t.F.push({v: b.v, h: b.h, b: [b]}); }
      t.F.forEach(f => { f.b.sort((a, b) => a.u - b.u); f.s = f.b.map(b => b.s + (b.alt ? '' : '')).join(' '); f.n = plano(f.s); f.d = f.b.flatMap(b => dinero(b.s)); }); }
    return T;
  }
  // importes posibles de una fila: lo leído y las segundas lecturas
  const posibles = f => { const o = []; f.b.forEach(b => { [b.s, ...(b.alt || [])].forEach(s => dinero(s).forEach(v => o.push(v))); }); return [...new Set(o)]; };
  const buscar = (F, e, tol, desde = 0) => F.findIndex((f, i) => i >= desde && f.b.some(b => empieza(b.n, e, tol)));
  const entero = f => { const o = []; f.b.forEach(b => [b.s, ...(b.alt || [])].forEach(s => { const m = s.replace(/：/g, ':').replace(/，/g, ',').replace(/\d+[,.]\d\d/g, ' ').match(/(?<![\d-])\d{1,4}(?!\d)/g); if (m) o.push(...m.map(Number)); })); return [...new Set(o)]; };
  const CIF = {E: 0, O: 0, Q: 0, D: 0, C: 0, I: 1, L: 1, S: 5, B: 8, Z: 2, G: 6, A: 4};
  const serie = f => { const o = []; f.b.forEach(b => [b.s, ...(b.alt || [])].forEach(s => { const t = plano(s).replace(/[^A-Z0-9:.]/g, ''), m = t.match(/[B8][PL1I]([0-9A-Z]{7})/) || t.match(/([0-9A-Z]{7})$/); if (!m) return; const d = [...m[1]].map(c => CIF[c] !== undefined ? CIF[c] : c).join(''); if (/^\d{7}$/.test(d) && (m[1].match(/[A-Z]/g) || []).length < 3) o.push(+d); })); return [...new Set(o)]; };
  const serie1 = s => { const t = plano(s).replace(/[^A-Z0-9:.]/g, ''), m = t.match(/[B8][PL1I]([0-9A-Z]{7})/) || t.match(/([0-9A-Z]{7})$/); if (!m) return null; const d = [...m[1]].map(c => CIF[c] !== undefined ? CIF[c] : c).join(''); return /^\d{7}$/.test(d) && (m[1].match(/[A-Z]/g) || []).length < 4 ? +d : null; };   // 17-12: «TBPsee5544» (dos ceros leídos como «e» y el 5 como «s») también vale
  // mayoría entre cinco lecturas de la misma fila; sin mayoría clara no vale
  const mayoria = (f, leer1, id = x => x) => { f.crit = true; const n = f.b.some(b => b.vot) ? 4 : 0, c = new Map(); for (let i = 0; i <= n; i++) { const v = leer1(f.b.map(b => i && b.vot ? b.vot[i - 1] : b.s).join(' ')); if (v == null) continue; const k = id(v), o = c.get(k) || {v, n: 0}; o.n++; c.set(k, o); } const t = [...c.values()].sort((a, b) => b.n - a.n)[0]; return t ? {v: t.v, ok: !n || t.n >= 3} : {v: null, ok: false}; };
  const idF = x => x.f + (x.h == null ? '' : 'h');
  const reciente = f => { const d = (Date.now() - Date.parse(f + 'T12:00:00Z')) / 864e5; return d > -1.5 && d < 75; };
  const LOCT = {117: 'jz', 73: 'dh'};
  const turnoDe = fh => { if (!fh || fh.h == null) return null; if (fh.h < 7) return {f: diaAntes(fh.f), turno: 'noche'}; return {f: fh.f, turno: fh.h < 19.5 ? 'mediodia' : 'noche'}; };

  function tpv(t) {
    const F = t.F, R = {tipo: 'tpv', err: [], avi: []}, txt = F.map(f => f.n);
    const term = F.map(f => f.n.match(/[MN]?[I1L]?NAL[^0-9]?(\d{2,3})[-.,]?(\d\d)/)).find(Boolean); if (term) { R.loc = LOCT[term[1]] || (/17$/.test(term[1]) ? 'jz' : null); R.num = +term[2]; }
    const nom = txt.findIndex(s => /^TPV\d?/.test(s)); const auto = txt.slice(0, 12).some(s => /AUTO$/.test(s));
    R.caja = auto || R.num === 4 || R.num === 3 ? 'auto' : R.num === 2 || /^TPV2/.test(txt[nom] || '') ? 'c2' : 'c1';
    if (!R.loc) R.loc = txt.some(s => contiene(s, 'JEREZ', 1)) ? 'jz' : txt.some(s => contiene(s, 'DOSHERMANAS', 2)) ? 'dh' : null;
    if (nom >= 0 && F[nom + 1]) R.quien = F[nom + 1].n.replace(/[^A-Z]/g, '');
    const ci = F.findIndex((f, i) => /^.?CIERRE:?$/.test(f.n) && i > 3), cal = buscar(F, 'CALCULADO', 2);
    const fhs = F.slice(ci > 0 ? ci : 0, cal > 0 ? cal : 22).map(f => fechaHora(f.s)).filter(Boolean); R.fh = fhs.filter(x => x.h != null).pop() || fhs.pop() || null;
    if (R.fh) { const fi = F.slice(ci > 0 ? ci : 0, cal > 0 ? cal : 22).filter(f => { const q = fechaHora(f.s); return q && q.f === R.fh.f && q.h === R.fh.h; }).pop(), m = mayoria(fi, fechaHora, x => x.h == null ? x.f : x.f + turnoDe(x).turno); if (m.ok && m.v.h != null && reciente(m.v.f)) R.fh = m.v; else if (R.fh.h != null) R.fh = null; }
    // facturas = última − primera + 1
    const ifa = buscar(F, 'FACTURAS', 2), ipr = F.findIndex((f, i) => i > ifa && contiene(f.n, 'PRIMERA', 1)), iul = F.findIndex((f, i) => i > ifa && contiene(f.n, 'ULTIMA', 1));
    const fa = ifa >= 0 ? entero(F[ifa]) : [], pr = ipr >= 0 ? serie(F[ipr]) : [], ul = iul >= 0 ? serie(F[iul]) : [];
    for (const p of pr) for (const u of ul) if (u >= p && fa.includes(u - p + 1)) { R.fact = u - p + 1; R.desde = p; R.hasta = u; }
    const ib = F.findIndex((f, i) => i > (ifa > 0 ? ifa : 5) && (contiene(f.n, 'I.V.A.IMP', 2) || /^BASE/.test(f.n))), ifc = buscar(F, 'FORMACOBRO', 2), ide = buscar(F, 'DETALLES', 2);
    const fin = ide > 0 ? ide : F.length, it = F.findIndex((f, i) => i > ib && i < fin && f.b.some(b => empieza(b.n, 'TOTAL:', 1)));
    // local y caja: lo dicen el terminal, el nombre y la serie de las facturas (TBP1… / TBL3…); si no coinciden, no se adivina
    const se = [ipr, iul].map(i => i >= 0 ? F[i].b.map(b => b.n.match(/T[B8]([PL])([1-4])\d{6}$/)).find(Boolean) : null), sr = se[0] && se[1] && se[0][1] === se[1][1] && se[0][2] === se[1][2] ? se[0] : null, acuerdo = v => { const u = [...new Set(v.filter(Boolean))]; return u.length === 1 ? u[0] : null; }, CJ = {1: 'c1', 2: 'c2', 3: 'auto', 4: 'auto'}, tp = nom >= 0 ? txt[nom].match(/^TPV([1-4])/) : null;
    R.loc = acuerdo([term && LOCT[term[1]], txt.some(q => contiene(q, 'JEREZ', 1)) && 'jz', txt.some(q => contiene(q, 'DOSHERMANAS', 2)) && 'dh', sr && (sr[1] === 'P' ? 'jz' : 'dh')]);
    R.caja = acuerdo([term && CJ[R.num], auto && 'auto', tp && CJ[tp[1]], sr && CJ[sr[2]]]);
    const base = ib >= 0 ? F.slice(ib + 1, it > 0 ? it : ib + 4).find(f => dinero(f.s).length >= 2) : null, tot = it >= 0 ? posibles(F[it]) : [];
    if (R.fact === undefined && fa.includes(0) && !pr.length) R.fact = 0;
    // el «0» o el «1» sueltos a veces no se ven: caja a cero (sin facturas y todo a 0,00) o una sola factura (primera = última)
    const cero = i => i >= 0 && F[i].d && dinero(F[i].s).length && dinero(F[i].s).every(v => v === 0), sinNum = i => i >= 0 && !/\d{2}/.test(F[i].n);
    if (R.fact === undefined && !fa.length && sinNum(ipr) && sinNum(iul) && cero(it) && cero(cal)) R.fact = 0;
    if (R.fact === undefined && !fa.length && pr.length === 1 && ul.length === 1 && pr[0] === ul[0] && F[ipr].n.slice(-7) === F[iul].n.slice(-7)) { R.fact = 1; R.desde = R.hasta = pr[0]; }
    // formas de cobro
    R.cobros = []; if (ifc >= 0 && ib > ifc) { let u = null; for (let i = ifc + 1; i < ib; i++) { const f = F[i], s = f.n.replace(/^[.,-]+/, ''); if (!f.d.length) { if (/^IMPORTE|^[-.]*$/.test(s) || !s) continue; }
        if (/DEC[:.]|D[I1L]F[:.]/.test(s)) { if (u) { const q = posibles(f).filter(v => v > 0); u.v2 = q; } continue; }
        const k = empieza(s, 'EFECTIVO', 2) ? 'efectivo' : empieza(s, 'TARJETA', 2) ? 'tarjeta' : empieza(s, 'GLOVO', 1) ? 'glovo' : empieza(s, 'UBER', 1) ? 'uber' : empieza(s, 'JUSTEAT', 2) ? 'justeat' : empieza(s, 'SODEXO', 2) ? 'sodexo' : null;
        if (!k && !f.d.length) continue; u = {k: k || 'otro', t: f.s, v: posibles(f), v2: [], ope: entero(f), f}; if (u.v.length || k) R.cobros.push(u); } }
    // total: lo dicen la línea TOTAL, la línea de IVA y la suma de cobros; hacen falta dos que coincidan
    const votos = new Map(), vota = (v, q) => { v = r2(v); for (const k of votos.keys()) if (ig(k, v)) { votos.get(k).add(q); return; } votos.set(v, new Set([q])); };
    tot.forEach(v => vota(v, 'total'));
    if (base) { const p = posibles(base); p.forEach(a => p.forEach(b => p.forEach(c => { if (a > b && c > a && ig(a + b, c) && Math.abs(b / a - .1) < .004) vota(c, 'iva'); }))); p.forEach(a => p.forEach(c => { if (c > a && Math.abs(c / a - 1.1) < .0015) vota(c, 'iva2'); })); }
    const op = R.cobros.map(c => { const o = [...c.v, ...c.v2]; c.v.forEach(v => { const t = v.toFixed(2); if (t.length > 5) o.push(+t.slice(1)); if (t.length > 6) o.push(+t.slice(2)); }); return [...new Set(o)].filter(v => v > 0); }); let sol = null;
    if (op.length && op.every(x => x.length) && op.reduce((a, x) => a * x.length, 1) < 20000) { const combos = [[]]; let C = combos; for (const x of op) C = C.flatMap(c => x.map(v => [...c, v])); const sumas = C.map(c => ({c, s: r2(c.reduce((a, v) => a + v, 0))})); for (const z of sumas) if ([...votos.keys()].some(v => ig(v, z.s))) { vota(z.s, 'cobros'); if (!sol || R.cobros.filter((c, i) => c.v[0] === z.c[i]).length > R.cobros.filter((c, i) => c.v[0] === sol.c[i]).length) sol = z; } }
    const el = [...votos].sort((a, b) => b[1].size - a[1].size)[0];
    if (R.fact === 0 && (!el || el[0] === 0)) { R.total = 0; R.cobros = []; }
    else if (el && el[1].size >= 2) R.total = el[0];
    if (R.total && sol && ig(sol.s, R.total)) R.cobros.forEach((c, i) => c.imp = sol.c[i]); else if (R.total) { R.avi.push('cobros'); }
    R.cobros.forEach(c => { c.n = c.ope.find(x => x > 0 && x < 400); });
    if (R.total === undefined) R.err.push('el total'); if (R.fact === undefined) R.err.push('el número de facturas'); if (!R.loc) R.err.push('el local'); if (!R.caja) R.err.push('qué caja es'); if (!R.fh || R.fh.h == null) R.err.push('la fecha y hora de cierre');
    Object.assign(R, {dia: turnoDe(R.fh)}); return R;
  }
  function kio(t) {
    const F = t.F, R = {tipo: 'kio', caja: 'kio', err: [], avi: [], k: []}, txt = F.map(f => f.n);
    R.loc = txt.some(s => contiene(s, 'DOSHERMANAS', 2)) ? 'dh' : txt.some(s => contiene(s, 'JEREZ', 1) || contiene(s, 'LUZSHOPPING', 2)) ? 'jz' : null;
    const ff = F.find(f => { const q = fechaHora(f.s); return q && q.h != null; }), mf = ff ? mayoria(ff, fechaHora, x => x.h == null ? x.f : x.f + turnoDe(x).turno) : null; R.fh = mf && mf.ok && mf.v.h != null && reciente(mf.v.f) ? mf.v : null;
    const iva = f => { const p = posibles(f), o = []; p.forEach(a => p.forEach(b => p.forEach(c => { if (a > b && c > a && ig(a + b, c, .021) && Math.abs(b / a - .1) < .006) o.push(c); }))); if (!o.length) p.forEach(a => p.forEach(b => { if (a > b && Math.abs(b / a - .1) < .0006 + .006 / a) o.push(r2(a + b)); })); return [...new Set(o)]; };
    const itk = F.findIndex(f => contiene(f.n, 'TOTALKIOSCOS', 2)); let ini = -1;
    for (let i = 0; i < F.length; i++) if (contiene(F[i].n, 'PRIMERAFACTURA', 3) && (itk < 0 || i < itk)) {
      const lim = F.findIndex((f, j) => j > i && contiene(f.n, 'PRIMERAFACTURA', 3)), hasta = Math.min(lim > 0 ? lim : F.length, itk > 0 ? itk : F.length), iu = F.findIndex((f, j) => j > i && j < hasta && contiene(f.n, 'ULTIMAFACTURA', 3));
const a = mayoria(F[i], serie1), b = iu > 0 ? mayoria(F[iu], serie1) : {}, par = a.ok && b.ok && a.v != null && b.v >= a.v && b.v - a.v < 250 ? [a.v, b.v] : undefined;
      const im = iu > 0 ? F.slice(iu + 1, hasta).map(iva).find(x => x.length) : null; R.k.push({par, imp: im || []}); }
    const tk = itk >= 0 ? F.slice(itk + 1).map(iva).find(x => x.length) : null;
    const C = R.k.reduce((c, k) => c.flatMap(x => (k.imp.length ? k.imp : [NaN]).map(v => [...x, v])), [[]]), ok = tk && C.find(c => tk.some(v => ig(v, c.reduce((a, b) => a + b, 0), .03)));
    if (ok && R.k.length) { R.total = tk.find(v => ig(v, ok.reduce((a, b) => a + b, 0), .03)); R.k.forEach((k, i) => k.v = ok[i]); } else R.err.push('la venta de kioscos');
    if (R.k.length && R.k.every(k => k.par)) { R.fact = R.k.reduce((a, k) => a + k.par[1] - k.par[0] + 1, 0); R.k.forEach(k => { k.n = k.par[1] - k.par[0] + 1; if (k.v > 0 && (k.v / k.n > 120 || k.v / k.n < 2)) { R.err.push('las facturas de un kiosco'); } }); } else R.err.push('las facturas de los kioscos');
    if (!R.loc) R.err.push('el local'); if (!R.fh) R.err.push('la fecha y hora'); R.dia = turnoDe(R.fh); return R;
  }
  function comprobar(R, F) {
    if (F) { R.delivery = F.filter(f => /^(GLOVO|UBER|JUSTEAT)/.test(f.n) && f.d.length).reduce((a, f) => a + f.d[f.d.length - 1], 0); R.imps = [...new Set(F.flatMap(posibles))].filter(v => v > 0); }
    if (R.com === undefined || !(R.total > 0) || !R.centros) return; const dl = R.delivery || 0, k = R.centros.reduce((a, c) => a + c.n * c.imp, 0), q = R.total - k, I = R.imps || [], m = .3 + .005 * R.com;
    if (Math.abs(q - (dl < R.total ? dl : 0)) <= R.total * .1) return;
    if (q > 0 && I.some(a => Math.abs(a - q) <= m || I.some(b => a > b && Math.abs(a + b - q) <= .1))) return;   // el nombre (UBER, GLOVO…) no se leyó, pero su importe sí está en la tira
    R.com = undefined; if (!R.err.includes('los comensales')) R.err.push('los comensales'); }
  function adel(t) {   // X de mediodía («Informe de ventas») y Z de cierre («Informe de caja global»)
    const F = t.F, R = {tipo: t.tipo, err: [], avi: []}, txt = F.map(f => f.n), z = t.tipo === 'adz';
    const pv = F.map(f => f.n.match(/(PR[I1L]|IBZ|[I1L][B8][I1L]|IBIZA|PRINCESA)-?[T1I]PV/)).find(Boolean); R.loc = pv ? (/^PR/.test(pv[1]) ? 'pri' : 'ibz') : null;
    const fn = F.slice(0, 14).map(f => fechaHora(f.s)).filter(Boolean); const neg = F.slice(0, 14).find(f => /NEGOCIO/.test(f.n)); R.dia = null; const ff = neg && fechaHora(neg.s) ? neg : F.slice(0, 14).find(f => fechaHora(f.s)), mf = ff ? mayoria(ff, fechaHora, x => x.f) : null, f0 = mf && mf.ok && reciente(mf.v.f) && F.filter(f => { const q = fechaHora(f.s); return q && q.f === mf.v.f; }).length > 1 ? mf.v : null;
    if (f0) R.dia = {f: f0.f, turno: z ? 'noche' : 'mediodia'};
    if (!R.dia) {   // 17-12: si la fecha de negocio no sale clara (Z Ibiza 16-12: «2028» en 3 de 5 lecturas), vale la que se repite en 2 o más líneas de la cabecera (inicio y fin de jornada)
      const cu = new Map(); F.slice(0, 14).forEach(f => { const q = new Set([f.s, ...f.b.flatMap(b => b.vot || [])].map(fechaHora).filter(x => x && reciente(x.f)).map(x => x.f)); q.forEach(d => cu.set(d, (cu.get(d) || 0) + 1)); });
      const m = [...cu].sort((a, b) => b[1] - a[1]); if (m.length && m[0][1] >= 2 && (m.length === 1 || m[1][1] < m[0][1])) R.dia = {f: m[0][0], turno: z ? 'noche' : 'mediodia'}; }
    const ic = F.findIndex(f => contiene(f.n, 'COMENSALESPOR', 3)), ig1 = buscar(F, 'IMPUESTOSTOTALES', 4);
    let tot = [], imp = [], base = [];
    const cab = F.slice(0, ic > 0 ? ic : 40);
    const sinCuenta = f => posibles(f).map(v => v >= 10000 ? r2(v % 10000) : v);   // 28-12: «58 2.693,32» leído sin espacio («582.693,32»)
    if (z) { cab.forEach((f, i) => { if (contiene(f.n, 'TOTALFACTURAS', 3) || contiene(f.n, 'COBROSTOTALES', 3) || /VENTAS:/.test(f.n)) [f, cab[i - 1], cab[i + 1]].forEach(q => q && tot.push(...sinCuenta(q))); }); cab.forEach(f => imp.push(...sinCuenta(f)));
      const cu = new Map(); cab.forEach(f => sinCuenta(f).forEach(v => cu.set(v, (cu.get(v) || 0) + 1))); const cs = [...cu].filter(([v, n]) => n >= 2 && v > 20).sort((a, b) => b[0] - a[0]).filter(([v]) => imp.some(i => i > 0 && Math.abs(i / (v - i) - .1) < .004)), exac = v => imp.some(i => Math.abs(i - v / 11) < .02), c = cs.find(([v]) => exac(v)) || cs.find(([v, n]) => n >= 3);   // 29-12: con el IVA clavado bastan 2 lecturas iguales; si no, hacen falta 3 (1.158,61 por 1.168,61)
      if (c) { const i = imp.filter(x => x > 0).sort((a, b) => Math.abs(a / (c[0] - a) - .1) - Math.abs(b / (c[0] - b) - .1))[0]; R.total = c[0]; R.neta = r2(c[0] - i); } }
    else { const p = cab.flatMap(posibles); const cu = new Map(); p.forEach(v => cu.set(v, (cu.get(v) || 0) + 1)); let m = null; for (const [c, n] of cu) if (n >= 2) for (const [a] of cu) for (const [b] of cu) if (a > b && b > 0 && ig(a + b, c) && Math.abs(b / a - .1) < .004 && (!m || c > m.c)) m = {a, c}; if (m) { R.total = m.c; R.neta = m.a; } }
    if (R.total === undefined) R.err.push('la venta');
    // 28-12: si aún no hay fecha en la Z: inicio y fin de jornada son el mismo día o el siguiente, y vale el de inicio
    if (!R.dia && z) { const q = F.slice(0, 14).map(f => fechaHora(f.s)).filter(x => x && reciente(x.f)).map(x => x.f); for (let i = 1; i < q.length && !R.dia; i++) if (q[i] === q[i - 1] || diaAntes(q[i]) === q[i - 1]) R.dia = {f: q[i - 1], turno: 'noche'}; }
    if (ic >= 0) { const o = []; for (let i = ic + 1; i < Math.min(F.length, ic + 12); i++) { const f = F[i]; if (/FAMILIA|DEVOLUC|CANCELA/.test(f.n)) break; if (/COM\.|MEDIA/.test(f.n)) continue; const d = f.d; if (d.length < 2) continue; const e = entero({b: f.b.map(b => ({...b, s: b.s.replace(/\d+[.,]\d\d/g, ' ')}))}); o.push({t: f.s, e, med: d[0], imp: d[1], f}); }
      R.centros = o.map(c => { const ok = c.e.filter(n => n === 0 ? c.med === 0 : c.med > 0 && Math.abs(n / c.med - Math.round(n / c.med)) < .03 + .006 * n / c.med / c.med), uno = c.e.length === 1 && (c.e[0] === 0) === (c.med === 0) ? c.e[0] : undefined; return {...c, n: ok.length ? ok[0] : c.med === 0 && c.imp === 0 ? 0 : uno}; });   // 17-12: «Media Com.» no siempre divide justo (Sala 25 · 1,80): si solo hay un número entero en la línea, vale ese
      // 17-12: lo que falta se saca de la propia tira: venta − Glovo/Uber/Just Eat = Σ comensales × «Imp./Com.» (X Ibiza 16-12: 3×7,82 + 6×18,39 = 133,80)
      if (R.total !== undefined) { const ic2 = ic > 0 ? ic : F.length, del = F.slice(0, ic2).filter(f => /^(GLOVO|UBER|JUSTEAT)/.test(f.n) && f.d.length).reduce((a, f) => a + f.d[f.d.length - 1], 0), obj = R.total - del, fal = R.centros.filter(c => c.n === undefined);
        if (fal.length === 1 && fal[0].imp > 0) { const k = R.centros.filter(c => c.n !== undefined).reduce((a, c) => a + c.n * c.imp, 0), x = Math.round((obj - k) / fal[0].imp); if (x >= 0 && Math.abs(obj - k - x * fal[0].imp) <= .02 + .005 * x) fal[0].n = x; }
        else if (fal.length > 1 && fal.every(c => c.imp > 0)) { const B = fal.map(c => c.imp), k = R.centros.filter(c => c.n !== undefined).reduce((a, c) => a + c.n * c.imp, 0), sol = [], prueba = (i, resto, acc) => { if (sol.length > 1) return; if (i === B.length - 1) { const x = Math.round(resto / B[i]), nt = acc.reduce((a, b) => a + b, 0) + x; if (x >= 0 && Math.abs(resto - x * B[i]) <= .02 + .005 * nt) sol.push(acc.concat(x)); return; } for (let n = 0; n * B[i] <= resto + .05 && n < 400; n++) prueba(i + 1, resto - n * B[i], acc.concat(n)); }; prueba(0, obj - k, []); if (sol.length === 1) fal.forEach((c, i) => { c.n = sol[0][i]; }); } }
      if (o.length && R.centros.every(c => c.n !== undefined)) R.com = R.centros.reduce((a, c) => a + c.n, 0); else R.err.push('los comensales'); } else R.err.push('los comensales');
    // 29-12: si solo baila el año (2028 por 2026), valen el día y el mes cuando salen en 2 líneas de la cabecera
    if (!R.dia) { const cu = new Map(), hoy = new Date(), anios = [hoy.getUTCFullYear(), hoy.getUTCFullYear() - 1]; F.slice(0, 14).forEach(f => { const q = new Set([f.s, ...f.b.flatMap(b => b.vot || [])].map(fechaHora).filter(Boolean).map(x => anios.map(a => a + x.f.slice(4)).find(reciente)).filter(Boolean)); q.forEach(d => cu.set(d, (cu.get(d) || 0) + 1)); });
      const m = [...cu].sort((a, b) => b[1] - a[1]), sig = m.length > 1 && z && (diaAntes(m[1][0]) === m[0][0] || diaAntes(m[0][0]) === m[1][0]); if (m.length && m[0][1] >= 2 && (m.length === 1 || m[1][1] < m[0][1]) && !(sig && diaAntes(m[0][0]) === m[1][0])) R.dia = {f: m[0][0], turno: z ? 'noche' : 'mediodia'}; }
    // 29-12: comensales × «Imp./Com.» + delivery tiene que dar la venta (con margen: el delivery puede leerse mal); si no se parece, no vale
    comprobar(R, F.slice(0, ic > 0 ? ic : 0));
    if (!R.dia) R.err.push('la fecha'); return R;
  }
  g.TIRAS = {leer(L) { const T = separar(L.filter(b => b.c > .35)); return T.map(t => t.tipo === 'tpv' ? {...tpv(t), t} : t.tipo === 'kio' ? {...kio(t), t} : t.tipo === 'adx' || t.tipo === 'adz' ? {...adel(t), t} : {tipo: t.tipo, err: [], avi: [], t}); }, turnoDe, r2, comprobar};
})(typeof window === 'undefined' ? globalThis : window);
