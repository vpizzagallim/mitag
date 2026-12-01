// Mi TAG · cálculos y gráficos
(function () {
const d3 = window.d3;

// ---------------- cálculos ----------------
dash.calc('meses', {
  inputs: ['transitos'],
  fn: (transitos) => d3.rollups(transitos, v => {
    const total = d3.sum(v, r => +r.monto);
    const byAut = d3.rollups(v, w => d3.sum(w, r => +r.monto), r => r.autopista).sort((a, b) => b[1] - a[1]);
    const punta = v.filter(r => r.tarifa === 'Punta' || r.tarifa === 'Saturación');
    const max = d3.greatest(v, r => +r.monto);
    const extra = d3.sum(punta, r => +(r.extra_horario || 0));
    return {
      total, pasadas: v.length, dias: new Set(v.map(r => r.fecha)).size, extra, base: total - extra,
      n_punta: punta.length, top_autopista: byAut[0][0], top_pct: Math.round(byAut[0][1] / total * 100),
      max_monto: +max.monto,
      max_desc: `${max.autopista} · ${max.portico} · ${max.dia} ${max.fecha.slice(8)}/${max.fecha.slice(5, 7)} ${max.hora}`
    };
  }, r => r.mes).map(([mes, o]) => ({mes, ...o})).sort((a, b) => d3.ascending(a.mes, b.mes))
});
dash.calc('por_autopista', {
  inputs: ['transitos'],
  fn: (transitos) => d3.rollups(transitos, v => ({pasadas: v.length, monto: d3.sum(v, r => +r.monto)}), r => r.mes, r => r.autopista)
    .flatMap(([mes, as]) => as.map(([autopista, o]) => ({mes, autopista, ...o})))
});
dash.calc('por_portico', {
  inputs: ['transitos'],
  fn: (transitos) => d3.rollups(transitos, v => ({
      pasadas: v.length, monto: d3.sum(v, r => +r.monto),
      m_punta: d3.sum(v.filter(r => r.tarifa === 'Punta'), r => +r.monto),
      m_sat: d3.sum(v.filter(r => r.tarifa === 'Saturación'), r => +r.monto)
    }), r => r.mes, r => r.autopista, r => r.portico)
    .flatMap(([mes, as]) => as.flatMap(([autopista, ps]) => ps.map(([portico, o]) => ({mes, autopista, portico, ...o, m_fuera: o.monto - o.m_punta - o.m_sat}))))
});
dash.calc('por_dia_hora', {
  inputs: ['transitos'],
  fn: (transitos) => d3.rollups(transitos, v => ({pasadas: v.length, monto: d3.sum(v, r => +r.monto)}), r => r.mes, r => r.dia, r => +r.hora_n)
    .flatMap(([mes, ds]) => ds.flatMap(([dia, hs]) => hs.map(([hora_n, o]) => ({mes, dia, hora_n, ...o}))))
});
dash.calc('punta', { inputs: ['transitos'], fn: (t) => t.filter(r => r.tarifa === 'Punta' || r.tarifa === 'Saturación') });
window.tgHoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
dash.calc('cuentas_resumen', {
  inputs: ['cuentas'],
  fn: (cuentas) => { const hoy = tgHoy(); const venc = cuentas.filter(c => c.vencimiento && c.vencimiento < hoy && !c.pagada);
    const pend = cuentas.filter(c => !c.pagada);
    return [{n: pend.length, total: d3.sum(pend, c => +c.monto), vencido: d3.sum(venc, c => +c.monto), n_venc: venc.length, otros: d3.sum(pend, c => +(c.otros || 0))}]; }
});

// ---------------- utilidades ----------------
const tgFmt = window.tgFmt = (n) => '$' + d3.format(',.0f')(n).replace(/,/g, '.');
const tgMesNombre = (m) => ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][+m.slice(5) - 1] + ' ' + m.slice(0, 4);
const tgMeses = () => { const d = dash.data('meses'); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
const tgMesSel = () => { const ms = tgMeses(); if (!ms.length) return null; return window.tgMes && ms.some(m => m.mes === window.tgMes) ? window.tgMes : ms[ms.length - 1].mes; };
const tgRowMes = () => { const m = tgMesSel(); return tgMeses().find(r => r.mes === m) || null; };
const tgPrev = () => { const ms = tgMeses(), m = tgMesSel(); const i = ms.findIndex(r => r.mes === m); return i > 0 ? ms[i - 1] : null; };
const tgRows = () => { const d = dash.data('transitos'), m = tgMesSel(); return d.status === 'ok' && Array.isArray(d.data) ? d.data.filter(r => r.mes === m) : []; };
const tgRedraw = () => dash.redrawAll();
const tgColors = {'Costanera Norte':'#22d3ee','Autopista Central':'#fb923c','Vespucio Norte':'#a78bfa','Vespucio Oriente':'#4ade80','Nororiente':'#f472b6','Túnel San Cristóbal':'#facc15','Acceso Vial AMB':'#2dd4bf','Ruta 78':'#e879f9','Los Libertadores (interurbana)':'#94a3b8','Nueva Aconcagua (interurbana)':'#94a3b8'};
const tgTip = (el) => d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
const tgShow = (tip, el, e, w, text) => { const [mx, my] = d3.pointer(e, el); const W = el.clientWidth; tip.style('display', null).style('left', Math.max(0, Math.min(mx + 12, W - w)) + 'px').style('top', (my + 14) + 'px').text(text); };
const vacio = (el, msg) => { el.replaceChildren(); const p = document.createElement('p'); p.className = 'muted'; p.style.margin = '0'; p.style.fontSize = '13px'; p.textContent = msg || 'Sin datos todavía.'; el.append(p); };

// ---------------- pestañas ----------------
const irA = (tab) => {
  document.querySelectorAll('.tga .tab').forEach(x => { const on = x.dataset.tab === tab; x.classList.toggle('on', on); x.setAttribute('aria-selected', on ? 'true' : 'false'); });
  document.querySelectorAll('.tga [data-panel]').forEach(p => { p.hidden = p.dataset.panel !== tab; });
  dash.setLink(tab);
  if (tab === 'mapa') { window.tgMapT = null; dash.draw('chMapa'); }
  if (['resumen', 'horarios', 'porticos'].includes(tab)) dash.redrawAll();
};
window.MiTagIrA = irA;
document.querySelectorAll('.tga .tab').forEach(b => b.addEventListener('click', () => irA(b.dataset.tab)));
document.querySelectorAll('.tga [data-ir]').forEach(b => b.addEventListener('click', () => irA(b.dataset.ir)));

// pantalla completa (computador)
(() => {
  const app = document.getElementById('app');
  const sync = () => { const on = document.fullscreenElement === app;
    document.querySelectorAll('.tga .tgfs').forEach(b => { b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.querySelector('.fs-a').hidden = on; b.querySelector('.fs-b').hidden = !on; }); };
  document.querySelectorAll('.tga .tgfs').forEach(b => {
    if (!app.requestFullscreen) { b.hidden = true; return; }
    b.addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else app.requestFullscreen().catch(() => {}); });
  });
  document.addEventListener('fullscreenchange', () => { sync(); window.tgMapT = null; dash.draw('chMapa'); });
})();
let rsz; window.addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { window.tgMapT = null; dash.redrawAll(); }, 200); });

// ---------------- cabecera y resumen ----------------
dash.draw('subtitulo', (el) => { const s = MiTag.estado; el.textContent = s && s.demo ? 'datos de ejemplo' : (s && s.patente ? s.patente + ' · autopistas RM' : 'autopistas de Santiago'); });
dash.draw('selMes', (sel) => {
  const ms = tgMeses();
  sel.hidden = !ms.length;
  sel.replaceChildren(...ms.slice().reverse().map(r => new Option(tgMesNombre(r.mes), r.mes)));
  sel.value = tgMesSel() || '';
  sel.onchange = () => { window.tgMes = sel.value; window.tgSel = null; window.tgMapT = null; tgRedraw(); };
});
dash.draw('leadMes', (el) => { const m = tgMesSel(); el.textContent = m ? tgMesNombre(m) : '—'; });
const txt = (name, field, fmt) => dash.draw(name, (el) => { const k = tgRowMes(); el.textContent = k ? fmt(k[field]) : '—'; });
txt('kTotal', 'total', tgFmt);
txt('kPasadas', 'pasadas', String);
txt('kDias', 'dias', String);
txt('kExtra', 'extra', tgFmt);
dash.draw('kTotalVs', (el) => {
  const k = tgRowMes(), p = tgPrev();
  el.replaceChildren();
  if (!k) { el.textContent = '—'; return; }
  if (!p) { el.textContent = 'primer mes con datos'; return; }
  const d = (k.total - p.total) / p.total;
  const s = document.createElement('span'); s.className = d > 0 ? 'up' : 'down';
  s.textContent = (d > 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(d * 100)) + '%';
  el.append(s, ` vs ${tgMesNombre(p.mes).split(' ')[0]} (${tgFmt(p.total)})`);
});
dash.draw('insights', (ul) => {
  const v = tgRows(), k = tgRowMes();
  ul.replaceChildren();
  const li = (t, cls) => { const x = document.createElement('li'); if (cls) x.className = cls; x.textContent = t; ul.append(x); return x; };
  const cu = dash.data('cuentas'), hoy = tgHoy();
  const venc = (cu.status === 'ok' && Array.isArray(cu.data)) ? cu.data.filter(c => c.vencimiento && c.vencimiento < hoy && !c.pagada) : [];
  if (venc.length) { const x = li(`Tienes ${venc.length} boleta${venc.length === 1 ? '' : 's'} vencida${venc.length === 1 ? '' : 's'}: ${venc.map(c => c.portal + ' ' + tgFmt(c.monto)).join(' y ')}. Desde el vencimiento corren intereses. Ver Cuentas →`, 'b');
    x.onclick = () => irA('cuentas'); }
  if (!v.length || !k) { if (!venc.length) li('Sin pasadas este mes.'); return; }
  const aut = d3.rollups(v, w => d3.sum(w, r => +r.monto), r => r.autopista).sort((a, b) => b[1] - a[1]);
  li(`${aut[0][0]} se llevó el ${Math.round(aut[0][1] / k.total * 100)}% de tu gasto (${tgFmt(aut[0][1])}).`);
  const caro = v.filter(r => r.tarifa === 'Punta' || r.tarifa === 'Saturación');
  if (caro.length) {
    const porDia = d3.rollups(caro, w => d3.sum(w, r => +(r.extra_horario || 0)), r => r.fecha).sort((a, b) => b[1] - a[1]);
    const r0 = caro.find(r => r.fecha === porDia[0][0]);
    li(`Pagaste ${tgFmt(k.extra)} extra por horario punta o saturación. El peor día fue el ${({Lun:'lunes',Mar:'martes','Mié':'miércoles',Jue:'jueves',Vie:'viernes','Sáb':'sábado',Dom:'domingo'})[r0.dia]} ${r0.fecha.slice(8)}/${r0.fecha.slice(5, 7)} (+${tgFmt(porDia[0][1])}).`, 'w');
  } else li('Todas tus pasadas fueron en horario fuera de punta: cero recargo.');
  const por = d3.rollups(v, w => w.length, r => r.autopista + ' · ' + r.portico).sort((a, b) => b[1] - a[1]);
  li(`Tu pórtico más frecuente: ${por[0][0]} (${por[0][1]} veces).`);
  const dias = d3.rollups(v, w => w.length, r => r.dia).sort((a, b) => b[1] - a[1]);
  const fin = v.filter(r => r.dia === 'Sáb' || r.dia === 'Dom').length;
  li(`El ${Math.round(fin / v.length * 100)}% de tus pasadas fue en fin de semana; el día que más usas autopista es el ${({Lun:'lunes',Mar:'martes','Mié':'miércoles',Jue:'jueves',Vie:'viernes','Sáb':'sábado',Dom:'domingo'})[dias[0][0]]}.`);
  li(`La pasada más cara: ${tgFmt(k.max_monto)} en ${k.max_desc}.`, 'w');
});

dash.draw('chMeses', (el) => {
  const ms = tgMeses();
  el.replaceChildren();
  if (!ms.length) { vacio(el); return; }
  const sel = tgMesSel(), W = el.clientWidth || 300, H = 150, m = {t: 20, r: 6, b: 22, l: 6};
  const x = d3.scaleBand().domain(ms.map(r => r.mes)).range([m.l, W - m.r]).padding(.4);
  const y = d3.scaleLinear().domain([0, d3.max(ms, r => r.total) * 1.15]).range([H - m.b, m.t]);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Total por mes');
  const g = svg.selectAll('g').data(ms).join('g').style('cursor', 'pointer');
  g.append('rect').attr('x', r => x(r.mes)).attr('width', x.bandwidth()).attr('y', r => y(r.base)).attr('height', r => y(0) - y(r.base)).attr('rx', 4)
    .style('fill', r => r.mes === sel ? '#38bdf8' : '#334155');
  g.append('rect').attr('x', r => x(r.mes)).attr('width', x.bandwidth()).attr('y', r => y(r.total)).attr('height', r => y(r.base) - y(r.total)).style('fill', '#f43f5e');
  g.append('text').attr('x', r => x(r.mes) + x.bandwidth() / 2).attr('y', r => y(r.total) - 6).attr('text-anchor', 'middle').style('fill', '#e6e9ee').text(r => tgFmt(r.total));
  g.append('text').attr('x', r => x(r.mes) + x.bandwidth() / 2).attr('y', H - 5).attr('text-anchor', 'middle').text(r => tgMesNombre(r.mes).split(' ')[0].slice(0, ms.length > 6 ? 3 : 20));
  const tip = tgTip(el);
  g.on('pointermove', (e, r) => tgShow(tip, el, e, 240, `${tgMesNombre(r.mes)}: ${tgFmt(r.total)} · recargo ${tgFmt(r.extra)}`))
    .on('pointerleave', () => tip.style('display', 'none'))
    .on('click', (e, r) => { window.tgMes = r.mes; window.tgSel = null; window.tgMapT = null; tgRedraw(); });
});

dash.draw('chAut', (el) => {
  const d = dash.data('por_autopista');
  el.replaceChildren();
  if (d.status !== 'ok' || !d.data.length) { vacio(el); return; }
  const sel = tgMesSel(), p = tgPrev();
  const rows = d.data.filter(r => r.mes === sel).sort((a, b) => b.monto - a.monto);
  const prev = new Map(d.data.filter(r => p && r.mes === p.mes).map(r => [r.autopista, r.monto]));
  const W = el.clientWidth || 300, bh = 28, labW = Math.min(150, W * .38), valW = 70, H = rows.length * bh + 4;
  const x = d3.scaleLinear().domain([0, d3.max([...rows.map(r => r.monto), ...prev.values()]) || 1]).range([0, Math.max(40, W - labW - valW)]);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Monto por autopista');
  const g = svg.selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${i * bh})`);
  g.append('text').attr('x', 0).attr('y', 17).style('fill', '#cbd5e1').text(r => r.autopista.replace(' (interurbana)', ' ·int'))
    .each(function () { let t = d3.select(this), s = t.text(); while (this.getComputedTextLength() > labW - 8 && s.length > 4) { s = s.slice(0, -2); t.text(s + '…'); } });
  g.append('rect').attr('x', labW).attr('y', 6).attr('height', 14).attr('rx', 7).attr('width', r => Math.max(3, x(r.monto))).style('fill', r => tgColors[r.autopista] || '#94a3b8');
  g.filter(r => prev.has(r.autopista)).append('rect').attr('x', r => labW + x(prev.get(r.autopista)) - 1).attr('y', 2).attr('width', 2).attr('height', 22).style('fill', '#e6e9ee').style('opacity', .7);
  g.append('text').attr('x', r => labW + Math.max(x(r.monto), prev.has(r.autopista) ? x(prev.get(r.autopista)) : 0) + 6).attr('y', 17).text(r => tgFmt(r.monto));
  const tip = tgTip(el);
  g.on('pointermove', (e, r) => tgShow(tip, el, e, 250, `${r.autopista}: ${r.pasadas} pasadas · ${tgFmt(r.monto)}` + (prev.has(r.autopista) ? ` (antes ${tgFmt(prev.get(r.autopista))})` : '')))
    .on('pointerleave', () => tip.style('display', 'none'));
});

// ---------------- mapa ----------------
dash.draw('chMapa', {
  mount: () => ({timer: null}),
  update: (el, st) => {
    if (st.timer) { clearInterval(st.timer); st.timer = null; }
    if (el.closest('[data-panel]').hidden) return;
    el.replaceChildren();
    const L = dash.data('mapa_lineas'), P = dash.data('mapa_porticos');
    let mAut = window.tgMapAut || '';
    if (mAut && !tgRows().some(r => r.autopista === mAut)) mAut = '';
    const v = tgRows().filter(r => !mAut || r.autopista === mAut);
    if (L.status !== 'ok' || P.status !== 'ok') { vacio(el, 'Cargando mapa…'); return; }
    const modo = window.tgModo || 'pasadas';
    const meta = L.data.find(l => l.tipo === 'meta');
    const W = meta ? +meta.lx : 1000, H = meta ? +meta.ly : 634;
    const pts = s => String(s).split(';').map(p => p.split(',').map(Number));
    const vias = L.data.filter(l => l.tipo === 'via').map(l => ({...l, p: pts(l.puntos)}));
    const agg = d3.rollup(v, w => ({n: w.length, m: d3.sum(w, r => +r.monto), punta: w.filter(r => r.tarifa === 'Punta' || r.tarifa === 'Saturación').length}), r => r.autopista + '|' + r.portico);
    const fuera = [];
    const conocidos = new Set(P.data.map(p => p.autopista + '|' + p.portico));
    v.forEach(r => { if (!conocidos.has(r.autopista + '|' + r.portico)) { conocidos.add(r.autopista + '|' + r.portico); fuera.push({autopista: r.autopista, portico: r.portico, ...agg.get(r.autopista + '|' + r.portico)}); } });
    const nodes = P.data.map(p => {
      const a = agg.get(p.autopista + '|' + p.portico) || {n: 0, m: 0, punta: 0};
      if (p.x == null || p.x === '') { fuera.push({...p, ...a}); return null; }
      return {...p, ...a, x: +p.x, y: +p.y, color: tgColors[p.autopista] || '#94a3b8'};
    }).filter(n => n && (!mAut || n.autopista === mAut));
    const val = n => modo === 'plata' ? n.m : n.n;
    const rad = n => n.n ? 6 : 3.5;
    const kk = n => n.autopista + '|' + n.portico;
    const rank = new Map(nodes.filter(n => n.n > 0).sort((a, b) => val(b) - val(a)).slice(0, 3).map((n, i) => [kk(n), i + 1]));
    const lab = n => (n.autopista === 'Vespucio Oriente' ? 'AVO' : n.portico) + ' · ' + (modo === 'plata' ? tgFmt(n.m) : n.n + '×');

    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('preserveAspectRatio', 'xMidYMid meet')
      .style('width', '100%').style('height', '100%').style('min-height', '380px').style('touch-action', 'none').style('cursor', 'grab')
      .attr('role', 'img').attr('aria-label', 'Mapa de autopistas de Santiago con tus pórticos');
    const root = svg.append('g');
    const rio = L.data.find(l => l.tipo === 'rio');
    if (rio) root.append('path').attr('d', d3.line().curve(d3.curveCatmullRom)(pts(rio.puntos))).attr('fill', 'none').attr('stroke', '#0e2a3a').attr('stroke-width', 7).attr('vector-effect', 'non-scaling-stroke').attr('stroke-linecap', 'round');
    const hitos = root.append('g').selectAll('text').data(L.data.filter(l => l.tipo === 'hito')).join('text').attr('x', l => +l.lx).attr('y', l => +l.ly).style('fill', '#3b4757').text(l => l.autopista);
    const usadas = new Set(nodes.filter(n => n.n > 0).map(n => n.autopista));
    root.append('g').selectAll('path').data(vias).join('path')
      .attr('d', l => d3.line()(l.p)).attr('fill', 'none').attr('stroke', l => l.color).attr('vector-effect', 'non-scaling-stroke').attr('stroke-width', l => usadas.has(l.autopista) ? 5 : 2.5)
      .attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round').style('opacity', l => mAut && l.autopista !== mAut ? .07 : (usadas.has(l.autopista) ? .9 : .3));
    const labs = root.append('g').selectAll('text').data(vias.filter(l => l.etiqueta && (!mAut || l.autopista === mAut))).join('text')
      .attr('x', l => +l.lx).attr('y', l => +l.ly).style('fill', l => l.color).style('font-weight', 600).text(l => l.autopista);
    const sel = window.tgSel;
    const node = root.append('g').selectAll('g').data(nodes.sort((a, b) => val(a) - val(b))).join('g').style('cursor', 'pointer');
    node.append('circle').attr('class', 'halo').attr('r', n => rad(n) + 5).style('fill', 'none').style('stroke', n => n.color).style('stroke-width', 2).style('opacity', 0);
    node.append('circle').attr('r', rad)
      .style('fill', n => n.n ? n.color : '#0a0c10').style('fill-opacity', n => n.n ? .9 : 1)
      .style('stroke', n => (sel === kk(n)) ? '#ffffff' : (n.n ? '#0a0c10' : n.color)).style('stroke-width', n => (sel === kk(n)) ? 3 : 1.5);
    node.filter(n => n.punta > 0).append('circle').attr('r', 3).attr('cx', -6).attr('cy', -6).style('fill', '#f43f5e').style('stroke', '#0a0c10');
    node.filter(n => rank.has(kk(n))).append('circle').attr('r', 11).style('fill', 'none').style('stroke', '#fde68a').style('stroke-width', 1.5).style('stroke-dasharray', '3 2');
    const tags = node.filter(n => n.n > 0).append('g').attr('transform', 'translate(10,-6)');
    const tagTxt = n => (rank.has(kk(n)) ? '#' + rank.get(kk(n)) + ' ' : '') + lab(n);
    tags.append('rect').attr('rx', 6).attr('y', -11).attr('height', 15)
      .attr('width', n => tagTxt(n).length * 6.3 + 10)
      .style('fill', n => rank.has(kk(n)) ? '#fde68a' : 'rgba(10,12,16,.85)').style('stroke', n => rank.has(kk(n)) ? 'none' : '#334155');
    tags.append('text').attr('x', 5).attr('y', 0).style('font-size', '10.5px').style('font-weight', n => rank.has(kk(n)) ? 700 : 400)
      .style('fill', n => rank.has(kk(n)) ? '#0a0c10' : '#cbd5e1').text(tagTxt);
    const tagOtros = tags.filter(n => !rank.has(kk(n)));
    const tip = tgTip(el);
    node.on('pointermove', (e, n) => tgShow(tip, el, e, 300, `${n.nombre || n.portico} · ${n.autopista} · ${n.n} pasadas · ${tgFmt(n.m)}`))
      .on('pointerleave', () => tip.style('display', 'none'))
      .on('click', (e, n) => { e.stopPropagation(); window.tgSel = kk(n); dash.draw('chMapa'); dash.draw('mapDet');
        if (window.innerWidth <= 760) document.querySelector('.tga .det').scrollIntoView({behavior: 'smooth'}); });

    const sc = () => Math.min((el.clientWidth || 600) / W, (el.clientHeight || 420) / H) || 1;
    const apply = (t) => { root.attr('transform', t); const f = 1 / (t.k * sc());
      node.attr('transform', n => `translate(${n.x + (+n.nx || 0) * (+n.lado || 0) * 8 * f},${n.y + (+n.ny || 0) * (+n.lado || 0) * 8 * f}) scale(${f})`);
      hitos.style('font-size', (12 * f) + 'px'); labs.style('font-size', (13 * f) + 'px'); tagOtros.style('display', t.k * sc() > 2.2 ? null : 'none'); };
    const zoom = d3.zoom().scaleExtent([0.8, 14]).on('zoom', e => apply(e.transform));
    svg.call(zoom).on('dblclick.zoom', null);
    const key = mAut + '|' + tgMesSel();
    const usados = nodes.filter(n => n.n > 0), urbanos = usados.filter(n => n.autopista !== 'Ruta 78');
    const box = window.tgMapT && window.tgMapT.key === key ? null : ((el.clientWidth < 600 && urbanos.length) ? urbanos : (usados.length ? usados : nodes));
    if (box && box.length) {
      const [x0, x1] = d3.extent(box, n => n.x), [y0, y1] = d3.extent(box, n => n.y);
      const vw = (el.clientWidth || 600) / sc(), vh = (el.clientHeight || 420) / sc();
      const k0 = Math.max(1, Math.min(10, 0.75 * Math.min(vw / Math.max(80, x1 - x0), vh / Math.max(80, y1 - y0))));
      svg.call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(k0).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
    } else if (window.tgMapT) svg.call(zoom.transform, window.tgMapT.t);
    zoom.on('end', e => { window.tgMapT = {key, t: e.transform}; });

    const ctl = d3.select(el).append('div').attr('class', 'mapctl');
    [['pasadas', 'Por pasadas'], ['plata', 'Por plata']].forEach(([k, t]) => ctl.append('button').attr('class', 'btn' + (modo === k ? ' on' : '')).text(t).on('click', () => { window.tgModo = k; dash.draw('chMapa'); }));
    const autSel = ctl.append('select').attr('class', 'tsel').attr('aria-label', 'Filtrar por autopista').style('font-size', '12px').style('padding', '5px 8px');
    const autList = [...new Set(tgRows().map(r => r.autopista))].sort();
    autSel.selectAll('option').data(['', ...autList]).join('option').attr('value', d => d).text(d => d || 'Todas las autopistas');
    autSel.property('value', mAut).on('change', function () { window.tgMapAut = this.value || null; window.tgSel = null; window.tgMapT = null; dash.draw('chMapa'); dash.draw('mapDet'); });
    const playBtn = ctl.append('button').attr('class', 'btn').text('▶ Reproducir');
    ctl.append('button').attr('class', 'btn').text('⤢ Encuadrar').on('click', () => { window.tgMapT = null; dash.draw('chMapa'); });
    const fz = d3.rollups(fuera.filter(f => f.n > 0), w => ({n: d3.sum(w, f => f.n), m: d3.sum(w, f => f.m)}), f => f.autopista);
    fz.forEach(([a, o]) => ctl.append('button').attr('class', 'btn').text(`↗ ${a.replace(' (interurbana)', '')}: ${o.n} · ${tgFmt(o.m)}`)
      .on('click', () => { window.tgSel = 'AUT|' + a; dash.draw('mapDet'); }));
    const bar = d3.select(el).append('div').attr('class', 'play');
    const lbl = bar.append('span').text('Arrastra y haz zoom · toca un pórtico · punto rojo = cobró en punta');
    const prog = bar.append('div').attr('class', 'bar').append('i');
    playBtn.on('click', () => {
      if (st.timer) { clearInterval(st.timer); st.timer = null; playBtn.text('▶ Reproducir'); node.style('opacity', 1); return; }
      const dias = [...new Set(v.map(r => r.fecha))].sort(); if (!dias.length) return;
      let i = 0, acum = 0; playBtn.text('■ Detener');
      node.style('opacity', .15);
      const step = () => {
        if (i >= dias.length) { clearInterval(st.timer); st.timer = null; playBtn.text('▶ Reproducir'); node.style('opacity', 1); node.select('.halo').attr('class', 'halo').style('opacity', 0); lbl.text(`Fin del mes: ${tgFmt(acum)} en ${v.length} pasadas`); return; }
        const f = dias[i], hoy = v.filter(r => r.fecha === f), keys = new Set(hoy.map(r => r.autopista + '|' + r.portico));
        acum += d3.sum(hoy, r => +r.monto);
        node.style('opacity', n => keys.has(kk(n)) ? 1 : .15);
        node.select('.halo').attr('class', n => keys.has(kk(n)) ? 'halo pulse' : 'halo').style('opacity', n => keys.has(kk(n)) ? .9 : 0)
          .style('transform-box', 'fill-box').style('transform-origin', 'center');
        lbl.text(`${hoy[0].dia} ${f.slice(8)}/${f.slice(5, 7)} · ${hoy.length} pasadas · ${tgFmt(d3.sum(hoy, r => +r.monto))} · acumulado ${tgFmt(acum)}`);
        prog.style('width', ((i + 1) / dias.length * 100) + '%');
        i++;
      };
      step(); st.timer = setInterval(step, 1100);
    });
  }
});

dash.draw('mapDet', (el) => {
  let mAut = window.tgMapAut || '';
  if (mAut && !tgRows().some(r => r.autopista === mAut)) mAut = '';
  const v = tgRows().filter(r => !mAut || r.autopista === mAut), sel = window.tgSel;
  const Pd = dash.data('mapa_porticos');
  const PI = new Map((Pd.status === 'ok' ? Pd.data : []).map(p => [p.autopista + '|' + p.portico, p]));
  el.replaceChildren();
  const h = (tag, cls, t) => { const x = document.createElement(tag); if (cls) x.className = cls; if (t != null) x.textContent = t; return x; };
  if (!sel) {
    el.append(h('h3', null, mAut || 'Tu mapa del mes'));
    if (mAut) el.append(h('p', 'sub', `${v.length} pasadas · ${tgFmt(d3.sum(v, r => +r.monto))} · recargo ${tgFmt(d3.sum(v, r => +(r.extra_horario || 0)))}`));
    el.append(h('p', 'hint', 'Cada punto es un pórtico. Los 3 que más usas llevan una etiqueta amarilla; acércate con zoom para ver la cifra de todos. Los puntos rojos marcan pórticos donde te cobraron punta o saturación. Toca uno para ver cuántas veces pasaste, cuánto pagaste y a qué horas.'));
    const top = d3.rollups(v, w => ({n: w.length, m: d3.sum(w, r => +r.monto)}), r => r.autopista + '|' + r.portico).sort((a, b) => b[1].m - a[1].m).slice(0, 5);
    if (top.length) {
      el.append(h('p', 'sub', 'Los 5 pórticos que más te cobraron'));
      const lst = h('div', 'list');
      top.forEach(([k, o]) => { const row = h('div'); const a = h('span', null, (PI.get(k) && PI.get(k).nombre) || k.replace('|', ' · ')); a.style.cursor = 'pointer'; a.onclick = () => { window.tgSel = k; dash.draw('chMapa'); dash.draw('mapDet'); }; row.append(a, h('span', null, `${o.n}× · ${tgFmt(o.m)}`)); lst.append(row); });
      el.append(lst);
    }
    return;
  }
  const isAut = sel.startsWith('AUT|');
  const [aut, por] = isAut ? [sel.slice(4), null] : sel.split('|');
  const rows = v.filter(r => r.autopista === aut && (isAut || r.portico === por)).sort((a, b) => d3.descending(a.fecha + a.hora, b.fecha + b.hora));
  el.append(h('h3', null, isAut ? aut : por));
  const pi = PI.get(sel);
  el.append(h('p', 'sub', isAut ? 'Peajes fuera de Santiago' : [aut + ' · pórtico ' + por, pi && pi.nombre, pi && pi.km ? String(pi.km).replace('.', ',') + ' km de tramo' : ''].filter(Boolean).join(' · ')));
  const nums = h('div', 'nums');
  const chip = (b, s, bad) => { const c = h('div', 'chip' + (bad ? ' bad' : '')); c.append(h('b', null, b), h('span', null, s)); return c; };
  const tot = d3.sum(rows, r => +r.monto), ex = d3.sum(rows, r => +(r.extra_horario || 0));
  nums.append(chip(String(rows.length), 'pasadas'), chip(tgFmt(tot), 'pagado'), chip(rows.length ? tgFmt(tot / rows.length) : '—', 'promedio por pasada'), chip(tgFmt(ex), 'recargo horario', ex > 0));
  el.append(nums);
  if (!rows.length) { el.append(h('p', 'hint', 'No pasaste por aquí este mes. Prueba otro mes en el selector de arriba.')); }
  else {
    const hrs = d3.rollups(rows, w => w.length, r => +r.hora_n).sort((a, b) => b[1] - a[1]);
    el.append(h('p', 'sub', `Hora más común: ${hrs[0][0]}:00 · ${d3.rollups(rows, w => w.length, r => r.dia).sort((a, b) => b[1] - a[1])[0][0]} es el día que más pasas`));
    const lst = h('div', 'list');
    rows.slice(0, 12).forEach(r => { const row = h('div'); const p = h('span', 'pill p-' + String(r.tarifa).split(' ')[0], r.tarifa); row.append(h('span', null, `${r.dia} ${r.fecha.slice(8)}/${r.fecha.slice(5, 7)} ${r.hora}`), p, h('span', null, tgFmt(+r.monto))); lst.append(row); });
    el.append(lst);
    if (rows.length > 12) el.append(h('p', 'sub', `y ${rows.length - 12} más en la pestaña Pasadas`));
  }
  const back = h('button', 'btn', '← Volver al resumen del mapa'); back.style.marginTop = '12px';
  back.onclick = () => { window.tgSel = null; dash.draw('chMapa'); dash.draw('mapDet'); };
  el.append(back);
});

// ---------------- horarios y pórticos ----------------
dash.draw('chHeat', (el) => {
  const d = dash.data('por_dia_hora');
  el.replaceChildren();
  if (el.closest('[data-panel]').hidden) return;
  if (d.status !== 'ok' || !d.data.length) { vacio(el); return; }
  const sel = tgMesSel(), rows = d.data.filter(r => r.mes === sel);
  const dias = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
  const W = el.clientWidth || 320, left = 34, top = 4, bottom = 22, cw = (W - left) / 24, ch = 26, H = top + dias.length * ch + bottom;
  const idx = new Map(rows.map(r => [r.dia + '|' + r.hora_n, r]));
  const c = d3.scaleSequential([0, d3.max(d.data, r => r.monto)], d3.interpolateRgbBasis(['#1e293b', '#f59e0b', '#f43f5e']));
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Pasadas por día y hora');
  dias.forEach((dia, i) => {
    svg.append('text').attr('x', 0).attr('y', top + i * ch + 17).text(dia);
    d3.range(24).forEach(hh => {
      const r = idx.get(dia + '|' + hh);
      svg.append('rect').datum(r || null).attr('x', left + hh * cw + 1).attr('y', top + i * ch + 1).attr('width', Math.max(1, cw - 2)).attr('height', ch - 2).attr('rx', 3)
        .style('fill', r ? c(r.monto) : '#141922');
    });
  });
  [0, 6, 12, 18, 23].forEach(hh => svg.append('text').attr('x', left + hh * cw + cw / 2).attr('y', H - 5).attr('text-anchor', 'middle').text(hh + 'h'));
  const tip = tgTip(el);
  svg.selectAll('rect').on('pointermove', (e, r) => { if (!r) { tip.style('display', 'none'); return; } tgShow(tip, el, e, 200, `${r.dia} ${r.hora_n}:00 · ${r.pasadas} pasadas · ${tgFmt(r.monto)}`); })
    .on('pointerleave', () => tip.style('display', 'none'));
});

dash.draw('selAut', (sel) => {
  const d = dash.data('por_autopista'), m = tgMesSel();
  const auts = d.status === 'ok' ? d.data.filter(r => r.mes === m).sort((a, b) => b.monto - a.monto).map(r => r.autopista) : [];
  if (window.tgAut && !auts.includes(window.tgAut)) window.tgAut = null;
  sel.replaceChildren(new Option('Todas las autopistas', ''), ...auts.map(a => new Option(a)));
  sel.value = window.tgAut || '';
  sel.onchange = () => { window.tgAut = sel.value || null; dash.draw('chPor'); };
});
dash.draw('chPor', (el) => {
  const d = dash.data('por_portico');
  el.replaceChildren();
  if (el.closest('[data-panel]').hidden) return;
  if (d.status !== 'ok' || !d.data.length) { vacio(el); return; }
  const aut = window.tgAut, m = tgMesSel();
  const rows = d.data.filter(r => r.mes === m && (!aut || r.autopista === aut)).sort((a, b) => b.monto - a.monto);
  const W = el.clientWidth || 320, bh = 24, labW = Math.min(260, W * .45), valW = 100, H = rows.length * bh + 4;
  const x = d3.scaleLinear().domain([0, d3.max(rows, r => r.monto) || 1]).range([0, Math.max(40, W - labW - valW)]);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Ranking de pórticos');
  const g = svg.selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${i * bh})`);
  g.append('circle').attr('cx', 5).attr('cy', 12).attr('r', 4).style('fill', r => tgColors[r.autopista] || '#94a3b8');
  g.append('text').attr('x', 14).attr('y', 16).style('fill', '#cbd5e1').text(r => (aut ? '' : r.autopista.replace(' (interurbana)', '') + ' · ') + r.portico)
    .each(function () { let t = d3.select(this), s = t.text(); while (this.getComputedTextLength() > labW - 20 && s.length > 4) { s = s.slice(0, -2); t.text(s + '…'); } });
  const segs = [['m_fuera', '#475569'], ['m_punta', '#f59e0b'], ['m_sat', '#f43f5e']];
  g.each(function (r) { let x0 = labW; const gg = d3.select(this);
    segs.forEach(([k, col]) => { if (r[k] > 0) { gg.append('rect').attr('x', x0).attr('y', 5).attr('height', 14).attr('width', x(r[k])).style('fill', col); x0 += x(r[k]); } });
    gg.append('text').attr('x', x0 + 6).attr('y', 16).text(`${tgFmt(r.monto)} · ${r.pasadas}×`); });
  const tip = tgTip(el);
  g.on('pointermove', (e, r) => tgShow(tip, el, e, 260, `${r.autopista} · ${r.portico}: ${r.pasadas} pasadas · ${tgFmt(r.monto)}`)).on('pointerleave', () => tip.style('display', 'none'));
});

// ---------------- tablas ----------------
const fila = (r, cols) => { const tr = document.createElement('tr');
  cols.forEach(([k, f, cls]) => { const td = document.createElement('td'); if (cls) td.className = cls;
    if (k === 'tarifa') { const s = document.createElement('span'); s.className = 'pill p-' + String(r.tarifa).split(' ')[0]; s.textContent = r.tarifa + (r.inferida ? '*' : ''); if (r.inferida) s.title = 'Deducida por el monto'; td.append(s); }
    else td.textContent = f ? f(r[k]) : (r[k] ?? '—'); tr.append(td); }); return tr; };
const fdate = v => v.slice(8) + '/' + v.slice(5, 7);
dash.draw('tPunta', (tb) => {
  const d = dash.data('punta'), m = tgMesSel();
  const rows = d.status === 'ok' ? d.data.filter(r => r.mes === m) : [];
  tb.replaceChildren(...rows.map(r => fila(r, [['fecha', fdate], ['hora'], ['autopista', null, 'hm'], ['portico'], ['tarifa'], ['extra_horario', v => v == null ? 'n/d' : '+' + tgFmt(v), 'n']])));
});
dash.draw('tAll', (tb) => {
  const rows = tgRows().slice().sort((a, b) => d3.descending(a.fecha + a.hora, b.fecha + b.hora));
  tb.replaceChildren(...rows.map(r => fila(r, [['fecha', fdate], ['dia', null, 'hm'], ['hora'], ['autopista', null, 'hm'], ['portico'], ['tarifa'], ['monto', tgFmt, 'n'], ['estado', null, 'hm']])));
});

// ---------------- cuentas ----------------
const cRes = () => { const d = dash.data('cuentas_resumen'); return d.status === 'ok' ? d.data[0] : null; };
[['cPagar', 'total'], ['cVenc', 'vencido'], ['cOtros', 'otros']].forEach(([n, f]) => dash.draw(n, (el) => { const r = cRes(); el.textContent = r ? tgFmt(r[f]) : '—'; }));
dash.draw('cPagarN', (el) => { const r = cRes(); el.textContent = r ? `por pagar (${r.n} boleta${r.n === 1 ? '' : 's'})` : 'por pagar'; });
dash.draw('cVencN', (el) => { const r = cRes(); el.textContent = r ? `vencido (${r.n_venc} boleta${r.n_venc === 1 ? '' : 's'})` : 'vencido'; });
dash.draw('cHoy', (el) => { const h = tgHoy(); el.textContent = h.slice(8) + '/' + h.slice(5, 7) + '/' + h.slice(0, 4); });
dash.draw('tCuentas', (tb) => {
  const d = dash.data('cuentas'), hoy = new Date(tgHoy() + 'T00:00:00');
  const rows = d.status === 'ok' ? d.data.slice().sort((a, b) => d3.ascending(a.vencimiento || '9', b.vencimiento || '9')) : [];
  const td = (t, cls) => { const x = document.createElement('td'); if (cls) x.className = cls; x.textContent = t; return x; };
  if (!rows.length) { const tr = document.createElement('tr'); const c = td('Sin boletas todavía.'); c.colSpan = 9; c.className = 'muted'; tr.append(c); tb.replaceChildren(tr); return; }
  tb.replaceChildren(...rows.map(c => {
    const tr = document.createElement('tr');
    const est = document.createElement('td'), s = document.createElement('span');
    if (c.pagada) { s.className = 'est ok'; s.textContent = 'Pagada'; }
    else if (!c.vencimiento) { s.className = 'est prox'; s.textContent = 'Sin fecha'; }
    else {
      const dd = Math.round((hoy - new Date(c.vencimiento + 'T00:00:00')) / 864e5);
      if (dd > 0) { s.className = 'est venc'; s.textContent = `Vencida hace ${dd} día${dd === 1 ? '' : 's'}`; }
      else if (dd >= -3) { s.className = 'est prox'; s.textContent = dd === 0 ? 'Vence hoy' : `Vence en ${-dd} día${dd === -1 ? '' : 's'}`; }
      else { s.className = 'est ok'; s.textContent = `Faltan ${-dd} días`; }
    }
    est.append(s);
    tr.append(td(c.portal), td(c.autopistas || '—', 'hm'), td(c.documento || '—', 'hm'), td(c.periodo || '—', 'hm'), td(c.vencimiento ? c.vencimiento.slice(8) + '/' + c.vencimiento.slice(5, 7) : '—'), est,
      td(c.pasadas == null ? 's/d' : tgFmt(c.pasadas), 'n hm'), td(c.otros == null ? 's/d' : tgFmt(c.otros), 'n hm'), td(tgFmt(c.monto), 'n'));
    return tr;
  }));
});

// ---------------- ajustes, extensión y demo ----------------
const PORTALES = ['Costanera', 'Autopase', 'Vespucio Norte', 'AVO', 'RutaPass'];
let extOK = false;
const btnAct = document.getElementById('btnActualizar');
window.MiTagBtn = (ocupado) => { const s = document.createElement('span'); s.className = 'lbl'; s.textContent = ' ' + (ocupado || 'Actualizar');
  btnAct.disabled = !!ocupado; btnAct.replaceChildren(ocupado ? '…' : '↻', s); };
const prog = document.getElementById('progreso');
const pintaProg = (estados) => {
  prog.replaceChildren(...PORTALES.map(p => { const e = estados[p] || {estado: 'pendiente'}; const row = document.createElement('div');
    const a = document.createElement('span'); a.textContent = p; const b = document.createElement('span');
    b.className = {ok: 'ok', error: 'err', leyendo: 'run', login: 'run', accion: 'run'}[e.estado] || 'muted';
    b.textContent = {ok: '✓ ' + (e.msg || 'listo'), error: '✕ ' + (e.msg || 'error'), leyendo: 'leyendo…', login: '→ ' + (e.msg || 'inicia sesión en la pestaña que se abrió'), accion: '→ ' + (e.msg || 'sigue en la pestaña del portal'), pendiente: '—'}[e.estado] || e.estado;
    row.append(a, b); return row; }));
};
dash.draw('ajEstado', (el) => {
  const s = MiTag.estado;
  if (!extOK) el.textContent = 'No encuentro la extensión Mi TAG en este navegador. Instálala en Chrome o Edge de tu computador; en el celular los datos llegan por la vinculación de abajo.';
  else if (!s || s.demo || !s.actualizado) el.textContent = 'Extensión lista. Aprieta "Actualizar" arriba.';
  else el.textContent = 'Última actualización: ' + new Date(s.actualizado).toLocaleString('es-CL', {dateStyle: 'medium', timeStyle: 'short'}) + '.';
});
window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data || e.data.src !== 'mitag-ext') return;
  const m = e.data;
  if (m.type === 'pong') { extOK = true; document.documentElement.dataset.ext = m.version || '1'; dash.draw('ajEstado'); }
  if (m.type === 'progreso') { pintaProg(m.estados || {}); }
  if (m.type === 'datos' && m.payload) {
    MiTag.recibir(m.payload); window.MiTagSync && MiTagSync.subirSiVinculado();
    MiTagBtn(null);
    if (document.querySelector('[data-panel="bienvenida"]:not([hidden])')) irA('resumen');
  }
  if (m.type === 'fin') { MiTagBtn(null); }
});
const ping = () => window.postMessage({src: 'mitag-page', type: 'ping'}, location.origin);
btnAct.addEventListener('click', () => {
  if (window.MiTagSync && MiTagSync.esLector()) { MiTagSync.bajar(true); return; }
  if (!extOK) { irA('ajustes'); return; }
  MiTagBtn('Actualizando');
  pintaProg({}); irA('ajustes');
  window.postMessage({src: 'mitag-page', type: 'actualizar'}, location.origin);
});
document.getElementById('btnDemo').addEventListener('click', () => { MiTag.aplicar(MiTagDemo.generar(), {persistir: false}); irA('resumen'); });
document.getElementById('lnkExt').href = (window.MITAG_CONFIG && MITAG_CONFIG.extensionUrl) || '#';
document.getElementById('btnExport').addEventListener('click', () => {
  const s = MiTag.estado; if (!s || s.demo) return;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(s)], {type: 'application/json'}));
  a.download = 'mitag-' + tgHoy() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
document.getElementById('inpImport').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { const s = JSON.parse(await f.text()); MiTag.recibir(s); irA('resumen'); } catch (err) { alert('Ese archivo no es una copia de Mi TAG.'); }
});
document.getElementById('btnBorrar').addEventListener('click', () => {
  if (!confirm('¿Borrar todas tus pasadas y la vinculación de este equipo?')) return;
  MiTag.store.clear(); window.MiTagSync && MiTagSync.olvidar(); MiTag.aplicar(null, {persistir: false}); irA('bienvenida');
});
document.addEventListener('mitag:datos', () => { const s = MiTag.estado; document.getElementById('bannerDemo').hidden = !(s && s.demo); });

// ---------------- arranque ----------------
(async () => {
  await Promise.all([MiTag.cargarJSON('mapa_lineas', 'data/mapa_lineas.json'), MiTag.cargarJSON('mapa_porticos', 'data/mapa_porticos.json')]).catch(() => {});
  const guardado = MiTag.store.load();
  MiTag.aplicar(guardado, {persistir: false});
  ping(); setTimeout(ping, 800);
  if (window.MiTagSync) await MiTagSync.iniciar();
  const s = MiTag.estado;
  const pedido = location.hash.slice(1);
  if (!s || !(s.crudas || []).length) irA(pedido === 'ajustes' ? 'ajustes' : 'bienvenida');
  else if (pedido && document.querySelector(`.tga [data-panel="${pedido}"]`)) irA(pedido);
  else irA('resumen');
})();
})();
