/* Acceso al panel: cada persona entra con SU enlace o código de acceso (empresa + token personal), el mismo formato que usa la
   App. El panel no lleva ninguna clave: sin un token válido el servicio no entrega ni una fila, y el rol (supervisor o
   administrador) lo dice el servicio con la petición «yo». El token queda solo en este navegador («Salir» lo borra).
   Código de acceso = base64url de {"v":1,"s":dirección del servicio,"e":empresa,"t":token} (y, solo para mostrar, "n" nombre,
   "m" nombre de la empresa y "r" rol). Va tras «#» en los enlaces (…#alta=CÓDIGO), así no llega a ningún servidor. */
(function (root) {
  const G = root.GEA, CLAVE_LS = 'gea.panel.acceso';
  // Rama rediseno-seguridad: implementación DE PRUEBA del servicio multiempresa (en el Bloque 6 pasa a la de producción).
  // Solo se usa con el formato corto «empresa:token»; los enlaces y códigos llevan su propia dirección.
  const SERVICIO_SERIE = 'https://script.google.com/macros/s/AKfycbz3YRbhk6SIJWvT7Qsw-lnP_JlAUFna7l8uS1ijB2n2hDZOB7jg2BIotIWWFXAFyWJN/exec';
  const URL_OK = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
  G.ROL_TXT = { operario: 'Operario', supervisor: 'Supervisor', administrador: 'Administrador' };

  const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const deB64 = s => { const b = s.replace(/-/g, '+').replace(/_/g, '/'); return decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4)))); };

  // Lee un enlace (…#alta=CÓDIGO), un código o «empresa:token». Devuelve {url, tenant, token, nombre, empresa, rol} o null.
  G.leerCodigo = txt => {
    txt = String(txt || '').trim();
    const m = txt.match(/[#?&]alta=([^&\s]+)/); if (m) txt = decodeURIComponent(m[1]);
    const simple = txt.match(/^([a-z0-9][a-z0-9-]{1,39}):([A-Za-z0-9_-]{20,200})$/);
    if (simple) return { url: SERVICIO_SERIE, tenant: simple[1], token: simple[2] };
    try {
      const j = JSON.parse(deB64(txt));
      if (j && j.e && j.t && (!j.s || URL_OK.test(j.s))) return { url: j.s || SERVICIO_SERIE, tenant: String(j.e), token: String(j.t), nombre: j.n || '', empresa: j.m || '', rol: j.r || '' };
    } catch (e) { /* no es un código */ }
    return null;
  };
  // Código y enlace de alta de una persona (pestaña Personal). El enlace abre alta.html, que explica qué hacer con él.
  G.codigoDe = (url, tenant, token, extra) => b64(JSON.stringify(Object.assign({ v: 1, s: url, e: tenant, t: token }, extra || {})));
  G.enlaceAlta = codigo => new URL('alta.html', location.href).href.split('#')[0] + '#alta=' + codigo;

  // Acceso guardado en este navegador: {url, tenant, token, id, nombre, rol, empresa}
  G.acceso = {
    leer: () => { try { return JSON.parse(localStorage.getItem(CLAVE_LS) || 'null'); } catch (e) { return null; } },
    guardar: a => { try { localStorage.setItem(CLAVE_LS, JSON.stringify(a)); } catch (e) { /* sin almacenamiento: queda en memoria */ } },
    borrar: () => { try { localStorage.removeItem(CLAVE_LS); } catch (e) { /* nada */ } }
  };

  // Errores del servicio que significan que este acceso ya no vale (hay que volver a la pantalla de acceso)
  const SIN_ACCESO = /Acceso revocado|Token no válido|Falta el token|Empresa desconocida|Empresa no disponible/;

  // Petición al servicio con la empresa y el token de quien está dentro. Lanza un Error (con .sinAcceso si el acceso no vale).
  G.pedir = async (a, datos, timeoutMs) => {
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null, t = ac ? setTimeout(() => ac.abort(), timeoutMs || 45000) : null;
    try {
      const res = await fetch(a.url, { method: 'POST', body: JSON.stringify(Object.assign({ tenant: a.tenant, token: a.token }, datos)), signal: ac ? ac.signal : undefined });
      if (!res.ok) throw new Error('El servicio respondió ' + res.status);
      let j; try { j = await res.json(); } catch (e) { throw new Error('La respuesta del servicio no es válida'); }
      if (!j.ok) { const e = new Error(j.error || 'Error del servicio'); e.sinAcceso = SIN_ACCESO.test(j.error || ''); throw e; }
      return j;
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('Tiempo de espera agotado (sin respuesta del servicio)');
      if (e && e.message === 'Failed to fetch') throw new Error('Sin conexión con el servicio');
      throw e;
    } finally { if (t) clearTimeout(t); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
