// Mi TAG · lector de la Oficina Virtual de Costanera (Costanera Norte, Nororiente, Acceso Vial AMB)
// El portal navega con formularios POST (form1 + CodigoSesion); aquí se envían esos mismos formularios con fetch.
window.__mitagResultado = (async () => {
  const f1 = document.forms.form1;
  const sel = f1 && f1.querySelector('select[name="Convenio"]');
  if (!f1 || !sel || !f1.elements.CodigoSesion) return MT.login('Entra a la Oficina Virtual de Costanera');
  const base = (window.BaseURL || (location.origin + '/Convenios.dll')).replace(/\/$/, '');
  const post = (form, sitio, cambios) => MT.enviar(form, cambios, base + '/' + sitio, base + '/' + sitio);

  const AUT = { CN: 'Costanera Norte', NOR: 'Nororiente', NO: 'Nororiente', AMB: 'Acceso Vial AMB', AVAMB: 'Acceso Vial AMB' };
  const porticoN = p => String(p).replace('O P', 'OP').replace(/(OP|PO|NS|SN)$/, ' $1').replace(/\s+/g, ' ').trim();
  const dmy = d => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const hoy = new Date().toISOString().slice(0, 10), desde = MT.desde();
  const crudas = [], cuentas = []; let patente = null;

  for (const op of [...sel.options]) {
    const conv = op.value;
    // 1) cartola: comprobantes (boletas)
    const cart = await post(f1, 'Cartola', { [sel.name]: conv });
    if (!cart.forms[0]) continue;
    const tc = MT.buscarTabla(cart, ['comprobante', 'vencimiento', 'pagado']);
    const boletas = [];
    if (tc) {
      const { cab, filas } = MT.tabla(tc);
      const iE = MT.col(cab, 'emisi'), iC = MT.col(cab, '=comprobante'), iV = MT.col(cab, 'vencimiento'), iT = MT.col(cab, 'total'),
        iI = MT.col(cab, 'inicio'), iF = MT.col(cab, 'fin'), iP = MT.col(cab, 'pagado');
      filas.forEach(f => boletas.push({ emision: MT.fecha(f[iE]), documento: f[iC], vencimiento: MT.fecha(f[iV]), monto: MT.num(f[iT]),
        ini: MT.fecha(f[iI]), fin: MT.fecha(f[iF]), pagada: /^s/i.test(f[iP] || '') }));
    }
    // 2) tránsitos facturados por rango de fechas (el portal no informa el tipo de tarifa aquí)
    const tr0 = await post(cart.forms[0], 'Cartola', { TabActual: 'Transacciones' });
    const tr = tr0.forms[0] ? await post(tr0.forms[0], 'Cartola', { TabActual: 'Transacciones', FechaDesde: dmy(desde), FechaHasta: dmy(hoy), RecargaTransacciones: 'true' }) : tr0;
    const tt = MT.buscarTabla(tr, ['punto de cobro', 'monto', 'comprobante']);
    const porBoleta = new Map();
    if (tt) {
      const { cab, filas } = MT.tabla(tt);
      const iF = MT.col(cab, 'fecha'), iPc = MT.col(cab, 'punto de cobro'), iPa = MT.col(cab, 'patente'), iM = MT.col(cab, 'monto'),
        iCo = MT.col(cab, 'comprobante'), iCc = MT.col(cab, 'concesionaria');
      filas.forEach(f => {
        const fecha = MT.fecha(f[iF]), hora = MT.hora(f[iF]); if (!fecha || !hora) return;
        if (!patente && f[iPa]) patente = f[iPa];
        const monto = MT.num(f[iM]);
        crudas.push({ fecha, hora, autopista: AUT[f[iCc]] || f[iCc] || 'Costanera Norte', portico: porticoN(f[iPc]), tarifa: null, monto, estado: 'Facturado' });
        const nro = (f[iCo] || '').replace(/\D/g, ''); porBoleta.set(nro, (porBoleta.get(nro) || 0) + monto);
      });
    }
    // 3) tránsitos aún no facturados (aquí sí viene el tipo de tarifa)
    const nf = await post(f1, 'VerConsumos', { [sel.name]: conv });
    const tn = MT.buscarTabla(nf, ['punto de cobro', 'tipo de horario', 'monto']);
    if (tn) {
      const { cab, filas } = MT.tabla(tn);
      const iF = MT.col(cab, '=fecha'), iH = MT.col(cab, '=hora'), iPc = MT.col(cab, 'punto de cobro'), iT = MT.col(cab, 'tipo de horario'),
        iCc = MT.col(cab, 'concesionaria'), iM = MT.col(cab, 'monto'), iPa = MT.col(cab, 'patente');
      filas.forEach(f => {
        const fecha = MT.fecha(f[iF]), hora = MT.hora(f[iH]); if (!fecha || !hora) return;
        if (!patente && f[iPa]) patente = f[iPa];
        crudas.push({ fecha, hora, autopista: AUT[f[iCc]] || f[iCc] || 'Costanera Norte', portico: porticoN(f[iPc]), tarifa: MT.tarifa(f[iT]), monto: MT.num(f[iM]), estado: 'No facturado' });
      });
    }
    boletas.filter(b => !b.pagada && b.vencimiento && b.vencimiento >= desde).forEach(b => {
      const pas = porBoleta.get(String(b.documento).replace(/\D/g, ''));
      cuentas.push({ autopistas: 'Costanera Norte · Nororiente · AMB', documento: b.documento.replace(/BOLETA EXENTA/i, 'BE').trim(), emision: b.emision,
        vencimiento: b.vencimiento, monto: b.monto, pasadas: pas != null ? Math.round(pas) : null, otros: pas != null ? b.monto - Math.round(pas) : null,
        periodo: b.ini && b.fin ? `${b.ini.slice(8)}/${b.ini.slice(5, 7)} – ${b.fin.slice(8)}/${b.fin.slice(5, 7)}` : null });
    });
  }
  return MT.ok(crudas, { cuentas, patente });
})().catch(e => MT.error(e.message));
