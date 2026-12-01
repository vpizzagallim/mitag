// Mi TAG · lector de Autopase (Autopista Central + interurbanas Nueva Aconcagua y Los Libertadores)
window.__mitagResultado = (async () => {
  const B = location.origin;
  const cart = await MT.doc(B + '/cliente/tufacturacion/cartola');
  const tb = MT.buscarTabla(cart, ['documento', 'vencimiento', 'estado', 'recepci']) || MT.buscarTabla(cart, ['documento', 'vencimiento', 'detalle']);
  if (!tb || !/cerrar sesi/i.test(MT.txt(cart.body))) return MT.login();

  const sentido = (eje) => /sur\s*-\s*norte/i.test(eje) ? 'SN' : /norte\s*-\s*sur/i.test(eje) ? 'NS' : (eje || '').trim();
  const desde = MT.desde();
  const crudas = []; let patente = null;

  const leerDetalle = (d, autopista, estado, conLugar) => {
    const t = MT.buscarTabla(d, ['rtico', 'fecha', 'hora', 'monto']); if (!t) return [];
    const { cab, filas } = MT.tabla(t);
    const iP = MT.col(cab, 'pórtico', 'portico'), iE = MT.col(cab, 'eje'), iL = MT.col(cab, 'lugar'), iF = MT.col(cab, 'fecha'),
      iH = MT.col(cab, 'hora'), iT = MT.col(cab, 'tarifa'), iM = MT.col(cab, 'monto'), iPat = MT.col(cab, 'patente');
    const out = [];
    filas.forEach(f => {
      const fecha = MT.fecha(f[iF]), hora = MT.hora(f[iH]); if (!fecha || !hora) return;
      if (iPat >= 0 && f[iPat] && !patente) patente = f[iPat];
      const portico = conLugar ? `${f[iP]} ${f[iL] || ''}`.trim() : `${f[iP]} ${sentido(f[iE])}`.trim();
      out.push({ fecha, hora, autopista, portico, tarifa: iT >= 0 ? MT.tarifa(f[iT]) : null, monto: MT.num(f[iM]), estado });
    });
    return out;
  };

  // boletas
  const { cab, filas } = MT.tabla(tb);
  const iDoc = MT.col(cab, 'nº documento', 'n° documento', 'nro', '=documento'), iVen = MT.col(cab, 'vencimiento'), iMon = MT.col(cab, 'monto'), iEst = MT.col(cab, '=estado', 'estado pago');
  const trs = [...tb.querySelectorAll('tr')].slice(1).filter(r => r.children.length > 1);
  const cuentas = [];
  for (let k = 0; k < trs.length; k++) {
    const f = filas[k], tr = trs[k];
    const venc = MT.fecha(f[iVen]); if (!venc || venc < desde) continue;
    const det = [...tr.querySelectorAll('a')].map(a => a.getAttribute('href')).find(h => h && /detalleconsumo\/peaje_urbana/i.test(h));
    let deBoleta = [];
    if (det) {
      deBoleta.push(...leerDetalle(await MT.doc(new URL(det, B).href), 'Autopista Central', 'Facturado', false));
      // interurbanas: misma boleta, se consulta por ubicación
      const urlInter = new URL(det.replace(/detalleconsumo\/peaje_urbana/i, 'detalleconsumo/peaje_interurbana'), B).href;
      const di = await MT.doc(urlInter);
      const sel = di.querySelector('select');
      if (sel && sel.form) {
        for (const o of [...sel.options].filter(o => o.value)) {
          const nombre = /aconcagua/i.test(o.text) ? 'Nueva Aconcagua (interurbana)' : /libertadores/i.test(o.text) ? 'Los Libertadores (interurbana)' : o.text + ' (interurbana)';
          const r = await MT.enviar(sel.form, { [sel.name]: o.value }, urlInter);
          deBoleta.push(...leerDetalle(r, nombre, 'Facturado', true).map(x => ({ ...x, tarifa: x.tarifa || 'U' })));
        }
      }
    }
    crudas.push(...deBoleta);
    const estado = (f[iEst] || '').toLowerCase();
    if (/pendiente|impag|vencid/.test(estado)) {
      const pas = Math.round(deBoleta.reduce((s, x) => s + x.monto, 0)), monto = MT.num(f[iMon]);
      const fechas = deBoleta.map(x => x.fecha).sort();
      cuentas.push({
        autopistas: 'Autopista Central' + (deBoleta.some(x => /interurbana/.test(x.autopista)) ? ' · interurbanas' : ''),
        documento: f[iDoc], vencimiento: venc, monto, pasadas: deBoleta.length ? pas : null, otros: deBoleta.length ? monto - pas : null,
        periodo: fechas.length ? `${fechas[0].slice(8)}/${fechas[0].slice(5, 7)} – ${fechas.at(-1).slice(8)}/${fechas.at(-1).slice(5, 7)}` : null
      });
    }
  }

  // pasadas aún no facturadas
  const nf = await MT.doc(B + '/cliente/consumos/consumo_peaje_nofacturado');
  crudas.push(...leerDetalle(nf, 'Autopista Central', 'No facturado', false));

  return MT.ok(crudas, { cuentas, patente });
})().catch(e => MT.error(e.message));
