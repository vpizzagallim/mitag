// Mi TAG · lector de Vespucio Norte (con Túnel San Cristóbal)
// Este portal tiene protección anti-bots: no se le hacen pedidos por detrás. El lector solo lee
// las páginas que la persona abre en la pestaña (Boletas y tránsitos → Descargar).
window.__mitagResultado = (async () => {
  const txt = MT.txt(document.body);
  const enDetalle = /DetalleBoletaConsumo/i.test(location.pathname);
  const AUT = { AVN: 'Vespucio Norte', TSC: 'Túnel San Cristóbal' };

  if (enDetalle) {
    const t = MT.buscarTabla(document, ['hora', 'monto']);
    if (!t) return MT.error('No encontré la tabla del detalle');
    const { cab, filas } = MT.tabla(t);
    const iF = MT.col(cab, 'fecha'), iH = MT.col(cab, 'hora'), iC = MT.col(cab, 'concesionaria', 'autopista'), iS = MT.col(cab, 'sentido'),
      iP = MT.col(cab, 'pórtico', 'portico'), iT = MT.col(cab, 'tarifa', 'horario'), iM = MT.col(cab, 'monto');
    const anio = (txt.match(/\b(20\d{2})\b/) || [])[1] || String(new Date().getFullYear());
    const crudas = [];
    filas.forEach(f => {
      let fecha = MT.fecha(f[iF]);
      if (!fecha) { const m = String(f[iF]).match(/(\d{1,2})[-/](\d{1,2})/); if (m) fecha = `${anio}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
      const hora = MT.hora(f[iH] || f[iF]); if (!fecha || !hora) return;
      const cod = (f[iC] || '').trim();
      crudas.push({ fecha, hora, autopista: AUT[cod] || (/t[uú]nel/i.test(cod) ? 'Túnel San Cristóbal' : 'Vespucio Norte'),
        portico: `P${String(f[iP]).replace(/^P/i, '').trim()} ${(f[iS] || '').trim()}`.trim(), tarifa: MT.tarifa(f[iT]), monto: MT.num(f[iM]), estado: 'Facturado' });
    });
    return MT.ok(crudas);
  }

  const tb = MT.buscarTabla(document, ['boleta', 'vencimiento', 'monto', 'estado']);
  if (!tb) {
    if (/cerrar sesi/i.test(txt)) return { estado: 'accion', msg: 'Abre "Revisa tus boletas y tránsitos"' };
    return MT.login('Entra a tu oficina virtual de Vespucio Norte');
  }
  const { cab, filas } = MT.tabla(tb);
  const iB = MT.col(cab, '=boleta'), iE = MT.col(cab, 'emisi'), iV = MT.col(cab, 'vencimiento'), iM = MT.col(cab, 'monto'), iEs = MT.col(cab, 'estado');
  const cuentas = filas.filter(f => /pendiente|impag|vencid/i.test(f[iEs] || '')).map(f => ({
    autopistas: 'Vespucio Norte · Túnel San Cristóbal', documento: f[iB], emision: MT.fecha(f[iE]), vencimiento: MT.fecha(f[iV]), monto: MT.num(f[iM]), pasadas: null, otros: null, periodo: null
  }));
  return { estado: 'parcial', crudas: [], cuentas, msg: 'Aprieta "Descargar" en la boleta más reciente' };
})().catch(e => MT.error(e.message));
