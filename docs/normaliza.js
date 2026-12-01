// Mi TAG · normalización de pasadas
// Entrada: filas crudas que entrega la extensión
//   {fecha:'YYYY-MM-DD', hora:'HH:MM', autopista, portico, tarifa:'TBFP'|'TBP'|'TS'|'U'|null, monto:Number, estado}
// Salida: filas listas para la app (mes, dia, hora_n, tarifa en palabras, extra_horario)
(function (g) {
  const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const TN = { TBFP: 'Fuera de punta', TBP: 'Punta', TS: 'Saturación', U: 'Tarifa única' };
  const key = r => [r.fecha, r.hora, r.autopista, r.portico].join('|');

  // Junta lo nuevo con lo guardado; lo nuevo pisa a lo viejo (p.ej. "No facturado" → "Facturado")
  function fusionar(viejas, nuevas) {
    const m = new Map((viejas || []).map(r => [key(r), r]));
    (nuevas || []).forEach(r => {
      const k = key(r), prev = m.get(k);
      // no perder el tipo de tarifa si la fuente nueva no lo trae
      m.set(k, prev && !r.tarifa && prev.tarifa ? { ...r, tarifa: prev.tarifa } : r);
    });
    return [...m.values()];
  }

  function normalizar(crudas) {
    const rows = crudas.map(r => ({ ...r, monto: +r.monto, portico: String(r.portico).replace(/\s+/g, ' ').trim() }));
    const pk = r => r.autopista + '|' + r.portico;
    // tarifa base fuera de punta por pórtico: la conocida, o la más baja observada
    const base = new Map(), minimo = new Map();
    rows.forEach(r => {
      minimo.set(pk(r), Math.min(minimo.get(pk(r)) ?? Infinity, r.monto));
      if (r.tarifa === 'TBFP') base.set(pk(r), Math.min(base.get(pk(r)) ?? Infinity, r.monto));
    });
    return rows.map(r => {
      let t = r.tarifa, inferida = false;
      const b = base.get(pk(r)) ?? minimo.get(pk(r));
      if (!t) { const q = r.monto / b; t = q < 1.3 ? 'TBFP' : q < 2.5 ? 'TBP' : 'TS'; inferida = true; }
      const d = new Date(r.fecha + 'T12:00:00');
      let extra = t === 'TBFP' || t === 'U' ? 0 : (b != null && isFinite(b) ? Math.round(r.monto - b) : null);
      let tarifa = TN[t] || 'Sin dato';
      if (r.autopista === 'Acceso Vial AMB') { tarifa = 'Sin dato'; extra = null; }
      return {
        mes: r.fecha.slice(0, 7), fecha: r.fecha, hora: r.hora, dia: DIAS[d.getDay()], hora_n: +r.hora.slice(0, 2),
        autopista: r.autopista, portico: r.portico, tarifa, monto: Math.round(r.monto), extra_horario: extra,
        estado: r.estado || 'Sin dato', inferida
      };
    }).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  }

  g.MiTagNorm = { fusionar, normalizar, key };
})(typeof window !== 'undefined' ? window : globalThis);
