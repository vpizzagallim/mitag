// Mi TAG · lector de RutaPass (Ruta 78, Sociedad Concesionaria Autopista del Sol / Sacyr)
window.__mitagResultado = (async () => {
  const B = location.origin;
  const d0 = await MT.doc(B + '/privada/detalle-de-transitos');
  const form = [...d0.forms].find(f => /detalle-de-transitos$/.test(f.getAttribute('action') || '') && f.elements.fecha_desde);
  if (!form) return MT.login('Entra a la Oficina Virtual de RutaPass');

  const dmy = d => `${d.slice(8)}-${d.slice(5, 7)}-${d.slice(0, 4)}`;
  const d = await MT.enviar(form, { fecha_desde: dmy(MT.desde()), fecha_hasta: dmy(new Date().toISOString().slice(0, 10)) }, B + '/privada/detalle-de-transitos');
  const t = MT.buscarTabla(d, ['fecha', 'hora', 'punto de cobro', 'monto']) || MT.buscarTabla(d0, ['fecha', 'hora', 'punto de cobro', 'monto']);
  const crudas = []; let patente = null;
  if (t) {
    const { cab, filas } = MT.tabla(t);
    const iP = MT.col(cab, 'patente'), iF = MT.col(cab, '=fecha'), iH = MT.col(cab, '=hora'), iC = MT.col(cab, 'punto de cobro'), iM = MT.col(cab, 'monto');
    filas.forEach(f => {
      const fecha = MT.fecha(f[iF]), hora = MT.hora(f[iH]); if (!fecha || !hora) return;
      if (!patente && f[iP]) patente = f[iP];
      crudas.push({ fecha, hora, autopista: 'Ruta 78', portico: String(f[iC]).replace(/\s*\[.*?\]\s*/g, '').trim(), tarifa: 'U', monto: MT.num(f[iM]), estado: 'Sin dato' });
    });
  }

  // documento por pagar (cabecera de la página)
  const txt = MT.txt(d0.body);
  const monto = (txt.match(/Monto a pagar\s*\$\s*([\d.]+)/i) || [])[1];
  const venc = (txt.match(/Vencimiento\s*(\d{2}-\d{2}-\d{4})/i) || [])[1];
  const doc = (txt.match(/Documento N[º°o]?\s*(\d+)/i) || [])[1];
  const cuentas = monto && MT.num(monto) > 0 ? [{ autopistas: 'Ruta 78', documento: doc || null, vencimiento: venc ? MT.fecha(venc) : null, monto: MT.num(monto), pasadas: null, otros: null, periodo: null }] : [];
  return MT.ok(crudas, { cuentas, patente });
})().catch(e => MT.error(e.message));
