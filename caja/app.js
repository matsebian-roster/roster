(function () {
  const BASE = window.BASE || '', APP = window.APP || null;
  const $ = s => document.querySelector(s), r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
  const eur = x => x == null || isNaN(x) ? '—' : (x < 0 ? '−' : '') + Math.abs(r2(x)).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const LOC = {jz: 'Carl’s Jr. Jerez', dh: 'Carl’s Jr. Dos Hermanas', ibz: 'Las Adelitas Ibiza', pri: 'Las Adelitas Princesa'};
  const CAJAS = {jz: ['c1', 'c2', 'auto', 'kio'], dh: ['c1', 'auto', 'kio']}, NOM = {c1: 'Caja 1', c2: 'Caja 2', auto: 'Auto', kio: 'Kioscos'}, TUR = {mediodia: 'Cierre de mediodía', noche: 'Cierre de noche'};
  const COB = {glovo: 'Glovo', uber: 'Uber Eats', justeat: 'Just Eat'};
  const fecha = (f, corta) => { const d = new Date(f + 'T12:00:00'); return d.toLocaleDateString('es-ES', corta ? {day: 'numeric', month: 'short'} : {weekday: 'long', day: 'numeric', month: 'long'}); };
  const num = s => { s = String(s).replace(/[\s€]/g, ''); if (!s) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return /^\d+(\.\d{1,2})?$/.test(s) ? +s : NaN; };

  // ---------- datos: los cierres en este móvil; lo que vale se guarda en el Roster
  const E = {}, LS = 'cierres-caja-1'; let cola = [], abiertos = new Set(), borrar = null, avisando = null;
  const local = () => { try { localStorage.setItem(LS, JSON.stringify(E)); } catch (e) {} };
  try { Object.assign(E, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) {}
  const guardar = k => { if (E[k]) E[k].mod = Date.now(); local(); };
  const mios = () => (NUBE.cuenta() || {locs: []}).locs;
  async function anota(tipo, o) { const C = NUBE.cuenta(); if (!C) return; const loc = o.loc && C.locs.includes(o.loc) ? o.loc : C.locs[0]; try { await NUBE.cambiar(loc + '/caja_tira_' + tipo, d => { const l = (d && Array.isArray(d.l) ? d.l : []).concat([{...o, ts: Date.now(), por: C.de}]); return {l: l.slice(tipo === 'log' ? -40 : -100)}; }); return true; } catch (e) { return false; } }
  // ---------- lector
  let listo = null; const prog = [0, 0, 0], TAM = window.TAM;
  const estado = (t, p) => { $('#estado').hidden = !t; $('#estado span').textContent = t || ''; $('#estado i').style.width = (p || 0) * 100 + '%'; };
  async function trozo(i) {
    const r = await fetch(BASE + 'lector-' + (i + 1) + '.txt'); if (!r.ok) throw Error('descarga ' + r.status); const rd = r.body.getReader(), T = []; let n = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; T.push(value); n += value.length; prog[i] = n; const q = prog.reduce((a, b) => a + b) / TAM.reduce((a, b) => a + b); estado('Preparando el lector (solo la primera vez): ' + Math.min(99, Math.floor(q * 100)) + ' %', q); }
    if (n !== TAM[i]) throw Error('descarga incompleta');
    const t = await new Blob(T).text(), bin = atob(t), u = new Uint8Array(bin.length); for (let k = 0; k < u.length; k++) u[k] = bin.charCodeAt(k);
    return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
  const preparar = () => listo = listo || (async () => {
    if (typeof DecompressionStream === 'undefined' || typeof WebAssembly === 'undefined') { const e = Error('viejo'); e.viejo = 1; throw e; }
    window.ort = await import(new URL(BASE + 'ort.mjs', location.href).href); const [det, rec, wasmBin, dic] = await Promise.all([trozo(0), trozo(1), trozo(2), fetch(BASE + 'dic.txt').then(r => r.text())]);
    estado('Arrancando el lector…', 1); await OCR.cargar({wasmBin, det, rec, dic}); estado('');
  })().catch(e => { listo = null; estado(''); $('#fallo').hidden = false; $('#fallo').firstElementChild.textContent = e.viejo ? 'Este móvil es demasiado antiguo para leer las tiras. Hace falta iPhone con iOS 16.4 o Android con Chrome actualizado.' : 'No se ha podido preparar el lector. Comprueba la conexión y vuelve a intentarlo.'; throw e; });

  async function abrir(file) {
    const u = URL.createObjectURL(file); try { const im = new Image(); im.src = u; await im.decode(); const e = Math.min(1, 3600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * e); c.height = Math.round(im.naturalHeight * e); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); }
  }
  let ocupado = false;
  function anadir(files) { for (const f of files) cola.unshift({id: 'f' + Date.now() + Math.random().toString(36).slice(2, 6), f, nombre: 'Foto', est: 'espera', p: 0}); pintarCola(); trabajar(); $('#cola').scrollIntoView({block: 'nearest'}); }
  async function trabajar() {
    if (ocupado || !NUBE.cuenta()) return; ocupado = true; let q;
    while ((q = cola.filter(c => c.est === 'espera').pop())) {
      q.est = 'lee'; pintarCola();
      try { await preparar(); } catch (e) { q.est = 'espera'; break; }
      let c = null; try { try { c = await abrir(q.f); } catch (e) { q.est = 'mal'; q.msg = [['mal', 'No se puede abrir esta imagen. Haz la foto de nuevo.']]; }
        if (c) { const R = await leerFoto(c, 2560, p => { q.p = p; const b = document.getElementById(q.id); if (b) b.style.width = Math.round(p * 100) + '%'; }); aplicar(q, R); } }
      catch (e) { q.est = 'mal'; q.msg = [['mal', 'No se ha podido leer la foto. Prueba otra vez.']]; anota('log', {fallo: String(e && e.message || e).slice(0, 300)}); }
      if (c) c.width = c.height = 1; q.f = null; pintarCola(); pintar();
    }
    pintarCola(); ocupado = false;
  }
  const corto = t => ({tipo: t.tipo, loc: t.loc || null, caja: t.caja || null, dia: t.dia || null, total: t.total ?? null, neta: t.neta ?? null, fact: t.fact ?? null, com: t.com ?? null, err: t.err, avi: t.avi});
  function aplicar(q, R) {
    q.est = 'hecha'; q.msg = [];
    anota('log', {loc: (R.T.find(t => t.loc) || {}).loc, tiras: R.T.map(corto), n: R.L.length});
    if (!R.T.length) { q.est = 'mal'; q.msg.push(['mal', R.otras ? 'Aquí no hay ninguna tira de cierre, solo otros tiques.' : 'No encuentro ninguna tira de cierre. Haz la foto más cerca, con luz y que se vea la tira entera.']); return; }
    for (const t of R.T) poner(q, t);
    if (q.msg.some(m => m[0] === 'mal')) q.est = 'mal';
  }
  function poner(q, t) {
    const adel = t.tipo === 'adx' || t.tipo === 'adz', nom = adel ? (t.tipo === 'adx' ? 'Tira de mediodía (X)' : 'Tira de cierre total (Z)') : NOM[t.caja] || 'Una caja';
    if (t.err.length) { q.msg.push(['mal', nom + ': no leo bien ' + t.err.join(', ') + '. Repite la foto más cerca, solo de esa tira.']); return; }
    if (adel && !t.loc) { const m = mios().filter(l => l === 'ibz' || l === 'pri'); if (m.length === 1) t = {...t, loc: m[0]}; else if (m.length) { q.pide = t; q.msg.push(['pide', nom + ' del ' + fecha(t.dia.f, 1) + ': la tira no dice de qué local es.']); return; } }
    if (!t.loc || !mios().includes(t.loc)) { q.msg.push(['mal', nom + (t.loc ? ' es de ' + LOC[t.loc] : ' es de Las Adelitas') + '. Con esta cuenta no se puede guardar.']); return; }
    if (adel) { const k = t.loc + '_' + t.dia.f, d = E[k] = E[k] || {loc: t.loc, f: t.dia.f}, z = t.tipo === 'adx' ? 'x' : 'z', n = {total: t.total, neta: t.neta, com: t.com}; if (d[z] && d[z].total !== n.total) q.msg.push(['ojo', 'Cambia la tira anterior (' + eur(d[z].neta) + ' €) por esta.']); d[z] = n; guardar(k); guardarAdel(k, z);
      q.msg.push(['bien', LOC[t.loc] + ', ' + fecha(t.dia.f, 1) + ': ' + nom.toLowerCase().replace('(x)', '(X)').replace('(z)', '(Z)') + ', ' + eur(t.neta) + ' € netos y ' + t.com + ' comensales. Se guarda en el Roster.']); return; }
    const k = t.loc + '_' + t.dia.f + '_' + t.dia.turno, d = E[k] = E[k] || {loc: t.loc, f: t.dia.f, turno: t.dia.turno, cajas: {}, no: {}, real: {}}, n = {total: t.total, fact: t.fact, hora: t.fh.hora || '', quien: t.quien || ''};
    if (t.tipo === 'tpv') { n.desde = t.desde ?? null; n.hasta = t.hasta ?? null; n.cob = {}; n.leido = !t.avi.includes('cobros'); if (n.leido) t.cobros.forEach(c => { const o = n.cob[c.k] = n.cob[c.k] || {i: 0, n: 0}; o.i = r2(o.i + (c.imp || 0)); o.n = o.n == null || !c.n ? null : o.n + c.n; }); }
    const a = d.cajas[t.caja]; if (a && (a.total !== n.total || a.fact !== n.fact)) { d.ok = null; q.msg.push(['ojo', nom + ': cambia la tira anterior (' + eur(a.total) + ' €) por esta.']); }
    if (!(a && d.ok)) { d.cajas[t.caja] = n; d.ok = null; } delete d.no[t.caja]; guardar(k); q.k = k;
    q.msg.push(['bien', LOC[t.loc] + ', ' + fecha(t.dia.f, 1) + ', ' + (t.dia.turno === 'noche' ? 'noche' : 'mediodía') + '. ' + nom + ': ' + eur(t.total / 1.1) + ' € netos y ' + t.fact + ' transacciones.']);
  }

  // ---------- cuentas (las mismas que la hoja de caja del Roster)
  const faltan = d => CAJAS[d.loc].filter(c => !d.cajas[c] && !d.no[c]);
  const bruto = d => Object.values(d.cajas).reduce((a, c) => a + c.total, 0), trans = d => Object.values(d.cajas).reduce((a, c) => a + c.fact, 0);
  const ef = c => c && c.leido ? (c.cob.efectivo ? c.cob.efectivo.i : 0) : null;
  const reg = d => CAJAS[d.loc].filter(c => c !== 'kio');
  const faltaEf = d => reg(d).filter(c => d.cajas[c] && d.cajas[c].fact > 0 && (ef(d.cajas[c]) == null || (ef(d.cajas[c]) > 0 && d.real[c] == null)));
  const dif = (d, c) => { const e = ef(d.cajas[c]); return e == null || d.real[c] == null ? null : r2(d.real[c] - e); };
  const saltos = (m, n) => m && n ? reg(m).filter(c => m.cajas[c] && n.cajas[c] && m.cajas[c].hasta != null && n.cajas[c].desde != null && n.cajas[c].desde !== m.cajas[c].hasta + 1) : [];
  const DEL = ['glovo', 'uber', 'justeat'];
  const faltaN = d => reg(d).filter(c => { const x = d.cajas[c]; return x && x.fact > 0 && x.leido && DEL.some(k => x.cob[k] && x.cob[k].n == null); });
  const sod = d => r2(reg(d).reduce((a, c) => a + (d.cajas[c] && d.cajas[c].cob && d.cajas[c].cob.sodexo ? d.cajas[c].cob.sodexo.i : 0), 0));
  const chequeMal = d => d.loc === 'dh' && Math.abs(r2((d.galaxy || 0) + (d.cheque || 0)) - sod(d)) > .009;
  const completo = d => !faltan(d).length && !faltaEf(d).length && !faltaN(d).length;
  const valCaja = (d, c) => { const x = d.cajas[c]; if (!x) return null; const del = ['glovo', 'uber', 'justeat'].reduce((a, k) => { const o = x.cob[k]; return o ? [a[0] + o.i, o.n == null || a[1] == null ? null : a[1] + o.n] : a; }, [0, 0]); const b = r2(x.total - del[0]), n = !x.leido || del[1] == null ? null : x.fact - del[1]; return {b, neto: r2(b / 1.1), tar: x.cob.tarjeta ? x.cob.tarjeta.i : 0, ef: ef(x), real: d.real[c] ?? null, dif: dif(d, c), n, sod: x.cob.sodexo ? x.cob.sodexo.i : 0}; };
  function hoja(d) {
    const cs = reg(d), v = c => valCaja(d, c);
    const V = cs.map(v), tot = k => V.reduce((a, x) => a + (x && x[k] != null ? x[k] : 0), 0), TB = r2(tot('b')), F = [['Venta bruta', 'b'], ['Venta neta', 'neto'], ['Tarjeta', 'tar'], ['Efectivo tira', 'ef'], ['Efectivo real', 'real'], ['Diferencia', 'dif'], ['Transacciones', 'n']];
    let h = '<div class="scroll"><table class="hoja"><thead><tr><th></th>' + cs.map(c => '<th>' + NOM[c] + '</th>').join('') + '<th>Total</th></tr></thead><tbody>' + F.map(([t, k]) => '<tr><th>' + t + '</th>' + V.map(x => '<td>' + (!x || x[k] == null ? '—' : k === 'n' ? x.n : eur(x[k])) + '</td>').join('') + '<td><b>' + (k === 'n' ? (V.some(x => x && x.n == null) ? '—' : tot('n')) : k === 'neto' ? eur(TB / 1.1) : eur(tot(k))) + '</b></td></tr>').join('') + '<tr><th>Tique medio</th>' + V.map(x => '<td>' + (x && x.n > 0 ? eur(x.neto / x.n) : '—') + '</td>').join('') + '<td><b>' + (V.every(x => !x || x.n != null) && tot('n') > 0 ? eur(TB / 1.1 / tot('n')) : '—') + '</b></td></tr></tbody></table></div>';
    const K = d.cajas.kio, ot = [['Kioscos', K ? K.total : null, K ? K.fact : null]]; Object.keys(COB).forEach(k => { let i = 0, n = 0; cs.forEach(c => { const o = d.cajas[c] && d.cajas[c].cob[k]; if (o) { i += o.i; n = n == null || o.n == null ? null : n + o.n; } }); ot.push([COB[k], i, n]); }); if (tot('sod')) ot.push(['Sodexo (ya dentro de caja)', tot('sod'), null]);
    h += '<table class="hoja"><thead><tr><th>Fuera de caja</th><th>Bruto</th><th>Trans.</th></tr></thead><tbody>' + ot.map(o => '<tr><th>' + o[0] + '</th><td>' + (o[1] == null ? '—' : eur(o[1])) + '</td><td>' + (o[2] == null ? (/Sodexo/.test(o[0]) ? '' : '—') : o[2]) + '</td></tr>').join('') + '</tbody></table>';
    const qs = cs.filter(c => d.cajas[c] && d.cajas[c].quien).map(c => NOM[c] + ', ' + d.cajas[c].quien + ' a las ' + d.cajas[c].hora); return h + (qs.length ? '<p class="peq">Cierra: ' + esc(qs.join('; ')) + '</p>' : '');
  }

  // ---------- pantalla
  const cifra = (t, v, u) => '<div><span>' + t + '</span><b>' + v + (u ? '<small> ' + u + '</small>' : '') + '</b></div>';
  function pintarCola() {
    $('#cola').innerHTML = cola.slice(0, 12).map(q => '<li class="' + q.est + '">' + (q.est === 'espera' ? '<p>Foto en espera</p>' : q.est === 'lee' ? '<p>Leyendo la foto…</p><div class="barra"><i id="' + q.id + '" style="width:' + Math.round(q.p * 100) + '%"></i></div>' : (q.msg || []).map(m => '<p class="' + m[0] + '">' + esc(m[1]) + '</p>').join('') + (q.pide ? '<div class="fila">' + [['ibz', 'Es de Ibiza'], ['pri', 'Es de Princesa']].filter(([l]) => mios().includes(l)).map(([l, t]) => '<button data-a="loc" data-q="' + q.id + '" data-v="' + l + '">' + t + '</button>').join('') + '</div>' : '')) + '</li>').join('');
    $('#quitar').hidden = !cola.some(q => q.est === 'hecha' || q.est === 'mal');
  }
  function turnoHTML(k) {
    const d = E[k], f = faltan(d), cs = CAJAS[d.loc], lk = !!d.ok;
    let h = '<section class="turno"><h3>' + TUR[d.turno] + (lk ? ' <em>confirmado</em>' : '') + '</h3><div class="cifras">' + cifra('Venta neta', eur(bruto(d) / 1.1), '€') + cifra('Transacciones', trans(d)) + '</div>';
    h += '<table><thead><tr><th>Tira</th><th>Venta neta</th><th>Transacciones</th></tr></thead><tbody>' + cs.map(c => { const x = d.cajas[c]; return '<tr><th>' + NOM[c] + '</th>' + (x ? '<td>' + eur(x.total / 1.1) + '</td><td>' + x.fact + '</td>' : d.no[c] ? '<td colspan="2" class="sua">No se ha usado' + (lk ? '' : ' <button class="enl" data-a="no" data-k="' + k + '" data-c="' + c + '">Deshacer</button>') + '</td>' : '<td colspan="2" class="falta">Falta la foto <button class="enl" data-a="no" data-k="' + k + '" data-c="' + c + '">No se ha usado</button></td>') + '</tr>'; }).join('') + '</tbody></table>';
    const R = reg(d).filter(c => d.cajas[c] && d.cajas[c].fact > 0);
    if (R.length) h += '<table class="efe"><thead><tr><th>Efectivo</th><th>En tira</th><th>Real</th><th>Diferencia</th></tr></thead><tbody>' + R.map(c => { const e = ef(d.cajas[c]); return '<tr><th><label for="r_' + k + '_' + c + '">' + NOM[c] + '</label></th>' + (e == null ? '<td colspan="3" class="falta">No leo el efectivo. Repite la foto de esta tira.</td>' : '<td>' + eur(e) + '</td><td>' + (lk ? '<b>' + eur(d.real[c]) + '</b>' : '<input id="r_' + k + '_' + c + '" data-k="' + k + '" data-c="' + c + '" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + (d.real[c] == null ? '' : eur(d.real[c])) + '">') + '</td><td id="d_' + k + '_' + c + '"></td>') + '</tr>'; }).join('') + '</tbody></table>';
    if (d.loc === 'dh') h += '<div class="extra">' + [['galaxy', '¿Hubo Galaxy? Escribe el importe (si no hubo, déjalo vacío)'], ['cheque', 'Pagos con cheque restaurante (si no hubo, déjalo vacío)']].map(([x, t]) => '<label for="x_' + k + '_' + x + '">' + t + '</label>' + (lk ? '<b>' + eur(d[x] || 0) + ' €</b>' : '<input id="x_' + k + '_' + x + '" data-k="' + k + '" data-x="' + x + '" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + (d[x] == null ? '' : eur(d[x])) + '">')).join('') + '<p class="ojo" id="ch_' + k + '"></p></div>';
    h += '<p class="nota" id="n_' + k + '"></p><div class="fila">' + (lk ? '<button data-a="corregir" data-k="' + k + '">Corregir</button>' : '<button class="pri" id="ok_' + k + '" data-a="ok" data-k="' + k + '">Confirmar cierre y guardar en el Roster</button>') + '</div>' + estadoRoster(d.rs, k, '') + (lk ? cuadro(d) : '');
    h += '<details data-k="' + k + '"' + (abiertos.has(k) ? ' open' : '') + '><summary>Ver la hoja de caja completa</summary><div id="h_' + k + '">' + hoja(d) + '</div></details>' + pie(k) + '</section>'; return h;
  }
  const pie = k => avisando === k ? '<div class="aviso"><label for="av_' + k + '">¿Qué dato está mal?</label><textarea id="av_' + k + '" rows="2" placeholder="Por ejemplo: en Caja 1 son 32 transacciones"></textarea><div class="fila"><button class="pri" data-a="avisar" data-k="' + k + '">Guardar aviso</button><button data-a="noavisar">Cancelar</button></div></div>' : '<div class="pie"><button class="enl" data-a="mal" data-k="' + k + '">Hay un dato mal</button><button class="enl" data-a="borrar" data-k="' + k + '">' + (borrar === k ? 'Pulsa otra vez para quitarlo' : 'Quitar de este móvil') + '</button></div>';
  function vivo(k) {   // solo lo que cambia al escribir
    const d = E[k]; reg(d).forEach(c => { const e = document.getElementById('d_' + k + '_' + c); if (!e) return; const v = dif(d, c); e.textContent = v == null ? '—' : v === 0 ? 'Cuadra' : (v > 0 ? '+' : '') + eur(v); e.className = v == null ? '' : v === 0 ? 'cuadra' : 'descuadra'; });
    const n = $('#n_' + k), f = faltan(d), g = faltaEf(d), b = $('#ok_' + k); const fn = faltaN(d); n.textContent = d.ok ? 'Confirmado el ' + new Date(d.ok).toLocaleString('es-ES', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) + '.' : f.length ? 'Falta la tira de ' + f.map(c => NOM[c]).join(' y ') + '.' : g.length ? 'Falta el efectivo real de ' + g.map(c => NOM[c]).join(' y ') + '.' : fn.length ? 'En ' + fn.map(c => NOM[c]).join(' y ') + ' no leo cuántos pedidos de delivery hay. Repite la foto de esa tira.' : 'Todo completo.'; if (b) b.disabled = !completo(d);
    const ch = $('#ch_' + k); if (ch) ch.textContent = chequeMal(d) ? 'Revisa Galaxy y cheque restaurante: entre los dos tienen que sumar ' + eur(sod(d)) + ' €, que es lo que marca la tira en cheques (SODEXO). Ahora suman ' + eur((d.galaxy || 0) + (d.cheque || 0)) + ' €.' : '';
    const h = $('#h_' + k); if (h) h.innerHTML = hoja(d);
  }
  function estadoRoster(r, k, z, t) {
    const p = t ? t + ': ' : '';
    if (!r) return '';
    if (r.est === 'guardando') return '<p class="peq">' + p + 'guardando en el Roster…</p>';
    if (r.est === 'ok') return '<p class="peq ok-roster">' + p + '✓ Guardado en el Roster a las ' + new Date(r.h).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'}) + '.</p>';
    if (r.est === 'fijo') return '<p class="peq ojo">' + p + 'el correo de Matsebian ya fijó la venta de ese día (' + eur(r.v) + ' €' + (r.c != null ? ', ' + r.c + ' comensales' : '') + '). Se queda esa.</p>';
    return '<p class="peq roster-mal">' + p + 'no se ha podido guardar en el Roster (' + esc(r.msg) + '). <button class="enl" data-a="reint" data-k="' + k + '" data-z="' + z + '">Reintentar</button></p>';
  }
  const LOCC = {jz: 'JEREZ', dh: 'DOS HERMANAS'};
  function cuadro(d) {   // lo que se pasa a la app de Daniel: no se puede editar
    const T = ['c1', 'c2', 'auto'], V = {}; T.forEach(c => V[c] = d.cajas[c] ? valCaja(d, c) : null);
    const z = x => x == null ? '0,00' : eur(x), K = d.cajas.kio, del = k => r2(T.reduce((a, c) => a + (d.cajas[c] && d.cajas[c].cob && d.cajas[c].cob[k] ? d.cajas[c].cob[k].i : 0), 0));
    const otros = [['Glovo', del('glovo')], ['Uber Eats', del('uber')], ['Just Eat', del('justeat')]]; if (d.loc === 'dh') otros.push(['Cheque restaurante', d.cheque || 0], ['Galaxy', d.galaxy || 0]);
    return '<div class="cuadro"><p class="cab2">' + LOCC[d.loc] + ' · ' + esc(fecha(d.f, 1)).toUpperCase() + ' · ' + (d.turno === 'noche' ? 'NOCHE' : 'MAÑANA') + '</p><p class="peq" style="padding-top:2px">Para la app de Daniel. No se puede cambiar: si algo está mal, pulsa «Corregir».</p>'
      + '<h4>Efectivo</h4><table><thead><tr><th></th><th>TPV 1</th><th>TPV 2</th><th>TPV 3</th></tr></thead><tbody><tr><th>Tira caja</th>' + T.map(c => '<td>' + z(V[c] && V[c].ef) + '</td>').join('') + '</tr><tr><th>Realidad</th>' + T.map(c => '<td>' + z(V[c] && V[c].real) + '</td>').join('') + '</tr></tbody></table>'
      + '<h4>Tarjeta</h4><table class="t4"><thead><tr><th>TPV 1</th><th>TPV 2</th><th>TPV 3</th><th>Kioskos</th></tr></thead><tbody><tr>' + T.map(c => '<td>' + z(V[c] && V[c].tar) + '</td>').join('') + '<td>' + z(K ? K.total : 0) + '</td></tr></tbody></table>'
      + '<h4>Delivery y otros cobros</h4><table><tbody>' + otros.map(([t, v]) => '<tr><th>' + t + '</th><td>' + z(v) + '</td></tr>').join('') + '</tbody></table></div>';
  }
  const hora = () => new Date().toTimeString().slice(0, 5);
  async function guardarAdel(k, z) {
    const d = E[k], x = d[z]; if (!x) return; d.rs = d.rs || {}; d.rs[z] = {est: 'guardando'}; pintar();
    try {
      const res = await NUBE.cambiar(d.loc + '/adelitas_ventas', a => { a = a && typeof a === 'object' ? a : {}; const o = a[d.f] && typeof a[d.f] === 'object' ? a[d.f] : {};
        if (z === 'z') { o.vt = x.neta; o.ct = x.com; } else { o.vm = x.neta; o.cm = x.com; }
        o.tira = Object.assign({}, o.tira, {[z]: {v: x.neta, c: x.com, h: hora(), por: NUBE.cuenta().de}}); a[d.f] = o; return a; });
      const o = (res || {})[d.f] || {}, v = z === 'z' ? o.vt : o.vm, c = z === 'z' ? o.ct : o.cm;
      d.rs[z] = Math.abs((v || 0) - x.neta) < .005 && c === x.com ? {est: 'ok', h: Date.now()} : {est: 'fijo', v, c};
    } catch (e) { d.rs[z] = {est: 'err', msg: e.message === 'sesion' ? 'hay que volver a entrar con la cuenta' : e.message}; }
    local(); pintar();
  }
  async function guardarCarls(k) {
    const d = E[k], m = d.turno === 'mediodia', L = m ? {c1: 'B', c2: 'C', auto: 'D', T: 'F'} : {c1: 'I', c2: 'J', auto: 'K', T: 'M'}, set = {};
    reg(d).forEach(c => { const v = valCaja(d, c); if (!v) return; const p = L[c]; set[p + 6] = v.b; set[p + 9] = v.tar; if (v.ef != null) set[p + 10] = v.ef; set[p + 11] = v.real != null ? v.real : (v.ef === 0 ? 0 : null); if (v.n != null) set[p + 14] = v.n; if (set[p + 11] == null) delete set[p + 11]; });
    const K = d.cajas.kio; if (K) { set[L.T + 18] = K.fact; set[L.T + 19] = K.total; }
    let pe = 0; [['glovo', 21], ['uber', 22], ['justeat', 23]].forEach(([q, r]) => { let i = 0; reg(d).forEach(c => { const o = d.cajas[c] && d.cajas[c].cob && d.cajas[c].cob[q]; if (o) { i += o.i; pe = pe == null || o.n == null ? null : pe + o.n; } }); set[L.T + r] = r2(i); }); if (pe != null) set[L.T + 25] = pe;
    d.rs = {est: 'guardando'}; pintar();
    try {
      await NUBE.cambiar(d.loc + '/caja/' + d.f, row => { row = row && typeof row === 'object' ? row : {c: {}, cod: null}; row.c = row.c && typeof row.c === 'object' ? row.c : {}; Object.assign(row.c, set);
        row.tira = Object.assign({}, row.tira, {[m ? 'm' : 'n']: {h: hora(), por: NUBE.cuenta().de, galaxy: d.loc === 'dh' ? (d.galaxy || 0) : null, cheque: d.loc === 'dh' ? (d.cheque || 0) : null}});
        if (d.loc === 'dh') { row.c[m ? 'B20' : 'K20'] = d.galaxy || 0; const g = r2((+row.c.B20 || 0) + (+row.c.K20 || 0)); row.c.I20 = g || null; }   // Galaxy: mediodía en B20, noche en K20; el Roster enseña el del día en I20
        return row; });
      d.rs = {est: 'ok', h: Date.now()};
    } catch (e) { d.rs = {est: 'err', msg: e.message === 'sesion' ? 'hay que volver a entrar con la cuenta' : e.message}; }
    local(); pintar();
  }
  function diaHTML(g) {
    const {loc, f, ks} = g; let h = '<article><header><h2>' + LOC[loc] + '</h2><p>' + fecha(f) + '</p></header>';
    if (loc === 'ibz' || loc === 'pri') {
      const k = ks[0], d = E[k], {x, z} = d, mal = x && z && (z.neta < x.neta - .005 || z.com < x.com), no = x && z && !mal ? {neta: r2(z.neta - x.neta), com: z.com - x.com} : null;
      if (z) h += '<div class="total"><h3>Cierre total del día</h3><div class="cifras">' + cifra('Venta neta', eur(z.neta), '€') + cifra('Comensales', z.com) + '</div></div>';
      h += '<section class="turno">' + (x && !z ? '<h3>Mediodía</h3><div class="cifras">' + cifra('Venta neta', eur(x.neta), '€') + cifra('Comensales', x.com) + '</div>' : '') + '<table><thead><tr><th>Turno</th><th>Venta neta</th><th>Comensales</th></tr></thead><tbody><tr><th>Mediodía</th>' + (x ? '<td>' + eur(x.neta) + '</td><td>' + x.com + '</td>' : '<td colspan="2" class="falta">Falta la tira X</td>') + '</tr><tr><th>Noche</th>' + (no ? '<td>' + eur(no.neta) + '</td><td>' + no.com + '</td>' : '<td colspan="2" class="falta">' + (z ? (x ? 'No cuadra' : 'Hace falta la X de mediodía') : 'Falta la tira Z') + '</td>') + '</tr></tbody></table>' + (mal ? '<p class="nota">El cierre total es menor que el mediodía. Comprueba que las dos tiras son de este local.</p>' : no ? '<p class="nota">La noche sale de restar el mediodía al cierre total.</p>' : '') + (x ? estadoRoster(d.rs && d.rs.x, k, 'x', 'Mediodía') : '') + (z ? estadoRoster(d.rs && d.rs.z, k, 'z', 'Cierre del día') : '') + pie(k) + '</section>';
      return h + '</article>';
    }
    const m = E[loc + '_' + f + '_mediodia'], n = E[loc + '_' + f + '_noche'];
    if (m && n && !faltan(m).length && !faltan(n).length) h += '<div class="total"><h3>Total del día</h3><div class="cifras">' + cifra('Venta neta', eur((bruto(m) + bruto(n)) / 1.1), '€') + cifra('Transacciones', trans(m) + trans(n)) + '</div></div>';
    else h += '<p class="resto">El total del día saldrá cuando estén completos los dos cierres. ' + (!m ? 'Falta el de mediodía.' : !n ? 'Falta el de noche.' : '') + '</p>';
    const s = saltos(m, n); if (s.length) h += '<p class="resto ojo">En ' + s.map(c => NOM[c]).join(' y ') + ' los números de factura no siguen de mediodía a noche. Puede faltar una tira.</p>';
    return h + (m ? turnoHTML(loc + '_' + f + '_mediodia') : '') + (n ? turnoHTML(loc + '_' + f + '_noche') : '') + '</article>';
  }
  function pintar() {
    const G = {}; Object.keys(E).forEach(k => { const d = E[k], g = d.f + d.loc; (G[g] = G[g] || {loc: d.loc, f: d.f, ks: [], mod: 0}).ks.push(k); G[g].mod = Math.max(G[g].mod, d.mod || 0); });
    const L = Object.values(G).sort((a, b) => b.f.localeCompare(a.f) || b.mod - a.mod); $('#vacio').hidden = !!L.length; $('#dias').innerHTML = L.map(diaHTML).join(''); Object.keys(E).forEach(k => E[k].turno && vivo(k));
  }
  document.addEventListener('click', ev => { const b = ev.target.closest('button[data-a]'); if (!b) return; const {a, k, c} = b.dataset, d = E[k];
    if (a !== 'borrar') borrar = null;
    if (a === 'no') { if (d.no[c]) delete d.no[c]; else d.no[c] = true; guardar(k); }
    if (a === 'ok' && completo(d)) { d.ok = Date.now(); guardar(k); guardarCarls(k); }
    if (a === 'corregir') { d.ok = null; d.rs = null; guardar(k); }
    if (a === 'reint') { if (b.dataset.z) guardarAdel(k, b.dataset.z); else guardarCarls(k); return; }
    if (a === 'mal') avisando = k; if (a === 'noavisar') avisando = null;
    if (a === 'avisar') { const t = $('#av_' + k).value.trim(); if (!t) return; avisando = null; $('#guardado').textContent = 'Guardando el aviso…'; anota('avisos', {loc: d.loc, k, t: t.slice(0, 1000), dato: JSON.parse(JSON.stringify(d))}).then(ok => { $('#guardado').textContent = ok ? 'Aviso guardado. Lo revisamos.' : 'El aviso no se ha podido guardar.'; }); }
    if (a === 'borrar') { if (borrar === k) { delete E[k]; borrar = null; local(); } else borrar = k; }
    if (a === 'loc') { const q = cola.find(q => q.id === b.dataset.q), t = q.pide; q.pide = null; q.msg = q.msg.filter(m => m[0] !== 'pide'); poner(q, {...t, loc: b.dataset.v}); pintarCola(); }
    pintar(); if (a === 'mal') $('#av_' + k).focus(); });
  document.addEventListener('input', ev => { const t = ev.target, {k, c, x} = t.dataset; if (!k || !(c || x) || !E[k]) return; const v = num(t.value); t.classList.toggle('error', Number.isNaN(v)); const ok = v != null && !Number.isNaN(v);
    if (x) { if (ok) E[k][x] = v; else delete E[k][x]; } else if (ok) E[k].real[c] = v; else delete E[k].real[c]; vivo(k); guardar(k); });
  document.addEventListener('toggle', ev => { const k = ev.target.dataset && ev.target.dataset.k; if (k) ev.target.open ? abiertos.add(k) : abiertos.delete(k); }, true);
  ['#hacer', '#elegir'].forEach(s => $(s).addEventListener('change', e => { anadir([...e.target.files]); e.target.value = ''; }));
  $('#quitar').addEventListener('click', () => { cola = cola.filter(q => q.est === 'espera' || q.est === 'lee' || q.pide); pintarCola(); });
  $('#otra').addEventListener('click', () => { $('#fallo').hidden = true; preparar().then(trabajar, () => {}); });
  window.addEventListener('dragover', e => e.preventDefault()); window.addEventListener('drop', e => { e.preventDefault(); const f = [...(e.dataTransfer ? e.dataTransfer.files : [])].filter(f => /^image\//.test(f.type)); if (f.length) anadir(f); });
  function quien() { const C = NUBE.cuenta(); $('#quien').innerHTML = C ? 'Cuenta: ' + esc(C.nombre) + (C.sinRed ? ' (sin conexión ahora)' : '') + ' <button type="button" id="cambiar">Cambiar</button>' : ''; const b = $('#cambiar'); if (b) b.onclick = () => acceso(); }
  function acceso(txt) { $('#acceso').hidden = false; $('#botones').hidden = true; $('#a_msg').textContent = txt || ''; const C = NUBE.cuenta(); if (C && (!APP || APP.locs.includes(C.loc))) { $('#a_loc').value = C.loc; $('#a_tipo').value = C.tipo; } verTipo(); $('#acceso').scrollIntoView({block: 'nearest'}); }
  const verTipo = () => { $('#a_tipo_c').hidden = !!APP || ['elena', 'jose'].includes($('#a_loc').value); };
  if (APP) { [...$('#a_loc').options].forEach(o => { if (!APP.locs.includes(o.value)) o.remove(); }); $('#a_loc').parentNode.hidden = APP.locs.length < 2; $('#a_pwl').textContent = 'Clave de conexión del local (la de encargados del Roster)'; document.querySelectorAll('#vacio [data-m]').forEach(e => { e.hidden = e.dataset.m !== APP.m; }); }
  $('#a_loc').addEventListener('change', verTipo);
  $('#acceso').addEventListener('submit', async ev => { ev.preventDefault(); $('#a_msg').textContent = 'Entrando…';
    try { const C = await NUBE.entrar($('#a_loc').value, APP || ['elena', 'jose'].includes($('#a_loc').value) ? 'enc' : $('#a_tipo').value, $('#a_pw').value); if (!C) { $('#a_msg').textContent = 'Escribe la clave de conexión.'; return; } $('#a_pw').value = ''; $('#acceso').hidden = true; $('#botones').hidden = false; $('#a_msg').textContent = ''; quien(); trabajar(); }
    catch (e) { $('#a_msg').textContent = e.message === 'clave' ? 'La clave no es correcta.' : 'No se ha podido entrar: ' + e.message; } });
  pintar(); preparar().catch(() => {});
  NUBE.iniciar().then(C => { if (C) quien(); else acceso(); }, () => acceso());
})();
