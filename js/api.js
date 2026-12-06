/* Lectura del Registro central a través del servicio multiempresa de Apps Script.
   Pide los días con { tipo:'leer', tenant, token, rangos:[[desde,hasta],…] } (máximo 3 días por petición), con el acceso
   de quien está dentro (G.pedir, en acceso.js). El envío es un POST de texto plano, sin cabeceras: así no hay petición previa CORS. */
(function (root) {
  const G = root.GEA;
  const cache = {};            // 'AAAA-MM-DD' → { t, act, inc, pts }
  const TTL_HOY = 60 * 1000;   // el día en curso se vuelve a pedir pasado un minuto

  const leerRangos = (cfg, rangos) => G.pedir(G.state.acc, { tipo: 'leer', rangos });

  function rangoDia(k) {
    return [G.parseDay(k).toISOString(), G.parseDay(G.addDays(k, 1)).toISOString()];
  }

  // Devuelve { actividades, incidencias, puntos } de los días pedidos (array de 'AAAA-MM-DD')
  async function dias(cfg, lista, forzar) {
    const hoy = G.dayKey(new Date()), ahora = Date.now();
    const faltan = lista.filter(k => forzar || !cache[k] || (k >= hoy && ahora - cache[k].t > TTL_HOY));
    const lotes = []; for (let i = 0; i < faltan.length; i += 3) lotes.push(faltan.slice(i, i + 3));
    // Hasta 4 peticiones a la vez (un mes son 10 lotes de 3 días)
    const uno = async lote => {
      const j = cfg.demo ? G.demo.leer(lote) : await leerRangos(cfg, lote.map(rangoDia));
      const por = {}; lote.forEach(k => { por[k] = { t: Date.now(), act: [], inc: [], pts: [] }; });
      (j.actividades || []).forEach(a => { const c = por[G.dayKey(new Date(a.iso))]; if (c) c.act.push(a); });
      (j.incidencias || []).forEach(a => { const c = por[G.dayKey(new Date(a.iso))]; if (c) c.inc.push(a); });
      (j.puntos || []).forEach(p => { const c = por[G.dayKey(new Date(p[1] * 1000))]; if (c) c.pts.push(p); });
      Object.assign(cache, por);
    };
    let sig = 0;
    await Promise.all(Array.from({ length: Math.min(4, lotes.length) }, async () => { while (sig < lotes.length) await uno(lotes[sig++]); }));
    const r = { actividades: [], incidencias: [], puntos: [] };
    lista.forEach(k => { const c = cache[k]; if (!c) return; r.actividades.push(...c.act); r.incidencias.push(...c.inc); r.puntos.push(...c.pts); });
    return r;
  }

  // Seguimiento de una incidencia: estado («Pendiente» o «Resuelta») y un comentario nuevo (entrada). El servicio lo firma con
  // el nombre de quien está dentro (el de su token) y añade «[DD/MM/AAAA] [Nombre] comentario» al historial. `nota` es el
  // historial ya compuesto aquí: solo lo usa el modo demostración.
  async function estado(cfg, id, valor, seg) {
    let r = { ok: true, id, estado: valor, nota: seg.nota, fechaEstado: new Date().toISOString() };
    if (!cfg.demo) {
      r = await G.pedir(G.state.acc, { tipo: 'estado', id, estado: valor, entrada: seg.entrada });
    }
    Object.values(cache).forEach(c => c.inc.forEach(i => { if (i.id === id) Object.assign(i, { estado: r.estado, nota: r.nota, fechaEstado: r.fechaEstado }); }));
    return r;
  }

  G.api = { dias, leerRangos, rangoDia, estado, vaciar: () => Object.keys(cache).forEach(k => delete cache[k]) };
})(typeof window !== 'undefined' ? window : globalThis);
