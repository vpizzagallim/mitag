// Mi TAG · datos de ejemplo (inventados; no corresponden a ninguna persona)
(function (g) {
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  // recorridos típicos: [autopista, pórtico, tarifa fuera de punta]
  const IDA = [['Costanera Norte', 'P8.0 OP', 584], ['Costanera Norte', 'P3 OP', 719], ['Costanera Norte', 'P5 OP', 716]];
  const VUELTA = [['Costanera Norte', 'P5 PO', 716], ['Costanera Norte', 'P3 PO', 719], ['Costanera Norte', 'P8.0 PO', 584]];
  const FINDE = [['Autopista Central', 'PA10 SN', 286], ['Autopista Central', 'PA31 SN', 369], ['Autopista Central', 'PA13 SN', 182]];
  const AVO = [['Vespucio Oriente', 'Presidente Riesco → Salida Kennedy Poniente', 242]];
  const VN = [['Vespucio Norte', 'P10 P-O', 301], ['Vespucio Norte', 'P12 P-O', 69], ['Vespucio Norte', 'P14 P-O', 483]];

  function generar() {
    const r = rng(20261201), crudas = [];
    const hoy = new Date(); const meses = [-2, -1, 0].map(k => new Date(hoy.getFullYear(), hoy.getMonth() + k, 1));
    const pad = n => String(n).padStart(2, '0');
    const add = (d, hh, mm, ruta, punta) => ruta.forEach(([a, p, b], i) => {
      const m = mm + i * 2, t = punta ? (r() < .15 ? 'TS' : 'TBP') : 'TBFP';
      crudas.push({fecha: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hora: `${pad(hh + Math.floor(m / 60))}:${pad(m % 60)}`, autopista: a, portico: p,
        tarifa: t, monto: Math.round(b * (t === 'TBFP' ? 1 : t === 'TBP' ? 2 : 3)), estado: 'Facturado'});
    });
    meses.forEach(m0 => {
      const fin = m0.getMonth() === hoy.getMonth() ? hoy.getDate() - 1 : new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
      for (let dia = 1; dia <= fin; dia++) {
        const d = new Date(m0.getFullYear(), m0.getMonth(), dia), wd = d.getDay();
        if (wd >= 1 && wd <= 5 && r() < .55) {
          const h1 = r() < .35 ? 7 : 9; add(d, h1, Math.floor(r() * 50), IDA, h1 === 7 && r() < .8);
          if (r() < .7) { const h2 = r() < .4 ? 18 : 20; add(d, h2, Math.floor(r() * 50), VUELTA, h2 === 18); }
          if (r() < .2) add(d, 13, Math.floor(r() * 40), AVO, false);
        } else if ((wd === 0 || wd === 6) && r() < .45) {
          add(d, 11, Math.floor(r() * 40), r() < .5 ? FINDE : VN, false);
        }
      }
    });
    const f = (k) => { const d = new Date(hoy); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
    const cuentas = [
      {portal: 'Costanera', autopistas: 'Costanera Norte · Nororiente · AMB', documento: 'BE 000000001', vencimiento: f(4), monto: 31250, pasadas: 31010, otros: 240, periodo: 'mes anterior'},
      {portal: 'Autopase', autopistas: 'Autopista Central', documento: 'BE 000000002', vencimiento: f(12), monto: 6870, pasadas: 6805, otros: 65, periodo: 'mes anterior'},
      {portal: 'Vespucio Norte', autopistas: 'Vespucio Norte · Túnel San Cristóbal', documento: '00000003', vencimiento: f(-6), monto: 4120, pasadas: 3410, otros: 710, periodo: 'mes anterior'}
    ];
    return {crudas, cuentas, demo: true, actualizado: new Date().toISOString()};
  }
  g.MiTagDemo = {generar};
})(window);
