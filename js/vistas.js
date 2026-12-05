/* Pantallas del panel. Cada vista devuelve HTML (todo lo que viene de la hoja se escapa con G.esc) y, si lleva mapa, una función post. */
(function (root) {
  const G = root.GEA, esc = G.esc, S = () => G.state;
  const BASE = [37.8526, -3.7303];

  /* ---------- Buscar (Incidencias y Labores): una lupa que, al pulsarla, se abre en la caja de texto ---------- */
  // Sigue abierta mientras tenga texto o se esté escribiendo; G.lupaAbierta recuerda las abiertas al repintar
  G.lupaAbierta = {};
  const ICO_LUPA = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
  const buscador = (id, valor, ph) => '<div class="campo buscar lupa' + (valor || G.lupaAbierta[id] ? ' abierto' : '') + '">'
    + '<button type="button" class="lupab" data-lupa="' + id + '" title="Buscar" aria-label="Buscar">' + ICO_LUPA + '</button>'
    + '<input type="search" id="' + id + '" aria-label="Buscar" placeholder="' + ph + '" value="' + esc(valor) + '"></div>';
  /* ---------- Filtrar (Incidencias y Labores): un solo botón que despliega los criterios, cada uno con su valor debajo ---------- */
  // campos: [título, id del desplegable, opciones (HTML), valor elegido]. El botón cuenta los filtros puestos; G.filtroAbierto lo mantiene abierto al repintar
  G.filtroAbierto = false;
  const ICO_FILTRO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>';
  const filtrar = campos => {
    const n = campos.filter(c => c[3]).length;
    return '<div class="filtrw"><button type="button" class="campo filtrb' + (n ? ' activo' : '') + '" id="bFiltrar" aria-haspopup="true" aria-expanded="' + G.filtroAbierto + '">'
      + ICO_FILTRO + '<span>Filtrar</span>' + (n ? '<b class="nfil" aria-label="' + n + ' filtros puestos">' + n + '</b>' : '') + '<i class="flecha" aria-hidden="true">▾</i></button>'
      + '<div class="filtrp" role="group" aria-label="Filtros"' + (G.filtroAbierto ? '' : ' hidden') + '>'
      + campos.map(([t, id, ops, v]) => '<label class="filtrc' + (v ? ' on' : '') + '"><span>' + t + '</span><select id="' + id + '">' + ops + '</select></label>').join('')
      + (n ? '<button type="button" class="filtrq" data-filtrq>Quitar filtros</button>' : '') + '</div></div>';
  };

  /* ---------- Mapa (Leaflet) ---------- */
  let mapaActual = null;
  let completaEn = null; // pestaña (#hash) cuyo mapa está a pantalla completa: se mantiene al repintar (p. ej. al elegir otra fila)
  G.destruirMapa = () => { if (mapaActual) { mapaActual.remove(); mapaActual = null; } document.body.style.overflow = ''; };
  // Escape cierra la pantalla completa del mapa
  document.addEventListener('keydown', e => {
    const x = e.key === 'Escape' && document.querySelector('.mapa.completa');
    if (x) { completaEn = null; x.classList.remove('completa'); document.body.style.overflow = ''; if (mapaActual) { const mm = mapaActual; setTimeout(() => { if (mapaActual === mm) mm.invalidateSize(); }, 50); } }
  });
  // Recorrido / Área visibles en el mapa (se conserva al repintar)
  const verMapa = { recorrido: true, area: true };
  // Envolvente convexa de unos puntos [lat,lon] (cadena monótona): el polígono más sencillo que los contiene
  function envolvente(pts) {
    const u = [...new Map(pts.map(q => [q.join(), q])).values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    if (u.length < 3) return u;
    const cruz = (o, a, b) => (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
    const medio = orden => { const h = []; orden.forEach(q => { while (h.length > 1 && cruz(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }); h.pop(); return h; };
    return medio(u).concat(medio(u.slice().reverse()));
  }
  const ICO_ZSEL = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5M10.5 7.5v6M7.5 10.5h6"/></svg>';
  const ICO_DESH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>';
  const ICO_X = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const ICO_OK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  const ICO_MAS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const ICO_MENOS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>';
  // Iconos de los controles del mapa (mismo trazo y tamaño en todos): Ver todo (encuadrar), pantalla completa y salir de ella
  const ICO_TODO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="3"/></svg>';
  const ICO_COMPLETA = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';
  const ICO_SALIR = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h6V4M20 14h-6v6M10 10L3 3M14 14l7 7"/></svg>';
  // Fondos del mapa
  const crearFondos = () => ({
    // Aérea: ortofoto del PNOA (IGN España), sin nubes y con detalle de 25 cm; es el fondo por defecto (la misma que usa la app)
    'Aérea': L.tileLayer.wms('https://www.ign.es/wms-inspire/pnoa-ma', { layers: 'OI.OrthoimageCoverage', format: 'image/jpeg', version: '1.3.0', maxZoom: 21, maxNativeZoom: 20,
      attribution: 'PNOA © <a href="https://www.scne.es/" target="_blank" rel="noopener">IGN</a> (CC BY 4.0)' }),
    // Satélite: Esri World Imagery (en zonas rurales solo hay imagen hasta el zoom 18)
    'Satélite': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 18, attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics' }),
    'Mapa': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' })
  });
  // Botón de pantalla completa (a la izquierda, bajo el +/-): ⤢ la abre, ✕ (o Escape) la cierra. En pantalla completa, la rueda del ratón hace zoom.
  // ¿Está el punto [lat, lon] dentro del polígono (lista de [lat, lon])? Regla del rayo
  const dentro = (p, poli) => { let d = false; for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) { const a = poli[i], b = poli[j];
    if ((a[0] > p[0]) !== (b[0] > p[0]) && p[1] < (b[1] - a[1]) * (p[0] - a[0]) / (b[0] - a[0]) + a[1]) d = !d; } return d; };
  const ICO_LAZO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7l7-4 9 5-2 9-9 4-5-6z" stroke-dasharray="3 2.2"/><circle cx="4" cy="7" r="1.6" fill="currentColor"/><circle cx="11" cy="3" r="1.6" fill="currentColor"/><circle cx="20" cy="8" r="1.6" fill="currentColor"/><circle cx="18" cy="17" r="1.6" fill="currentColor"/></svg>';
  // Botón para seleccionar con un polígono (arriba a la derecha, bajo el selector de capas): cada clic añade un vértice; se cierra con doble clic
  // o pulsando el primer vértice; Escape (o el botón otra vez) lo cancela. Al cerrarlo, alElegir(polígono) hace la selección.
  // Mientras se dibuja, un panel arriba en el mapa explica qué hacer y tiene Deshacer, Terminar y Cancelar (en el móvil no hay doble clic
  // y el primer vértice es pequeño para el dedo: «Terminar» cierra el polígono). Escape también cancela.
  function lazo(m, el, alElegir) {
    let activo = false, pts = [], capa = null, guia = null, btn = null;
    const tactil = L.Browser.touch || L.Browser.mobile;
    const panel = L.DomUtil.create('div', 'lazopanel', m.getContainer()); panel.hidden = true;
    L.DomEvent.disableClickPropagation(panel); L.DomEvent.disableScrollPropagation(panel);
    const pintarPanel = msg => {
      panel.hidden = !activo && !msg;
      if (msg) { panel.innerHTML = '<span>' + msg + '</span>'; return; }
      // Texto largo y botones con nombre en escritorio; en el móvil, compacto (número de vértices y botones de icono) para no tapar el mapa
      const bt = (k, ico, t, dis, cls) => '<button type="button" data-lazo="' + k + '" title="' + t + '" aria-label="' + t + '"' + (cls ? ' class="' + cls + '"' : '') + (dis ? ' disabled' : '') + '>' + ico + '<span class="lzt">' + t + '</span></button>';
      panel.innerHTML = '<span class="lzm"><span class="lzl">' + (pts.length ? '' : (tactil ? 'Toca' : 'Pulsa') + ' el mapa para marcar los vértices') + '</span>'
        + (pts.length ? '<b>' + pts.length + '</b><span class="lzl">' + (pts.length === 1 ? ' vértice' : ' vértices') + (pts.length < 3 ? ' · mínimo 3' : '') + '</span>' : '<b class="lzc">' + ICO_LAZO + '</b>') + '</span>'
        + '<span class="lzb">' + bt('atras', ICO_DESH, 'Deshacer', !pts.length) + bt('no', ICO_X, 'Cancelar') + bt('fin', ICO_OK, 'Terminar', pts.length < 3, 'pri') + '</span>';
    };
    const limpiar = () => { if (capa) m.removeLayer(capa); if (guia) m.removeLayer(guia); capa = guia = null; pts = []; };
    const parar = () => { activo = false; limpiar(); el.classList.remove('lazo-on'); m.doubleClickZoom.enable(); if (btn) { btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false'); } pintarPanel(); };
    const dibujar = () => {
      if (capa) m.removeLayer(capa);
      capa = L.layerGroup([L.polygon(pts.length > 2 ? pts : [], { color: '#a6cd3a', weight: 2, fillColor: '#a6cd3a', fillOpacity: .15, interactive: false }),
        L.polyline(pts, { color: '#a6cd3a', weight: 3, interactive: false })].concat(pts.map((p, i) => L.circleMarker(p, { radius: i ? 5 : 8, color: '#0f4d2a', weight: 2, fillColor: i ? '#fff' : '#a6cd3a', fillOpacity: 1, interactive: false })))).addTo(m);
      pintarPanel();
    };
    // Si dentro no hay nada, se avisa un momento y la selección no cambia
    const cerrar = () => { const poli = pts.slice(); parar(); if (poli.length < 3 || alElegir(poli)) return;
      pintarPanel('No hay nada dentro del polígono'); setTimeout(() => { if (!activo) pintarPanel(); }, 2500); };
    L.DomEvent.on(panel, 'click', e => { const b = e.target.closest('[data-lazo]'); if (!b) return;
      if (b.dataset.lazo === 'fin') cerrar(); else if (b.dataset.lazo === 'no') parar(); else { pts.pop(); if (guia) { m.removeLayer(guia); guia = null; } dibujar(); } });
    m.on('click', e => {
      if (!activo) return;
      // Pulsar cerca del primer vértice también cierra el polígono (con el dedo, más margen)
      if (pts.length >= 3 && m.latLngToContainerPoint(pts[0]).distanceTo(e.containerPoint) < (tactil ? 26 : 12)) return cerrar();
      pts.push([e.latlng.lat, e.latlng.lng]); dibujar();
    });
    m.on('dblclick', e => { if (!activo) return; L.DomEvent.stop(e); if (pts.length >= 3) cerrar(); });
    m.on('mousemove', e => { if (!activo || !pts.length) return; if (guia) m.removeLayer(guia);
      guia = L.polyline([pts[pts.length - 1], e.latlng, pts[0]], { color: '#a6cd3a', weight: 2, dashArray: '5 6', interactive: false }).addTo(m); });
    const tecla = e => { if (activo && e.key === 'Escape') { e.stopImmediatePropagation(); parar(); } };
    document.addEventListener('keydown', tecla, true);
    m.on('unload', () => document.removeEventListener('keydown', tecla, true));
    const C = L.Control.extend({ options: { position: 'topright' }, onAdd() {
      const c = L.DomUtil.create('div', 'leaflet-bar ctl lazo');
      btn = L.DomUtil.create('a', '', c); btn.href = '#'; btn.setAttribute('role', 'button'); btn.innerHTML = ICO_LAZO;
      btn.title = 'Seleccionar con un polígono'; btn.setAttribute('aria-label', btn.title); btn.setAttribute('aria-pressed', 'false');
      L.DomEvent.on(btn, 'click', e => { L.DomEvent.preventDefault(e); if (activo) return parar();
        activo = true; pts = []; el.classList.add('lazo-on'); m.doubleClickZoom.disable(); btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true'); pintarPanel(); });
      L.DomEvent.disableClickPropagation(c); return c; } });
    new C().addTo(m);
  }
  // Pantalla completa: a la izquierda, debajo del +/- y del mismo tamaño
  function pantallaCompleta(m, el) {
    const C = L.Control.extend({ options: { position: 'topleft' }, onAdd() {
      const c = L.DomUtil.create('div', 'leaflet-bar ctl completo'), a = L.DomUtil.create('a', '', c); a.href = '#'; a.setAttribute('role', 'button');
      const rueda = m.options.scrollWheelZoom;
      if (completaEn === location.hash) { el.classList.add('completa'); document.body.style.overflow = 'hidden'; m.invalidateSize(); }
      const etiqueta = () => { const v = el.classList.contains('completa'); a.innerHTML = v ? ICO_SALIR : ICO_COMPLETA; a.title = v ? 'Salir de pantalla completa' : 'Mapa a pantalla completa'; a.setAttribute('aria-label', a.title);
        if (!rueda) { if (v || el.closest('.grande')) m.scrollWheelZoom.enable(); else m.scrollWheelZoom.disable(); } };
      L.DomEvent.on(a, 'click', e => { L.DomEvent.preventDefault(e); const v = !el.classList.contains('completa'); completaEn = v ? location.hash : null; el.classList.toggle('completa', v); document.body.style.overflow = v ? 'hidden' : ''; etiqueta(); setTimeout(() => { if (mapaActual === m) m.invalidateSize(); }, 50); });
      m.on('resize', etiqueta); etiqueta();
      L.DomEvent.disableClickPropagation(c); return c; } });
    new C().addTo(m);
  }
  // Estadísticas (Labores e Incidencias): una fila de cabecera (título de las barras · título de la tabla y selectores), que queda fija
  // arriba al bajar por dentro, y debajo las barras (una cuarta parte) alineadas con las filas de la tabla (el resto)
  // Selector «KPI | %» de Estadísticas (Labores e Incidencias): el primer tramo es un desplegable con el KPI de las celdas (valor absoluto);
  // «%», ese KPI en % del total de su fila. id: id del desplegable; attr: atributo del botón (data-sval o data-isval)
  const selKpi = (id, attr, METR, KC, enPct) => '<div class="seg svis" role="group" aria-label="Mostrar las celdas en">'
    + '<label class="segsel' + (enPct ? '' : ' on') + '"' + (enPct ? ' ' + attr + '="v"' : '') + ' title="KPI de las celdas (valor absoluto)"><select id="' + id + '" aria-label="KPI de las celdas">' + Object.keys(METR).map(k => '<option value="' + k + '"' + (k === KC ? ' selected' : '') + '>' + METR[k] + '</option>').join('') + '</select></label>'
    + '<button type="button" ' + attr + '="p" class="' + (enPct ? 'on' : '') + '" aria-pressed="' + enPct + '" title="' + METR[KC] + ' en % del total de cada fila">%</button></div>';
  const cuerpoEst = (titBarras, barras, titTabla, selectores, tabla) =>
    '<div class="estcab"><h3 class="lbl estbar">' + titBarras + '</h3><div class="esttab"><h3 class="lbl">' + titTabla + '</h3><span class="estsel">' + selectores + '</span></div></div>'
    + '<div class="fila" style="margin:0"><div class="estbar"><div class="estbars">' + barras.join('') + '</div></div><div class="esttab">' + tabla + '</div></div>';
  // Encuadra el mapa para que se vean todos los puntos ([lat, lon]); uno solo, de cerca. Devuelve false si no hay ninguno
  function encuadrar(m, b) {
    if (!b.length) return false;
    if (b.length === 1) m.setView(b[0], 17); else m.fitBounds(L.latLngBounds(b), { padding: [30, 30], maxZoom: 18 });
    return true;
  }
  // Botones de la izquierda (bajo el +/- y la pantalla completa), en un mismo bloque: lista de [título, icono, acción]
  function botones(m, lista) {
    const C = L.Control.extend({ options: { position: 'topleft' }, onAdd() {
      const c = L.DomUtil.create('div', 'leaflet-bar ctl ubic');
      lista.forEach(([t, svg, accion]) => {
        const a = L.DomUtil.create('a', '', c); a.href = '#'; a.setAttribute('role', 'button'); a.title = t; a.setAttribute('aria-label', t); a.innerHTML = svg;
        L.DomEvent.on(a, 'click', e => { L.DomEvent.preventDefault(e); accion(); });
      });
      L.DomEvent.disableClickPropagation(c); return c; } });
    new C().addTo(m);
  }
  const avisoMapa = (m, t) => L.popup().setLatLng(m.getCenter()).setContent(t).openOn(m);
  // «Ver todo»: encuadra todo lo que da puntos() en ese momento (en Incidencias y Labores, todo lo listado, elegido o no)
  const botonVerTodo = (m, t, puntos) => [t, ICO_TODO, () => { if (!encuadrar(m, puntos())) avisoMapa(m, 'No hay nada con ubicación.'); }];
  /* Base común de todos los mapas del panel (Labores e Incidencias): mismos fondos (recordados), mismas capas del Catastro
     (parcelas y cultivos, recordadas), pantalla completa, «Zoom a lo seleccionado», «Ver todo» y, si se pide, selección con polígono.
     o = { puntos: () => [[lat, lon]…] para «Ver todo», titTodo, seleccion: () => [[lat, lon]…] de lo seleccionado (sin ella no hay botón
     de zoom), lazo: función que elige lo que cae en el polígono, rueda: zoom con la rueda } */
  const leerLS = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const guardarLS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  const ATR_CAT = '© <a href="https://www.sedecatastro.gob.es/" target="_blank" rel="noopener">Dirección General del Catastro</a>';
  // Catastro: parcelas (con su referencia) y cultivos (subparcelas: cada recinto de cultivo dentro de la parcela, con su clave), sobre el fondo
  const crearCatastro = () => [
    ['Catastro (parcelas)', 'gea.panel.catastro', L.tileLayer.wms('https://ovc.catastro.meh.es/cartografia/INSPIRE/spadgcwms.aspx', { layers: 'CP.CadastralParcel', format: 'image/png', transparent: true, version: '1.1.1', minZoom: 13, maxZoom: 21, className: 'cat-lineas', attribution: ATR_CAT })],
    ['Catastro (cultivos)', 'gea.panel.cultivos', L.tileLayer.wms('https://ovc.catastro.meh.es/Cartografia/WMS/ServidorWMS.aspx', { layers: 'SUBPARCE,TXTSUBPARCE', format: 'image/png', transparent: true, version: '1.1.1', minZoom: 14, maxZoom: 21, className: 'cat-lineas', attribution: ATR_CAT })]
  ];
  function mapaBase(el, o) {
    G.destruirMapa();
    const m = L.map(el, { scrollWheelZoom: o.rueda !== false }); mapaActual = m;
    // + y − con el mismo trazo que el resto de iconos
    m.zoomControl._zoomInButton.innerHTML = ICO_MAS; m.zoomControl._zoomOutButton.innerHTML = ICO_MENOS;
    // Fondo elegido: se recuerda en este navegador (por defecto, Aérea). Las líneas del Catastro son negras: sobre imagen se pintan en blanco
    const fondos = crearFondos(); let fondo = leerLS('gea.panel.fondo'); if (!fondos[fondo]) fondo = 'Aérea';
    fondos[fondo].addTo(m);
    const tinta = n => el.classList.toggle('fondo-mapa', n === 'Mapa'); tinta(fondo);
    const cat = crearCatastro(), sobre = {};
    cat.forEach(([n, k, capa]) => { sobre[n] = capa; if (leerLS(k) === '1') capa.addTo(m); });
    L.control.layers(fondos, sobre, { position: 'topright' }).addTo(m);
    m.on('baselayerchange', e => { tinta(e.name); guardarLS('gea.panel.fondo', e.name); });
    const marcar = (capa, v) => { const c = cat.find(x => x[2] === capa); if (c) guardarLS(c[1], v ? '1' : '0'); };
    m.on('overlayadd', e => marcar(e.layer, true)); m.on('overlayremove', e => marcar(e.layer, false));
    pantallaCompleta(m, el);
    document.body.style.overflow = el.classList.contains('completa') ? 'hidden' : '';
    // Zoom a lo seleccionado (lo más cerca posible sin que se salga nada) y Ver todo
    const zoomSel = ['Zoom a lo seleccionado', ICO_ZSEL, () => { const b = o.seleccion();
      if (!b.length) avisoMapa(m, 'Lo seleccionado no tiene ubicación.'); else if (b.length === 1) m.setView(b[0], 19); else m.fitBounds(L.latLngBounds(b), { padding: [30, 30], maxZoom: 19 }); }];
    botones(m, (o.seleccion ? [zoomSel] : []).concat([botonVerTodo(m, o.titTodo || 'Ver todo lo marcado en el mapa', o.puntos)]));
    if (o.lazo) lazo(m, el, o.lazo);
    return m;
  }
  // Recorrido / Área (abajo a la izquierda, igual en todos los mapas): grupos = [[capa, () => visible]…]
  function controlVista(m, grupos) {
    const aplicar = () => grupos.forEach(([g, v]) => { if (v()) g.addTo(m); else m.removeLayer(g); });
    const C = L.Control.extend({ options: { position: 'bottomleft' }, onAdd() {
      const c = L.DomUtil.create('div', 'vistamapa');
      [['recorrido', 'Recorrido'], ['area', 'Área']].forEach(([k, t]) => {
        const bt = L.DomUtil.create('button', '', c); bt.type = 'button'; bt.textContent = t; bt.setAttribute('aria-pressed', verMapa[k]);
        L.DomEvent.on(bt, 'click', e => { L.DomEvent.stop(e); verMapa[k] = !verMapa[k]; bt.setAttribute('aria-pressed', verMapa[k]); aplicar(); });
      });
      L.DomEvent.disableClickPropagation(c); return c; } });
    new C().addTo(m); aplicar();
  }
  // Dibujo común: recorrido de una labor (línea de su color con borde blanco) y su área (polígono más pequeño que contiene sus puntos)
  const trazo = (ll, c, tip, g) => { L.polyline(ll, { color: '#fff', weight: 9, opacity: .85, interactive: false }).addTo(g);
    const p = L.polyline(ll, { color: c, weight: 5, opacity: 1 }); if (tip) p.bindTooltip(tip, { sticky: true }); return p.addTo(g); };
  const areaDe = (ll, c, tip, g) => { const h = envolvente(ll); if (h.length < 3) return;
    const p = L.polygon(h, { color: c, weight: 3, opacity: 1, fillColor: c, fillOpacity: .45 }); if (tip) p.bindTooltip(tip, { sticky: true }); p.addTo(g); };
  // Leyenda bajo cualquier mapa (mismo formato en todas las pestañas): labores (línea de su color), tipos de incidencia (triángulo de su color),
  // última posición y, a la derecha, inicio/fin de los recorridos o el borde de las incidencias pendientes/resueltas
  G.leyendaMapa = o => '<div class="leyenda">'
    + (o.labores || []).map(L => '<span><i class="lin" style="background:' + L.c + '"></i>' + esc(L.n) + '</span>').join('')
    + (o.tipos || []).map(t => '<span>' + triSvg(G.colorTipo(t), '#fff', 14) + esc(t) + '</span>').join('')
    + (o.posicion ? '<span><i class="pin" style="background:#4b5563"></i>Última posición</span>' : '')
    + (o.pins || o.estados ? '<span class="bordes">' + (o.pins ? '<i class="pin ini"></i>Inicio <i class="pin fin"></i>Fin' : '') + (o.pins && o.estados ? ' · ' : '')
      + (o.estados ? triSvg('#e4e7dd', '#fff', 14) + 'Pendiente ' + triSvg('#e4e7dd', '#111', 14) + 'Resuelta' : '') + '</span>' : '') + '</div>';

  /* ---------- Piezas comunes ---------- */
  const lista = (D, f) => {
    f = f || {};
    return G.jornadas(D, S().cfg, { emp: f.emp, lab: f.lab });
  };
  const vacio = t => '<div class="vacio">' + t + '</div>';
  const horasPorLabor = (D, f) => {
    const t = {};
    D.acts.forEach(a => { if (a.L.jornada || a.L.pausa || (f.emp && a.nombre !== f.emp) || (f.lab && a.L.k !== f.lab)) return; t[a.L.k] = t[a.L.k] || { L: a.L, min: 0, km: 0, ha: 0, n: 0 }; const x = t[a.L.k]; x.min += a.trab; x.km += a.km || 0; x.ha += a.ha || 0; x.n++; });
    return Object.values(t).sort((a, b) => b.min - a.min);
  };

  /* ---------- Jornales ---------- */
  // Sección plegable de Jornales (tarjeta entera): se recuerda si está plegada en S.plegadas. extra = botones a la derecha del título
  // sinSeccion(fn): las mismas tablas y gráficas sin su tarjeta plegable (para las Estadísticas del «Panel de jornadas»)
  let suelta = false;
  const sinSeccion = fn => { suelta = true; try { return fn(); } finally { suelta = false; } };
  const secc = (k, titulo, cuerpo, extra) => suelta ? (extra ? '<div class="jextra">' + extra + '</div>' : '') + cuerpo : '<details class="card pleg sec" data-pleg="' + k + '"' + ((S().plegadas || {})[k] ? '' : ' open') + ' style="min-width:0"><summary><h2>' + titulo + '</h2>' + (extra || '') + '</summary><div class="plegc">' + cuerpo + '</div></details>';
  const cabKpis = () => G.KPIS_PERSONAL.map(K => '<th class="r" title="' + esc(K.d) + '">' + K.n + '</th>').join('');
  // Sombreado de Inicio, Fin y Duración según el horario de Configuración, con el mismo criterio que la gráfica:
  // naranja = empieza con retraso (hora de inicio + margen); verde lima = empieza antes de la hora de inicio o acaba después de la de fin.
  // En Duración, si coinciden las dos cosas, manda el retraso. Se compara por minutos enteros, los que se ven en la celda
  function sombra(k, j) {
    if (k !== 'ini' && k !== 'fin' && k !== 'dur') return null;
    const cfg = S().cfg, min = x => { const [a, b] = String(x).split(':').map(Number); return a * 60 + (b || 0); };
    const hI = min(cfg.iniHora || '08:00'), hF = min(cfg.finHora || '17:00'), ini = Math.floor(minDia(j.ini)), fin = Math.floor(minDia(j.fin));
    const tarde = ini > hI + (cfg.retrasoMin != null ? +cfg.retrasoMin : 30), antes = ini < hI, despues = fin > hF;
    if (k !== 'fin' && tarde) return ['hret', 'Inicio con retraso'];
    const motivos = [k !== 'fin' && antes ? 'empieza antes de la hora de inicio' : '', k !== 'ini' && despues ? 'acaba después de la hora de fin' : ''].filter(Boolean);
    return motivos.length ? ['hfue', 'Fuera de horario: ' + motivos.join(' y ')] : null;
  }
  const leySombra = '<div class="leyenda"><span><i class="muestra hret"></i>Retraso</span><span><i class="muestra hfue"></i>Fuera de horario</span></div>';
  // Valor de un indicador en una jornada (en ámbar, la duración que no llega a jornal)
  const celdaKpi = (K, j) => {
    const s = sombra(K.k, j), tit = [K.titulo ? K.titulo(j) : '', s ? s[1] : ''].filter(Boolean).join(' · ');
    return '<td class="r' + (s ? ' ' + s[0] : '') + '"' + (K.k === 'dur' && !j.jornal ? ' style="color:#7a4a00"' : '') + (tit ? ' title="' + esc(tit) + '"' : '') + '>' + K.ver(j) + '</td>';
  };
  // KPI «Todos»: filas = empleados, columnas = todos los indicadores agregados en el periodo (el Total; Inicio y Fin, que no se suman, la Media)
  function resumenKpis(J) {
    const emps = Array.from(new Set(J.map(j => j.emp)));
    const celdas = l => G.KPIS_PERSONAL.map(K => '<td class="r"' + (K.tot ? '' : ' title="Media por jornada"') + '>' + (K.tot ? K.tot(l) : K.med(l)) + '</td>').join('');
    return secc('ptab', (emps.length === 1 ? esc(emps[0]) : 'KPI por empleado') + ' · total del periodo', '<div class="nwscroll"><table class="t nw"><thead><tr><th>Empleado</th>' + cabKpis() + '</tr></thead><tbody>'
      + emps.map(e => '<tr><td><b>' + esc(e) + '</b></td>' + celdas(J.filter(j => j.emp === e)) + '</tr>').join('')
      + '</tbody>' + (emps.length > 1 ? '<tfoot><tr><td>Total</td>' + celdas(J) + '</tr></tfoot>' : '') + '</table></div><div class="sub" style="margin-top:6px">Inicio y Fin: media de las jornadas. Resto: total del periodo.</div>');
  }
  function personal() {
    const s = S(), D = s.data, J = lista(D, { emp: s.emp, lab: s.lab }), dias = G.periodo();
    if (!J.length) return vacio('No hay jornadas en el periodo elegido.');
    const K = G.KPIS_PERSONAL.find(k => k.k === s.kpi) || G.KPIS_PERSONAL[2];
    if (dias.length === 1) {
      // Un solo día: además de las jornadas, la tabla por fechas (una fila) y la gráfica, con los operarios en el eje X
      const quien = s.emp ? esc(s.emp) : 'todos los empleados';
      return '<div style="display:flex;flex-direction:column;gap:16px;min-width:0">' + secc('pdia','Jornadas · ' + G.diaLargo(dias[0]), '<div class="nwscroll"><table class="t nw"><thead><tr><th>Empleado</th>' + cabKpis() + '</tr></thead><tbody>'
        // Mismos indicadores, nombres y orden que en la tabla por fechas (G.KPIS_PERSONAL)
        + J.map(j => '<tr><td><b>' + esc(j.emp) + '</b></td>' + G.KPIS_PERSONAL.map(k => celdaKpi(k, j)).join('') + '</tr>').join('')
        + '</tbody></table></div>' + leySombra)
        + arbolKpi(J, 'KPI por día · ' + quien, true)
        + velas(J, dias, 'Horario y ' + K.n.toLowerCase() + ' por operario · ' + G.diaCorto(dias[0]), K, null, true) + seccionMapaJ(D, J) + '</div>';
    }
    // Matriz empleados × fecha del KPI elegido en la cabecera (selector «KPI», a la derecha del de Empleado).
    // Al final, Total del periodo y Media por jornada (días con jornada de ese empleado)
    // Un solo empleado: filas = todos los KPI, columnas = fechas elegidas (más Total y Media); el selector de KPI no se muestra
    if (s.emp) {
      const m = J.filter(j => j.emp === s.emp);
      const fila = k => '<tr><td><b>' + k.n + '</b></td><td class="r"><b>' + (k.tot ? k.tot(m) : '—') + '</b></td><td class="r"><b>' + k.med(m) + '</b></td>' + dias.map(d => {
        const j = m.find(x => x.dia === d);
        return j ? celdaKpi(k, j) : '<td class="r">—</td>';
      }).join('') + '</tr>';
      return '<div style="display:flex;flex-direction:column;gap:16px;min-width:0">' + (s.kpi === 'todos' ? resumenKpis(m) : secc('ptab', esc(s.emp) + ' · KPI por día', '<div class="nwscroll"><table class="t nw"><thead><tr><th>KPI</th><th class="r">Total</th><th class="r" title="Media por jornada trabajada">Media</th>' + dias.map(d => '<th class="r">' + G.diaCorto(d) + '</th>').join('') + '</tr></thead><tbody>'
        + G.KPIS_PERSONAL.map(fila).join('') + '</tbody></table></div>' + leySombra))
        + arbolKpi(m, esc(s.emp) + ' · KPI por mes, semana y día') + velas(m, dias, 'Horario y ' + K.n.toLowerCase() + ' por día', K) + seccionMapaJ(D, m) + '</div>';
    }
    const emps = Array.from(new Set(J.map(j => j.emp)));
    const filas = emps.map(e => ({ e, m: J.filter(j => j.emp === e) }));
    const tot = l => K.tot ? K.tot(l) : '—';
    const celda = j => j ? celdaKpi(K, j) : '<td class="r">—</td>';
    const medDias = mediasDia(J, dias);
    return '<div style="display:flex;flex-direction:column;gap:16px;min-width:0">' + (s.kpi === 'todos' ? resumenKpis(J) : secc('ptab', K.n + ' por empleado y día', '<div class="nwscroll"><table class="t nw"><thead><tr><th>Empleado</th><th class="r">Total</th><th class="r" title="Media por jornada trabajada">Media</th>' + dias.map(d => '<th class="r">' + G.diaCorto(d) + '</th>').join('') + '</tr></thead><tbody>'
      + filas.map(r => '<tr><td><b>' + esc(r.e) + '</b></td><td class="r"><b>' + tot(r.m) + '</b></td><td class="r"><b>' + K.med(r.m) + '</b></td>' + dias.map(d => celda(r.m.find(x => x.dia === d))).join('') + '</tr>').join('')
      + '</tbody><tfoot><tr><td>' + (K.tot ? 'Total' : 'Media') + '</td><td class="r">' + tot(J) + '</td><td class="r">' + K.med(J) + '</td>' + dias.map(d => { const m = J.filter(j => j.dia === d); return '<td class="r">' + (m.length ? (K.tot ? K.tot(m) : K.med(m)) : '—') + '</td>'; }).join('') + '</tr></tfoot></table></div>' + (['ini', 'fin', 'dur'].includes(K.k) ? leySombra : '')))
      + arbolKpi(J, 'KPI por mes, semana y día · todos los empleados') + velas(medDias, dias, 'Horario y ' + K.n.toLowerCase() + ' por día · media de los empleados', K, dias.map(d => { const l = J.filter(j => j.dia === d); return l.length ? media(l, K.num) : null; })) + seccionMapaJ(D, J) + '</div>';
  }
  /* Cuarta sección de Jornales: dónde empezó y dónde acabó cada jornada de las que se ven.
     Inicio y fin = primera y última posición GPS de las actividades de ese empleado ese día. */
  function extremos(D, j) {
    const l = [];
    j.acts.forEach(a => { if (a.lat != null && a.lon != null) l.push({ t: a.t, lat: a.lat, lon: a.lon }); (D.pts.get(a.id) || []).forEach(p => l.push(p)); });
    if (!l.length) return null;
    l.sort((a, b) => a.t - b.t);
    return { ini: [l[0].lat, l[0].lon], fin: [l[l.length - 1].lat, l[l.length - 1].lon] };
  }
  const enCursoJ = j => j.acts.some(a => /curso|paus/i.test(a.estado));
  // Número de cada marca: el del empleado en la leyenda; con un solo empleado y varios días, el día del mes
  const claveMapaJ = J => {
    const emps = Array.from(new Set(J.map(j => j.emp))).sort((a, b) => a.localeCompare(b, 'es'));
    const porDia = emps.length === 1 && G.periodo().length > 1;
    return { emps, porDia, de: j => porDia ? G.parseDay(j.dia).getDate() : emps.indexOf(j.emp) + 1 };
  };
  // Marcas del mapa: el inicio es siempre un triángulo y el fin un círculo; el color dice cómo fue (los mismos de la gráfica)
  const COL_MARCA = { ok: '#2e9e3f', aviso: '#e07b00', corta: '#c0261c', curso: '#4b5563' };
  function formaMarca(ini, color, n, ancho) {
    const alto = ini ? Math.round(ancho * 32 / 36) : ancho;
    return '<svg width="' + ancho + '" height="' + alto + '" viewBox="0 0 36 ' + (ini ? 32 : 36) + '" aria-hidden="true" style="display:block;overflow:visible;filter:drop-shadow(0 1px 2px rgba(0,0,0,.55))">'
      + (ini ? '<path d="M18 2 L34.5 30 H1.5 Z"' : '<circle cx="18" cy="18" r="16"') + ' fill="' + color + '" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/>'
      + (n === '' ? '' : '<text x="18" y="' + (ini ? 26 : 23) + '" text-anchor="middle" fill="#fff" font-size="' + (ini ? 13 : 15) + '" font-weight="800">' + n + '</text>') + '</svg>';
  }
  // Color de cada extremo: rojo si la jornada (ya cerrada) dura menos de lo establecido; naranja si el inicio va con retraso o fuera
  // del horario, o el fin fuera del horario; verde si está bien. En curso, el fin es solo la última posición (gris)
  function estadoMarca(j, k) {
    const curso = enCursoJ(j);
    if (curso && k === 'fin') return { c: COL_MARCA.curso, t: 'Jornada en curso' };
    const s = sombra(k, j), motivos = [!curso && !j.jornal ? 'Duración inferior a la jornada' : '', s ? s[1] : ''].filter(Boolean);
    return { c: !curso && !j.jornal ? COL_MARCA.corta : s ? COL_MARCA.aviso : COL_MARCA.ok, t: motivos.join(' · ') };
  }
  // Con el KPI «Inicio» o «Fin» el mapa enseña solo esas marcas; con cualquier otro, las dos
  const marcasVistas = () => S().kpi === 'ini' ? ['ini'] : S().kpi === 'fin' ? ['fin'] : ['ini', 'fin'];
  const queSeVe = v => v.length > 1 ? 'inicio y fin' : v[0] === 'ini' ? 'inicio' : 'fin';
  function seccionMapaJ(D, J) {
    const V = marcasVistas(), verIni = V.includes('ini'), verFin = V.includes('fin');
    const C = claveMapaJ(J), sin = J.filter(j => !extremos(D, j)).length;
    const muestra = (c, t) => '<span><i class="muestra" style="background:' + c + '"></i>' + t + '</span>';
    const ley = C.emps.map((e, i) => '<span><i class="lin" style="background:' + G.colorEmp(D.empleados, e) + '"></i>' + (C.porDia ? '' : '<b>' + (i + 1) + '</b> ') + esc(e) + '</span>').join('')
      + '<span class="bordes">' + (verIni ? formaMarca(true, '#8b9488', '', 15) + 'Inicio ' : '') + (verFin ? formaMarca(false, '#8b9488', '', 13) + 'Fin' : '') + '</span>';
    const colores = muestra(COL_MARCA.ok, 'En horario') + muestra(COL_MARCA.aviso, 'Retraso o fuera de horario') + muestra(COL_MARCA.corta, 'Duración inferior a la jornada')
      + (verFin && J.some(enCursoJ) ? muestra(COL_MARCA.curso, 'Última posición (en curso)') : '');
    return secc('pjmapa', 'Mapa · ' + queSeVe(V) + ' de jornada', '<div id="mapa" class="mapa" role="region" aria-label="Mapa con el ' + queSeVe(V) + ' de cada jornada"></div><div class="leyenda">' + ley + '</div><div class="leyenda">' + colores + '</div>'
      + '<div class="sub" style="margin-top:6px">El número de cada marca es ' + (C.porDia ? 'el día del mes' : 'el del empleado en la leyenda') + '.' + (V.length > 1 ? ' La línea de puntos une el inicio y el fin de una misma jornada.' : ' Con el KPI «Todos» u otro distinto de Inicio y Fin se ven las dos marcas.')
      + (sin ? ' Sin posición GPS (no salen en el mapa): ' + sin + (sin === 1 ? ' jornada.' : ' jornadas.') : '') + '</div>');
  }
  function mapaJor() {
    const el = document.getElementById('mapa'); if (!el) return;
    G.destruirMapa();
    if (el.closest('details:not([open])')) return; // sección plegada: se pinta al desplegarla
    const s = S(), D = s.data, J = lista(D, { emp: s.emp, lab: s.lab }), C = claveMapaJ(J), V = marcasVistas(), b = [];
    const m = mapaBase(el, { rueda: false, titTodo: 'Ver todas las marcas', puntos: () => b });
    J.forEach(j => {
      const x = extremos(D, j); if (!x) return;
      const curso = enCursoJ(j), n = C.de(j); V.forEach(k => b.push(x[k]));
      if (V.length > 1) {
        L.polyline([x.ini, x.fin], { color: '#fff', weight: 6, opacity: .8, interactive: false }).addTo(m);
        L.polyline([x.ini, x.fin], { color: G.colorEmp(D.empleados, j.emp), weight: 3, dashArray: '4 7', interactive: false }).addTo(m);
      }
      const globo = (que, hora, nota) => '<b>' + que + ' · ' + esc(j.emp) + '</b><br>' + G.diaCorto(j.dia) + ' · ' + hora + '<br><span style="color:#5b6c5f">Duración:</span> ' + G.fmtMin(j.trab) + (nota ? '<br>' + nota : '');
      const pin = (k, que, hora, z) => {
        const ini = k === 'ini', e = estadoMarca(j, k), w = ini ? 36 : 30, h = ini ? 32 : 30;
        // El triángulo se centra en su centro de gravedad (dos tercios de su alto)
        L.marker(x[k], { zIndexOffset: z, icon: L.divIcon({ className: 'mk', html: formaMarca(ini, e.c, n, w), iconSize: [w, h], iconAnchor: [w / 2, ini ? 21 : h / 2] }) }).bindTooltip(globo(que, hora, e.t)).addTo(m);
      };
      if (V.includes('fin')) pin('fin', curso ? 'Última posición' : 'Fin', G.hhmm(j.fin), 0);
      if (V.includes('ini')) pin('ini', 'Inicio', G.hhmm(j.ini), 100);
    });
    if (!encuadrar(m, b)) m.setView(BASE, 15);
    setTimeout(() => { if (mapaActual === m) m.invalidateSize(); }, 80);
  }
  // Una «jornada» por día con la media de los empleados (inicio, fin y duración medios), para la gráfica
  const mediasDia = (J, dias) => dias.map(d => {
    const l = J.filter(j => j.dia === d); if (!l.length) return null;
    const base = new Date(d + 'T00:00:00').getTime(), trab = media(l, j => j.trab);
    return { dia: d, n: l.length, ini: base + media(l, j => minDia(j.ini)) * 60000, fin: base + media(l, j => minDia(j.fin)) * 60000, trab, jornal: trab >= (S().cfg.jornalH || 5) * 60 };
  }).filter(Boolean);
  // Segunda tabla de Personal: columnas = todos los KPI; filas = meses › semanas (de lunes a domingo, partidas por el mes) › días, plegables.
  // Cada fila agrupa las jornadas de su periodo: el Total del KPI (o la Media si no tiene total, p. ej. Inicio y Fin).
  // Un día con una sola jornada muestra su valor tal cual. Lo desplegado se recuerda en G.kpiAbiertos (por defecto, los meses abiertos)
  const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const lunesDe = k => { const d = G.parseDay(k); return G.addDays(k, -((d.getDay() + 6) % 7)); };
  const semanaIso = k => { const d = G.parseDay(k); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const e = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - e) / 864e5 - 3 + (e.getDay() + 6) % 7) / 7); };
  const ddmm = k => { const d = G.parseDay(k); return d.getDate() + '/' + (d.getMonth() + 1); };
  G.kpiAbiertos = G.kpiAbiertos || {};
  const abierto = k => G.kpiAbiertos[k] != null ? G.kpiAbiertos[k] : /^m:[^|]*$/.test(k); // por defecto, solo los meses abiertos
  // unDia: con un solo día elegido, una única fila con ese día (sin mes ni semana que desplegar)
  function arbolKpi(J, titulo, unDia) {
    const porDia = {}; J.forEach(j => { (porDia[j.dia] = porDia[j.dia] || []).push(j); });
    const diasD = Object.keys(porDia).sort(); if (!diasD.length) return '';
    const meses = [];
    diasD.forEach(d => {
      const mk = 'm:' + d.slice(0, 7), wk = mk + '|w:' + lunesDe(d);
      let M = meses[meses.length - 1]; if (!M || M.k !== mk) meses.push(M = { k: mk, d, sem: [] });
      let W = M.sem[M.sem.length - 1]; if (!W || W.k !== wk) M.sem.push(W = { k: wk, dias: [] });
      W.dias.push(d);
    });
    const de = ds => ds.flatMap(d => porDia[d]);
    const celdas = (l, dia) => G.KPIS_PERSONAL.map(K => {
      if (dia && l.length === 1) return celdaKpi(K, l[0]);
      return '<td class="r"' + (K.tot ? '' : ' title="Media"') + '>' + (K.tot ? K.tot(l) : K.med(l)) + '</td>';
    }).join('');
    const vis = anc => anc.every(abierto);
    const fila = (k, anc, niv, txt, l, hoja) => '<tr class="niv' + niv + (hoja ? '' : ' tog') + '"' + (hoja ? '' : ' data-tog="' + k + '" aria-expanded="' + abierto(k) + '"') + ' data-anc="' + anc.join(' ') + '"' + (vis(anc) ? '' : ' hidden') + '>'
      + '<td><span class="flecha">' + (hoja ? '' : abierto(k) ? '▾' : '▸') + '</span>' + txt + '</td>' + celdas(l, hoja) + '</tr>';
    let filas = ''; const claves = {};
    if (unDia) filas = fila('d:' + diasD[0], [], 0, '<b>' + G.diaCorto(diasD[0]) + '</b>', porDia[diasD[0]], true);
    else meses.forEach(M => {
      claves[M.k] = 1; M.sem.forEach(W => { claves[W.k] = 1; });
      const dM = M.sem.flatMap(W => W.dias), y = M.k.slice(2, 6), mm = +M.k.slice(7, 9);
      filas += fila(M.k, [], 0, '<b>' + MESES[mm - 1] + ' ' + y + '</b>', de(dM));
      M.sem.forEach(W => {
        const lun = W.k.split('|w:')[1], ini = M.k.slice(2) + '-01', fin = M.k.slice(2) + '-' + String(new Date(+y, mm, 0).getDate()).padStart(2, '0');
        const a = lun < ini ? ini : lun, b = G.addDays(lun, 6) > fin ? fin : G.addDays(lun, 6);
        filas += fila(W.k, [M.k], 1, 'Semana ' + semanaIso(lun) + ' <span class="sub">' + ddmm(a) + ' – ' + ddmm(b) + '</span>', de(W.dias));
        W.dias.forEach(d => { filas += fila(W.k + '|d:' + d, [M.k, W.k], 2, G.diaCorto(d), porDia[d], true); });
      });
    });
    // Un solo botón para desplegar o plegar todas las filas: «Desplegar todo» si queda alguna plegada; si no, «Plegar todo»
    const todo = Object.keys(claves).every(abierto);
    return secc('parb', titulo, '<div class="nwscroll"><table class="t nw arbol"><thead><tr><th>Periodo</th>' + cabKpis() + '</tr></thead><tbody>' + filas + '</tbody></table></div>' + (Object.values(porDia).some(l => l.length === 1) ? leySombra : ''),
      unDia ? '' : '<button type="button" class="calb arbolb" data-arbol="' + (todo ? '0' : '1') + '">' + (todo ? 'Plegar todo' : 'Desplegar todo') + '</button>');
  }
  // Desplegar o plegar una fila del árbol sin repintar la pantalla
  G.arbolTog = (tabla, k, v) => {
    if (k) G.kpiAbiertos[k] = v != null ? v : !abierto(k);
    tabla.querySelectorAll('tr[data-anc]').forEach(tr => {
      const anc = tr.dataset.anc ? tr.dataset.anc.split(' ') : [];
      tr.hidden = !anc.every(abierto);
      if (tr.dataset.tog) { const o = abierto(tr.dataset.tog); tr.setAttribute('aria-expanded', o); tr.querySelector('.flecha').textContent = o ? '▾' : '▸'; }
    });
    const b = tabla.closest('details').querySelector('.arbolb');
    if (b) { const todo = [...tabla.querySelectorAll('tr[data-tog]')].every(tr => abierto(tr.dataset.tog)); b.dataset.arbol = todo ? '0' : '1'; b.textContent = todo ? 'Plegar todo' : 'Desplegar todo'; }
  };
  // Gráfica de un empleado: una vela por día de Inicio a Fin (eje izquierdo, 6:00 a 22:00) y una línea con la duración (eje derecho).
  // Tres SVG en fila (eje izq. · zona de dibujo · eje dcho.): la zona de dibujo usa x en % para ocupar todo el ancho sin deformar el texto
  // m: jornadas (una por día) para las velas; K: KPI de la línea (por defecto Duración); serie: valor de la línea por día (null sin dato)
  // porOp (un solo día): el eje X son los operarios, una vela por jornada de m, y los puntos del KPI no se unen
  function velas(m, dias, titulo, K, serie, porOp) {
    K = K || G.KPIS_PERSONAL.find(k => k.k === 'dur');
    const cols = porOp ? m.map(j => ({ d: j.dia, j, nom: j.emp })) : dias.map(d => ({ d, j: m.find(x => x.dia === d), nom: G.diaCorto(d) }));
    serie = serie || cols.map(c => c.j ? K.num(c.j) : null);
    const H = 300, T = 14, PH = H - T - 44, H0 = 6, H1 = 22, n = cols.length;
    const yT = h => T + (H1 - Math.min(H1, Math.max(H0, h))) / (H1 - H0) * PH;
    const hDe = t => minDia(t) / 60;
    // Eje derecho de la línea: Inicio y Fin usan el eje de horas (izquierdo); Duración en horas; el resto, escala redonda con las unidades del KPI
    const enHoras = K.k === 'ini' || K.k === 'fin', top = Math.max(0, ...serie.filter(v => v != null));
    let maxD, paso;
    if (K.k === 'dur') { maxD = Math.max(10, Math.ceil(top / 2) * 2); paso = maxD > 12 ? 4 : 2; }
    else { const crudo = (top || 1) / 4, mag = Math.pow(10, Math.floor(Math.log10(crudo))); paso = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= crudo); maxD = paso * 4; }
    const yD = v => enHoras ? yT(v) : T + (1 - v / maxD) * PH;
    const cx = i => ((i + .5) / n * 100).toFixed(3) + '%', bw = Math.min(100 / n * .55, 6);
    // Con muchos días las columnas se estrechan; las etiquetas de fecha se espacian para que no se monten
    const cadaE = porOp || n <= 10 ? 1 : n <= 20 ? 2 : 3, rM = n > 14 ? 3.5 : 5;
    const LIN = '#1f5fb5', VEL = 'var(--olivo)', INC = '#c0261c', RET = '#e07b00', NEG = '#a6cd3a';
    let izq = '', der = '', zona = '';
    for (let h = H0; h <= H1; h += 2) {
      izq += '<text x="40" y="' + (yT(h) + 4) + '" text-anchor="end">' + h + ':00</text>';
      zona += '<line x1="0" x2="100%" y1="' + yT(h) + '" y2="' + yT(h) + '" stroke="#eceee3"/>';
    }
    // Horario teórico (Configuración): línea de puntos fina en la hora de inicio y en la de fin
    const cfg = S().cfg, hora = x => { const [a, b] = String(x).split(':').map(Number); return a + (b || 0) / 60; };
    let teo = '';
    [['Inicio', cfg.iniHora || '08:00'], ['Fin', cfg.finHora || '17:00']].forEach(([t, x]) => {
      const y = yT(hora(x));
      teo += '<line x1="0" x2="100%" y1="' + y + '" y2="' + y + '" stroke="#8f1d16" stroke-width="1" stroke-dasharray="3 4"/>';
    });
    if (!enHoras) for (let v = 0; v <= maxD + 1e-9; v += paso) der += '<text x="6" y="' + (yD(v) + 4) + '" fill="' + LIN + '">' + (K.k === 'dur' ? v + ' h' : K.fmtN(v)) + '</text>';
    const pt = cols.map((c, i) => Object.assign({ i }, c));
    const corto = t => esc(t.length > 11 ? t.slice(0, 10) + '…' : t);
    pt.forEach(p => {
      const dt = new Date(p.d + 'T12:00:00');
      if (porOp) {
        // Nombre en dos líneas: la primera palabra y el resto
        const [uno, ...resto] = p.nom.split(' ');
        zona += '<g font-weight="700"><title>' + esc(p.nom) + '</title><text x="' + cx(p.i) + '" y="' + (H - 26) + '" text-anchor="middle">' + corto(uno) + '</text>' + (resto.length ? '<text x="' + cx(p.i) + '" y="' + (H - 10) + '" text-anchor="middle">' + corto(resto.join(' ')) + '</text>' : '') + '</g>';
      } else if (p.i % cadaE === 0) zona += (cadaE === 1 ? '<text x="' + cx(p.i) + '" y="' + (H - 26) + '" text-anchor="middle">' + dt.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '') + '</text>' : '') + '<text x="' + cx(p.i) + '" y="' + (H - 10) + '" text-anchor="middle" font-weight="700">' + dt.getDate() + '</text>';
      if (!p.j) return;
      const j = p.j, y1 = yT(hDe(j.fin)), y0 = yT(hDe(j.ini));
      // Tramos fuera del horario teórico (Configuración) en negro: desde el inicio real hasta la hora de inicio, y desde la hora de fin hasta el fin real
      const hI = hora(cfg.iniHora || '08:00'), hF = hora(cfg.finHora || '17:00'), fuera = hDe(j.ini) < hI || hDe(j.fin) > hF;
      const xr = ((p.i + .5) / n * 100 - bw / 2).toFixed(3) + '%';
      // Parte dentro del horario: roja si no llega al mínimo de horas de jornal; naranja si empieza más tarde de la hora de inicio + margen de retraso
      const tarde = hDe(j.ini) > hI + (cfg.retrasoMin != null ? +cfg.retrasoMin : 30) / 60;
      let tramos = '';
      if (hDe(j.ini) < hI) { const a = yT(Math.min(hI, hDe(j.fin))); tramos += '<rect x="' + xr + '" y="' + a + '" width="' + bw + '%" height="' + Math.max(1, y0 - a) + '" fill="' + NEG + '" pointer-events="none"/>'; }
      if (hDe(j.fin) > hF) { const b = yT(Math.max(hF, hDe(j.ini))); tramos += '<rect x="' + xr + '" y="' + y1 + '" width="' + bw + '%" height="' + Math.max(1, b - y1) + '" fill="' + NEG + '" pointer-events="none"/>'; }
      zona += '<rect x="' + ((p.i + .5) / n * 100 - bw / 2).toFixed(3) + '%" y="' + y1 + '" width="' + bw + '%" height="' + Math.max(2, y0 - y1) + '" rx="3" fill="' + (!j.jornal ? INC : tarde ? RET : VEL) + '"><title>' + esc(p.nom) + ' · ' + G.hhmm(j.ini) + ' – ' + G.hhmm(j.fin) + ' · ' + G.fmtMin(j.trab) + (fuera ? ' (fuera del horario teórico)' : '') + (tarde ? ' (retraso)' : '') + (j.jornal ? '' : ' (no llega a jornal)') + (j.n ? ' · media de ' + j.n + (j.n === 1 ? ' empleado' : ' empleados') : '') + '</title></rect>' + tramos;
    });
    zona += teo; // por encima de las velas, para ver quién empieza tarde o acaba antes
    // La línea se corta en los días sin jornada
    pt.forEach((p, k) => { const q = pt[k + 1], v = serie[k], w = q ? serie[k + 1] : null; if (!porOp && v != null && w != null) zona += '<line x1="' + cx(p.i) + '" x2="' + cx(q.i) + '" y1="' + yD(v) + '" y2="' + yD(w) + '" stroke="' + LIN + '" stroke-width="2.5"/>'; });
    pt.forEach((p, k) => {
      const v = serie[k]; if (v == null) return;
      // Duración: punto rojo si no llega a una jornada, negro si llega; resto de KPI, punto azul
      const bajo = K.k === 'dur' && v < (cfg.jornalH || 5), col = K.k === 'dur' ? (bajo ? '#c0261c' : '#10261a') : LIN;
      zona += '<circle cx="' + cx(p.i) + '" cy="' + yD(v) + '" r="' + rM + '" fill="' + col + '" stroke="#fff" stroke-width="1.5"><title>' + esc(p.nom) + ' · ' + K.n.toLowerCase() + ' ' + K.fmtN(v) + (bajo ? ' (por debajo de una jornada)' : '') + '</title></circle>';
    });
    const svg = (w, c, st) => '<svg width="' + w + '" height="' + H + '" style="flex:' + (w === '100%' ? '1 1 0' : 'none') + ';min-width:0;overflow:visible' + (st || '') + '" font-size="12" fill="var(--suave)" aria-hidden="true">' + c + '</svg>';
    const ley = (c, t, linea) => '<span style="display:inline-flex;align-items:center;gap:6px"><i style="display:inline-block;width:' + (linea ? '18px;height:3px' : '10px;height:14px') + ';border-radius:2px;background:' + c + '"></i>' + t + '</span>';
    return secc('pvel', titulo || 'Horario y duración por día', '<div class="sub" style="display:flex;gap:16px;flex-wrap:wrap">' + ley(VEL, 'Jornada') + ley(RET, 'Retraso') + ley(INC, 'Incompleta') + ley(NEG, 'Fuera de horario') + (porOp ? '<span style="display:inline-flex;align-items:center;gap:6px"><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + (K.k === 'dur' ? '#10261a' : LIN) + '"></i>' + K.n + '</span>' : ley(LIN, K.n, 1)) + (K.k === 'dur' ? '<span style="display:inline-flex;align-items:center;gap:6px"><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#c0261c"></i>Duración corta</span>' : '') + '<span style="display:inline-flex;align-items:center;gap:6px"><i style="display:inline-block;width:18px;border-top:1px dashed #8f1d16"></i>Horario</span></div>'
      // Con muchos operarios la gráfica no se estrecha más: se desplaza en horizontal
      + '<div style="overflow-x:auto"><div style="display:flex;margin-top:8px' + (porOp ? ';min-width:' + (112 + n * 72) + 'px' : '') + '" role="img" aria-label="Horario de inicio a fin y ' + esc(K.n.toLowerCase()) + (porOp ? ' de cada operario' : ' de cada día') + '">' + svg(46, izq) + svg('100%', zona) + svg(enHoras ? 8 : (K.k === 'dur' ? 46 : 66), der) + '</div></div>');
  }
  // KPI de la matriz de Personal: valor de cada celda (ver), total del periodo (tot; sin él, «—») y media por jornada (med)
  const minDia = t => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
  const hhmmMin = m => { m = Math.round(m); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const suma = (l, f) => l.reduce((a, j) => a + (f(j) || 0), 0);
  const media = (l, f) => l.length ? suma(l, f) / l.length : 0;
  const labsDe = j => Object.keys(j.labores).filter(k => { const L = G.LABORES.find(x => x.k === k); return !(L && L.pausa); });
  const nomLab = k => (G.LABORES.find(x => x.k === k) || { n: k }).n;
  const km = n => G.fmtNum(n, 2) + ' km', ha = n => G.fmtNum(n, 2) + ' ha';
  G.KPIS_PERSONAL = [
    { k: 'ini', n: 'Inicio', num: j => minDia(j.ini) / 60, fmtN: v => hhmmMin(v * 60),  d: 'Hora de inicio de la jornada', ver: j => G.hhmm(j.ini), med: l => hhmmMin(media(l, j => minDia(j.ini))) },
    { k: 'fin', n: 'Fin', num: j => minDia(j.fin) / 60, fmtN: v => hhmmMin(v * 60),  d: 'Hora de fin de la jornada (en curso: hora del último punto GPS)', ver: j => G.hhmm(j.fin) + (j.jorn && /curso/i.test(j.jorn.estado) ? ' <span class="chip c-ok">en curso</span>' : ''), med: l => hhmmMin(media(l, j => minDia(j.fin))) },
    { k: 'dur', n: 'Duración', num: j => j.trab / 60, fmtN: v => G.fmtMin(v * 60),  d: 'Horas trabajadas (sin pausas)', ver: j => G.fmtMin(j.trab), tot: l => G.fmtMin(suma(l, j => j.trab)), med: l => G.fmtMin(media(l, j => j.trab)) },
    { k: 'pausa', n: 'Pausas', num: j => j.pausa, fmtN: v => G.fmtMin(v),  d: 'Tiempo en pausa durante la jornada', ver: j => j.pausa ? G.fmtMin(j.pausa) : '—', tot: l => G.fmtMin(suma(l, j => j.pausa)), med: l => G.fmtMin(media(l, j => j.pausa)) },
    { k: 'km', n: 'Distancia', num: j => j.km, fmtN: v => G.fmtNum(v, 2) + ' km',  d: 'Kilómetros recorridos en la jornada', ver: j => km(j.km), tot: l => km(suma(l, j => j.km)), med: l => km(media(l, j => j.km)) },
    { k: 'ha', n: 'Superficie', num: j => j.ha, fmtN: v => G.fmtNum(v, 2) + ' ha',  d: 'Hectáreas trabajadas en las labores (el almuerzo no cuenta)', ver: j => ha(j.ha), tot: l => ha(suma(l, j => j.ha)), med: l => ha(media(l, j => j.ha)) },
    { k: 'lab', n: 'Labores', num: j => labsDe(j).length, fmtN: v => G.fmtNum(v, 1),  d: 'Labores distintas hechas cada día (pasa el ratón por la celda para ver cuáles). Total = suma de las de cada día',
      ver: j => String(labsDe(j).length), titulo: j => labsDe(j).map(nomLab).join(', ') || 'Sin labores',
      tot: l => String(suma(l, j => labsDe(j).length)), med: l => G.fmtNum(media(l, j => labsDe(j).length), 1) },
    { k: 'inc', n: 'Incidencias', num: j => j.incid, fmtN: v => G.fmtNum(v, 1),  d: 'Incidencias registradas cada día', ver: j => String(j.incid), tot: l => String(suma(l, j => j.incid)), med: l => G.fmtNum(media(l, j => j.incid), 1) },
    { k: 'jornal', n: 'Jornales', num: j => j.jornal ? 100 : 0, fmtN: v => G.fmtNum(v, 0) + ' %',  d: 'Días que cuentan jornal (jornada con el mínimo de horas de Configuración). Media = % de jornadas que llegan a jornal',
      ver: j => j.jornal ? '<span class="chip c-ok">Jornal</span>' : '<span class="chip c-av">Incompleto</span>', tot: l => String(l.filter(j => j.jornal).length), med: l => G.fmtNum(100 * media(l, j => j.jornal ? 1 : 0), 0) + ' %' },
    { k: 'extra', n: 'Extra', num: j => j.extra, fmtN: v => G.fmtMin(v),  d: 'Tiempo trabajado a partir de la hora de fin de jornada de Configuración', ver: j => j.extra ? G.fmtMin(j.extra) : '—', tot: l => G.fmtMin(suma(l, j => j.extra)), med: l => G.fmtMin(media(l, j => j.extra)) }
  ];
  const notaEstimacion = D => D.acts.some(a => !a.exacta) ? '<div class="sub" style="margin-top:6px">Las duraciones se estiman con el último punto GPS de cada actividad. Para que sean exactas, activa «Min activa» en el servicio (ver servicio/LEEME.md).</div>' : '';

  /* ---------- Incidencias ---------- */
  const TIPO_ADJ = { foto: 'Foto', video: 'Vídeo', audio: 'Audio' };
  const ICO_ADJ = {
    video: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4"/></svg>',
    audio: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>',
    foto: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2"/><circle cx="12" cy="12.5" r="3.5"/><path d="M8 5l1.5-2h5L16 5"/></svg>'
  };
  const chipEst = e => e === 'Resuelta' ? '<span class="chip c-ok">Resuelta</span>' : '<span class="chip c-av">Pendiente</span>';
  const normal = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // Adjuntos que se pueden abrir: con enlace de Google Drive (o, en el modo demostración, de ejemplo)
  const esDemo = a => /^demo:/.test(a.url || '');
  const adjVisibles = i => (i.adjuntos || []).filter(a => G.urlSegura(a.url) || esDemo(a));
  // Incidencias que pasan los filtros de la pantalla (tipo, estado y texto buscado), en el orden elegido
  // Número de apuntes de seguimiento de una incidencia (una línea de la nota por apunte)
  G.apuntes = i => String(i.nota || '').split('\n').filter(x => x.trim()).length;
  const ICO_SEG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>';
  const ICO_CLIP = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>';
  const ORDENES = { fecha: 'Fecha', operario: 'Operario', tipo: 'Tipo', estado: 'Estado', seguimiento: 'Seguimiento', adjuntos: 'Adjuntos' };
  G.incFiltradas = () => {
    const s = S(), q = normal(s.q).trim(), es = (a, b) => String(a || '').localeCompare(String(b || ''), 'es');
    const l = s.data.inc.filter(i => (!s.tipo || i.tipo === s.tipo) && (!s.est || i.estado === s.est) && (!s.emp || i.nombre === s.emp)
      && (!q || normal([i.comentario, i.tipo, i.nombre, i.nota].join(' ')).includes(q)));
    // Dentro de cada grupo, la más reciente primero (los datos ya vienen así). Por seguimiento: primero las que tienen apuntes, la de cambio más reciente antes
    const cambio = i => (i.fechaEstado && new Date(i.fechaEstado).getTime()) || 0;
    const cmp = { operario: (a, b) => es(a.nombre, b.nombre), tipo: (a, b) => es(a.tipo, b.tipo), estado: (a, b) => (a.estado === 'Resuelta') - (b.estado === 'Resuelta'),
      seguimiento: (a, b) => (G.apuntes(b) > 0) - (G.apuntes(a) > 0) || cambio(b) - cambio(a),
      // Por adjuntos: primero las que más tienen
      adjuntos: (a, b) => (b.adjuntos || []).length - (a.adjuntos || []).length }[s.orden];
    return cmp ? l.sort((a, b) => cmp(a, b) || b.t - a.t) : l;
  };
  // Selección (una o varias filas): las elegidas que siguen visibles con los filtros, en el orden del listado; si no hay ninguna, la primera
  G.incSeleccionadas = () => { const l = G.incFiltradas(), q = S().incSels || []; const v = l.filter(i => q.includes(i.id)); return v.length ? v : l.slice(0, 1); };
  G.incSeleccionada = () => G.incSeleccionadas()[0];
  G.adjsSeleccion = () => G.incSeleccionadas().flatMap(adjVisibles);
  const ICO_EXP = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15l3 3 3-3"/></svg>';

  // Color aclarado (t de 0 a 1 hacia el blanco) para los tramos de las barras apiladas
  const aclarar = (hex, t) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex; const n = parseInt(m[1], 16);
    return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map(c => Math.round(c + (255 - c) * t)).join(',') + ')'; };

  // Estadísticas de Incidencias: la misma estructura que en Labores. Selector Tipos/Operarios (filas por tipo y columnas por operario,
  // o al revés) y Número/% (las celdas en número de incidencias o en % del total de su fila). Primero las columnas Incidencias,
  // Pendientes, Resueltas, Adjuntos y Seguimiento; al pulsar el nombre de una columna se ordena por ella (mayor a menor; otra vez, al revés).
  // A la izquierda, barras apiladas alineadas con las filas: un tramo por operario (en tonos del color del tipo) o por tipo, con el % y
  // el total de la columna elegida. Al pulsar una barra se filtra ese tipo (u operario) y se seleccionan todas sus incidencias;
  // al pulsar una celda, ese operario con ese tipo. Respeta los filtros de Estado, Tipo y Operario.
  function estadisticasInc(s, D) {
    const pl = s.plegadas || {}, porEmp = s.isvis === 'emp', enPct = s.isval === 'p';
    const base = D.inc.filter(i => (!s.tipo || i.tipo === s.tipo) && (!s.est || i.estado === s.est) && (!s.emp || i.nombre === s.emp));
    if (!base.length) return '';
    const es = (a, b) => a.localeCompare(b, 'es');
    const tipos = Array.from(new Set(base.map(i => i.tipo))).sort(es), emps = Array.from(new Set(base.map(i => i.nombre))).sort(es);
    const suma = l => l.reduce((x, i) => { x.n++; if (i.estado === 'Resuelta') x.res++; else x.pend++; x.adj += (i.adjuntos || []).length; x.seg += G.apuntes(i); return x; }, { n: 0, pend: 0, res: 0, adj: 0, seg: 0 });
    const cache = {};
    const cruce = (e, t) => cache[e + '|' + t] || (cache[e + '|' + t] = suma(base.filter(i => i.nombre === e && i.tipo === t)));
    const filas = (porEmp ? emps.map(e => Object.assign({ id: e, nombre: e }, suma(base.filter(i => i.nombre === e))))
      : tipos.map(t => Object.assign({ id: t, nombre: t }, suma(base.filter(i => i.tipo === t)))));
    const cols = porEmp ? tipos.map(t => ({ k: 'c:' + t, t })) : emps.map(e => ({ k: 'c:' + e, e }));
    const METR = { n: 'Incidencias', pend: 'Pendientes', res: 'Resueltas', adj: 'Adjuntos', seg: 'Seguimiento' };
    // KPI de las celdas operario × tipo (selector «KPI | %»)
    const KC = METR[s.iskpi] ? s.iskpi : 'n';
    const valCol = (r, k) => (porEmp ? cruce(r.id, k.slice(2)) : cruce(k.slice(2), r.id))[KC];
    // Además de las columnas, se ordena por el nombre de la fila o por la incidencia más reciente (selector «Ordenar» del listado)
    const OTROS = { nombre: 'nombre', fecha: 'fecha' };
    let ord = s.isord || { k: 'n', dir: -1 }; if (!METR[ord.k] && !OTROS[ord.k] && !cols.some(c => c.k === ord.k)) ord = { k: 'n', dir: -1 };
    const ultima = r => Math.max(...base.filter(i => (porEmp ? i.nombre : i.tipo) === r.id).map(i => +i.t));
    const val = r => ord.k === 'vel' ? velDe(r) : METR[ord.k] ? r[ord.k] : ord.k === 'fecha' ? ultima(r) : valCol(r, ord.k);
    filas.sort((a, b) => (ord.k === 'nombre' ? es(a.nombre, b.nombre) : val(a) - val(b)) * ord.dir || b.n - a.n || es(a.nombre, b.nombre));
    const marca = OTROS[ord.k] ? ' · por ' + OTROS[ord.k] + ' ' + (ord.dir < 0 ? '▼' : '▲') : '';
    // La gráfica de barras sigue el selector «KPI | %»: cada barra mide el KPI elegido (si se ordena por la columna de un operario,
    // o de un tipo o labor, solo esa parte); con «%», todas las barras llenas, repartidas en % de su fila
    const mk = KC, soloCol = ord.k.startsWith('c:') ? ord.k.slice(2) : null, vb = r => soloCol ? valCol(r, ord.k) : r[KC];
    const uds = { n: ['incidencia', 'incidencias'], pend: ['pendiente', 'pendientes'], res: ['resuelta', 'resueltas'], adj: ['adjunto', 'adjuntos'], seg: ['apunte', 'apuntes'] };
    const fmtVal = (k, v) => v + ' ' + uds[k][v === 1 ? 0 : 1];
    const total = filas.reduce((t, r) => t + vb(r), 0) || 1;
    const pct = v => { const p = v / total * 100; return (p > 0 && p < 1 ? '<1' : G.fmtNum(p, 0)) + ' %'; };
    const nomKC = METR[KC].toLowerCase();
    const nomCol = !soloCol ? nomKC : (porEmp ? nomKC + ' de tipo ' + esc(ord.k.slice(2)) : nomKC + ' de ' + esc(ord.k.slice(2)));
    const globo = (e, t, x) => esc(e) + ' · ' + esc(t) + '\n' + fmtVal('n', x.n) + ' (' + x.pend + ' pend., ' + x.res + (x.res === 1 ? ' resuelta)' : ' resueltas)') + (x.adj ? '\n' + fmtVal('adj', x.adj) : '') + (x.seg ? '\n' + fmtVal('seg', x.seg) + ' de seguimiento' : '');
    const barras = filas.map(r => {
      const on = porEmp ? s.emp === r.id : s.tipo === r.id, v = vb(r);
      let partes = porEmp ? tipos.filter(t => !soloCol || t === soloCol).map(t => ({ x: cruce(r.id, t), e: r.id, t }))
        : emps.filter(e => !soloCol || e === soloCol).map(e => ({ x: cruce(e, r.id), e, t: r.id }));
      partes = partes.filter(p => p.x[mk] > 0).sort((a, b) => b.x[mk] - a.x[mk]);
      const tramos = partes.map((p, i) => '<span class="sg" data-tip="' + globo(p.e, p.t, p.x) + '" style="flex:' + p.x[mk] + ' 1 0;background:'
        + (porEmp ? G.colorTipo(p.t) : aclarar(G.colorTipo(r.id), partes.length > 1 ? i / (partes.length - 1) * .6 : 0)) + '"></span>').join('');
      return '<button type="button" class="barlab' + (on ? ' on' : '') + '" ' + (porEmp ? 'data-femp' : 'data-ftipo') + '="' + esc(r.id) + '" aria-label="' + (on ? 'Quitar el filtro de ' : 'Ver solo ') + esc(r.nombre) + '">'
        + (porEmp ? '<span class="avop" aria-hidden="true">' + esc(r.nombre.charAt(0).toUpperCase()) + '</span>' : '<img alt="" src="' + G.iconoTipo(r.id) + '">')
        + '<span class="bl"><span class="bn"><b>' + esc(porEmp ? r.nombre : G.tipoCorto(r.nombre)) + '</b><span class="num">' + pct(v) + ' · ' + fmtVal(mk, v) + '</span></span>'
        + '<span class="bar apil"><i style="width:' + (v ? (enPct ? 100 : Math.max(1.5, v / total * 100)) : 0) + '%">' + tramos + '</i></span></span></button>'; }); // una por fila: a la izquierda de la tabla y, en el móvil, en su primera columna
    const maxCel = Math.max(1, ...filas.flatMap(r => cols.map(c => valCol(r, c.k))));
    const calor = (m, max) => m ? 'background:rgba(31,93,28,' + (0.08 + 0.55 * m / max).toFixed(2) + ');' + (m / max > .6 ? 'color:#fff;' : '') : '';
    const celda = (e, t, totFila) => { const m = cruce(e, t)[KC], on = s.emp === e && s.tipo === t, p = totFila ? m / totFila * 100 : 0;
      return '<td class="r' + (m ? ' clic' : '') + (on ? ' on' : '') + '" style="' + (enPct ? calor(p, 100) : calor(m, maxCel)) + '"' + (m ? ' data-fcei="' + esc(e) + '|' + esc(t) + '" title="' + (on ? 'Quitar el filtro' : 'Ver solo ' + esc(e) + ' · ' + esc(t)) + ' · ' + fmtVal(KC, m) + ' (' + G.fmtNum(p, 0) + ' % de la fila)"' : '') + '>'
        + (m ? (enPct ? (p > 0 && p < 1 ? '<1' : G.fmtNum(p, 0)) + ' %' : m) : '—') + '</td>'; };
    const th = (k, contenido, tit) => { const on = ord.k === k; return '<th class="r ord' + (on ? ' on' : '') + '" data-isord="' + esc(k) + '" title="Ordenar por ' + esc(tit) + '" aria-sort="' + (on ? (ord.dir < 0 ? 'descending' : 'ascending') : 'none') + '">' + contenido + '<i class="fl">' + (on ? (ord.dir < 0 ? '▼' : '▲') : '') + '</i></th>'; };
    const tdTipo = t => '<span class="tdlab"><img alt="" src="' + G.iconoTipo(t) + '"><b>' + esc(t) + '</b></span>';
    // Fila de totales: la suma de cada columna (con «%», las de operario o tipo, en % del total de la fila, como las demás)
    const tot = suma(base);
    const celdaTot = c => { const m = filas.reduce((a, r) => a + valCol(r, c.k), 0), p = tot[KC] ? m / tot[KC] * 100 : 0;
      return '<td class="r">' + (m ? (enPct ? (p > 0 && p < 1 ? '<1' : G.fmtNum(p, 0)) + ' %' : m) : '—') + '</td>'; };
    const pie = '<tfoot><tr><td class="tdbar">Total</td><td class="tdnom">Total</td>' + Object.keys(METR).map(k => '<td class="r">' + tot[k] + '</td>').join('') + cols.map(celdaTot).join('') + '</tr></tfoot>';
    const tabla = '<div class="estscroll"><table class="t calor"><thead><tr><th class="tdbar">' + (porEmp ? 'Operario' : 'Tipo') + ' · % de ' + nomCol + marca + '</th><th class="tdnom">' + (porEmp ? 'Operario' : 'Tipo') + marca + '</th>'
      + Object.keys(METR).map(k => th(k, METR[k], METR[k].toLowerCase())).join('')
      + cols.map(c => porEmp ? th(c.k, '<span class="tdlab"><img alt="" src="' + G.iconoTipo(c.t) + '">' + esc(G.tipoCorto(c.t)) + '</span>', c.t) : th(c.k, esc(c.e), c.e)).join('') + '</tr></thead><tbody>'
      + filas.map((r, i) => '<tr><td class="tdbar">' + barras[i] + '</td><td class="tdnom">' + (porEmp ? '<b>' + esc(r.nombre) + '</b>' : tdTipo(r.id)) + '</td>'
        + '<td class="r"><b>' + r.n + '</b></td><td class="r">' + r.pend + '</td><td class="r">' + r.res + '</td><td class="r">' + r.adj + '</td><td class="r">' + r.seg + '</td>'
        + cols.map(c => porEmp ? celda(r.id, c.t, r[KC]) : celda(c.e, r.id, r[KC])).join('') + '</tr>').join('')
      + '</tbody>' + pie + '</table></div>';
    const sel = (attr, ops, act, et) => '<div class="seg svis" role="group" aria-label="' + et + '">' + ops.map(([k, t, tit]) => '<button type="button" ' + attr + '="' + k + '" class="' + (act === k ? 'on' : '') + '" aria-pressed="' + (act === k) + '"' + (tit ? ' title="' + tit + '"' : '') + '>' + t + '</button>').join('') + '</div>';
    const selVal = selKpi('fIskpi', 'data-isval', METR, KC, enPct);
    const selVis = sel('data-isvis', [['tipo', 'Incidenc.', 'Por tipo de incidencia'], ['emp', 'Operario', 'Por operario']], porEmp ? 'emp' : 'tipo', 'Ver por');
    return '<details class="pleg card" data-pleg="ires"' + (pl.ires ? '' : ' open') + '><summary><h2>Estadísticas</h2></summary><div class="plegc">'
      + cuerpoEst((porEmp ? 'Por operario' : 'Por tipo') + ' · % de ' + nomCol, barras, 'Distribución de ' + ({ n: 'las incidencias', pend: 'las pendientes', res: 'las resueltas', adj: 'los adjuntos', seg: 'el seguimiento' })[KC] + ' por ' + (porEmp ? 'tipo' : 'operario'), selVal + selVis, tabla)
      + '</div></details>';
  }

  // Disposición de «Panel» (Labores o Incidencias): mapa en toda la mitad izquierda; a la derecha, Estadísticas arriba y el listado debajo.
  // Las tres secciones se pliegan y se pueden poner a pantalla completa; con el mapa plegado, Estadísticas y listado ocupan todo el ancho
  const NOM_GR = { mapa: 'Mapa', est: 'Estadísticas', lis: 'Listado' };
  const rotuloGr = (k, v) => v ? 'Salir de pantalla completa' : NOM_GR[k] + ' a pantalla completa';
  const botonGr = k => { const v = S().grande === k, t = rotuloGr(k, v); return '<button type="button" class="ico" data-gr="' + k + '" title="' + t + '" aria-label="' + t + '">' + (v ? ICO_SALIR : ICO_COMPLETA) + '</button>'; };
  const clGr = k => S().grande === k ? ' grande' : '';
  const ICO_LADO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
  // cab: la cabecera de la ficha de lo elegido (etiqueta, título y datos, con su fecha), que va encima del mapa en la misma sección
  // pie: en Incidencias, las subsecciones desplegables Adjuntos y Seguimiento, debajo del mapa
  const disposicion = (barra, leyenda, est, lista, cab, pie) => {
    const sin = !!(S().plegadas || {}).pmapa, t = sin ? 'Desplegar el mapa' : 'Plegar el mapa';
    return barra + '<div class="pl2' + (sin ? ' sinmapa' : '') + '"><div class="card pmapa' + clGr('mapa') + '"><div class="mcab"><h2>Mapa</h2>' + botonGr('mapa')
      + '<button type="button" class="ico bpm" data-pmapa title="' + t + '" aria-label="' + t + '" aria-expanded="' + !sin + '">' + ICO_LADO + '</button></div>'
      + (sin ? '' : (cab ? '<div class="mficha">' + cab + '</div>' : '') + '<div id="mapa" class="mapa" aria-label="Mapa de lo listado"></div>' + leyenda + (pie ? '<div class="mpie">' + pie + '</div>' : '')) + '</div>'
      // La cabecera de Estadísticas lleva, como la del listado, los botones de descargar en CSV y de pantalla completa
      + '<div class="pder"><div class="pest' + clGr('est') + '">' + est.replace('<h2>Estadísticas</h2></summary>', '<h2>Estadísticas</h2><button type="button" class="ico" id="bCsvEst" title="Descargar la tabla de Estadísticas (CSV para Excel)" aria-label="Descargar la tabla de Estadísticas en CSV">' + ICO_EXP + '</button>' + botonGr('est') + '</summary>')
      + '</div><div class="plis' + clGr('lis') + '">' + lista.replace('</summary>', botonGr('lis') + '</summary>') + '</div></div></div>';
  };
  // Pone a pantalla completa la sección elegida (S.grande) sin repintar: el mapa conserva su encuadre y las tablas, su desplazamiento
  // En «Panel» el mapa cambia de alto al plegar o desplegar lo que lo rodea: se le avisa para que vuelva a medirse
  const obsMapa = window.ResizeObserver ? new ResizeObserver(() => { if (mapaActual && document.querySelector('.pl2 #mapa')) mapaActual.invalidateSize(); }) : null;
  G.aplicarGrande = () => {
    if (obsMapa) { obsMapa.disconnect(); const em = document.querySelector('.pl2 #mapa'); if (em) obsMapa.observe(em); }
    const g = S().grande;
    [['mapa', '.pl2 .pmapa'], ['est', '.pl2 .pest'], ['lis', '.pl2 .plis']].forEach(([k, q]) => {
      const x = document.querySelector(q); if (!x) return;
      x.classList.toggle('grande', g === k);
      const b = x.querySelector('[data-gr]'); if (b) { b.innerHTML = g === k ? ICO_SALIR : ICO_COMPLETA; b.title = rotuloGr(k, g === k); b.setAttribute('aria-label', b.title); }
    });
    if (!document.querySelector('.pl2')) return;
    document.body.style.overflow = g ? 'hidden' : '';
    const m = mapaActual; if (!m || !document.querySelector('.pl2 .pmapa #mapa')) return;
    setTimeout(() => { if (mapaActual !== m) return; m.invalidateSize(); if (!m.options.scrollWheelZoom) { if (g === 'mapa') m.scrollWheelZoom.enable(); else m.scrollWheelZoom.disable(); } }, 90);
  };

  // Exportar a Excel (CSV) la tabla de Estadísticas tal como se ve: mismas filas, columnas, orden y valores, con la fila de totales
  G.exportarEst = () => {
    const t = document.querySelector('.pest .estscroll table'); if (!t) return;
    const cel = v => { let x = String(v).replace(/[▲▼▸▾]/g, '').replace(/ · por (nombre|fecha)/, '').trim(); if (x === '—') x = ''; if (/^[=+\-@]/.test(x) && !/^-?\d/.test(x)) x = "'" + x; return /[";\r\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    // La columna de las barras no se exporta: el nombre de cada fila está en la columna oculta de al lado
    const filas = Array.from(t.rows).map(tr => Array.from(tr.cells).filter(c => !c.classList.contains('tdbar'))
      .map(c => cel(c.tagName === 'TH' && /^c:/.test(c.dataset.sord || c.dataset.isord || '') ? c.title.replace('Ordenar por ', '') : c.textContent)).join(';'));
    const p = G.periodo(), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + filas.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'estadisticas_' + (t.closest('[data-pleg="ires"]') ? 'incidencias' : t.closest('[data-pleg="jres"]') ? 'jornadas' : 'labores') + '_' + p[0] + (p.length > 1 ? '_' + p[p.length - 1] : '') + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // Datos, filtros y selección en la disposición del Panel
  function incidencias() {
    const s = S(), D = s.data;
    const tipos = Array.from(new Set(D.inc.map(i => i.tipo))).sort((a, b) => a.localeCompare(b, 'es'));
    const l = G.incFiltradas(), sels = G.incSeleccionadas(), sel = sels[0], multi = sels.length > 1, enSel = new Set(sels.map(i => i.id));
    const op = (v, t, a) => '<option value="' + esc(v) + '"' + (v === a ? ' selected' : '') + '>' + esc(t) + '</option>';
    const msg = s.incMsg ? '<div class="aviso ' + (s.incMsg.ok ? 'ok' : 'err') + '" role="status">' + esc(s.incMsg.t) + '</div>' : '';
    const barra = '<div class="barra fija">'
      + '<label class="campo"><span>Ordenar</span><select id="fOrden">' + Object.keys(ORDENES).map(k => op(k, ORDENES[k], s.orden)).join('') + '</select></label>'
      + filtrar([['Estado', 'fEst', op('', 'Todas', s.est) + op('Pendiente', 'Pendientes', s.est) + op('Resuelta', 'Resueltas', s.est), s.est],
        ['Tipo de incidencia', 'fTipo', op('', 'Todos', s.tipo) + tipos.map(t => op(t, t, s.tipo)).join(''), s.tipo],
        ['Operario', 'fEmp', op('', 'Todos', s.emp) + D.empleados.map(e => op(e, e, s.emp)).join(''), s.emp]])
      + buscador('fBuscar', s.q, 'Comentario, operario, nota…') + G.botonAct() + '</div>';
    // Ficha del listado: título, contador y, a la derecha, el icono para exportar a Excel
    // Casilla «todas»: marcada si están todas elegidas, a medias (indeterminada) si hay varias pero no todas
    const todas = l.length > 1 && sels.length === l.length;
    const estH = estadisticasInc(s, D);
    const ficha = cuerpo => '<details class="pleg card lis" data-pleg="ilis" style="flex:1.2 1 440px;min-width:0"' + ((s.plegadas || {}).ilis ? '' : ' open') + '><summary class="lcab">'
      + (l.length > 1 ? '<input type="checkbox" class="selc" id="chkTodas" title="Seleccionar todas" aria-label="Seleccionar todas las incidencias"' + (todas ? ' checked' : '') + ' data-ind="' + (multi && !todas ? 1 : 0) + '">' : '')
      + '<h2>Listado Incidencias</h2><span class="chip c-gr num" aria-label="' + l.length + ' incidencias">' + l.length + '</span><span style="flex:1"></span>'
      + '<button type="button" class="ico" id="bCsv"' + (l.length ? '' : ' disabled') + ' title="' + (sels.length > 1 ? 'Exportar a Excel las ' + sels.length + ' incidencias seleccionadas' : 'Exportar a Excel la incidencia seleccionada') + ', con su seguimiento" aria-label="Exportar a Excel las incidencias seleccionadas">' + ICO_EXP + '</button></summary><div class="plegc">' + cuerpo + '</div></details>';
    // Leyenda del mapa (la común): color de cada tipo del listado y qué indica el borde del triángulo
    const leyInc = G.leyendaMapa({ tipos: Array.from(new Set(l.map(i => i.tipo))).sort((a, b) => a.localeCompare(b, 'es')), estados: true });
    if (!l.length) return disposicion(barra + msg, leyInc, estH, ficha(vacio(D.inc.length ? 'Ninguna incidencia cumple los filtros.' : 'No hay incidencias en el periodo.')));

    // Tipo: el icono de la app de registro con su nombre corto debajo, siempre del mismo ancho (nombre completo al pasar el ratón)
    // El número (con el color del tipo) es el mismo que lleva su triángulo en el mapa
    // Casilla de cada fila: suma o quita esa incidencia de la selección (también Ctrl+clic; Mayús+clic elige un tramo)
    const item = (i, k) => '<div class="it clic' + (enSel.has(i.id) ? ' sel' : '') + (i.estado === 'Resuelta' ? ' res' : '') + '" data-inc="' + esc(i.id) + '"><input type="checkbox" class="selc" aria-label="Seleccionar la incidencia ' + (k + 1) + '"' + (enSel.has(i.id) ? ' checked' : '') + '><span class="nro num" style="background:' + G.colorTipo(i.tipo) + '" aria-label="Número ' + (k + 1) + ' en el mapa">' + (k + 1) + '</span><span class="tipoico" title="' + esc(i.tipo) + '"><img alt="" src="' + G.iconoTipo(i.tipo) + '"><b>' + esc(G.tipoCorto(i.tipo)) + '</b></span><div class="itx" style="flex:1;min-width:0"><div style="font-weight:700">' + esc(i.comentario || 'Sin comentario') + '</div><div class="sub">' + esc(i.nombre) + ' · ' + G.hhmm(i.t) + '</div></div>'
      // Iconos sencillos (sin número; el número, al pasar el ratón): adjuntos y seguimiento. Cada uno ocupa siempre su hueco para que las filas cuadren.
      + '<span class="mini">' + ((i.adjuntos || []).length ? '<i title="' + i.adjuntos.length + (i.adjuntos.length > 1 ? ' adjuntos' : ' adjunto') + '" aria-label="Con adjuntos">' + ICO_CLIP + '</i>' : '') + '</span>'
      + '<span class="mini">' + (G.apuntes(i) ? '<i title="' + G.apuntes(i) + (G.apuntes(i) > 1 ? ' apuntes' : ' apunte') + ' de seguimiento" aria-label="Con seguimiento">' + ICO_SEG + '</i>' : '') + '</span>'
      // Fecha de la incidencia en una caja del color de su estado (ámbar pendiente, verde resuelta)
      + '<span class="chip num ' + (i.estado === 'Resuelta' ? 'c-ok' : 'c-av') + '" title="' + esc(i.estado || 'Pendiente') + '">' + G.diaCorto(i.dia) + '</span></div>';
    // Cabecera de la ficha (la misma con una o varias elegidas), encima del mapa. Con varias: el título dice cuántas; operario, tipo,
    // fecha y estado se muestran si coinciden en todas (si no, cuántos operarios son y «Varias» fechas).
    // Después, los indicadores de la tabla de Estadísticas y en su orden (sin Adjuntos, que ya salen debajo del mapa), con el nombre
    // abreviado (entero al pasar el ratón) para que quepan en una fila: con varias, el total de las elegidas
    const uno = f => { const v = new Set(sels.map(f)); return v.size === 1 ? f(sel) : null; };
    const dato = (t, v, largo) => '<div' + (largo ? ' title="' + largo + '"' : '') + '><span class="sub">' + t + '</span><br><b class="num">' + v + '</b></div>';
    const resueltas = sels.filter(i => i.estado === 'Resuelta').length;
    const kpis = [['Incid.', sels.length, 'Incidencias'], ['Pend.', sels.length - resueltas, 'Pendientes'], ['Resuel.', resueltas, 'Resueltas'],
      ['Seguim.', sels.reduce((t, i) => t + G.apuntes(i), 0), 'Seguimiento']];
    const tipoC = uno(i => i.tipo), nombreC = uno(i => i.nombre), diaC = uno(i => i.dia), estC = uno(i => i.estado);
    const cabFicha = '<div>' + (tipoC || estC ? '<div class="barra" style="gap:8px">' + (tipoC ? '<span class="lbl">' + esc(tipoC) + '</span>' : '') + (estC ? chipEst(estC) : '') + '</div>' : '')
      // Título y, a su derecha, el botón para abrir la ubicación en Google Maps (solo con una incidencia con GPS)
      + '<div style="display:flex;align-items:center;gap:12px;margin-top:6px">' + (tipoC ? '<img class="icodet" alt="" src="' + G.iconoTipo(tipoC) + '">' : '') + '<h2 style="font-size:20px;flex:1;min-width:0">' + (multi ? sels.length + ' incidencias seleccionadas' : esc(sel.comentario || 'Sin comentario')) + '</h2>'
      + (!multi && sel.lat != null ? '<a class="ico gmaps" href="https://maps.google.com/?q=' + encodeURIComponent(sel.lat + ',' + sel.lon) + '" target="_blank" rel="noopener" title="Abrir en Google Maps" aria-label="Abrir en Google Maps">' + ICO_GMAPS + '</a>' : '') + '</div></div>'
      + '<div class="datos">' + dato('Operario', nombreC ? esc(nombreC) : new Set(sels.map(i => i.nombre)).size + ' operarios')
      + (multi ? dato('Fecha', diaC ? G.diaCorto(diaC) : 'Varias')
        : dato('Fecha', G.diaCorto(sel.dia) + ' · ' + G.hhmm(sel.t))
        + (sel.fechaEstado && !isNaN(new Date(sel.fechaEstado)) ? dato(sel.estado === 'Resuelta' ? 'Resuelta' : 'Cambio', G.diaCorto(G.dayKey(new Date(sel.fechaEstado))) + ' · ' + G.hhmm(new Date(sel.fechaEstado).getTime())) : ''))
      + kpis.map(k => dato(...k)).join('') + '</div>';
    // Adjuntos de la selección (de todas si hay varias): miniatura de las fotos (si Drive la da) e icono para vídeos y audios;
    // con varias, delante del icono va el número de su incidencia en el listado. Al pulsar se abren en el visor.
    const va = G.adjsSeleccion(), todosAdj = sels.flatMap(i => (i.adjuntos || []).map(a => ({ a, i, n: l.indexOf(i) + 1 })));
    const tesela = ({ a, i, n }) => {
      const k = va.indexOf(a), t = TIPO_ADJ[a.tipo] || 'Archivo', id = G.driveId(a.url);
      const img = a.tipo === 'foto' && id ? '<img alt="" loading="lazy" src="https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&amp;sz=w400" onerror="this.remove()">' : '';
      const nro = multi ? '<span class="adjn num" style="background:' + G.colorTipo(i.tipo) + '" aria-label="Incidencia ' + n + '">' + n + '</span>' : '';
      return k < 0 ? '<span class="adj sin" title="Este adjunto aún no tiene enlace en Drive">' + nro + (ICO_ADJ[a.tipo] || ICO_ADJ.foto) + '<span>' + t + ' (sin enlace)</span></span>'
        : '<button type="button" class="adj" data-adj="' + k + '" title="Ver ' + esc(a.nombre) + (multi ? ' (incidencia ' + n + ')' : '') + '">' + nro + (ICO_ADJ[a.tipo] || ICO_ADJ.foto) + img + '<span>' + t + '</span></button>';
    };
    // Seguimiento: historial «[DD/MM/AAAA] [Usuario] comentario» (una línea por comentario guardado), comentario nuevo y estado
    // Con varias elegidas, el comentario se añade a cada una y el estado elegido pasa a ser el de todas («Sin cambiar» si no coinciden)
    const clave = sels.map(i => i.id).join('|'), comun = new Set(sels.map(i => i.estado)).size === 1 ? sel.estado : '';
    const borr = s.borrador && s.borrador.id === clave ? s.borrador : { t: '', est: comun };
    const res = sel.estado === 'Resuelta', dis = s.guardando ? ' disabled' : '';
    const hist = String(sel.nota || '').split('\n').filter(x => x.trim()).map(x => {
      const m = x.match(/^\[(\d{2}\/\d{2}\/\d{4})\]\s*\[([^\]]*)\]\s*(.*)$/);
      return m ? '<li><span class="hq">[' + esc(m[1]) + '] [' + esc(m[2]) + ']</span> ' + esc(m[3]) + '</li>' : '<li>' + esc(x) + '</li>';
    }).join('');
    // Secciones plegables de la ficha (Adjuntos, Mapa, Seguimiento): abiertas por defecto; se recuerda cuáles se han plegado
    const plegable = (k, titulo, cuerpo) => '<details class="pleg" data-pleg="' + k + '"' + ((s.plegadas || {})[k] ? '' : ' open') + '><summary><h2>' + titulo + '</h2></summary><div class="plegc">' + cuerpo + '</div></details>';
    const seguimiento = plegable('seg', 'Seguimiento', '<div class="gestion">'
      + (multi ? '<span class="sub">El comentario se añadirá al seguimiento de <b>cada una de las ' + sels.length + ' incidencias</b>, y el estado que elijas será el de todas.</span>'
        : hist ? '<ol class="hist">' + hist + '</ol>' : '')
      + '<div class="segfila"><textarea id="incNota" data-id="' + esc(clave) + '" rows="2" maxlength="1000" aria-label="Comentario de seguimiento" placeholder="Añade un comentario: qué se ha hecho, quién se encarga…"' + dis + '>' + esc(borr.t) + '</textarea>'
      // Estado: dos botones a la derecha del texto; el activo se destaca y al pulsar el otro cambia (se guarda con «Actualizar»)
      + '<div class="segest" role="group" aria-label="Estado"><input type="hidden" id="incEstado" data-id="' + esc(clave) + '" value="' + esc(borr.est) + '">'
      + ['Pendiente', 'Resuelta'].map(v => '<button type="button" class="estb ' + (v === 'Resuelta' ? 'r' : 'p') + (borr.est === v ? ' on' : '') + '" data-est="' + v + '" aria-pressed="' + (borr.est === v) + '"' + dis + '>' + v + '</button>').join('') + '</div></div>'
      + '<div class="barra"><span style="flex:1"></span>' + (s.guardando ? '<span class="sub" id="segProg">' + esc(typeof s.guardando === 'string' ? s.guardando : 'Guardando…') + '</span>' : '')
      + '<button type="button" class="btn pri" id="bSeg" data-id="' + esc(clave) + '"' + dis + '>' + (multi ? 'Actualizar las ' + sels.length : 'Actualizar') + '</button></div></div>');
    // Adjuntos en carrusel (una fila que se desliza, con ‹ › si no caben)
    const secAdj = plegable('adj', 'Adjuntos' + (todosAdj.length ? ' <span class="chip c-gr num">' + todosAdj.length + '</span>' : ''),
      todosAdj.length ? '<div class="carr"><button type="button" class="carrb" data-carr="-1" aria-label="Adjuntos anteriores" hidden>‹</button><div class="adjs">' + todosAdj.map(tesela).join('') + '</div><button type="button" class="carrb" data-carr="1" aria-label="Más adjuntos" hidden>›</button></div>' : '<span class="sub">Sin adjuntos.</span>');
    // La cabecera de la ficha va encima del mapa y, debajo, Adjuntos y Seguimiento
    return disposicion(barra + msg, leyInc, estH, ficha('<div class="lista larga">' + l.map(item).join('') + '</div>'), cabFicha, secAdj + seguimiento);
  }

  // Mapa pequeño del detalle: la incidencia elegida y, más pequeñas, las demás del listado (al pulsarlas se eligen)
  // Triángulo de la incidencia: color de su tipo, su número del listado y borde blanco si está pendiente o negro si está resuelta
  // (las elegidas, más grandes y con un halo lima)
  function triSvg(c, borde, w) { return '<svg width="' + w + '" height="' + Math.round(w * .92) + '" viewBox="0 0 30 28" aria-hidden="true"><path d="M15 2 L28.5 25.5 H1.5 Z" fill="' + c + '" stroke="' + borde + '" stroke-width="3" stroke-linejoin="round"/></svg>'; }
  const triangulo = (i, n, elegida) => {
    const w = elegida ? 40 : 30, h = Math.round(w * .92), c = G.colorTipo(i.tipo), fs = String(n).length > 2 ? 8 : String(n).length > 1 ? 10 : 12;
    return L.divIcon({ className: 'mk tri' + (elegida ? ' sel' : ''), iconSize: [w, h], iconAnchor: [w / 2, h - 2],
      html: '<svg width="' + w + '" height="' + h + '" viewBox="0 0 30 28" aria-hidden="true"><path d="M15 2 L28.5 25.5 H1.5 Z" fill="' + c + '" stroke="' + (i.estado === 'Resuelta' ? '#111' : '#fff') + '" stroke-width="' + (elegida ? 3 : 2.2) + '" stroke-linejoin="round"/><text x="15" y="22" text-anchor="middle" font-size="' + fs + '" font-weight="800" fill="#fff" font-family="Figtree,system-ui,sans-serif">' + n + '</text></svg>' });
  };
  const ICO_GMAPS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  function miniMapa() {
    const el = document.getElementById('mapa'), l = G.incFiltradas(), sels = G.incSeleccionadas().filter(i => i.lat != null), sel = sels[0];
    if (!el || (!sel && !el.closest('.pl2'))) return; // en «Panel» el mapa se ve siempre
    const enSel = new Set(sels.map(i => i.id));
    G.destruirMapa();
    if (el.closest("details:not([open])")) return; // Sección «Mapa» plegada: se pinta al desplegarla
    // Ver todo: todas las incidencias listadas con ubicación. Polígono: elige las del listado cuya posición cae dentro
    const m = mapaBase(el, { rueda: false, titTodo: 'Ver en el mapa todo lo listado', puntos: () => G.incFiltradas().filter(i => i.lat != null).map(i => [i.lat, i.lon]),
      seleccion: () => sels.map(i => [i.lat, i.lon]),
      lazo:poli => { const ids = G.incFiltradas().filter(i => i.lat != null && dentro([i.lat, i.lon], poli)).map(i => i.id); if (ids.length) { S().incSels = ids; S().incAncla = null; G.render(); } return ids.length; } });
    // Cada incidencia con su número del listado (mismo orden y filtros)
    // Las elegidas, grandes y con borde lima; las demás, pequeñas y atenuadas (clic: elegir solo esa; Ctrl/Mayús+clic: sumarla)
    l.forEach((i, k) => {
      if (i.lat == null || enSel.has(i.id)) return;
      L.marker([i.lat, i.lon], { icon: triangulo(i, k + 1, false), opacity: sels.length > 1 ? .6 : 1 })
        .bindTooltip((k + 1) + '. ' + esc(i.tipo) + ' · ' + esc(i.nombre) + ' · ' + G.diaCorto(i.dia))
        .on('click', e => { const o = e.originalEvent || {}; G.elegirInc(i.id, o.ctrlKey || o.metaKey || o.shiftKey); }).addTo(m);
    });
    if (sels.length === 1 && sel && sel.precision && sel.precision <= 200) L.circle([sel.lat, sel.lon], { radius: sel.precision, color: G.colorTipo(sel.tipo), weight: 1, fillOpacity: .15, interactive: false }).addTo(m);
    sels.forEach(i => {
      const k = l.indexOf(i) + 1;
      L.marker([i.lat, i.lon], { zIndexOffset: 1000, icon: triangulo(i, k, true) }).bindTooltip(k + '. ' + esc(i.tipo) + ' · ' + esc(i.nombre)).addTo(m);
    });
    if (!encuadrar(m, sels.map(i => [i.lat, i.lon])) && !encuadrar(m, l.filter(i => i.lat != null).map(i => [i.lat, i.lon]))) m.setView(BASE, 15);
    setTimeout(() => { if (mapaActual === m) m.invalidateSize(); }, 80);
  }

  // Visor de adjuntos dentro del panel (vista previa de Drive). Flechas o ‹ › para pasar; Escape o ✕ para cerrar.
  let visor = null;
  function cerrarVisor() { if (visor) { visor.el.remove(); visor = null; document.body.style.overflow = ''; } }
  // Carrusel de adjuntos: las flechas solo aparecen si hay más adjuntos de los que caben a cada lado
  G.carrusel = paso => {
    const c = document.querySelector('.carr'); if (!c) return;
    const a = c.querySelector('.adjs'), [ant, sig] = c.querySelectorAll('.carrb');
    if (paso) { a.scrollBy({ left: paso * Math.max(120, a.clientWidth * .8), behavior: 'smooth' }); return; }
    const flechas = () => { ant.hidden = a.scrollLeft <= 2; sig.hidden = a.scrollLeft + a.clientWidth >= a.scrollWidth - 2; };
    a.addEventListener('scroll', flechas, { passive: true }); flechas();
  };
  function pintarVisor() {
    const a = visor.lista[visor.k], id = G.driveId(a.url), u = G.urlSegura(a.url), n = visor.lista.length;
    visor.el.querySelector('.vt').textContent = (TIPO_ADJ[a.tipo] || 'Archivo') + ' · ' + a.nombre + (n > 1 ? '  (' + (visor.k + 1) + ' de ' + n + ')' : '');
    visor.el.querySelector('.vdrive').href = u || '#'; visor.el.querySelector('.vdrive').hidden = !u;
    visor.el.querySelectorAll('.vnav').forEach(b => { b.hidden = n < 2; });
    visor.el.querySelector('.vmarco').innerHTML = esDemo(a) ? '<div class="vdemo">' + (ICO_ADJ[a.tipo] || ICO_ADJ.foto) + '<b>' + esc(TIPO_ADJ[a.tipo] || 'Archivo') + ' de ejemplo</b><span>' + esc(a.nombre) + '</span><span class="sub" style="color:#cfe0cf">En el modo demostración no hay archivos reales.</span></div>' : id ? '<iframe title="' + esc(a.nombre) + '" src="https://drive.google.com/file/d/' + encodeURIComponent(id) + '/preview" allow="autoplay; fullscreen" allowfullscreen></iframe>'
      : '<div class="vacio" style="color:#fff">No se puede mostrar aquí. Usa «Abrir en Drive».</div>';
  }
  G.abrirVisor = k => {
    const lista = G.adjsSeleccion(); if (!lista[k]) return;
    cerrarVisor();
    const el = document.createElement('div'); el.className = 'visor'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Adjuntos de la incidencia');
    el.innerHTML = '<div class="vcab"><span class="vt"></span><a class="btn vdrive" target="_blank" rel="noopener">Abrir en Drive</a><button type="button" class="btn vx" aria-label="Cerrar">✕</button></div>'
      + '<div class="vcuerpo"><button type="button" class="vnav" data-paso="-1" aria-label="Anterior">‹</button><div class="vmarco"></div><button type="button" class="vnav" data-paso="1" aria-label="Siguiente">›</button></div>';
    el.addEventListener('click', e => {
      const b = e.target.closest('.vx,.vnav');
      if (b && b.classList.contains('vx')) cerrarVisor();
      else if (b) { visor.k = (visor.k + Number(b.dataset.paso) + visor.lista.length) % visor.lista.length; pintarVisor(); }
      else if (e.target === el || e.target.classList.contains('vcuerpo')) cerrarVisor();
    });
    document.body.appendChild(el); document.body.style.overflow = 'hidden';
    visor = { el, lista, k }; pintarVisor(); el.querySelector('.vx').focus();
  };
  document.addEventListener('keydown', e => {
    if (!visor) return;
    if (e.key === 'Escape') cerrarVisor();
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && visor.lista.length > 1) { visor.k = (visor.k + (e.key === 'ArrowRight' ? 1 : -1) + visor.lista.length) % visor.lista.length; pintarVisor(); }
  });

  // Exportar a Excel (CSV): solo las incidencias seleccionadas en el listado, en su orden, con todo su seguimiento
  // (cada apunte «[DD/MM/AAAA] [Usuario] comentario» en una línea de la misma celda, tal como se guarda en el Registro central)
  G.exportarInc = () => {
    const todas = G.incFiltradas(), l = G.incSeleccionadas(), p = G.periodo();
    const cel = v => { let t = String(v == null ? '' : v); if (/^[=+\-@]/.test(t) && !/^-?\d/.test(t)) t = "'" + t; return /[";\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const dec = n => n == null ? '' : String(n).replace('.', ',');
    const apuntes = i => String(i.nota || '').split('\n').map(x => x.trim()).filter(Boolean);
    const cambio = i => i.fechaEstado && !isNaN(new Date(i.fechaEstado)) ? G.dayKey(new Date(i.fechaEstado)).split('-').reverse().join('/') + ' ' + G.hhmm(new Date(i.fechaEstado).getTime()) : '';
    const cab = ['Nº', 'Fecha', 'Hora', 'Empleado', 'Tipo', 'Comentario', 'Estado', 'Último cambio de seguimiento', 'Nº apuntes de seguimiento', 'Seguimiento', 'Latitud', 'Longitud', 'Precisión (m)', 'Ver en mapa', 'Adjuntos', 'Enlaces adjuntos'];
    const filas = l.map(i => [todas.indexOf(i) + 1, i.dia.split('-').reverse().join('/'), G.hhmm(i.t), i.nombre, i.tipo, i.comentario, i.estado, cambio(i), apuntes(i).length, apuntes(i).join('\n'), dec(i.lat), dec(i.lon), dec(i.precision),
      i.lat != null ? 'https://maps.google.com/?q=' + i.lat + ',' + i.lon : '', (i.adjuntos || []).map(a => a.nombre).join('\n'), (i.adjuntos || []).map(a => G.urlSegura(a.url)).filter(Boolean).join('\n')]);
    const txt = '﻿' + [cab].concat(filas).map(f => f.map(cel).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
    a.download = 'incidencias_' + p[0] + (p.length > 1 ? '_' + p[p.length - 1] : '') + (l.length === 1 ? '_' + l[0].nombre.replace(/[^\wÀ-ÿ-]+/g, '-') + '_' + G.hhmm(l[0].t).replace(':', 'h') : '_' + l.length + '-seleccionadas') + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  /* ---------- Labores ---------- */
  // Registros de labor (sin «Inicio Jornada» ni pausas) que pasan los filtros (operario, labor y texto buscado), en el orden elegido
  const ORDENES_LAB = { fecha: 'Fecha', operario: 'Operario', labor: 'Labor', duracion: 'Duración', distancia: 'Distancia', superficie: 'Superficie' };
  G.labFiltradas = () => {
    const s = S(), q = normal(s.lq).trim(), es = (a, b) => String(a || '').localeCompare(String(b || ''), 'es');
    const l = s.data.acts.filter(a => !a.L.jornada && !a.L.pausa && (!s.emp || a.nombre === s.emp) && (!s.lab || a.L.k === s.lab)
      && (!q || normal([a.nombre, a.actividad, a.L.n, a.estado].join(' ')).includes(q)));
    // La más reciente primero; con otro criterio, dentro de cada grupo también la más reciente
    const cmp = { operario: (a, b) => es(a.nombre, b.nombre), labor: (a, b) => es(a.L.n, b.L.n), duracion: (a, b) => b.trab - a.trab,
      distancia: (a, b) => (b.km || 0) - (a.km || 0), superficie: (a, b) => (b.ha || 0) - (a.ha || 0) }[s.lorden];
    return l.sort((a, b) => (cmp ? cmp(a, b) : 0) || b.t - a.t);
  };
  // Selección (una o varias filas), igual que en Incidencias
  G.labSeleccionadas = () => { const l = G.labFiltradas(), q = S().labSels || []; const v = l.filter(a => q.includes(a.id)); return v.length ? v : l.slice(0, 1); };
  const chipLab = a => /paus/i.test(a.estado) ? '<span class="chip c-av">En pausa</span>' : /curso/i.test(a.estado) ? '<span class="chip c-ok">En curso</span>' : '<span class="chip c-gr">Cerrada</span>';
  // Horario inicio–fin; si la labor no está cerrada (en curso o en pausa), el fin es «--»
  const horario = a => G.hhmm(a.t) + ' – ' + (/curso|paus/i.test(a.estado) ? '--' : G.hhmm(a.fin));
  // Icono de la labor con su nombre corto debajo (como el tipo en Incidencias)
  const icoLab = L => '<span class="tipoico" title="' + esc(L.n) + '"><img alt="" src="' + G.iconoLabor(L) + '"><b>' + esc(G.laborCorta(L)) + '</b></span>';

  // Datos, filtros y selección en la disposición del Panel
  function labores() {
    const s = S(), D = s.data, pl = s.plegadas || {};
    const plegable = (k, titulo, cuerpo, clase) => '<details class="pleg' + (clase ? ' ' + clase : '') + '" data-pleg="' + k + '"' + (pl[k] ? '' : ' open') + '><summary><h2>' + titulo + '</h2></summary><div class="plegc">' + cuerpo + '</div></details>';
    const op = (v, t, a) => '<option value="' + esc(v) + '"' + (v === a ? ' selected' : '') + '>' + esc(t) + '</option>';
    const opsLab = G.LABORES.filter(x => !x.pausa);
    const barra = '<div class="barra fija">'
      + '<label class="campo"><span>Ordenar</span><select id="fLOrden">' + Object.keys(ORDENES_LAB).map(k => op(k, ORDENES_LAB[k], s.lorden)).join('') + '</select></label>'
      + filtrar([['Labor', 'fLab', op('', 'Todas', s.lab) + opsLab.map(x => op(x.k, x.n, s.lab)).join(''), s.lab],
        ['Operario', 'fEmp', op('', 'Todos', s.emp) + D.empleados.map(e => op(e, e, s.emp)).join(''), s.emp]])
      + buscador('fBuscarL', s.lq, 'Operario, labor…') + G.botonAct() + '</div>';

    // Estadísticas (plegable, justo debajo de los filtros, encima del listado). El selector Labores/Operarios cambia las dos partes:
    // a la derecha, «Quién ha hecho qué» (filas labores, columnas operarios) o «Qué ha hecho quién» (al revés); primero Duración,
    // Distancia, Superficie, Velocidad y Labores. Al pulsar el nombre de una columna se ordena por ella (mayor a menor; otra vez, al revés),
    // y las barras de la izquierda siguen ese orden y muestran el % del total de esa columna. Al pulsar una barra se filtra esa
    // labor (u operario); al pulsar una celda, ese operario en esa labor. Respeta los filtros de Operario y Labor.
    const f = { emp: s.emp, lab: s.lab }, labs = horasPorLabor(D, f), porEmp = s.svis === 'emp';
    const emps = Array.from(new Set(D.acts.filter(a => !a.L.jornada && !a.L.pausa && (!f.emp || a.nombre === f.emp)).map(a => a.nombre))).sort((a, b) => a.localeCompare(b, 'es'));
    const cacheSeg = {};
    const seg = (e, k) => cacheSeg[e + '|' + k] || (cacheSeg[e + '|' + k] = D.acts.filter(a => a.nombre === e && a.L.k === k && !a.L.jornada && !a.L.pausa)
      .reduce((x, a) => { x.min += a.trab; x.km += a.km || 0; x.ha += a.ha || 0; x.n++; return x; }, { min: 0, km: 0, ha: 0, n: 0 }));
    // KPI de las celdas operario × labor (selector «KPI | %»): Duración, Distancia, Superficie o Labores
    const KC = ['min', 'km', 'ha', 'n'].includes(s.skpi) ? s.skpi : 'min';
    // Totales por operario (con los mismos filtros que los de por labor)
    const ops = emps.map(e => D.acts.filter(a => a.nombre === e && !a.L.jornada && !a.L.pausa && (!f.lab || a.L.k === f.lab))
      .reduce((x, a) => { x.min += a.trab; x.km += a.km || 0; x.ha += a.ha || 0; x.n++; return x; }, { e, min: 0, km: 0, ha: 0, n: 0 })).filter(x => x.n);
    const hrs = m => G.fmtNum(m / 60, 1) + ' h';
    // Filas y columnas según la vista; cada fila sabe su valor en cada columna (para ordenar y para las barras)
    const filas = porEmp ? ops.map(x => Object.assign({ id: x.e, nombre: x.e }, x)) : labs.map(x => Object.assign({ id: x.L.k, nombre: x.L.n }, x));
    const cols = porEmp ? labs.map(x => ({ k: 'c:' + x.L.k, L: x.L })) : emps.map(e => ({ k: 'c:' + e, e }));
    const valCol = (r, k) => (porEmp ? seg(r.id, k.slice(2)) : seg(k.slice(2), r.id))[KC];
    const METR = { min: 'Duración', km: 'Distancia', ha: 'Superficie', n: 'Labores' };
    // Columnas fijas de la tabla, en el mismo orden que los datos de la ficha. La velocidad (distancia / duración) es solo columna:
    // no se suma, así que no está entre los KPI de las celdas y las barras
    const FIJAS = { min: 'Duración', km: 'Distancia', ha: 'Superficie', vel: 'Velocidad', n: 'Labores' };
    const velDe = x => x.min && x.km ? x.km / (x.min / 60) : 0, fmtVel = v => v ? G.fmtNum(v, 1) + ' km/h' : '—';
    // Además de las columnas, se ordena por el nombre de la fila o por el registro más reciente (selector «Ordenar» del listado)
    const OTROS = { nombre: 'nombre', fecha: 'fecha' };
    let ord = s.sord || { k: 'min', dir: -1 }; if (!FIJAS[ord.k] && !OTROS[ord.k] && !cols.some(c => c.k === ord.k)) ord = { k: 'min', dir: -1 };
    const ultima = r => Math.max(...D.acts.filter(a => !a.L.jornada && !a.L.pausa && (porEmp ? a.nombre === r.id && (!f.lab || a.L.k === f.lab) : a.L.k === r.id && (!f.emp || a.nombre === f.emp))).map(a => +a.t));
    const val = r => ord.k === 'vel' ? velDe(r) : METR[ord.k] ? r[ord.k] : ord.k === 'fecha' ? ultima(r) : valCol(r, ord.k);
    filas.sort((a, b) => (ord.k === 'nombre' ? a.nombre.localeCompare(b.nombre, 'es') : val(a) - val(b)) * ord.dir || b.min - a.min || a.nombre.localeCompare(b.nombre, 'es'));
    const marca = OTROS[ord.k] ? ' · por ' + OTROS[ord.k] + ' ' + (ord.dir < 0 ? '▼' : '▲') : '';
    const fmtVal = (k, v) => k === 'km' ? G.fmtNum(v, 1) + ' km' : k === 'ha' ? G.fmtNum(v, 1) + ' ha' : k === 'n' ? v + (v === 1 ? ' labor' : ' labores') : hrs(v);
    const nomKC = METR[KC].toLowerCase();
    // Barras apiladas: cada barra (labor u operario) se reparte en tramos según la columna elegida. Por labor, un tramo por operario
    // en tonos del color de la labor; por operario, un tramo por labor con su color. Al pasar el ratón por un tramo, un globo con
    // el operario, la labor y lo dedicado. Al final de la barra, el % frente a las demás y el total de esa columna.
    const enPct = s.sval === 'p';
    // La gráfica de barras sigue el selector «KPI | %»: cada barra mide el KPI elegido (si se ordena por la columna de un operario,
    // o de un tipo o labor, solo esa parte); con «%», todas las barras llenas, repartidas en % de su fila
    const mk = KC, soloCol = ord.k.startsWith('c:') ? ord.k.slice(2) : null, vb = r => soloCol ? valCol(r, ord.k) : r[KC];
    const nomCol = !soloCol ? nomKC : (porEmp ? nomKC + ' en ' + esc(cols.find(c => c.k === ord.k).L.n) : nomKC + ' de ' + esc(ord.k.slice(2)));
    const total = filas.reduce((t, r) => t + vb(r), 0) || 1;
    const pct = v => { const p = v / total * 100; return (p > 0 && p < 1 ? '<1' : G.fmtNum(p, 0)) + ' %'; };
    const tono = (hex, t) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex; const n = parseInt(m[1], 16);
      return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map(c => Math.round(c + (255 - c) * t)).join(',') + ')'; };
    const globo = (e, Ln, x) => esc(e) + ' · ' + esc(Ln) + '\nDuración: ' + hrs(x.min) + (mk !== 'min' ? '\n' + METR[mk] + ': ' + fmtVal(mk, x[mk]) : '');
    const barras = filas.map(r => {
      const on = porEmp ? s.emp === r.id : s.lab === r.id, v = vb(r);
      let partes = porEmp
        ? labs.filter(y => !soloCol || y.L.k === soloCol).map(y => ({ x: seg(r.id, y.L.k), e: r.id, L: y.L }))
        : emps.filter(e => !soloCol || e === soloCol).map(e => ({ x: seg(e, r.id), e, L: r.L }));
      partes = partes.filter(p => p.x[mk] > 0).sort((a, b) => b.x[mk] - a.x[mk]);
      const tramos = partes.map((p, i) => '<span class="sg" data-tip="' + globo(p.e, p.L.n, p.x) + '" style="flex:' + p.x[mk] + ' 1 0;background:'
        + (porEmp ? p.L.c : tono(r.L.c, partes.length > 1 ? i / (partes.length - 1) * .6 : 0)) + '"></span>').join('');
      return '<button type="button" class="barlab' + (on ? ' on' : '') + '" ' + (porEmp ? 'data-femp' : 'data-flab') + '="' + esc(r.id) + '" aria-label="' + (on ? 'Quitar el filtro de ' : 'Ver solo ') + esc(r.nombre) + '">'
        + (porEmp ? '<span class="avop" aria-hidden="true">' + esc(r.nombre.charAt(0).toUpperCase()) + '</span>' : '<img alt="" src="' + G.iconoLabor(r.L) + '">')
        + '<span class="bl"><span class="bn"><b>' + esc(r.nombre) + '</b><span class="num">' + pct(v) + ' · ' + fmtVal(mk, v) + '</span></span>'
        + '<span class="bar apil"><i style="width:' + (v ? (enPct ? 100 : Math.max(1.5, v / total * 100)) : 0) + '%">' + tramos + '</i></span></span></button>'; }); // una por fila: a la izquierda de la tabla y, en el móvil, en su primera columna
    // Celdas operario × labor: el KPI elegido en valor absoluto («KPI») o en % del total de su fila para ese KPI («%»); el color de fondo sigue la misma medida
    const maxCel = Math.max(1e-9, ...labs.flatMap(x => emps.map(e => seg(e, x.L.k)[KC])));
    const fmtCel = v => KC === 'n' ? String(v) : fmtVal(KC, v);
    const calor = (m, max) => m ? 'background:rgba(31,93,28,' + (0.08 + 0.55 * m / max).toFixed(2) + ');' + (m / max > .6 ? 'color:#fff;' : '') : '';
    const celda = (e, L, totFila) => { const m = seg(e, L.k)[KC], on = s.emp === e && s.lab === L.k, p = totFila ? m / totFila * 100 : 0;
      return '<td class="r' + (m ? ' clic' : '') + (on ? ' on' : '') + '" style="' + (enPct ? calor(p, 100) : calor(m, maxCel)) + '"' + (m ? ' data-fcel="' + esc(e) + '|' + L.k + '" title="' + (on ? 'Quitar el filtro' : 'Ver solo ' + esc(e) + ' · ' + esc(L.n)) + ' · ' + METR[KC] + ' ' + fmtCel(m) + ' (' + G.fmtNum(p, 0) + ' % de la fila)"' : '') + '>'
        + (m ? (enPct ? (p > 0 && p < 1 ? '<1' : G.fmtNum(p, 0)) + ' %' : fmtCel(m)) : '—') + '</td>'; };
    // Cabecera que ordena: la flecha indica la columna elegida y el sentido (▼ de mayor a menor, ▲ al revés)
    const th = (k, contenido, tit) => { const on = ord.k === k; return '<th class="r ord' + (on ? ' on' : '') + '" data-sord="' + esc(k) + '" title="Ordenar por ' + esc(tit) + '" aria-sort="' + (on ? (ord.dir < 0 ? 'descending' : 'ascending') : 'none') + '">' + contenido + '<i class="fl">' + (on ? (ord.dir < 0 ? '▼' : '▲') : '') + '</i></th>'; };
    // Fila de totales: la suma de cada columna (con «%», las de operario o labor, en % del total de la fila, como las demás)
    const tot = filas.reduce((x, r) => { x.min += r.min; x.km += r.km; x.ha += r.ha; x.n += r.n; return x; }, { min: 0, km: 0, ha: 0, n: 0 });
    const celdaTot = c => { const m = filas.reduce((a, r) => a + valCol(r, c.k), 0), p = tot[KC] ? m / tot[KC] * 100 : 0;
      return '<td class="r">' + (m ? (enPct ? (p > 0 && p < 1 ? '<1' : G.fmtNum(p, 0)) + ' %' : fmtCel(m)) : '—') + '</td>'; };
    const pie = '<tfoot><tr><td class="tdbar">Total</td><td class="tdnom">Total</td><td class="r">' + hrs(tot.min) + '</td><td class="r">' + G.fmtNum(tot.km, 1) + ' km</td><td class="r">' + G.fmtNum(tot.ha, 1) + ' ha</td><td class="r">' + fmtVel(velDe(tot)) + '</td><td class="r">' + tot.n + '</td>' + cols.map(celdaTot).join('') + '</tr></tfoot>';
    const tabla = '<div class="estscroll"><table class="t calor"><thead><tr><th class="tdbar">' + (porEmp ? 'Operario' : 'Labor') + ' · % de ' + nomCol + marca + '</th><th class="tdnom">' + (porEmp ? 'Operario' : 'Labor') + marca + '</th>'
      + Object.keys(FIJAS).map(k => th(k, FIJAS[k], FIJAS[k].toLowerCase())).join('')
      + cols.map(c => porEmp ? th(c.k, '<span class="tdlab"><img alt="" src="' + G.iconoLabor(c.L) + '">' + esc(G.laborCorta(c.L)) + '</span>', c.L.n) : th(c.k, esc(c.e), c.e)).join('') + '</tr></thead><tbody>'
      + filas.map((r, i) => '<tr><td class="tdbar">' + barras[i] + '</td><td class="tdnom">' + (porEmp ? '<b>' + esc(r.nombre) + '</b>' : '<span class="tdlab"><img alt="" src="' + G.iconoLabor(r.L) + '"><b>' + esc(r.nombre) + '</b></span>') + '</td>'
        + '<td class="r"><b>' + hrs(r.min) + '</b></td><td class="r">' + G.fmtNum(r.km, 1) + ' km</td><td class="r">' + G.fmtNum(r.ha, 1) + ' ha</td><td class="r">' + fmtVel(velDe(r)) + '</td><td class="r">' + r.n + '</td>'
        + cols.map(c => porEmp ? celda(r.id, c.L, r[KC]) : celda(c.e, r.L, r[KC])).join('') + '</tr>').join('')
      + '</tbody>' + pie + '</table></div>';
    const selVis = '<div class="seg svis" role="group" aria-label="Ver por">' + [['lab', 'Labor'], ['emp', 'Operario']].map(([k, t]) => '<button type="button" data-svis="' + k + '" class="' + ((porEmp ? 'emp' : 'lab') === k ? 'on' : '') + '" aria-pressed="' + ((porEmp ? 'emp' : 'lab') === k) + '">' + t + '</button>').join('') + '</div>';
    const selVal = selKpi('fSkpi', 'data-sval', METR, KC, enPct);
    const resumenH = labs.length ? plegable('lres', 'Estadísticas', cuerpoEst((porEmp ? 'Por operario' : 'Por labor') + ' · % de ' + nomCol, barras, 'Distribución de ' + (KC === 'n' ? 'las labores' : 'la ' + nomKC) + ' por ' + (porEmp ? 'labor' : 'jornalero'), selVal + selVis, tabla), 'card') : '';

    const l = G.labFiltradas(), sels = G.labSeleccionadas(), sel = sels[0], multi = sels.length > 1, enSel = new Set(sels.map(a => a.id));
    const todas = l.length > 1 && sels.length === l.length;
    const ficha = cuerpo => '<details class="pleg card lis" data-pleg="llis" style="flex:1.2 1 440px;min-width:0"' + (pl.llis ? '' : ' open') + '><summary class="lcab">'
      + (l.length > 1 ? '<input type="checkbox" class="selc" id="chkTodasL" title="Seleccionar todos" aria-label="Seleccionar todos los registros"' + (todas ? ' checked' : '') + ' data-ind="' + (multi && !todas ? 1 : 0) + '">' : '')
      + '<h2>Listado Labores</h2><span class="chip c-gr num" aria-label="' + l.length + ' registros">' + l.length + '</span><span style="flex:1"></span>'
      + '<button type="button" class="ico" id="bCsvL"' + (l.length ? '' : ' disabled') + ' title="' + (multi ? 'Exportar a Excel los ' + sels.length + ' registros seleccionados' : 'Exportar a Excel el registro seleccionado') + '" aria-label="Exportar a Excel los registros seleccionados">' + ICO_EXP + '</button></summary><div class="plegc">' + cuerpo + '</div></details>';
    if (!D.acts.some(a => !a.L.jornada && !a.L.pausa)) return vacio('No hay labores registradas en el periodo.');
    const leyenda = G.leyendaMapa({ labores: Array.from(new Map(l.map(a => [a.L.k, a.L])).values()), pins: true });
    const enPanel = (lista, cab) => disposicion(barra, leyenda, resumenH, ficha(lista), cab);
    if (!l.length) return enPanel(vacio('Ningún registro cumple los filtros.'));

    // Fila: casilla, número (con el color de la labor, el mismo que su recorrido en el mapa), icono de la labor, operario y horario,
    // fecha, horario inicio–fin y duración; bajo el operario, distancia · superficie · velocidad
    const item = (a, k) => { const vel = a.trab && a.km ? a.km / (a.trab / 60) : 0;
      return '<div class="it clic' + (enSel.has(a.id) ? ' sel' : '') + '" data-lab="' + esc(a.id) + '"><input type="checkbox" class="selc" aria-label="Seleccionar el registro ' + (k + 1) + '"' + (enSel.has(a.id) ? ' checked' : '') + '>'
      + '<span class="nro num" style="background:' + a.L.c + '">' + (k + 1) + '</span>' + icoLab(a.L)
      + '<div class="itx" style="flex:1;min-width:0"><div style="font-weight:700">' + esc(a.nombre) + ' · ' + esc(a.L.n) + '</div><div class="sub num">'
      + [a.km ? G.fmtNum(a.km, 2) + ' km' : '— km', a.ha ? G.fmtNum(a.ha, 2) + ' ha' : '— ha', vel ? G.fmtNum(vel, 1) + ' km/h' : '— km/h'].map(t => '<span class="nw">' + t + '</span>').join(' · ') + '</div></div>'
      + '<span class="lfh num" title="Fecha y horario inicio–fin"><b>' + G.diaCorto(a.dia) + '</b><span>' + horario(a) + '</span></span>'
      + '<span class="chip c-gr num" title="Duración">' + G.fmtMin(a.trab) + '</span></div>'; };

    // Ficha de detalle: con varios registros, los datos comunes o «Varios/Varias» y las sumas
    const uno = fn => { const v = new Set(sels.map(fn)); return v.size === 1 ? fn(sel) : null; };
    const labC = uno(a => a.L.k) ? sel.L : null, nomC = uno(a => a.nombre), diaC = uno(a => a.dia), estC = uno(a => chipLab(a));
    // Con varios operarios elegidos, cuántos son
    const nOps = new Set(sels.map(a => a.nombre)).size;
    const suma = fn => sels.reduce((t, a) => t + (fn(a) || 0), 0);
    const trab = suma(a => a.trab), km = suma(a => a.km), ha = suma(a => a.ha), vel = trab ? km / (trab / 60) : 0;
    const dato = (t, v) => '<div><span class="sub">' + t + '</span><br><b class="num">' + v + '</b></div>';
    // Cabecera de la ficha, encima del mapa: etiqueta y estado, título y datos
    const cabFicha = '<div>' +(labC || estC ? '<div class="barra" style="gap:8px">' + (labC ? '<span class="lbl">' + esc(labC.n) + '</span>' : '') + (estC || '') + '</div>' : '')
      + '<div style="display:flex;align-items:center;gap:12px;margin-top:6px">' + (labC ? '<img class="icodet" alt="" src="' + G.iconoLabor(labC) + '">' : '')
      + '<h2 style="font-size:20px;flex:1;min-width:0">' + (multi ? sels.length + ' registros seleccionados' : esc(sel.nombre) + ' · ' + esc(sel.L.n)) + '</h2></div></div>'
      // Datos bajo el título, como en Incidencias: operario, fecha, horario, duración, distancia, superficie y velocidad
      + '<div class="datos">' + dato('Operario', nomC ? esc(nomC) : nOps + ' operarios') + dato('Fecha', diaC ? G.diaCorto(diaC) : 'Varias')
        + dato('Horario', multi ? 'Varios' : horario(sel)) + dato('Duración', G.fmtMin(trab))
        + dato('Distancia', G.fmtNum(km, 2) + ' km') + dato('Superficie', G.fmtNum(ha, 2) + ' ha') + dato('Velocidad', vel ? G.fmtNum(vel, 1) + ' km/h' : '—') + dato('Labores', sels.length) + '</div>';
    return enPanel('<div class="lista larga">' + l.map(item).join('') + '</div>', cabFicha);
  }

  // Mapa del detalle de Labores: los recorridos elegidos, gruesos y con su inicio y fin; los demás del listado, finos y atenuados
  // (clic: elegir solo ese; Ctrl/Mayús+clic: sumarlo). Encuadra lo elegido.
  function mapaLab() {
    const el = document.getElementById('mapa'); if (!el) return;
    G.destruirMapa();
    if (el.closest('details:not([open])')) return; // sección «Mapa» plegada: se pinta al desplegarla
    const D = S().data, l = G.labFiltradas(), sels = G.labSeleccionadas(), enSel = new Set(sels.map(a => a.id));
    const linea = a => (D.pts.get(a.id) || []).map(p => [p.lat, p.lon]);
    // Ver todo: los recorridos de todas las labores listadas. Polígono: elige las del listado con algún punto de su recorrido dentro (total o parcialmente)
    const m = mapaBase(el, { rueda: false, titTodo: 'Ver en el mapa todo lo listado', puntos: () => G.labFiltradas().flatMap(linea),
      seleccion: () => sels.flatMap(linea),
      lazo:poli => { const ids = G.labFiltradas().filter(a => (S().data.pts.get(a.id) || []).some(p => dentro([p.lat, p.lon], poli))).map(a => a.id); if (ids.length) { S().labSels = ids; S().labAncla = null; G.render(); } return ids.length; } });
    // Recorrido / Área (los mismos botones que en el mapa general): el recorrido son las líneas GPS con su inicio y fin;
    // el área, el polígono más pequeño que contiene los puntos de cada labor. Se puede ver uno, otro o ambos.
    const lin = L.layerGroup(), pol = L.layerGroup(), ini = L.layerGroup(); // ini: inicio de las elegidas (se oculta con solo «Área»)
    // Globos al pasar el ratón: inicio → labor, operario y fecha; fin → labor, operario, duración y superficie; área → labor, operario, fecha y horario
    const globo = (k, que, filas) => '<b>' + k + '. ' + que + '</b>' + filas.map(([e, v]) => '<br><span style="color:#5b6c5f">' + e + ':</span> ' + v).join('');
    const tipIni = (a, k) => globo(k, 'Inicio', [['Labor', esc(a.L.n)], ['Operario', esc(a.nombre)], ['Fecha', G.diaCorto(a.dia)]]);
    const tipFin = (a, k) => globo(k, 'Fin', [['Labor', esc(a.L.n)], ['Operario', esc(a.nombre)], ['Duración', G.fmtMin(a.trab)], ['Superficie', G.fmtNum(a.ha || 0, 2) + ' ha']]);
    const tipArea = (a, k) => globo(k, 'Área', [['Labor', esc(a.L.n)], ['Operario', esc(a.nombre)], ['Fecha', G.diaCorto(a.dia)], ['Hora', horario(a)]]);
    // Labores no seleccionadas: solo su punto de inicio, más pequeño y difuminado (como las incidencias no elegidas); un clic la selecciona
    l.forEach((a, k) => {
      if (enSel.has(a.id)) return; const ll = linea(a); if (!ll.length) return;
      L.marker(ll[0], { opacity: .6, icon: L.divIcon({ className: 'mk', html: '<i class="pin medio ini">' + (k + 1) + '</i>', iconSize: [24, 24], iconAnchor: [12, 12] }) })
        .bindTooltip(tipIni(a, k + 1))
        .on('click', e => { const o = e.originalEvent || {}; G.elegirLab(a.id, o.ctrlKey || o.metaKey || o.shiftKey); }).addTo(m);
    });
    const b = [];
    sels.forEach(a => {
      const ll = linea(a), k = l.indexOf(a) + 1; if (!ll.length) return; b.push(...ll);
      areaDe(ll, a.L.c, tipArea(a, k), pol);
      trazo(ll, a.L.c, k + '. ' + esc(a.nombre) + ' · ' + esc(a.L.n) + ' · ' + horario(a), lin);
      const pin = (p, cls, t) => L.marker(p, { zIndexOffset: 900, icon: L.divIcon({ className: 'mk', html: '<i class="pin grande ' + cls + '">' + k + '</i>', iconSize: [32, 32], iconAnchor: [16, 16] }) }).bindTooltip(t).addTo(cls === 'ini' ? ini : m); // el fin se ve siempre; el inicio, salvo con solo «Área» (para simplificar el mapa)
      pin(ll[0], 'ini', tipIni(a, k)); if (ll.length > 1) pin(ll[ll.length - 1], 'fin', tipFin(a, k));
    });
    controlVista(m, [[pol, () => verMapa.area], [lin, () => verMapa.recorrido], [ini, () => verMapa.recorrido || !verMapa.area]]);
    if (!encuadrar(m, b)) m.setView(BASE, 15);
    setTimeout(() => { if (mapaActual === m) m.invalidateSize(); }, 80);
  }

  // Exportar a Excel (CSV) los registros de labor seleccionados, en el orden del listado
  G.exportarLab = () => {
    const todas = G.labFiltradas(), l = G.labSeleccionadas(), p = G.periodo(), D = S().data;
    const cel = v => { let t = String(v == null ? '' : v); if (/^[=+\-@]/.test(t) && !/^-?\d/.test(t)) t = "'" + t; return /[";\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const dec = (n, d) => n == null ? '' : Number(n).toFixed(d).replace('.', ',');
    const cab = ['Nº', 'Fecha', 'Inicio', 'Fin', 'Operario', 'Labor', 'Estado', 'Tiempo trabajado (min)', 'Tiempo trabajado', 'Pausas (min)', 'Distancia (km)', 'Superficie (ha)', 'Puntos GPS', 'Duración exacta', 'Ver inicio en mapa'];
    const filas = l.map(a => { const pt = (D.pts.get(a.id) || [])[0];
      return [todas.indexOf(a) + 1, a.dia.split('-').reverse().join('/'), G.hhmm(a.t), G.hhmm(a.fin), a.nombre, a.L.n, a.estado, Math.round(a.trab), G.fmtMin(a.trab), Math.round(a.pausa || 0), dec(a.km || 0, 3), dec(a.ha || 0, 4),
        (D.pts.get(a.id) || []).length, a.exacta ? 'Sí' : 'No (estimada con el GPS)', pt ? 'https://maps.google.com/?q=' + pt.lat + ',' + pt.lon : '']; });
    const txt = '﻿' + [cab].concat(filas).map(f => f.map(cel).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
    a.download = 'labores_' + p[0] + (p.length > 1 ? '_' + p[p.length - 1] : '') + (l.length === 1 ? '_' + l[0].nombre.replace(/[^\wÀ-ÿ-]+/g, '-') + '_' + G.hhmm(l[0].t).replace(':', 'h') : '_' + l.length + '-seleccionados') + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  /* ---------- Panel de jornadas: la misma información que «Control jornadas» con la disposición y el manejo del «Panel de gestión»
     (mapa a la izquierda con la ficha de lo elegido; a la derecha, Estadísticas y el listado) ---------- */
  const ORDENES_JOR = { fecha: 'Fecha', operario: 'Operario', ini: 'Inicio', fin: 'Fin', dur: 'Duración', km: 'Distancia', ha: 'Superficie', extra: 'Extra' };
  const ESTADOS_JOR = { jornal: 'Llega a jornal', corta: 'Incompleta', retraso: 'Con retraso', fuera: 'Fuera de horario', curso: 'En curso' };
  const idJ = j => j.emp + '|' + j.dia;
  const cumple = (j, e) => !e || (e === 'jornal' ? j.jornal : e === 'corta' ? !j.jornal && !enCursoJ(j) : e === 'curso' ? enCursoJ(j)
    : e === 'retraso' ? (sombra('ini', j) || [])[0] === 'hret' : (sombra('ini', j) || [])[0] === 'hfue' || !!sombra('fin', j));
  G.jorFiltradas = () => {
    const s = S(), q = normal(s.jq).trim();
    const l = G.jornadas(s.data, s.cfg, { emp: s.emp }).filter(j => cumple(j, s.jest) && (!q || normal([j.emp, G.diaLargo(j.dia), labsDe(j).map(nomLab).join(' ')].join(' ')).includes(q)));
    const cmp = { operario: (a, b) => a.emp.localeCompare(b.emp, 'es'), ini: (a, b) => minDia(a.ini) - minDia(b.ini), fin: (a, b) => minDia(b.fin) - minDia(a.fin),
      dur: (a, b) => b.trab - a.trab, km: (a, b) => b.km - a.km, ha: (a, b) => b.ha - a.ha, extra: (a, b) => b.extra - a.extra }[s.jorden];
    // La más reciente primero; con otro criterio, dentro de cada grupo también la más reciente
    return l.sort((a, b) => (cmp ? cmp(a, b) : 0) || b.dia.localeCompare(a.dia) || a.emp.localeCompare(b.emp, 'es'));
  };
  G.jorSeleccionadas = () => { const l = G.jorFiltradas(), q = S().jorSels || []; const v = l.filter(j => q.includes(idJ(j))); return v.length ? v : l.slice(0, 1); };
  G.jorIds = () => G.jorFiltradas().map(j => ({ id: idJ(j) }));
  G.jorElegidas = () => G.jorSeleccionadas().map(j => ({ id: idJ(j) }));

  const conSombra = (k, j, texto) => { const x = sombra(k, j); return x ? '<span class="somb ' + x[0] + '" title="' + esc(x[1]) + '">' + texto + '</span>' : texto; };
  const horarioJ = j => conSombra('ini', j, G.hhmm(j.ini)) + ' – ' + (enCursoJ(j) ? '--' : conSombra('fin', j, G.hhmm(j.fin)));
  const chipJ = j => enCursoJ(j) ? '<span class="chip c-ok">En curso</span>' : j.jornal ? '<span class="chip c-ok">Jornal</span>' : '<span class="chip c-av">Incompleto</span>';

  // Estadísticas: Resumen (un operario por fila, con todos los indicadores), Por día, Periodo (mes › semana › día) y Gráfica
  function estadisticasJor(s, J) {
    const pl = s.plegadas || {}, vis = ['res', 'dia', 'per', 'gra'].includes(s.jvis) ? s.jvis : 'res';
    const K = G.KPIS_PERSONAL.find(k => k.k === s.kpi) || G.KPIS_PERSONAL.find(k => k.k === 'dur');
    const dias = G.periodo(), C = J.slice().sort((a, b) => a.dia.localeCompare(b.dia) || a.emp.localeCompare(b.emp, 'es'));
    const emps = Array.from(new Set(C.map(j => j.emp))).sort((a, b) => a.localeCompare(b, 'es'));
    const celdaJ = (k, j) => j ? celdaKpi(k, j).replace('<td ', '<td data-jcel="' + esc(idJ(j)) + '" ') : '<td class="r">—</td>';
    let titulo, cuerpo;
    if (vis === 'res') {
      const valor = (k, l) => k.tot ? suma(l, k.num) : media(l, k.num);
      const ord = s.jord || { k: 'dur', dir: -1 };
      const filas = emps.map(e => ({ e, m: C.filter(j => j.emp === e) }));
      const OK = G.KPIS_PERSONAL.find(k => k.k === ord.k);
      filas.sort((a, b) => (OK ? valor(OK, a.m) - valor(OK, b.m) : a.e.localeCompare(b.e, 'es')) * ord.dir || a.e.localeCompare(b.e, 'es'));
      const total = filas.reduce((t, r) => t + valor(K, r.m), 0) || 1, max = Math.max(1e-9, ...filas.map(r => valor(K, r.m)));
      const texto = l => K.tot ? K.tot(l) : K.med(l);
      const barra = r => {
        const v = valor(K, r.m), on = s.emp === r.e, ancho = Math.max(1.5, v / (K.tot ? total : max) * 100);
        return '<button type="button" class="barlab' + (on ? ' on' : '') + '" data-femp="' + esc(r.e) + '" aria-label="' + (on ? 'Quitar el filtro de ' : 'Ver solo ') + esc(r.e) + '"><span class="avop" aria-hidden="true">' + esc(G.inicial(r.e)) + '</span>'
          + '<span class="bl"><span class="bn"><b>' + esc(r.e) + '</b><span class="num">' + (K.tot ? G.fmtNum(v / total * 100, 0) + ' % · ' : '') + texto(r.m) + '</span></span>'
          + '<span class="bar apil"><i style="width:' + (v ? ancho : 0) + '%"><span class="sg" style="flex:1 1 0;background:' + G.colorEmp(s.data.empleados, r.e) + '"></span></i></span></span></button>';
      };
      const th = k => { const on = ord.k === k.k; return '<th class="r ord' + (on ? ' on' : '') + '" data-jord="' + k.k + '" title="Ordenar por ' + esc(k.n.toLowerCase()) + '">' + k.n + '<i class="fl">' + (on ? (ord.dir < 0 ? '▼' : '▲') : '') + '</i></th>'; };
      const celdas = (l, una) => G.KPIS_PERSONAL.map(k => una && l.length === 1 ? celdaJ(k, l[0]) : '<td class="r"' + (k.tot ? '' : ' title="Media por jornada"') + '>' + (k.tot ? k.tot(l) : k.med(l)) + '</td>').join('');
      titulo = 'Resumen por operario · ' + K.n.toLowerCase();
      cuerpo = '<div class="estscroll"><table class="t"><thead><tr><th class="tdbar">Operario · ' + K.n.toLowerCase() + '</th><th class="tdnom">Operario</th>' + G.KPIS_PERSONAL.map(th).join('') + '</tr></thead><tbody>'
        + filas.map(r => '<tr><td class="tdbar">' + barra(r) + '</td><td class="tdnom"><b>' + esc(r.e) + '</b></td>' + celdas(r.m, true) + '</tr>').join('')
        + '</tbody><tfoot><tr><td class="tdbar">Total</td><td class="tdnom">Total</td>' + celdas(C, false) + '</tr></tfoot></table></div>' + leySombra;
    } else if (vis === 'dia') {
      const cabD = '<th class="r">Total</th><th class="r" title="Media por jornada trabajada">Media</th>' + dias.map(d => '<th class="r">' + G.diaCorto(d) + '</th>').join('');
      if (emps.length === 1) {
        titulo = emps[0] + ' · KPI por día';
        cuerpo = '<div class="estscroll"><table class="t nw"><thead><tr><th>KPI</th>' + cabD + '</tr></thead><tbody>'
          + G.KPIS_PERSONAL.map(k => '<tr><td><b>' + k.n + '</b></td><td class="r"><b>' + (k.tot ? k.tot(C) : '—') + '</b></td><td class="r"><b>' + k.med(C) + '</b></td>' + dias.map(d => celdaJ(k, C.find(j => j.dia === d))).join('') + '</tr>').join('')
          + '</tbody></table></div>' + leySombra;
      } else {
        const tot = l => K.tot ? K.tot(l) : '—';
        titulo = K.n + ' por empleado y día';
        cuerpo = '<div class="estscroll"><table class="t nw"><thead><tr><th>Empleado</th>' + cabD + '</tr></thead><tbody>'
          + emps.map(e => { const m = C.filter(j => j.emp === e); return '<tr><td><b>' + esc(e) + '</b></td><td class="r"><b>' + tot(m) + '</b></td><td class="r"><b>' + K.med(m) + '</b></td>' + dias.map(d => celdaJ(K, m.find(j => j.dia === d))).join('') + '</tr>'; }).join('')
          + '</tbody><tfoot><tr><td>' + (K.tot ? 'Total' : 'Media') + '</td><td class="r">' + tot(C) + '</td><td class="r">' + K.med(C) + '</td>' + dias.map(d => { const m = C.filter(j => j.dia === d); return '<td class="r">' + (m.length ? (K.tot ? K.tot(m) : K.med(m)) : '—') + '</td>'; }).join('') + '</tr></tfoot></table></div>'
          + (['ini', 'fin', 'dur'].includes(K.k) ? leySombra : '');
      }
    } else if (vis === 'per') {
      titulo = 'KPI por ' + (dias.length === 1 ? 'día' : 'mes, semana y día') + ' · ' + (emps.length === 1 ? emps[0] : 'todos los listados');
      cuerpo = '<div class="estscroll">' + sinSeccion(() => arbolKpi(C, '', dias.length === 1)) + '</div>';
    } else {
      const uno = emps.length === 1;
      titulo = 'Horario y ' + K.n.toLowerCase() + (dias.length === 1 ? ' por operario' : uno ? ' por día · ' + emps[0] : ' por día · media de los empleados');
      cuerpo = '<div class="jgraf">' + sinSeccion(() => dias.length === 1 ? velas(C, dias, '', K, null, true) : uno ? velas(C, dias, '', K)
        : velas(mediasDia(C, dias), dias, '', K, dias.map(d => { const l = C.filter(j => j.dia === d); return l.length ? media(l, K.num) : null; }))) + '</div>';
    }
    const selVis = '<div class="seg svis" role="group" aria-label="Ver">' + [['res', 'Resumen'], ['dia', 'Por día'], ['per', 'Periodo'], ['gra', 'Gráfica']].map(([k, t]) => '<button type="button" data-jvis="' + k + '" class="' + (vis === k ? 'on' : '') + '" aria-pressed="' + (vis === k) + '">' + t + '</button>').join('') + '</div>';
    return '<details class="pleg card" data-pleg="jres"' + (pl.jres ? '' : ' open') + '><summary><h2>Estadísticas</h2></summary><div class="plegc"><div class="estcab"><div class="esttab"><h3 class="lbl">' + esc(titulo) + '</h3><span class="estsel">' + selVis + '</span></div></div>'
      + '<div class="sub jtit">' + esc(titulo) + '</div>' + cuerpo + '</div></details>';
  }

  function panelJornadas() {
    const s = S(), D = s.data, pl = s.plegadas || {};
    const op = (v, t, a) => '<option value="' + esc(v) + '"' + (v === a ? ' selected' : '') + '>' + esc(t) + '</option>';
    const barra = '<div class="barra fija bjor">'
      + '<label class="campo"><span>Ordenar</span><select id="fJOrden" aria-label="Ordenar">' + Object.keys(ORDENES_JOR).map(k => op(k, ORDENES_JOR[k], s.jorden)).join('') + '</select></label>'
      + '<label class="campo"><span>KPI</span><select id="fKpi" aria-label="KPI">' + op('todos', 'Todos', s.kpi) + G.KPIS_PERSONAL.map(k => op(k.k, k.n, s.kpi)).join('') + '</select></label>'
      + filtrar([['Operario', 'fEmp', op('', 'Todos', s.emp) + D.empleados.map(e => op(e, e, s.emp)).join(''), s.emp],
        ['Estado jornada', 'fJEst', op('', 'Todos', s.jest) + Object.keys(ESTADOS_JOR).map(k => op(k, ESTADOS_JOR[k], s.jest)).join(''), s.jest]])
      + buscador('fBuscarJ', s.jq, 'Operario, día, labor…') + G.botonAct() + '</div>';
    if (!G.jornadas(D, s.cfg, {}).length) return vacio('No hay jornadas en el periodo elegido.');
    const l = G.jorFiltradas(), sels = G.jorSeleccionadas(), sel = sels[0], multi = sels.length > 1, enSel = new Set(sels.map(idJ));
    const todas = l.length > 1 && sels.length === l.length;
    const lista = cuerpo => '<details class="pleg card lis" data-pleg="jlis" style="flex:1.2 1 440px;min-width:0"' + (pl.jlis ? '' : ' open') + '><summary class="lcab">'
      + (l.length > 1 ? '<input type="checkbox" class="selc" id="chkTodasJ" title="Seleccionar todas" aria-label="Seleccionar todas las jornadas"' + (todas ? ' checked' : '') + ' data-ind="' + (multi && !todas ? 1 : 0) + '">' : '')
      + '<h2>Listado Jornadas</h2><span class="chip c-gr num" aria-label="' + l.length + ' jornadas">' + l.length + '</span><span style="flex:1"></span>'
      + '<button type="button" class="ico" id="bCsvJ"' + (l.length ? '' : ' disabled') + ' title="Exportar a Excel las jornadas seleccionadas" aria-label="Exportar a Excel las jornadas seleccionadas">' + ICO_EXP + '</button></summary><div class="plegc">' + cuerpo + '</div></details>';
    const enPanel = (cont, est, cab) => disposicion(barra, leyendaMarcas(l), est, lista(cont), cab);
    if (!l.length) return enPanel(vacio('Ninguna jornada cumple los filtros.'), '');
    const item = (j, k) => '<div class="it clic' + (enSel.has(idJ(j)) ? ' sel' : '') + '" data-jor="' + esc(idJ(j)) + '"><input type="checkbox" class="selc" aria-label="Seleccionar la jornada ' + (k + 1) + '"' + (enSel.has(idJ(j)) ? ' checked' : '') + '>'
      + '<span class="nro num" style="background:' + G.colorEmp(D.empleados, j.emp) + '">' + (k + 1) + '</span>'
      + '<div class="itx" style="flex:1;min-width:0"><div style="font-weight:700">' + esc(j.emp) + ' ' + chipJ(j) + '</div><div class="sub num">'
      + [G.fmtNum(j.km, 2) + ' km', G.fmtNum(j.ha, 2) + ' ha', labsDe(j).length + (labsDe(j).length === 1 ? ' labor' : ' labores')].concat(j.incid ? [j.incid + ' incid.'] : []).map(t => '<span class="nw">' + t + '</span>').join(' · ') + '</div></div>'
      + '<span class="lfh num" title="Fecha y horario inicio–fin"><b>' + G.diaCorto(j.dia) + '</b><span>' + horarioJ(j) + '</span></span>'
      + '<span class="chip c-gr num" title="Duración">' + conSombra('dur', j, G.fmtMin(j.trab)) + '</span></div>';
    // Ficha de lo elegido, encima del mapa: con varias jornadas, Inicio y Fin son la media y el resto, la suma
    const uno = fn => new Set(sels.map(fn)).size === 1;
    // Para que todos los datos quepan en una fila, títulos y valores van abreviados (el nombre completo, al pasar el ratón)
    const dato = (t, v, tit) => '<div title="' + esc(tit) + '"><span class="sub">' + t + '</span><br><b class="num">' + v + '</b></div>';
    const CORTO = { ini: 'Inicio', fin: 'Fin', dur: 'Dur.', pausa: 'Pausa', km: 'Km', ha: 'Ha', lab: 'Lab.', inc: 'Inc.', jornal: 'Jor.', extra: 'Extra' };
    const breve = m => G.fmtMin(m).replace(/ h (\d+) m$/, 'h$1').replace(/ m$/, 'm');
    const valorCorto = k => {
      if (k.k === 'ini' || k.k === 'fin') return multi ? k.med(sels) : conSombra(k.k, sel, G.hhmm(sel[k.k]));
      if (k.k === 'dur') return multi ? breve(suma(sels, j => j.trab)) : conSombra('dur', sel, breve(sel.trab));
      if (k.k === 'pausa' || k.k === 'extra') { const m = suma(sels, j => j[k.k]); return m ? breve(m) : '—'; }
      if (k.k === 'km' || k.k === 'ha') return G.fmtNum(suma(sels, j => j[k.k]), 2);
      if (k.k === 'jornal' && !multi) return sel.jornal ? 'Sí' : 'No';
      return k.tot(sels);
    };
    const ayuda = k => (multi && !k.tot ? k.n + ' (media)' : k.n) + (k.k === 'lab' && !multi ? ': ' + (labsDe(sel).map(nomLab).join(', ') || 'sin labores') : '');
    const nOpsJ = new Set(sels.map(j => j.emp)).size;
    const cabFicha = '<div><div class="barra" style="gap:8px"><span class="lbl">Jornada</span>' + (multi ? '' : chipJ(sel)) + '</div>'
      + '<h2 style="font-size:20px;margin-top:6px">' + (multi ? sels.length + ' jornadas seleccionadas' : esc(sel.emp) + ' · ' + G.diaLargo(sel.dia)) + '</h2></div>'
      + '<div class="jdatos"><div class="datos">' + dato('Oper.', nOpsJ === 1 ? esc(sel.emp) : nOpsJ, nOpsJ === 1 ? 'Operario' : nOpsJ + ' operarios') + dato('Fecha', uno(j => j.dia) ? G.diaCorto(sel.dia) : 'Varias', 'Fecha')
      + G.KPIS_PERSONAL.map(k => dato(CORTO[k.k] || k.n, valorCorto(k), ayuda(k))).join('') + '</div></div>';
    return enPanel('<div class="lista larga">' + l.map(item).join('') + '</div>', estadisticasJor(s, l), cabFicha);
  }

  const leyendaMarcas = J => {
    const V = marcasVistas(), muestra = (c, t) => '<span><i class="muestra" style="background:' + c + '"></i>' + t + '</span>';
    return '<div class="leyenda">' + muestra(COL_MARCA.ok, 'En horario') + muestra(COL_MARCA.aviso, 'Retraso o fuera de horario') + muestra(COL_MARCA.corta, 'Duración inferior')
      + (V.includes('fin') && J.some(enCursoJ) ? muestra(COL_MARCA.curso, 'En curso') : '')
      + '<span class="bordes">' + (V.includes('ini') ? formaMarca(true, '#8b9488', '', 15) + 'Inicio ' : '') + (V.includes('fin') ? formaMarca(false, '#8b9488', '', 13) + 'Fin' : '') + '</span></div>';
  };
  // Mapa: las jornadas elegidas, con sus marcas grandes y la línea que une inicio y fin; las demás del listado, una marca pequeña y
  // atenuada (clic: elegir solo esa; Ctrl/Mayús+clic: sumarla). El KPI «Inicio» o «Fin» deja solo esas marcas
  function mapaPJ() {
    const el = document.getElementById('mapa'); if (!el) return;
    G.destruirMapa();
    const D = S().data, l = G.jorFiltradas(), sels = G.jorSeleccionadas(), enSel = new Set(sels.map(idJ)), V = marcasVistas();
    const puntos = lj => lj.flatMap(j => { const x = extremos(D, j); return x ? V.map(k => x[k]) : []; });
    const m = mapaBase(el, { rueda: false, titTodo: 'Ver en el mapa todo lo listado', puntos: () => puntos(G.jorFiltradas()), seleccion: () => puntos(sels),
      lazo: poli => { const ids = G.jorFiltradas().filter(j => puntos([j]).some(p => dentro(p, poli))).map(idJ); if (ids.length) { S().jorSels = ids; S().jorAncla = null; G.render(); } return ids.length; } });
    l.forEach((j, i) => {
      const x = extremos(D, j); if (!x) return;
      const n = i + 1, elegida = enSel.has(idJ(j)), curso = enCursoJ(j);
      const globo = (que, hora, nota) => '<b>' + n + '. ' + que + ' · ' + esc(j.emp) + '</b><br>' + G.diaCorto(j.dia) + ' · ' + hora + '<br><span style="color:#5b6c5f">Duración:</span> ' + G.fmtMin(j.trab) + (nota ? '<br>' + nota : '');
      const pin = (k, z) => {
        const ini = k === 'ini', e = estadoMarca(j, k), w = elegida ? (ini ? 36 : 30) : (ini ? 26 : 22), h = ini ? Math.round(w * 32 / 36) : w;
        L.marker(x[k], { zIndexOffset: (elegida ? 900 : 0) + z, opacity: elegida ? 1 : .6, icon: L.divIcon({ className: 'mk', html: formaMarca(ini, e.c, n, w), iconSize: [w, h], iconAnchor: [w / 2, ini ? Math.round(h * 2 / 3) : h / 2] }) })
          .bindTooltip(globo(ini ? 'Inicio' : curso ? 'Última posición' : 'Fin', G.hhmm(ini ? j.ini : j.fin), e.t))
          .on('click', ev => { const o = ev.originalEvent || {}; G.elegirJor(idJ(j), o.ctrlKey || o.metaKey || o.shiftKey); }).addTo(m);
      };
      if (!elegida) { pin(V[0], 0); return; }
      if (V.length > 1) {
        L.polyline([x.ini, x.fin], { color: '#fff', weight: 6, opacity: .8, interactive: false }).addTo(m);
        L.polyline([x.ini, x.fin], { color: G.colorEmp(D.empleados, j.emp), weight: 3, dashArray: '4 7', interactive: false }).addTo(m);
      }
      if (V.includes('fin')) pin('fin', 0);
      if (V.includes('ini')) pin('ini', 100);
    });
    if (!encuadrar(m, puntos(sels))) m.setView(BASE, 15);
    setTimeout(() => { if (mapaActual === m) m.invalidateSize(); }, 80);
  }

  G.exportarJor = () => {
    const todas = G.jorFiltradas(), l = G.jorSeleccionadas(), p = G.periodo();
    const cel = v => { let t = String(v == null ? '' : v); if (/^[=+\-@]/.test(t) && !/^-?\d/.test(t)) t = "'" + t; return /[";\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const dec = n => Number(n || 0).toFixed(2).replace('.', ',');
    const cab = ['Nº', 'Fecha', 'Operario', 'Inicio', 'Fin', 'Duración (min)', 'Duración', 'Pausas (min)', 'Distancia (km)', 'Superficie (ha)', 'Labores', 'Incidencias', 'Jornal', 'Extra (min)', 'En curso'];
    const filas = l.map(j => [todas.findIndex(x => idJ(x) === idJ(j)) + 1, j.dia.split('-').reverse().join('/'), j.emp, G.hhmm(j.ini), G.hhmm(j.fin), Math.round(j.trab), G.fmtMin(j.trab), Math.round(j.pausa), dec(j.km), dec(j.ha),
      labsDe(j).map(nomLab).join(', '), j.incid, j.jornal ? 'Sí' : 'No', Math.round(j.extra), enCursoJ(j) ? 'Sí' : 'No']);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [cab].concat(filas).map(f => f.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'jornadas_' + p[0] + (p.length > 1 ? '_' + p[p.length - 1] : '') + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  /* ---------- Configuración ---------- */
  function config() {
    const c = S().cfg;
    return '<form class="card cfg" id="formCfg" autocomplete="off"><h2>Conexión con el Registro central</h2>'
      + '<label>Dirección del servicio<input type="text" id="cUrl" inputmode="url" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(c.url) + '"></label>'
      + '<label>Clave de lectura<input type="password" id="cClave" autocomplete="new-password" spellcheck="false" placeholder="La CLAVE_LECTURA del servicio" value="' + esc(c.clave) + '"></label>'
      + '<p class="sub" style="margin:0">La dirección y la clave se guardan solo en este navegador. No están en el código del panel.</p>'
      + '<label>Usuario <span class="sub" style="font-weight:600">(firma los comentarios de seguimiento de las incidencias)</span><input type="text" id="cUsuario" maxlength="40" autocomplete="name" placeholder="Admin" value="' + esc(G.usuario()) + '"></label>'
      + '<h2 style="margin-top:6px">Reglas de jornada</h2><div class="barra"><label>Horas para contar jornal<input type="number" id="cJornal" min="1" max="12" step="0.5" value="' + esc(c.jornalH) + '"></label><label>Hora de inicio<input type="time" id="cIni" value="' + esc(c.iniHora || '08:00') + '"></label><label>Retraso a partir de (min)<input type="number" id="cRetraso" min="0" max="240" step="5" value="' + esc(c.retrasoMin != null ? c.retrasoMin : 30) + '"></label><label>Hora de fin (extra desde)<input type="time" id="cFin" value="' + esc(c.finHora) + '"></label></div>'
      + '<label class="chk"><input type="checkbox" id="cPrueba"' + (c.prueba ? ' checked' : '') + '> Incluir filas marcadas como «Datos de prueba»</label>'
      + '<label class="chk"><input type="checkbox" id="cDemo"' + (c.demo ? ' checked' : '') + '> Modo demostración (datos de ejemplo, sin conexión)</label>'
      + '<div class="barra"><button class="btn pri" type="submit">Guardar</button><button class="btn" type="button" id="bProbar">Probar conexión</button></div><div id="cEstado" class="sub" role="status"></div></form>';
  }

  G.vistas = {
    personal: { t: 'Control jornadas', f: personal, post: mapaJor },
    pjornadas: { t: 'Panel de jornadas', f: panelJornadas, post: mapaPJ },
    panel: { t: 'Panel', f: () => S().ini === 'inc' ? incidencias() : labores(), post: () => (S().ini === 'inc' ? miniMapa : mapaLab)() },
    config: { t: 'Configuración', f: config, sinDatos: true }
  };

  // Selectores del mapa como al abrir el panel (Recorrido y Área)
  G.mapaPorDefecto = () => { Object.assign(verMapa, { recorrido: true, area: true }); };
})(typeof window !== 'undefined' ? window : globalThis);
