// Mi TAG · utilidades comunes para los lectores de portales (corren dentro de la página del portal)
window.MT = {
  // pide una página del mismo portal con la sesión actual y la devuelve como documento
  async doc(url, opts) {
    const r = await fetch(url, { credentials: 'include', ...(opts || {}) });
    const html = await r.text();
    const d = new DOMParser().parseFromString(html, 'text/html');
    d.__status = r.status; d.__url = r.url;
    return d;
  },
  // envía un formulario de la página tal como lo haría el botón, con cambios en algunos campos
  async enviar(form, cambios, base, accion) {
    const fd = new FormData();
    [...form.elements].forEach(e => {
      if (!e.name || e.disabled) return;
      if ((e.type === 'checkbox' || e.type === 'radio') && !e.checked) return;
      if (e.type === 'submit' || e.type === 'button') return;
      fd.append(e.name, e.value);
    });
    Object.entries(cambios || {}).forEach(([k, v]) => fd.set(k, v));
    const action = accion || new URL(form.getAttribute('action') || base || location.href, base || location.href).href;
    const metodo = accion ? 'POST' : (form.getAttribute('method') || 'get').toUpperCase();
    if (metodo === 'GET') { const u = new URL(action); fd.forEach((v, k) => u.searchParams.set(k, v)); return MT.doc(u.href); }
    return MT.doc(action, { method: 'POST', body: new URLSearchParams(fd) });
  },
  txt: (el) => (el ? el.textContent : '').replace(/\s+/g, ' ').trim(),
  // filas de una tabla como arreglos de texto; encabezado aparte
  tabla(t) {
    const filas = [...t.querySelectorAll('tr')].map(r => [...r.children].map(c => MT.txt(c)));
    return { cab: filas[0] || [], filas: filas.slice(1).filter(f => f.length > 1) };
  },
  // busca la tabla cuyo encabezado contiene todas las palabras
  buscarTabla(d, palabras) {
    return [...d.querySelectorAll('table')].find(t => { const c = MT.txt(t.querySelector('tr')).toLowerCase(); return palabras.every(p => c.includes(p.toLowerCase())); });
  },
  // índice de columna: prueba los nombres en orden; '=texto' exige coincidencia exacta
  col(cab, ...nombres) {
    for (const n of nombres) {
      const ex = n.startsWith('='), q = (ex ? n.slice(1) : n).toLowerCase();
      const i = cab.findIndex(c => ex ? c.toLowerCase() === q : c.toLowerCase().includes(q));
      if (i >= 0) return i;
    }
    return -1;
  },
  // "1.234,56" -> 1234.56 ; "$ 24.157" -> 24157
  num(s) { s = String(s).replace(/[^\d,.-]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/\./g, ''); return +s; },
  // fechas: 2026-11-08 | 08-11-2026 | 08/11/2026 | 08-11-26 | "10 Diciembre 2026"
  fecha(s) {
    s = String(s).trim();
    let m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const MES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
    m = s.toLowerCase().match(/(\d{1,2})\s+(?:de\s+)?([a-záéíóú]+)\s+(?:de\s+)?(\d{4})/);
    if (m) { const i = MES.findIndex(x => x.startsWith(m[2].slice(0, 3))); if (i >= 0) return `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    return null;
  },
  hora: (s) => { const m = String(s).match(/(\d{1,2}):(\d{2})/); return m ? m[1].padStart(2, '0') + ':' + m[2] : null; },
  tarifa(s) {
    s = String(s || '').toLowerCase();
    if (/satur|\bts\b/.test(s)) return 'TS';
    if (/fuera|\btbfp\b|baja/.test(s)) return 'TBFP';
    if (/punta|\btbp\b/.test(s)) return 'TBP';
    if (/única|unica/.test(s)) return 'U';
    return null;
  },
  // límite de meses hacia atrás que se leen
  desde() { const d = new Date(); d.setMonth(d.getMonth() - 6); d.setDate(1); return d.toISOString().slice(0, 10); },
  login: (msg) => ({ estado: 'login', msg }),
  ok: (crudas, extra) => ({ estado: 'ok', crudas, ...(extra || {}) }),
  error: (msg) => ({ estado: 'error', msg })
};
