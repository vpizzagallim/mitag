// Mi TAG · lector de AVO (Américo Vespucio Oriente)
window.__mitagResultado = (async () => {
  const B = location.origin;
  const fact = await MT.doc(B + '/cliente/facturacion');
  const tf = MT.buscarTabla(fact, ['boleta', 'vencimiento', 'monto']);
  if (!tf) return MT.login();

  const pagina = async (n) => {
    const d = await MT.doc(`${B}/cliente/detalle_viajes?page=${n}`);
    const t = MT.buscarTabla(d, ['rtico entrada', 'rtico salida']);
    return t ? MT.tabla(t) : { cab: [], filas: [] };
  };
  // las páginas van de la más antigua a la más nueva: buscar la última
  let lo = 1, hi = 1;
  while ((await pagina(hi * 2)).filas.length) { lo = hi * 2; hi *= 2; if (hi > 4096) break; }
  hi = hi * 2;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if ((await pagina(m)).filas.length) lo = m; else hi = m; }

  const desde = MT.desde(), crudas = []; let patente = null;
  for (let n = lo; n >= 1; n--) {
    const { cab, filas } = await pagina(n);
    const iF = MT.col(cab, 'fecha entrada'), iE = MT.col(cab, 'pórtico entrada', 'portico entrada'), iS = MT.col(cab, 'pórtico salida', 'portico salida'),
      iM = MT.col(cab, '=tarifa'), iT = MT.col(cab, 'tipo tarifa'), iEs = MT.col(cab, 'estado'), iP = MT.col(cab, 'patente'), iBo = MT.col(cab, '=boleta');
    let viejo = false;
    filas.forEach(f => {
      const fecha = MT.fecha(f[iF]), hora = MT.hora(f[iF]); if (!fecha) return;
      if (fecha < desde) { viejo = true; return; }
      if (!patente && iP >= 0) patente = f[iP].replace(/[^A-Z0-9]/gi, '');
      crudas.push({ fecha, hora, autopista: 'Vespucio Oriente', portico: `${f[iE]} → ${f[iS]}`, tarifa: MT.tarifa(f[iT]), monto: MT.num(f[iM]),
        estado: /no\s*fact/i.test(f[iEs]) ? 'No facturado' : 'Facturado', _bol: iBo >= 0 ? (f[iBo] || '').replace(/\D/g, '') : '' });
    });
    if (viejo) break;
  }

  // boleta vigente
  const { cab, filas } = MT.tabla(tf);
  const iB = MT.col(cab, 'última boleta', 'ultima boleta'), iV = MT.col(cab, 'vencimiento'), iMo = MT.col(cab, 'monto'), iEs = MT.col(cab, '=estado');
  const cuentas = filas.filter(f => /pendiente|impag|vencid/i.test(f[iEs] || '')).map(f => {
    const monto = MT.num(f[iMo]);
    return { autopistas: 'Vespucio Oriente', documento: f[iB], vencimiento: MT.fecha(f[iV]), monto, pasadas: null, otros: null, periodo: null };
  });
  // pasadas de esa boleta (columna "Boleta" del detalle de viajes)
  cuentas.forEach(c => {
    const nro = String(c.documento).replace(/\D/g, '');
    const deB = crudas.filter(x => x._bol && x._bol === nro);
    if (deB.length) { const pas = Math.round(deB.reduce((s, x) => s + x.monto, 0)); const fs = deB.map(x => x.fecha).sort();
      c.pasadas = pas; c.otros = c.monto - pas; c.periodo = `${fs[0].slice(8)}/${fs[0].slice(5, 7)} – ${fs.at(-1).slice(8)}/${fs.at(-1).slice(5, 7)}`; }
  });
  crudas.forEach(x => delete x._bol);
  return MT.ok(crudas, { cuentas, patente });
})().catch(e => MT.error(e.message));
