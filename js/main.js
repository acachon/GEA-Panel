/* Arranque del panel: estado, carga de datos, navegación y eventos. */
(function () {
  const G = GEA, esc = G.esc, $ = s => document.querySelector(s), CLAVE_LS = 'gea.panel.cfg';
  const hoy = () => G.dayKey(new Date());
  // Ajustes de este navegador (reglas de jornada, datos de prueba, demostración). La conexión ya no se configura aquí: va en el
  // acceso personal de cada uno (acceso.js). La dirección y las claves antiguas que hubiera guardadas se borran.
  const porDefecto = { jornalH: 5, iniHora: '08:00', retrasoMin: 30, finHora: '17:00', prueba: true, demo: false };
  const leerCfg = () => {
    let c; try { c = Object.assign({}, porDefecto, JSON.parse(localStorage.getItem(CLAVE_LS) || '{}')); } catch (e) { c = Object.assign({}, porDefecto); }
    if ('clave' in c || 'url' in c || 'usuario' in c) { delete c.clave; delete c.url; delete c.usuario; try { localStorage.setItem(CLAVE_LS, JSON.stringify(c)); } catch (e) { /* nada */ } }
    return c;
  };
  const guardarCfg = c => { try { localStorage.setItem(CLAVE_LS, JSON.stringify(c)); } catch (e) { /* sin almacenamiento: queda solo en memoria */ } };

  // Filtros, búsquedas, ordenaciones y selectores con su valor por defecto (el botón Actualizar los devuelve a estos valores)
  const porDefectoVista = () => ({ emp: '', lab: '', tipo: '', est: '', q: '', lq: '', orden: 'fecha', lorden: 'fecha', svis: 'lab', sval: 'v', skpi: 'min', isvis: 'tipo', isval: 'v', iskpi: 'n', isord: { k: 'n', dir: -1 }, sord: { k: 'min', dir: -1 }, kpi: 'dur', jq: '', jorden: 'fecha', jest: '', jvis: 'res', jord: { k: 'dur', dir: -1 } });
  const S = G.state = Object.assign({ vista: 'panel', ini: 'lab', modo: 'hoy', dia: hoy(), dias: [], cal: null, incSels: [], incAncla: null, labSels: [], labAncla: null, jorSels: [], jorAncla: null }, porDefectoVista(), { plegadas: {}, incMsg: null, borrador: null, guardando: false, data: null, cargando: false, error: null, actualizado: null, cfg: leerCfg(),
    acc: G.acceso.leer(), accOk: false, accEstado: '', accMsg: null });
  const MAX_DIAS = 92; // días que se pueden elegir a la vez en el calendario
  const ultimos = n => { const h = hoy(); return Array.from({ length: n }, (_, i) => G.addDays(h, i - n + 1)); };
  G.periodo = () => {
    const h = hoy();
    if (S.modo === 'dias') return S.dias.length ? S.dias.slice() : [h];
    return S.modo === 'hoy' ? [h] : S.modo === 'ayer' ? [G.addDays(h, -1)] : S.modo === '7d' ? ultimos(7) : S.modo === '30d' ? ultimos(30) : [S.dia];
  };
  // Quien firma el seguimiento de las incidencias: el nombre de su acceso (el servicio lo pone igualmente)
  G.usuario = () => (S.acc && S.acc.nombre) || 'Admin';
  // Hay datos que enseñar con un acceso comprobado (supervisor o administrador) o en modo demostración
  const conectado = () => S.cfg.demo || S.accOk;
  const esAdmin = G.esAdmin = () => !S.cfg.demo && S.accOk && !!S.acc && S.acc.rol === 'administrador';

  /* ---------- Acceso: pantalla de bloqueo, entrar y salir ---------- */
  // Comprueba un acceso con el servicio («yo»): quién es, con qué rol y de qué empresa. Solo supervisores y administradores.
  async function entrar(a) {
    S.accEstado = 'comprobando'; S.accMsg = null; render();
    try {
      const j = await G.pedir(a, { tipo: 'yo' }, 30000);
      if (j.rol !== 'supervisor' && j.rol !== 'administrador') {
        G.acceso.borrar(); S.acc = null; S.accOk = false; S.accEstado = '';
        S.accMsg = 'Este acceso es de ' + (G.ROL_TXT[j.rol] || j.rol).toLowerCase() + ' (' + j.nombre + '): el Panel es solo para supervisores y administradores. Úsalo en la App.';
        render(); return;
      }
      S.acc = { url: a.url, tenant: a.tenant, token: a.token, id: j.id, nombre: j.nombre, rol: j.rol, empresa: j.empresa };
      G.acceso.guardar(S.acc); S.accOk = true; S.accEstado = '';
      if (S.cfg.demo) { S.cfg.demo = false; guardarCfg(S.cfg); }
      G.api.vaciar(); S.data = null; ruta(); cargar(true);
    } catch (e) {
      S.accEstado = ''; S.accOk = false;
      if (e.sinAcceso) { G.acceso.borrar(); S.acc = null; S.accMsg = 'Este acceso no vale: ' + e.message + '. Pide al administrador un enlace nuevo.'; }
      else S.accMsg = 'No se pudo comprobar el acceso: ' + e.message + '.';
      render();
    }
  }
  G.reComprobar = () => { if (S.acc) entrar(S.acc); };
  // Salir: se borra el acceso de este navegador (para volver a entrar hace falta el enlace o el código)
  function salir(msg) {
    G.acceso.borrar(); S.acc = null; S.accOk = false; S.data = null; S.error = null; S.accMsg = msg || null;
    G.api.vaciar(); if (G.personal) G.personal.vaciar(); render();
  }
  function pantallaAcceso() {
    if (S.accEstado === 'comprobando') return '<div class="vacio">Comprobando el acceso…</div>';
    return '<form class="card cfg" id="formAcc" autocomplete="off"><h2>Entrar en el Panel</h2>'
      + '<p class="sub" style="margin:0">Pega el enlace o el código de acceso que te ha dado el administrador de tu empresa. Cada persona tiene el suyo, y sin un acceso válido el panel no muestra nada.</p>'
      + (S.accMsg ? '<div class="aviso err" role="alert">' + esc(S.accMsg) + '</div>' : '')
      + '<label>Enlace o código de acceso<input type="password" id="aCodigo" autocomplete="off" spellcheck="false" placeholder="https://…#alta=…"></label>'
      + '<div class="barra"><button class="btn pri" type="submit">Entrar</button>' + (S.acc ? '<button class="btn" type="button" id="bReintentar">Reintentar con el acceso guardado</button>' : '')
      + '<button class="btn" type="button" data-demo="1">Ver con datos de ejemplo</button></div></form>';
  }
  // Menú: empresa y rol, «Personal» solo para el administrador, y quién está dentro con el botón Salir
  function pintarNav() {
    const f = $('#nav .finca'); if (f) f.innerHTML = S.cfg.demo ? 'Datos de ejemplo<br><b>Modo demostración</b>' : S.accOk ? esc(G.ROL_TXT[S.acc.rol] || S.acc.rol) + '<br><b>' + esc(S.acc.empresa) + '</b>' : 'Sin acceso';
    const p = $('#nav a[data-v="equipo"]'); if (p) p.hidden = !esAdmin();
    const s = $('#navSesion'); if (s) s.innerHTML = S.cfg.demo ? '<button type="button" class="salir" id="bSalirDemo">Salir de la demostración</button>'
      : S.accOk ? '<span>' + esc(S.acc.nombre) + '</span><button type="button" class="salir" id="bSalir">Salir</button>' : '';
  }

  async function cargar(forzar, silencioso) {
    if (!conectado()) { S.data = null; S.error = null; render(); return; }
    if (!silencioso) { S.cargando = true; S.error = null; render(); }
    try { const raw = await G.api.dias(S.cfg, G.periodo(), forzar); S.data = G.construir(raw, S.cfg); S.actualizado = Date.now(); S.error = null; }
    catch (e) {
      if (e && e.sinAcceso) { S.cargando = false; return salir('Tu acceso ya no vale (' + e.message + '). Pide al administrador un enlace nuevo.'); }
      S.error = (e && e.message) || String(e); if (!silencioso) S.data = null;
    }
    S.cargando = false; render();
  }

  const ve = () => S.vista;
  // Pestañas con fila propia de filtros (y en ella el botón Actualizar)
  const conFiltros = () => S.vista === 'panel';
  const enJor = () => S.vista === 'panel' && S.ini === 'jor';
  // ¿Se están viendo incidencias en el Panel?
  const enInc = () => S.vista === 'panel' && S.ini === 'inc';
  // Selector de «Panel»: debajo del título, a la izquierda (ver .cabini en panel.css)
  const selIni = () => S.vista !== 'panel' ? '' : '<div class="seg selini" role="group" aria-label="Qué ver">' + [['lab', 'Labores', 'Labor.'], ['inc', 'Incidencias', 'Incid.'], ['jor', 'Jornadas', 'Jorn.']].map(([k, t, c]) => '<button type="button" data-ini="' + k + '" class="' + (S.ini === k ? 'on' : '') + '" aria-pressed="' + (S.ini === k) + '" title="' + t + '" aria-label="' + t + '"><span class="nl">' + t + '</span><span class="nc">' + c + '</span></button>').join('') + '</div>';
  function cabecera(v) {
    if (!conectado()) return '<div class="cab"><div><h1>Panel de gestión</h1></div></div>';
    if (v.sinDatos) return '<div class="cab"><div><h1>' + v.t + '</h1></div></div>';
    const p = G.periodo(), D = S.data, seguidos = esSeguido(p);
    const seg = (m, t) => '<button data-modo="' + m + '" class="' + (S.modo === m ? 'on' : '') + '">' + t + '</button>';
    const ddmm = k => k.split('-').reverse().slice(0, 2).join('/');
    const txtDias = p.length === 1 ? p[0].split('-').reverse().join('/') : seguidos ? ddmm(p[0]) + ' – ' + ddmm(p[p.length - 1]) : p.length + ' días';
    return '<div class="cab cabini"><div class="barra ctit"><h1>' + (S.vista === 'panel' ? 'Panel de ' + ({ inc: 'Incidencias', jor: 'Jornadas' }[S.ini] || 'Labores') : v.t) + '</h1></div>' + selIni()
      + '<div class="barra cper"><div class="seg">' + seg('hoy', 'Hoy') + seg('ayer', 'Ayer') + seg('7d', '7 <span class="dl">días</span>') + seg('30d', '30 <span class="dl">días</span>') + '</div>'
      // Calendario: solo el icono (los días que se ven ya salen en el menú de la izquierda; aquí, en el globo)
      + '<div class="calw"><button type="button" class="ico calico" id="bCal" aria-haspopup="dialog" aria-expanded="' + !!S.cal + '" title="Elegir rango de fechas (ahora: ' + txtDias + ')" aria-label="Elegir rango de fechas · ahora ' + txtDias + '">' + ICO_CAL + '</button>' + (S.cal ? htmlCal() : '') + '</div>'
      // En Incidencias y Labores, Actualizar va en la fila de filtros (a la derecha de la lupa), porque también los restablece
      + (D && (D.acts.length || D.inc.length) && conFiltros() ? '' : G.botonAct()) + '</div></div>';
  }
  // Botón Actualizar: vuelve a leer los datos y deja filtros, búsqueda, orden y selectores como al abrir el panel; gira mientras carga
  G.botonAct = () => '<button type="button" class="ico act' + (S.cargando ? ' gira' : '') + '" id="bAct"' + (S.cargando ? ' disabled' : '')
    + ' title="' + (S.cargando ? 'Cargando datos…' : 'Actualizar datos y restablecer filtros') + '" aria-label="' + (S.cargando ? 'Cargando datos' : 'Actualizar datos y restablecer filtros') + '">' + ICO_ACT + '</button>';
  const ICO_ACT = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>';
  const esSeguido = p => p.every((d, i) => !i || G.addDays(p[i - 1], 1) === d);

  // Menú de la izquierda: días que se están viendo y hora de la última actualización
  function pintarEstado() {
    const p = G.periodo(), el = $('#navEstado'); if (!el) return;
    const fecha = p.length === 1 ? G.diaLargo(p[0]) : esSeguido(p) ? G.diaCorto(p[0]) + ' – ' + G.diaCorto(p[p.length - 1]) : p.length + ' días elegidos';
    el.innerHTML = '<span class="ed"><span class="lbl">Datos de</span> <b>' + fecha + '</b></span>'
      + '<span class="eh">' + (S.cargando ? 'Cargando…' : S.actualizado ? 'Actualizado a las ' + G.hhmm(S.actualizado) : conectado() ? '' : 'Sin conexión') + '</span>'
      // Aviso de datos de ejemplo / de prueba: en el menú, bajo la hora de actualización (no en cada pestaña)
      + (S.cfg.demo ? '<span class="ej">Datos de ejemplo</span>' : S.data && S.data.hayPrueba ? '<span class="ej">Incluye datos de prueba</span>' : '');
  }

  /* Calendario de la cabecera: un rango continuo de fechas. Primer clic = primer día; segundo clic = último día (si es anterior, se intercambian);
     un tercer clic empieza otro rango. «Aplicar» lo carga */
  const ICO_CAL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  function htmlCal() {
    const c = S.cal, [y, m] = c.mes.split('-').map(Number), h = hoy(), n = new Date(y, m, 0).getDate(), hueco = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const nombre = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(/^./, x => x.toUpperCase());
    let celdas = '<span></span>'.repeat(hueco);
    const fin = c.fin || c.ini, dentro = k => c.ini && k >= c.ini && k <= fin;
    for (let d = 1; d <= n; d++) {
      const k = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const cls = (k === c.ini || k === fin ? 'on' : dentro(k) ? 'rango' : '') + (k === h ? ' hoy' : '');
      celdas += '<button type="button" data-cald="' + k + '" class="' + cls + '"' + (k > h ? ' disabled' : '') + ' aria-pressed="' + dentro(k) + '">' + d + '</button>';
    }
    return '<div class="cal" role="dialog" aria-label="Elegir días"><div class="calcab"><button type="button" data-calm="-1" aria-label="Mes anterior">‹</button><b>' + nombre + '</b><button type="button" data-calm="1" aria-label="Mes siguiente"' + (c.mes >= h.slice(0, 7) ? ' disabled' : '') + '>›</button></div>'
      + '<div class="calsem"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div><div class="caldias">' + celdas + '</div>'
      + '<div class="calpie"><span class="sub">' + txtRango(c) + '</span><span style="flex:1"></span><button type="button" class="calb" data-calx="limpiar"' + (c.ini ? '' : ' disabled') + '>Limpiar</button><button type="button" class="calb pri" data-calx="aplicar"' + (c.ini ? '' : ' disabled') + '>Aplicar</button></div></div>';
  }
  const nDias = c => { let n = 0; for (let d = c.ini; d <= (c.fin || c.ini); d = G.addDays(d, 1)) n++; return n; };
  const txtRango = c => {
    if (!c.ini) return 'Elige el primer día';
    const f = k => k.split('-').reverse().slice(0, 2).join('/'), n = nDias(c);
    return f(c.ini) + (c.fin && c.fin !== c.ini ? ' – ' + f(c.fin) : '') + ' · ' + n + (n === 1 ? ' día' : ' días') + (c.esperaFin ? ' · elige el último' : '');
  };
  // Repinta solo el calendario (sin volver a dibujar la pantalla ni el mapa)
  function pintarCal() {
    const w = $('.calw'); if (!w) return;
    const viejo = w.querySelector('.cal'); if (viejo) viejo.remove();
    if (S.cal) w.insertAdjacentHTML('beforeend', htmlCal());
    $('#bCal').setAttribute('aria-expanded', !!S.cal);
  }
  function clicCal(t, e) {
    const c = S.cal;
    if (t.id === 'bCal') { const p = G.periodo(); S.cal = c ? null : { mes: p[p.length - 1].slice(0, 7), ini: p[0], fin: p[p.length - 1], esperaFin: false }; }
    else if (t.dataset.cald) {
      const k = t.dataset.cald;
      if (c.esperaFin && c.ini) { if (k < c.ini) { c.fin = c.ini; c.ini = k; } else c.fin = k; c.esperaFin = false; }
      else { c.ini = k; c.fin = k; c.esperaFin = true; }
    }
    else if (t.dataset.calm) { const [y, m] = c.mes.split('-').map(Number), d = new Date(y, m - 1 + Number(t.dataset.calm), 1); c.mes = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
    else if (t.dataset.calx === 'limpiar') { c.ini = c.fin = null; c.esperaFin = false; }
    else if (t.dataset.calx === 'aplicar') {
      let dias = []; for (let d = c.ini; d <= (c.fin || c.ini); d = G.addDays(d, 1)) dias.push(d);
      if (dias.length > MAX_DIAS) { dias = dias.slice(-MAX_DIAS); alert('Como mucho se ven ' + MAX_DIAS + ' días a la vez: se cargan los ' + MAX_DIAS + ' más recientes.'); }
      S.cal = null; S.incMsg = null;
      if (dias.length === 1) { S.modo = 'dia'; S.dia = dias[0]; } else { S.modo = 'dias'; S.dias = dias; }
      cargar(false); return;
    }
    pintarCal();
  }

  // Alto de la cabecera (título y calendario) para que los filtros fijos queden justo debajo al bajar
  function medirCab() { const c = $('.cab'); if (c) document.documentElement.style.setProperty('--hcab', c.offsetHeight + 'px'); }
  window.addEventListener('resize', medirCab);

  // Estadísticas de Labores: cada barra de la izquierda a la misma altura que su fila de la tabla de la derecha
  // (solo cuando están lado a lado; en pantallas estrechas la tabla va debajo y no hace falta)
  // Al filtrar desde una barra de Estadísticas se seleccionan todos los registros (o incidencias) que quedan; al quitar el filtro, la selección de siempre
  const elegirTodosLab = filtro => { S.labSels = filtro ? G.labFiltradas().map(a => a.id) : []; S.labAncla = null; };
  const elegirTodasInc = filtro => { S.incSels = filtro ? G.incFiltradas().map(i => i.id) : []; S.incAncla = null; };

  function alinearEst() {
    const bars = $('.estbars'), tab = $('.esttab table'); if (!bars || !tab || !tab.tBodies[0]) return;
    const bl = [...bars.children], filas = [...tab.tBodies[0].rows];
    bars.classList.remove('alin'); bars.style.marginTop = ''; bl.forEach(b => { b.style.height = ''; }); filas.forEach(f => { f.style.height = ''; });
    if (bars.offsetParent === null || filas.length !== bl.length) return;
    if (Math.abs(bars.closest('.estbar').getBoundingClientRect().top - tab.closest('.esttab').getBoundingClientRect().top) > 4) return;
    const H = Math.ceil(Math.max(...bl.map(b => b.getBoundingClientRect().height), ...filas.map(f => f.getBoundingClientRect().height)));
    bars.classList.add('alin');
    filas.forEach(f => { f.style.height = H + 'px'; }); bl.forEach(b => { b.style.height = H + 'px'; });
    bars.style.marginTop = Math.max(0, tab.tHead.getBoundingClientRect().bottom - bars.getBoundingClientRect().top) + 'px';
  }
  window.addEventListener('resize', () => {
    // al cambiar de tamaño (p. ej. de escritorio a móvil) la fila de títulos vuelve a su sitio; si sigue haciendo falta, se recoloca al bajar
    document.querySelectorAll('.esttab thead[data-baja]').forEach(t => { t.style.transform = ''; delete t.dataset.baja; });
    alinearEst(); igualarListado();
  });
  // Labores e Incidencias en escritorio: el listado de la izquierda mide lo mismo que la ficha de la derecha (con Adjuntos, Mapa y
  // Seguimiento desplegados o plegados); si tiene más filas, se desplaza por dentro. Con listado y ficha uno debajo del otro, alto normal
  function igualarListado() {
    // «Panel» en escritorio: el listado llega hasta abajo de la pantalla (a la altura del final del mapa) y se desplaza por dentro
    const hueco = $('.pl2 .plis');
    if (hueco) {
      const d = hueco.querySelector('details.lis'), li = d && d.querySelector('.lista.larga'); if (!li) return;
      li.style.height = li.style.maxHeight = li.style.minHeight = '';
      if (!d.open || !(hueco.classList.contains('grande') || matchMedia('(min-width:901px) and (min-height:560px)').matches)) return;
      const alto = Math.max(80, hueco.getBoundingClientRect().bottom - li.getBoundingClientRect().top - parseFloat(getComputedStyle(d).paddingBottom) - 2) + 'px';
      li.style.height = li.style.maxHeight = alto; li.style.minHeight = '0';
      return;
    }
    const lis = $('.fila > details.pleg.lis'), der = lis && lis.nextElementSibling, lista = lis && lis.querySelector('.lista.larga');
    if (!lista) return;
    lista.style.height = lista.style.maxHeight = lista.style.minHeight = '';
    if (!lis.open || !der || Math.abs(lis.getBoundingClientRect().top - der.getBoundingClientRect().top) > 4) return;
    const resto = lis.getBoundingClientRect().height - lista.getBoundingClientRect().height;
    const alto = Math.max(0, der.getBoundingClientRect().height - resto) + 'px';
    lista.style.height = lista.style.maxHeight = alto; lista.style.minHeight = '0';
  }
  // Cada vez que cambia el alto de la ficha (al plegar o desplegar sus secciones, o al elegir otra fila) se vuelve a igualar
  const obsFicha = window.ResizeObserver ? new ResizeObserver(() => igualarListado()) : null;
  function vigilarFicha() {
    if (obsFicha) obsFicha.disconnect();
    const lis = $('.fila > details.pleg.lis'), der = lis && lis.nextElementSibling;
    if (der && obsFicha) obsFicha.observe(der);
    const est = $('.pl2 .pest'); if (est && obsFicha) { obsFicha.observe(est); obsFicha.observe($('.pl2 .plis')); }
    igualarListado();
  }
  document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('details.pleg.lis')) setTimeout(igualarListado, 0); }, true);
  // Estadísticas en escritorio: la ficha se desplaza por dentro y la tabla tiene su propio scroll horizontal, así que CSS no puede dejar
  // fija su fila de títulos; se baja a mano para que quede justo debajo de la cabecera de la ficha (en el móvil ya la fija CSS)
  document.addEventListener('scroll', e => {
    const pc = e.target; if (!pc.matches || !pc.matches('details[data-pleg="lres"] > .plegc,details[data-pleg="ires"] > .plegc')) return;
    const th = pc.querySelector('.fila .esttab thead'), cab = pc.querySelector('.estcab'); if (!th || !cab || matchMedia('(max-width:900px)').matches) return;
    const ahora = parseFloat(th.dataset.baja || 0), arriba = th.getBoundingClientRect().top - ahora;
    const baja = Math.max(0, pc.getBoundingClientRect().top + cab.offsetHeight - arriba);
    th.dataset.baja = baja; th.style.transform = baja ? 'translateY(' + baja + 'px)' : '';
  }, true);

  // Globo al pasar el ratón por un elemento con data-tip (p. ej. los tramos de las barras apiladas de Estadísticas)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true; document.body.appendChild(tip);
  const ponerTip = e => { const x = e.target.closest && e.target.closest('[data-tip]'); if (!x) { tip.hidden = true; return; }
    tip.textContent = x.dataset.tip; tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, e.clientX - w / 2)) + 'px'; tip.style.top = Math.max(6, e.clientY - h - 14) + 'px'; };
  document.addEventListener('mousemove', ponerTip);
  document.addEventListener('scroll', () => { tip.hidden = true; }, true);

  function render() {
    G.destruirMapa();
    const v = G.vistas[S.vista] || G.vistas.panel;
    document.querySelectorAll('#nav a.item').forEach(a => { const on = a.dataset.v === S.vista; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    pintarEstado(); pintarNav();
    // En el móvil el menú es un carrusel: se desliza hasta la sección abierta
    const menu = $('#nav .menu'), on = $('#nav a.item.on');
    if (menu && on && menu.scrollWidth > menu.clientWidth) menu.scrollTo({ left: Math.max(0, on.offsetLeft - menu.offsetLeft - 24), behavior: 'smooth' });
    let h = cabecera(v), hayMapa = false;
    // Sin un acceso comprobado (o la demostración) no se enseña nada: pantalla de acceso
    if (!conectado()) h += pantallaAcceso();
    else if (v.sinDatos) h += v.f();
    else if (S.error) h += '<div class="aviso err" role="alert">No se pudieron leer los datos: ' + esc(S.error) + '. Pulsa Actualizar para volver a intentarlo.</div>';
    else if (!S.data) h += '<div class="vacio">Cargando datos del Registro central…</div>';
    else if (!S.data.acts.length && !S.data.inc.length) h += '<div class="vacio">El Registro central no tiene datos en este periodo.' + (S.cfg.prueba ? '' : ' Prueba a incluir los «Datos de prueba» en Configuración.') + '</div>';
    else { h += v.f(); hayMapa = !!v.post; }
    $('#vista').innerHTML = h;
    medirCab();
    $('#main').classList.toggle('cargando', S.cargando && !!S.data);
    if (hayMapa && document.getElementById('mapa') && window.L) v.post();
    G.aplicarGrande();
    ['#chkTodas', '#chkTodasL', '#chkTodasJ'].forEach(x => { const ct = $(x); if (ct) ct.indeterminate = ct.dataset.ind === '1'; });
    G.carrusel();
    alinearEst();
    vigilarFicha();
  }

  G.render = render;

  // Elegir incidencias en el listado o el mapa: clic = solo esa; sumar (casilla, Ctrl/Cmd) = añadir o quitar; tramo (Mayús) = desde la última pulsada
  // (lo mismo para los registros de Labores, con su propia selección)
  const elegir = (lista, elegidas, sels, ancla) => (id, sumar, tramo) => {
    const l = lista().map(x => x.id), act = elegidas().map(x => x.id);
    if (tramo && S[ancla] && l.includes(S[ancla])) {
      const a = l.indexOf(S[ancla]), b = l.indexOf(id);
      S[sels] = Array.from(new Set(act.concat(l.slice(Math.min(a, b), Math.max(a, b) + 1))));
    } else if (sumar) {
      S[sels] = act.includes(id) ? act.filter(x => x !== id) : act.concat(id);
      if (!S[sels].length) S[sels] = [id];
      S[ancla] = id;
    } else { S[sels] = [id]; S[ancla] = id; }
    S.incMsg = null; render();
  };
  G.elegirInc = elegir(() => G.incFiltradas(), () => G.incSeleccionadas(), 'incSels', 'incAncla');
  G.elegirLab = elegir(() => G.labFiltradas(), () => G.labSeleccionadas(), 'labSels', 'labAncla');
  G.elegirJor = elegir(() => G.jorIds(), () => G.jorElegidas(), 'jorSels', 'jorAncla');
  const elegirTodasJor = filtro => { S.jorSels = filtro ? G.jorIds().map(j => j.id) : []; S.jorAncla = null; };

  // Seguimiento («Actualizar») de una o varias incidencias: a cada una se le añade el comentario, firmado con fecha y usuario,
  // y el estado elegido pasa a ser el suyo. El servicio guarda una incidencia por llamada: se envían una tras otra.
  async function guardarSeguimiento(clave) {
    const ids = String(clave || '').split('|'), lista = ids.map(id => S.data && S.data.inc.find(x => x.id === id)).filter(Boolean); if (!lista.length) return;
    const txt = ($('#incNota').value || '').replace(/\s+/g, ' ').trim(), elegido = $('#incEstado').value, usuario = G.usuario();
    const aviso = t => { S.borrador = { id: clave, t: $('#incNota').value, est: elegido }; S.incMsg = { ok: false, t }; render(); };
    const d = new Date(), fecha = [d.getDate(), d.getMonth() + 1].map(n => String(n).padStart(2, '0')).join('/') + '/' + d.getFullYear();
    const tareas = lista.map(i => {
      const est = elegido || i.estado, cambio = est !== i.estado;
      if (!txt && !cambio) return null;
      const entrada = (cambio ? (est === 'Resuelta' ? 'Marcada como resuelta.' : 'Vuelve a pendiente.') : '') + (txt ? (cambio ? ' ' : '') + txt : '');
      return { i, est, entrada, nota: (i.nota ? i.nota + '\n' : '') + '[' + fecha + '] [' + usuario + '] ' + entrada };
    }).filter(Boolean);
    if (!tareas.length) return aviso('No hay nada que guardar: escribe un comentario o cambia el estado.');
    const n = tareas.length, varias = lista.length > 1, fallos = [];
    S.borrador = { id: clave, t: txt, est: elegido }; S.guardando = varias ? 'Guardando 1 de ' + n + '…' : true; S.incMsg = null; render();
    for (let k = 0; k < n; k++) {
      const { i, est, entrada, nota } = tareas[k], p = $('#segProg');
      if (p && varias) p.textContent = 'Guardando ' + (k + 1) + ' de ' + n + '…';
      try {
        const r = await G.api.estado(S.cfg, i.id, est, { entrada, usuario, nota });
        Object.assign(i, { estado: r.estado, nota: r.nota, fechaEstado: r.fechaEstado });
      } catch (e) { fallos.push((i.comentario || i.tipo) + ': ' + ((e && e.message) || e)); }
    }
    S.guardando = false;
    if (!fallos.length) {
      S.borrador = null;
      const i = tareas[0].i;
      S.incMsg = { ok: true, t: varias ? 'Seguimiento guardado en ' + n + ' incidencia' + (n > 1 ? 's' : '') + (elegido ? '; todas quedan ' + (elegido === 'Resuelta' ? 'resueltas.' : 'pendientes.') : '.')
        : 'Seguimiento guardado: «' + (i.comentario || i.tipo) + '» queda ' + (i.estado === 'Resuelta' ? 'resuelta.' : 'pendiente.') };
    } else S.incMsg = { ok: false, t: (n - fallos.length ? 'Guardadas ' + (n - fallos.length) + ' de ' + n + '. ' : '') + 'No se pudo guardar ' + (fallos.length > 1 ? fallos.length + ' incidencias: ' : '') + fallos.join(' · ') };
    render();
  }

  // Los enlaces guardados a las antiguas pestañas (#incidencias, #labores, #personal, #pjornadas, #inicio) abren el Panel, con lo suyo a la vista
  function ruta() {
    if (S.replegar) { S.plegadas[S.replegar] = true; S.replegar = null; }
    const v = (location.hash || '#panel').slice(1); S.vista = G.vistas[v] ? v : 'panel'; S.grande = null;
    if (S.vista === 'equipo' && !esAdmin() && !(S.accEstado === 'comprobando')) S.vista = 'panel';
    if (v === 'incidencias' || v === 'labores') S.ini = v === 'incidencias' ? 'inc' : 'lab';
    if (v === 'personal' || v === 'pjornadas') S.ini = 'jor';
    if (['incidencias', 'labores', 'personal', 'pjornadas', 'inicio'].includes(v)) history.replaceState(null, '', '#panel');
    render();
  }
  // Es independiente de plegarla: si estaba plegada, se ve desplegada mientras está ampliada y, al salir, vuelve a quedar plegada
  function ponerGrande(k) {
    const antes = S.replegar; S.replegar = null; S.grande = k;
    if (!k && antes) { S.plegadas[antes] = true; return render(); }
    if (k === 'mapa' && S.plegadas.pmapa) { S.replegar = 'pmapa'; S.plegadas.pmapa = false; return render(); }
    const d = k && k !== 'mapa' && $(k === 'est' ? '.pl2 .pest details' : '.pl2 .plis details');
    if (d && !d.open) { S.replegar = d.dataset.pleg; d.open = true; } // el evento «toggle» anota que ahora está desplegada
    G.aplicarGrande(); igualarListado();
  }
  // Escape quita la pantalla completa de una sección (si no está sirviendo para cerrar otra cosa: filtros, calendario…)
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.grande && !G.filtroAbierto && !S.cal) ponerGrande(null); }, true);
  window.addEventListener('hashchange', ruta);

  document.addEventListener('click', e => {
    const tc = e.target.closest('#bCal,[data-cald],[data-calm],[data-calx]');
    if (tc) { clicCal(tc, e); return; }
    // Tabla de Personal por mes, semana y día: desplegar o plegar una fila, o todas
    const ta = e.target.closest('tr[data-tog],[data-arbol]');
    if (ta) {
      if (ta.dataset.arbol) e.preventDefault(); // el botón está en el título de la sección: que no la pliegue
      const tabla = ta.closest('details').querySelector('table.arbol');
      if (ta.dataset.tog) G.arbolTog(tabla, ta.dataset.tog);
      else { tabla.querySelectorAll('tr[data-tog]').forEach(tr => { G.kpiAbiertos[tr.dataset.tog] = ta.dataset.arbol === '1'; }); G.arbolTog(tabla); }
      return;
    }
    if (S.cal && !e.target.closest('.cal')) { S.cal = null; pintarCal(); }
    const t = e.target.closest('[data-modo],[data-inc],[data-ir],[data-demo],[data-adj],[data-carr],[data-est],[data-lab],[data-flab],[data-fcel],[data-svis],[data-sval],[data-femp],[data-sord],[data-ftipo],[data-fcei],[data-isvis],[data-isval],[data-isord],[data-ini],[data-gr],[data-pmapa],[data-jor],[data-jvis],[data-jord],[data-jcel],#bCsvJ,#bCsvEst,#bSeg,#bAct,#bProbar,#bCsv,#bCsvL'); if (!t) return;
    if (t.dataset.modo) { S.modo = t.dataset.modo; cargar(false); }
    else if (t.dataset.ini) { S.ini = t.dataset.ini; S.incMsg = null; render(); }
    else if (t.dataset.est) {
      // Botones de estado del seguimiento: el pulsado pasa a ser el elegido; si ya lo era, se cambia al otro (toggle)
      const h = $('#incEstado'), v = h.value === t.dataset.est ? (t.dataset.est === 'Resuelta' ? 'Pendiente' : 'Resuelta') : t.dataset.est;
      h.value = v; document.querySelectorAll('.estb').forEach(b => { b.classList.toggle('on', b.dataset.est === v); b.setAttribute('aria-pressed', b.dataset.est === v); });
      S.borrador = { id: h.dataset.id, t: $('#incNota').value, est: v };
    }
    else if (t.dataset.inc) G.elegirInc(t.dataset.inc, e.target.classList.contains('selc') || e.ctrlKey || e.metaKey, e.shiftKey);
    else if (t.id === 'bSeg') { if (!S.guardando) guardarSeguimiento(t.dataset.id); }
    else if (t.dataset.adj) G.abrirVisor(Number(t.dataset.adj));
    else if (t.dataset.carr) G.carrusel(Number(t.dataset.carr));
    else if (t.id === 'bCsv') G.exportarInc();
    else if (t.dataset.lab) G.elegirLab(t.dataset.lab, e.target.classList.contains('selc') || e.ctrlKey || e.metaKey, e.shiftKey);
    // Resumen de horas de Labores: la barra filtra esa labor y la celda, ese operario en esa labor (otra pulsación quita el filtro)
    // Barra de Estadísticas: filtra esa labor (u operario) y deja seleccionados todos sus registros; al quitar el filtro, la selección vuelve a la de siempre
    else if (t.dataset.flab) { S.lab = S.lab === t.dataset.flab ? '' : t.dataset.flab; elegirTodosLab(S.lab); render(); }
    else if (t.dataset.svis) { S.svis = t.dataset.svis; render(); }
    else if (t.dataset.sval) { S.sval = t.dataset.sval; render(); }
    // Ordenar la tabla de Estadísticas por una columna: la primera vez, de mayor a menor; otra vez, al revés
    else if (t.dataset.sord) { const k = t.dataset.sord, o = S.sord || { k: 'min', dir: -1 }; S.sord = { k, dir: o.k === k ? -o.dir : -1 }; render(); }
    else if (t.dataset.femp) { S.emp = S.emp === t.dataset.femp ? '' : t.dataset.femp; if (enJor()) elegirTodasJor(S.emp); else if (enInc()) elegirTodasInc(S.emp); else elegirTodosLab(S.emp); render(); }
    else if (t.dataset.fcel) { const [emp, lab] = t.dataset.fcel.split('|'), igual = S.emp === emp && S.lab === lab; S.emp = igual ? '' : emp; S.lab = igual ? '' : lab; render(); }
    // Estadísticas de Incidencias: barra de un tipo, celda operario|tipo, selectores Tipos/Operarios y Número/%, y orden por columna
    else if (t.dataset.ftipo) { S.tipo = S.tipo === t.dataset.ftipo ? '' : t.dataset.ftipo; S.incMsg = null; elegirTodasInc(S.tipo); render(); }
    else if (t.dataset.fcei) { const p = t.dataset.fcei.indexOf('|'), emp = t.dataset.fcei.slice(0, p), tipo = t.dataset.fcei.slice(p + 1), igual = S.emp === emp && S.tipo === tipo; S.emp = igual ? '' : emp; S.tipo = igual ? '' : tipo; render(); }
    else if (t.dataset.isvis) { S.isvis = t.dataset.isvis; render(); }
    else if (t.dataset.isval) { S.isval = t.dataset.isval; render(); }
    else if (t.dataset.isord) { const k = t.dataset.isord, o = S.isord || { k: 'n', dir: -1 }; S.isord = { k, dir: o.k === k ? -o.dir : -1 }; render(); }
    else if (t.dataset.jor) G.elegirJor(t.dataset.jor, e.target.classList.contains('selc') || e.ctrlKey || e.metaKey, e.shiftKey);
    else if (t.dataset.jcel) G.elegirJor(t.dataset.jcel, e.ctrlKey || e.metaKey, false);
    else if (t.dataset.jvis) { S.jvis = t.dataset.jvis; render(); }
    else if (t.dataset.jord) { const k = t.dataset.jord, o = S.jord; S.jord = { k, dir: o.k === k ? -o.dir : -1 }; render(); }
    else if (t.id === 'bCsvJ') G.exportarJor();
    else if (t.id === 'bCsvL') G.exportarLab();
    else if (t.id === 'bCsvEst') G.exportarEst();
    // «Panel»: pantalla completa de una sección (otra pulsación la quita) y plegado del mapa.
    // preventDefault: el botón está en la cabecera plegable y, como su icono se cambia al pulsarlo, el navegador la plegaría
    else if (t.dataset.gr) { e.preventDefault(); ponerGrande(S.grande === t.dataset.gr ? null : t.dataset.gr); }
    else if ('pmapa' in t.dataset) { S.plegadas.pmapa = !S.plegadas.pmapa; if (S.plegadas.pmapa && S.grande === 'mapa') S.grande = S.replegar = null; render(); }
    else if (t.dataset.ir) { S.emp = t.dataset.emp || ''; }
    else if (t.dataset.demo) { S.cfg.demo = true; S.accMsg = null; guardarCfg(S.cfg); cargar(true); }
    // Actualizar: vuelve a leer los datos y deja filtros, búsquedas, ordenaciones y selectores (también los del mapa) como al abrir el panel
    else if (t.id === 'bAct') { Object.assign(S, porDefectoVista()); S.incMsg = null; G.filtroAbierto = false; G.lupaAbierta = {}; G.mapaPorDefecto(); cargar(true); }
    else if (t.id === 'bProbar') probar();
  });
  // Acceso: Salir, salir de la demostración y reintentar con el acceso guardado
  document.addEventListener('click', e => {
    const t = e.target.closest('#bSalir,#bSalirDemo,#bReintentar'); if (!t) return;
    if (t.id === 'bSalir') { if (confirm('¿Salir del panel? Para volver a entrar hará falta tu enlace o código de acceso.')) { salir(null); location.hash = '#panel'; } }
    else if (t.id === 'bSalirDemo') { S.cfg.demo = false; guardarCfg(S.cfg); S.data = null; G.api.vaciar(); if (S.acc) entrar(S.acc); else render(); }
    else if (t.id === 'bReintentar' && S.acc) entrar(S.acc);
  });
  // Secciones plegables de la ficha de incidencia: se recuerda cuáles están plegadas. Al desplegar el mapa se vuelve a pintar,
  // porque Leaflet no puede medirse mientras está oculto. (El evento «toggle» no burbujea: se escucha en captura.)
  document.addEventListener('toggle', e => {
    const d = e.target; if (!d.dataset || !d.dataset.pleg) return;
    const k = d.dataset.pleg, plegada = !d.open; if (!!S.plegadas[k] === plegada) return;
    S.plegadas[k] = plegada;
    // Plegar una sección que está a pantalla completa la devuelve a su sitio
    if (plegada && ((S.grande === 'est' && (k === 'lres' || k === 'ires' || k === 'jres')) || (S.grande === 'lis' && (k === 'llis' || k === 'ilis' || k === 'jlis')))) { S.grande = S.replegar = null; G.aplicarGrande(); }
    if (((k === 'mapa' || k === 'lmapa') && !plegada) || k === 'llis' || k === 'ilis' || k === 'jlis') render(); // el mapa se vuelve a pintar con su nuevo tamaño (al plegar el listado ocupa todo el ancho)
    if ((k === 'lres' || k === 'ires') && !plegada) alinearEst();
  }, true);
  // Mayús+clic en el listado elige un tramo: que no seleccione además el texto de las filas
  document.addEventListener('mousedown', e => { if (e.shiftKey && e.target.closest('.it[data-inc],.it[data-lab],.it[data-jor]')) e.preventDefault(); });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'fEmp') { S.emp = t.value; render(); }
    else if (t.id === 'fLab') { S.lab = t.value; render(); }
    else if (t.id === 'fKpi') { S.kpi = t.value; render(); }
    else if (t.id === 'fSkpi') { S.skpi = t.value; S.sval = 'v'; render(); }
    else if (t.id === 'fIskpi') { S.iskpi = t.value; S.isval = 'v'; render(); }
    else if (t.id === 'fTipo') { S.tipo = t.value; S.incMsg = null; render(); }
    else if (t.id === 'fEst') { S.est = t.value; S.incMsg = null; render(); }
    else if (t.id === 'fOrden') {
      // La tabla de Estadísticas se ordena con el mismo criterio que el listado; por operario o por tipo, además, sus filas pasan a ser esas
      S.orden = t.value;
      const k = { fecha: 'fecha', operario: 'nombre', tipo: 'nombre', estado: 'pend', seguimiento: 'seg', adjuntos: 'adj' }[t.value];
      if (k) S.isord = { k, dir: k === 'nombre' ? 1 : -1 };
      if (t.value === 'operario') S.isvis = 'emp'; else if (t.value === 'tipo') S.isvis = 'tipo';
      render();
    }
    else if (t.id === 'fJOrden') { S.jorden = t.value; render(); }
    else if (t.id === 'fJEst') { S.jest = t.value; render(); }
    else if (t.id === 'chkTodasJ') { elegirTodasJor(t.checked); render(); }
    else if (t.id === 'fLOrden') {
      // Igual que en Incidencias: la tabla de Estadísticas se ordena con el mismo criterio que el listado
      S.lorden = t.value;
      const k = { fecha: 'fecha', operario: 'nombre', labor: 'nombre', duracion: 'min', distancia: 'km', superficie: 'ha' }[t.value];
      if (k) S.sord = { k, dir: k === 'nombre' ? 1 : -1 };
      if (t.value === 'operario') S.svis = 'emp'; else if (t.value === 'labor') S.svis = 'lab';
      render();
    }
    else if (t.id === 'chkTodasL') { S.labSels = t.checked ? G.labFiltradas().map(a => a.id) : []; S.labAncla = null; render(); }
    else if (t.id === 'chkTodas') { S.incSels = t.checked ? G.incFiltradas().map(i => i.id) : []; S.incAncla = null; S.incMsg = null; render(); }
  });
  // Filtrar: el botón abre o cierra la lista de criterios; se cierra al pulsar fuera o con Escape. «Quitar filtros» deja todos en «Todos»
  const abrirFiltro = v => { G.filtroAbierto = v; const p = $('.filtrp'), b = $('#bFiltrar'); if (p) p.hidden = !v; if (b) b.setAttribute('aria-expanded', v); };
  const CAMPO_FILTRO = { fEmp: 'emp', fLab: 'lab', fTipo: 'tipo', fEst: 'est', fJEst: 'jest', fKpi: 'kpi' };
  document.addEventListener('click', e => {
    if (e.target.closest('#bFiltrar')) return abrirFiltro(!G.filtroAbierto);
    if (e.target.closest('[data-filtrq]')) { document.querySelectorAll('.filtrp select').forEach(s => { S[CAMPO_FILTRO[s.id]] = s.id === 'fKpi' ? 'dur' : ''; }); S.incMsg = null; return render(); }
    if (G.filtroAbierto && !e.target.closest('.filtrw')) abrirFiltro(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && G.filtroAbierto) { abrirFiltro(false); const b = $('#bFiltrar'); if (b) b.focus(); } });
  window.addEventListener('hashchange', () => { G.filtroAbierto = false; });
  // Lupa de Buscar: al pulsarla se abre la caja y se puede escribir; al salir de ella vacía, vuelve a ser solo la lupa
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-lupa]'); if (!b) return;
    const id = b.dataset.lupa, n = $('#' + id); G.lupaAbierta[id] = true; b.parentNode.classList.add('abierto'); if (n) n.focus();
  });
  document.addEventListener('focusout', e => {
    const t = e.target; if (!/^fBuscar[LJ]?$/.test(t.id)) return;
    // tras repintar mientras se escribe, la caja nueva vuelve a tener el foco: entonces sigue abierta
    setTimeout(() => { const n = $('#' + t.id); if (!n || n === document.activeElement || n.value) return; G.lupaAbierta[t.id] = false; n.parentNode.classList.remove('abierto'); }, 0);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && /^fBuscar[LJ]?$/.test(e.target.id) && !e.target.value) e.target.blur(); });
  // Buscar en Incidencias: filtra mientras se escribe sin perder el cursor; la nota se guarda como borrador
  let tBuscar = null;
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'incNota' || t.id === 'incEstado') S.borrador = { id: t.dataset.id, t: $('#incNota').value, est: $('#incEstado').value };
    if (!/^fBuscar[LJ]?$/.test(t.id)) return;
    const idB = t.id; S[{ fBuscar: 'q', fBuscarL: 'lq', fBuscarJ: 'jq' }[idB]] = t.value; clearTimeout(tBuscar);
    tBuscar = setTimeout(() => {
      const pos = t.selectionStart; render();
      const n = $('#' + idB); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) { /* sin cursor */ } }
    }, 250);
  });
  document.addEventListener('submit', e => {
    if (e.target.id === 'formAcc') {
      e.preventDefault();
      const a = G.leerCodigo($('#aCodigo').value);
      if (!a) { S.accMsg = 'El enlace o código no es válido: cópialo entero.'; render(); return; }
      entrar(a); return;
    }
    if (e.target.id !== 'formCfg') return; e.preventDefault();
    S.cfg = { jornalH: Number($('#cJornal').value) || 5, iniHora: $('#cIni').value || '08:00', retrasoMin: Math.max(0, Number($('#cRetraso').value) || 0), finHora: $('#cFin').value || '17:00', prueba: $('#cPrueba').checked, demo: $('#cDemo').checked };
    guardarCfg(S.cfg); G.api.vaciar(); S.emp = ''; S.lab = '';
    $('#cEstado').textContent = 'Guardado.'; cargar(true).then(() => { if (conectado()) location.hash = '#panel'; });
  });
  // «Comprobar acceso» (Configuración): pregunta al servicio quién es este acceso y lo actualiza (rol, nombre o empresa cambiados)
  async function probar() {
    const est = $('#cEstado'); if (!S.acc) { est.textContent = 'No hay ningún acceso en este navegador.'; return; }
    est.textContent = 'Comprobando…';
    try {
      const j = await G.pedir(S.acc, { tipo: 'yo' }, 30000);
      if (j.rol !== 'supervisor' && j.rol !== 'administrador') return salir('Tu acceso ahora es de ' + (G.ROL_TXT[j.rol] || j.rol).toLowerCase() + ': el Panel es solo para supervisores y administradores.');
      Object.assign(S.acc, { id: j.id, nombre: j.nombre, rol: j.rol, empresa: j.empresa }); G.acceso.guardar(S.acc); render();
      $('#cEstado').textContent = 'Acceso correcto: ' + j.nombre + ' · ' + (G.ROL_TXT[j.rol] || j.rol) + ' · ' + j.empresa + '.';
    } catch (err) {
      if (err.sinAcceso) return salir('Tu acceso ya no vale (' + err.message + '). Pide al administrador un enlace nuevo.');
      est.textContent = 'No se pudo comprobar: ' + (err.message || err);
    }
  }

  document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.cal) { S.cal = null; pintarCal(); $('#bCal').focus(); } });

  // Refresco automático cada 2 minutos mientras se mira el día en curso
  // (no mientras se escribe una nota o una búsqueda, ni con el visor de adjuntos o el calendario abiertos)
  setInterval(() => { if (!document.hidden && S.vista === 'panel' && !S.guardando && !S.cal && !document.querySelector('.visor') && !(document.activeElement && /^(incNota|fBuscar|fBuscarL|fBuscarJ)$/.test(document.activeElement.id)) && conectado() && G.periodo().includes(hoy())) cargar(false, true); }, 120000);
  // Arranque. Un enlace de acceso (…#alta=CÓDIGO) sirve para entrar y se quita de la dirección (que no quede en el historial);
  // si no, se comprueba el acceso guardado en este navegador antes de enseñar nada
  let codigo = ''; { const m = location.hash.match(/[#&]alta=([^&]+)/); if (m) { codigo = decodeURIComponent(m[1]); history.replaceState(null, '', location.pathname + location.search + '#panel'); } }
  ruta();
  const nuevo = codigo && G.leerCodigo(codigo);
  if (nuevo) entrar(nuevo);
  else if (codigo) { S.accMsg = 'El enlace de acceso no es válido: cópialo entero.'; render(); }
  else if (S.acc && !S.cfg.demo) entrar(S.acc);
  else cargar(false);
})();
