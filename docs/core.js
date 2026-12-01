// Mi TAG · núcleo: guarda los datos en el navegador y redibuja.
// Imita una API mínima (dash.calc / dash.draw / dash.data) para que los gráficos queden simples.
(function (g) {
  const LS = 'mitag.v1';
  const datasets = {};          // nombre -> array
  const calcs = {};             // nombre -> {inputs, fn}
  const memo = {};              // nombre -> {ver, data}
  const draws = {};             // nombre -> fn | {mount, update, unmount}
  const states = new WeakMap(); // elemento -> estado de dibujos con mount
  let ver = 0;

  const dash = {
    calc(name, spec) { calcs[name] = spec; },
    draw(name, fn) {
      if (fn) { draws[name] = fn; }
      const f = draws[name]; if (!f) return;
      document.querySelectorAll(`[data-draw="${name}"]`).forEach(el => {
        try {
          if (typeof f === 'function') f(el);
          else { if (!states.has(el)) states.set(el, f.mount ? f.mount(el) : {}); f.update(el, states.get(el)); }
        } catch (e) { console.error('[mitag] dibujo', name, e); }
      });
    },
    data(name) {
      if (datasets[name]) return { status: 'ok', data: datasets[name] };
      const c = calcs[name];
      if (!c) return { status: 'loading', data: null };
      if (memo[name] && memo[name].ver === ver) return { status: 'ok', data: memo[name].data };
      const ins = c.inputs.map(i => dash.data(i));
      if (ins.some(i => i.status !== 'ok')) return { status: 'loading', data: null };
      const data = c.fn(...ins.map(i => i.data));
      memo[name] = { ver, data };
      return { status: 'ok', data };
    },
    setLink(tab) { try { history.replaceState(null, '', '#' + tab); } catch (e) {} },
    redrawAll() { Object.keys(draws).forEach(n => dash.draw(n)); }
  };

  // ---------- almacenamiento local ----------
  const store = {
    load() { try { return JSON.parse(localStorage.getItem(LS)) || null; } catch (e) { return null; } },
    save(s) { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) { console.warn('[mitag] no se pudo guardar', e); } },
    clear() { try { localStorage.removeItem(LS); } catch (e) {} }
  };

  // estado actual: {crudas:[], cuentas:[], actualizado, patente, demo}
  let estado = null;

  function aplicar(s, { persistir = true } = {}) {
    estado = s;
    datasets.transitos = s ? MiTagNorm.normalizar(s.crudas || []) : [];
    datasets.cuentas = s ? (s.cuentas || []) : [];
    ver++;
    if (persistir && s && !s.demo) store.save(s);
    document.dispatchEvent(new CustomEvent('mitag:datos'));
    dash.redrawAll();
  }

  // recibir datos nuevos (desde la extensión o desde el celular sincronizado)
  function recibir(payload, { reemplazar = false } = {}) {
    const prev = (!reemplazar && estado && !estado.demo) ? estado : { crudas: [], cuentas: [] };
    const cuentas = new Map((prev.cuentas || []).map(c => [c.portal + '|' + c.documento, c]));
    (payload.cuentas || []).forEach(c => cuentas.set(c.portal + '|' + c.documento, c));
    // por portal, quedarse solo con la boleta más reciente que siga vigente
    const porPortal = new Map();
    [...cuentas.values()].forEach(c => { const p = porPortal.get(c.portal); if (!p || (c.emision || c.vencimiento) > (p.emision || p.vencimiento)) porPortal.set(c.portal, c); });
    aplicar({
      crudas: MiTagNorm.fusionar(prev.crudas, payload.crudas || []),
      cuentas: [...porPortal.values()],
      patente: payload.patente || prev.patente || null,
      fuentes: { ...(prev.fuentes || {}), ...(payload.fuentes || {}) },
      actualizado: payload.actualizado || new Date().toISOString()
    });
  }

  async function cargarJSON(nombre, url) {
    const r = await fetch(url); datasets[nombre] = await r.json(); ver++;
  }

  g.dash = dash;
  g.MiTag = { store, aplicar, recibir, cargarJSON, get estado() { return estado; } };
})(window);
