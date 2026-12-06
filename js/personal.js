/* Pestaña Personal (solo administrador): las personas de la empresa y su acceso.
   - Alta de operarios, supervisores y administradores: el servicio crea el token y aquí se enseña UNA vez su enlace de acceso
     (con QR) para dárselo a esa persona por un canal privado. En la Hoja solo queda la huella del token.
   - Revocar / reactivar, «Nuevo enlace» (rota el token: el anterior deja de valer) y cambio de rol.
   - Auditoría: las últimas acciones de la empresa (quién, qué y cómo acabó; nunca tokens).
   Todo lo valida el servicio con el token de quien está dentro: si no es administrador, no devuelve nada. */
(function (root) {
  const G = root.GEA, esc = G.esc, $ = s => document.querySelector(s);
  const S = () => G.state;
  // Estado de la pestaña: personas, auditoría, enlace recién creado (solo en memoria), aviso y acción en curso
  const P = { lista: null, aud: null, cargando: false, error: null, enlace: null, msg: null, ocupado: null, audProblemas: false, nombre: '', rol: 'operario' };
  const ROLES = ['operario', 'supervisor', 'administrador'];
  const pedir = datos => G.pedir(S().acc, datos, 45000);

  async function cargar() {
    if (P.cargando || !G.esAdmin()) return;
    P.cargando = true; P.error = null; G.render();
    try {
      const [u, a] = await Promise.all([pedir({ tipo: 'usuarios', accion: 'listar' }), pedir({ tipo: 'auditoria', limite: 200 })]);
      P.lista = u.usuarios; P.aud = a.entradas;
    } catch (e) { if (e.sinAcceso) { P.cargando = false; return G.reComprobar(); } P.error = e.message; }
    P.cargando = false; G.render();
  }

  // Fechas del servicio: ISO → «dd/mm/aaaa hh:mm» (lo que no sea ISO se enseña tal cual)
  // (si la hora es 00:00, es una fecha sin hora, como «Alta»: solo el día)
  const fecha = x => { const d = /^\d{4}-\d\d-\d\dT/.test(x || '') ? new Date(x) : null; if (!d || isNaN(d)) return esc(x || '—');
    const dia = d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }), h = G.hhmm(d); return h === '00:00' ? dia : dia + ' ' + h; };
  const chipEstado = e => '<span class="chip ' + (e === 'activo' ? 'c-ok' : 'c-mal') + '">' + (e === 'activo' ? 'Activo' : e === 'revocado' ? 'Revocado' : esc(e)) + '</span>';
  const chipRes = r => '<span class="chip ' + (r === 'ok' ? 'c-ok' : r === 'parcial' ? 'c-av' : 'c-mal') + '">' + esc(r) + '</span>';
  const problema = r => r !== 'ok';

  // QR del enlace (librería qrcode-generator, cargada en index.html). Nivel L: el enlace es largo y así el QR es menos denso.
  function qr(texto) {
    if (typeof root.qrcode !== 'function') return '<p class="sub">No se pudo cargar el generador de QR: usa «Copiar enlace».</p>';
    try { const q = root.qrcode(0, 'L'); q.addData(texto); q.make(); return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true, alt: 'QR del enlace de acceso' }); }
    catch (e) { return '<p class="sub">El enlace es demasiado largo para un QR: usa «Copiar enlace».</p>'; }
  }

  // Enlace recién creado: se enseña una sola vez (al salir de la pestaña o cerrar, desaparece; el servicio no lo guarda)
  function tarjetaEnlace() {
    const x = P.enlace, op = x.rol === 'operario';
    return '<div class="card enlacealta" role="region" aria-label="Enlace de acceso"><h2>Enlace de acceso de ' + esc(x.nombre) + ' <span class="chip c-gr">' + esc(G.ROL_TXT[x.rol] || x.rol) + '</span></h2>'
      + '<div class="enl"><div class="qr">' + qr(x.url) + '</div><div class="enltxt">'
      + '<div class="aviso inf">Solo se muestra ahora. Es la llave personal de ' + esc(x.nombre) + ': dásela solo a esa persona, por un canal privado. Si se pierde, pulsa «Nuevo enlace» (el anterior deja de valer).</div>'
      + '<input type="text" class="enlurl" readonly value="' + esc(x.url) + '" aria-label="Enlace de acceso" onfocus="this.select()">'
      + '<div class="barra"><button type="button" class="btn pri" data-pa="copiar">Copiar enlace</button><button type="button" class="btn" data-pa="wa">Enviar por WhatsApp</button><button type="button" class="btn" data-pa="cerrarEnlace">Hecho, cerrar</button></div>'
      + '<p class="sub" style="margin:0">' + (op ? 'En su móvil: escanea el QR con la cámara (o abre el enlace), pulsa «Copiar enlace» y pégalo en la App GEA Registro → ⚙ → Acceso → «Activar este móvil».'
        : 'Abre el enlace y pulsa «Entrar en el Panel». Si además registra su jornada, pega el mismo enlace en la App GEA Registro → ⚙ → Acceso.') + '</p>'
      + '</div></div></div>';
  }

  function vista() {
    if (!G.esAdmin()) return '<div class="aviso inf">La sección Personal es solo para administradores.</div>';
    if (!P.lista && !P.cargando && !P.error) setTimeout(cargar, 0);
    const yo = S().acc.id, oc = !!P.ocupado;
    let h = P.msg ? '<div class="aviso ' + (P.msg.ok ? 'ok' : 'err') + '" role="' + (P.msg.ok ? 'status' : 'alert') + '">' + esc(P.msg.t) + '</div>' : '';
    if (P.enlace) h += tarjetaEnlace();
    // Alta
    h += '<form class="card cfg" id="formAlta" autocomplete="off"><h2>Dar de alta a una persona</h2>'
      + '<div class="barra altafila"><label>Nombre <span class="sub" style="font-weight:600">(el que saldrá en sus registros)</span><input type="text" id="pNombre" maxlength="60" required value="' + esc(P.nombre) + '"></label>'
      + '<label>Rol<select id="pRol" class="selrol">' + ROLES.map(r => '<option value="' + r + '"' + (P.rol === r ? ' selected' : '') + '>' + G.ROL_TXT[r] + '</option>').join('') + '</select></label>'
      + '<button class="btn pri" type="submit"' + (oc ? ' disabled' : '') + '>Dar de alta y crear su enlace</button></div>'
      + '<p class="sub" style="margin:0">Operario: registra su jornada en la App y solo ve lo suyo. Supervisor: además ve a todos y hace el seguimiento de incidencias. Administrador: además gestiona el personal.</p></form>';
    // Personas
    if (P.error) h += '<div class="aviso err" role="alert">No se pudo leer el personal: ' + esc(P.error) + ' <button type="button" class="btn" data-pa="recargar">Reintentar</button></div>';
    else if (!P.lista) h += '<div class="vacio">Cargando el personal…</div>';
    else {
      const filas = P.lista.slice().sort((a, b) => (a.estado === 'activo' ? 0 : 1) - (b.estado === 'activo' ? 0 : 1) || a.nombre.localeCompare(b.nombre, 'es')).map(u => {
        const dis = oc ? ' disabled' : '', esYo = u.id === yo;
        return '<tr' + (u.estado !== 'activo' ? ' class="baja"' : '') + '><td><b>' + esc(u.nombre) + '</b>' + (esYo ? ' <span class="chip c-gr">tú</span>' : '') + '<div class="sub">' + esc(u.id) + '</div></td>'
          + '<td><select class="selrol" data-prol="' + esc(u.id) + '" aria-label="Rol de ' + esc(u.nombre) + '"' + dis + '>' + ROLES.map(r => '<option value="' + r + '"' + (u.rol === r ? ' selected' : '') + '>' + G.ROL_TXT[r] + '</option>').join('') + '</select></td>'
          + '<td>' + chipEstado(u.estado) + '</td><td class="num">' + fecha(u.alta) + '</td><td class="num">' + (u.ultimoUso ? fecha(u.ultimoUso) : '<span class="sub">nunca</span>') + '</td>'
          + '<td class="acc"><div>' + (P.ocupado === u.id ? '<span class="sub">Guardando…</span>'
            : '<button type="button" class="btn peq" data-pa="rotar" data-id="' + esc(u.id) + '"' + dis + ' title="Crea un enlace nuevo; el anterior deja de valer">Nuevo enlace</button>'
            + (u.estado === 'activo' ? '<button type="button" class="btn peq mal" data-pa="revocar" data-id="' + esc(u.id) + '"' + dis + '>Revocar</button>'
              : '<button type="button" class="btn peq" data-pa="reactivar" data-id="' + esc(u.id) + '"' + dis + '>Reactivar</button>')) + '</div></td></tr>';
      }).join('');
      const act = P.lista.filter(u => u.estado === 'activo').length;
      h += '<div class="card"><div class="barra" style="justify-content:space-between"><h2>Personal <span class="chip c-gr num">' + act + ' activos de ' + P.lista.length + '</span></h2>'
        + '<button type="button" class="btn peq" data-pa="recargar"' + (P.cargando ? ' disabled' : '') + '>' + (P.cargando ? 'Cargando…' : 'Actualizar') + '</button></div>'
        + '<div class="tscroll"><table class="t tpers"><thead><tr><th>Persona</th><th>Rol</th><th>Estado</th><th>Alta</th><th>Último uso</th><th></th></tr></thead><tbody>' + filas + '</tbody></table></div>'
        + '<p class="sub" style="margin:8px 0 0">Revocar corta el acceso al momento (su móvil deja de enviar y lo registrado se queda en él). No se puede revocar ni quitar el rol al único administrador activo.</p></div>';
    }
    // Auditoría
    if (P.aud) {
      const l = P.aud.filter(x => !P.audProblemas || problema(x.resultado));
      h += '<details class="card pleg" data-pleg="aud"' + ((S().plegadas || {}).aud ? '' : ' open') + '><summary><h2>Auditoría <span class="chip c-gr num">' + l.length + '</span></h2></summary><div class="plegc">'
        + '<div class="barra" style="margin:8px 0"><label class="chk" style="display:flex;align-items:center;gap:8px;font-weight:600"><input type="checkbox" id="pAudProb"' + (P.audProblemas ? ' checked' : '') + '> Solo accesos rechazados y errores</label>'
        + '<span class="sub">Últimas 200 acciones de la empresa: quién, qué y cómo acabó (nunca se guardan tokens).</span></div>'
        + (l.length ? '<div class="tscroll"><table class="t taud"><thead><tr><th>Fecha</th><th>Quién</th><th>Acción</th><th>Resultado</th><th>Detalle</th></tr></thead><tbody>'
          + l.map(x => '<tr><td class="num">' + fecha(x.fecha) + '</td><td>' + (x.nombre && x.nombre !== '—' ? esc(x.nombre) + '<div class="sub">' + esc(G.ROL_TXT[x.rol] || x.rol) + '</div>' : '<span class="sub">desconocido</span>') + '</td>'
            + '<td>' + esc(x.accion) + '</td><td>' + chipRes(x.resultado) + '</td><td class="det">' + esc(x.detalle) + '</td></tr>').join('') + '</tbody></table></div>'
          : '<div class="vacio">Nada que mostrar.</div>') + '</div></details>';
    }
    return h;
  }

  // Acciones sobre una persona. Tras cada una se vuelve a leer la lista y la auditoría.
  async function accion(tipo, id, extra) {
    const u = (P.lista || []).find(x => x.id === id); if (!u) return;
    const esYo = id === S().acc.id, rolTxt = String(G.ROL_TXT[extra] || extra || '');
    const preg = {
      revocar: '¿Revocar el acceso de ' + u.nombre + '? Su móvil o su panel dejarán de funcionar al momento.' + (esYo ? '\n\nEres tú: saldrás del panel.' : ''),
      reactivar: '¿Reactivar el acceso de ' + u.nombre + '? Su enlace anterior vuelve a valer.',
      rotar: '¿Crear un enlace nuevo para ' + u.nombre + '? El anterior deja de valer y tendrá que activar de nuevo su móvil o su panel.' + (esYo ? '\n\nEres tú: después tendrás que entrar con el enlace nuevo.' : ''),
      rol: '¿Cambiar el rol de ' + u.nombre + ' a ' + rolTxt + '?' + (esYo && extra !== 'administrador' ? '\n\nEres tú: dejarás de ver Personal.' : '')
    }[tipo];
    if (!confirm(preg)) { if (tipo === 'rol') G.render(); return; }
    P.ocupado = id; P.msg = null; P.enlace = null; G.render();
    try {
      const r = await pedir(Object.assign({ tipo: 'usuarios', accion: tipo, id }, tipo === 'rol' ? { rol: extra } : {}));
      if (r.token) P.enlace = { nombre: u.nombre, rol: u.rol, url: enlace(r.token, u.nombre, u.rol) };
      P.msg = { ok: true, t: { revocar: 'Acceso de ' + u.nombre + ' revocado.', reactivar: 'Acceso de ' + u.nombre + ' reactivado.', rotar: 'Enlace nuevo de ' + u.nombre + ' creado: el anterior ya no vale.', rol: u.nombre + ' ahora es ' + rolTxt.toLowerCase() + '.' }[tipo] };
      if (esYo && tipo === 'rotar') { S().acc.token = r.token; G.acceso.guardar(S().acc); } // sigue dentro con su token nuevo
    } catch (e) { if (e.sinAcceso) { P.ocupado = null; return G.reComprobar(); } P.msg = { ok: false, t: 'No se pudo: ' + e.message }; }
    P.ocupado = null;
    if (esYo && (tipo === 'revocar' || tipo === 'rol') && P.msg.ok) { G.reComprobar(); return; }
    P.lista = null; cargar();
  }
  const enlace = (token, nombre, rol) => { const a = S().acc; return G.enlaceAlta(G.codigoDe(a.url, a.tenant, token, { n: nombre, m: a.empresa, r: rol })); };

  async function alta() {
    const nombre = $('#pNombre').value.replace(/\s+/g, ' ').trim(), rol = $('#pRol').value;
    P.nombre = nombre; P.rol = rol;
    if (!nombre) return;
    if ((P.lista || []).some(u => u.nombre.toLowerCase() === nombre.toLowerCase())) { P.msg = { ok: false, t: 'Ya hay una persona llamada ' + nombre + '. Usa otro nombre (por ejemplo, con el apellido).' }; return G.render(); }
    P.ocupado = 'alta'; P.msg = null; P.enlace = null; G.render();
    try {
      const r = await pedir({ tipo: 'usuarios', accion: 'alta', nombre, rol });
      P.enlace = { nombre: r.usuario.nombre, rol: r.usuario.rol, url: enlace(r.token, r.usuario.nombre, r.usuario.rol) };
      P.msg = { ok: true, t: r.usuario.nombre + ' dado de alta como ' + (G.ROL_TXT[rol] || rol).toLowerCase() + '. Dale su enlace de acceso.' };
      P.nombre = ''; P.rol = 'operario';
    } catch (e) { if (e.sinAcceso) { P.ocupado = null; return G.reComprobar(); } P.msg = { ok: false, t: 'No se pudo dar de alta: ' + e.message }; }
    P.ocupado = null; P.lista = null; cargar();
  }

  document.addEventListener('submit', e => { if (e.target.id === 'formAlta') { e.preventDefault(); if (!P.ocupado) alta(); } });
  document.addEventListener('input', e => { if (e.target.id === 'pNombre') P.nombre = e.target.value; });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset && t.dataset.prol) accion('rol', t.dataset.prol, t.value);
    else if (t.id === 'pRol') P.rol = t.value;
    else if (t.id === 'pAudProb') { P.audProblemas = t.checked; G.render(); }
  });
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-pa]'); if (!t) return;
    const a = t.dataset.pa;
    if (a === 'recargar') { P.lista = null; P.error = null; cargar(); }
    else if (a === 'cerrarEnlace') { P.enlace = null; G.render(); }
    else if (a === 'copiar' && P.enlace) {
      try { await navigator.clipboard.writeText(P.enlace.url); t.textContent = 'Copiado'; setTimeout(() => { t.textContent = 'Copiar enlace'; }, 2000); }
      catch (err) { const i = $('.enlurl'); if (i) { i.focus(); i.select(); } }
    }
    else if (a === 'wa' && P.enlace) window.open('https://wa.me/?text=' + encodeURIComponent('Tu acceso personal a GEA (' + S().acc.empresa + '). No lo compartas: ' + P.enlace.url), '_blank', 'noopener');
    else if (P.ocupado) return;
    else if (a === 'rotar' || a === 'revocar' || a === 'reactivar') accion(a, t.dataset.id);
  });
  // Al salir de la pestaña el enlace recién creado deja de mostrarse (no se guarda en ningún sitio)
  window.addEventListener('hashchange', () => { if (location.hash !== '#equipo') { P.enlace = null; P.msg = null; } });

  G.personal = { vaciar: () => Object.assign(P, { lista: null, aud: null, enlace: null, msg: null, error: null, ocupado: null }) };
  G.vistas.equipo = { t: 'Personal', f: vista, sinDatos: true };
})(typeof window !== 'undefined' ? window : globalThis);
