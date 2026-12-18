// Conexión con el Roster (Supabase): la misma cuenta y la misma sesión que el Roster de este móvil (ldacc, sbses|…, sbpw|…).
(function (g) {
  const URL = 'https://excciejfclefosxalxnp.supabase.co', KEY = 'sb_publishable_P-cTinQHPP3_v2veF3PaPQ_OiGtCIpx';
  const ls = {g: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, s: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, d: k => { try { localStorage.removeItem(k); } catch (e) {} }};
  const jl = k => { try { return JSON.parse(ls.g(k)); } catch (e) { return null; } };
  const email = (l, t) => l === 'elena' || l === 'jose' || l === 'vero' ? l + '@matsebian-roster.com' : l + '-' + t + '@matsebian-roster.com';
  const LOCS = {dh: ['dh'], jz: ['jz'], ibz: ['ibz'], pri: ['pri'], elena: ['ibz', 'pri'], jose: ['dh', 'jz', 'ibz', 'pri']};
  const NOMBRE = {dh: 'Dos Hermanas', jz: 'Jerez', ibz: 'Ibiza', pri: 'Princesa', elena: 'Elena', jose: 'José'};
  let C = null; const APP = g.APP || null, KACC = APP ? 'caja|' + APP.id : 'ldacc';
  function api(path, o, tok) {
    const h = {apikey: KEY, 'Content-Type': 'application/json'}; if (tok) h.Authorization = 'Bearer ' + tok; Object.assign(h, (o && o.h) || {});
    const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
    return fetch(URL + path, {method: (o && o.method) || 'GET', body: o && o.body, headers: h, signal: c.signal}).finally(() => clearTimeout(t));
  }
  async function token(em, pw) {
    const k = 'sbses|' + em, s = jl(k), now = Date.now() / 1000;
    if (s && s.exp - 60 > now && !pw) return s.tok;
    const guarda = j => { ls.s(k, JSON.stringify({tok: j.access_token, ref: j.refresh_token, exp: now + (j.expires_in || 3600)})); return j.access_token; };
    if (s && s.ref && !pw) { try { const r0 = await api('/auth/v1/token?grant_type=refresh_token', {method: 'POST', body: JSON.stringify({refresh_token: s.ref})}); if (r0.ok) return guarda(await r0.json()); } catch (e) {} }
    let p = pw || ls.g('sbpw|' + em); if (!p) return null; p = String(p).trim();
    let r = await api('/auth/v1/token?grant_type=password', {method: 'POST', body: JSON.stringify({email: em, password: p})});
    if (!r.ok && (r.status === 400 || r.status === 401) && p !== p.toLowerCase()) { p = p.toLowerCase(); r = await api('/auth/v1/token?grant_type=password', {method: 'POST', body: JSON.stringify({email: em, password: p})}); }   // el móvil pone la primera letra en mayúscula
    if (r.ok) { ls.s('sbpw|' + em, p); return guarda(await r.json()); }
    if (r.status === 400 || r.status === 401) { ls.d('sbpw|' + em); throw Error('clave'); }
    throw Error('la nube respondió ' + r.status);
  }
  // cuenta guardada por el Roster de este móvil (o la que se elige aquí)
  function cuenta() { let u = (ls.g(KACC) || '').split('|'); if (APP && !APP.locs.includes(u[0])) { u = (ls.g('ldacc') || '').split('|'); if (!APP.locs.includes(u[0])) return null; u[1] = u[1] || 'enc'; } if (!u[0] || !LOCS[u[0]]) return null; const tipo = u[1] || 'enc'; return {loc: u[0], tipo, email: email(u[0], tipo), locs: LOCS[u[0]], nombre: NOMBRE[u[0]] + (LOCS[u[0]].length === 1 ? (tipo === 'ger' ? ' · gerente' : ' · encargados') : ''), de: u[0] + (LOCS[u[0]].length === 1 ? '_' + tipo : '')}; }
  async function entrar(loc, tipo, pw) { const em = email(loc, tipo), t = await token(em, pw); if (!t) return null; ls.s(KACC, loc + '|' + tipo); C = cuenta(); return C; }
  async function iniciar() { C = cuenta(); if (!C) return null; try { return (await token(C.email)) ? C : null; } catch (e) { if (e.message === 'clave') return null; C.sinRed = e.message; return C; } }
  const tok = async () => { const t = await token(C.email); if (!t) throw Error('sesion'); return t; };
  async function fila(ruta) {
    const r = await api('/rest/v1/datos?select=datos,_t&ruta=eq.' + encodeURIComponent(ruta), null, await tok());
    if (r.status === 401) { ls.d('sbses|' + C.email); throw Error('sesion'); } if (!r.ok) throw Error('la nube respondió ' + r.status);
    const a = await r.json(); return a[0] || null;
  }
  const marca = () => new Date().toISOString().slice(0, 23) + Math.random().toString(36).slice(2, 5);
  // cambia una fila sin pisar lo que otro haya guardado entretanto: solo escribe si la fila sigue como se leyó
  async function cambiar(ruta, fn) {
    for (let i = 0; i < 5; i++) {
      const f = await fila(ruta), d = fn(f ? JSON.parse(JSON.stringify(f.datos)) : null); if (d === undefined) return f && f.datos;
      const cuerpo = JSON.stringify({datos: d, _t: marca(), _de: C.de}), t = await tok(); let r;
      if (f) r = await api('/rest/v1/datos?ruta=eq.' + encodeURIComponent(ruta) + '&_t=' + (f._t == null ? 'is.null' : 'eq.' + encodeURIComponent(f._t)), {method: 'PATCH', body: cuerpo, h: {Prefer: 'return=representation'}}, t);
      else r = await api('/rest/v1/datos', {method: 'POST', body: JSON.stringify({ruta, ...JSON.parse(cuerpo)}), h: {Prefer: 'return=representation'}}, t);
      if (r.status === 401) throw Error('sesion');
      if (r.status === 409) continue;
      if (!r.ok) throw Error('la nube respondió ' + r.status + (r.status === 403 ? ' (sin permiso)' : ''));
      const a = await r.json(); if (a.length) return a[0].datos;
      await new Promise(z => setTimeout(z, 300 + 400 * i));
    }
    throw Error('el Roster estaba guardando a la vez; vuelve a intentarlo');
  }
  g.NUBE = {iniciar, entrar, cuenta: () => C, fila, cambiar, LOCS, salir: () => { C = null; }};
})(window);
