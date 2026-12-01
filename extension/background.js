// Mi TAG · orquestador.
// Abre cada portal, espera a que la persona tenga sesión iniciada, corre el lector de ese portal
// dentro de la página (con su propia sesión) y manda el resultado a la página de Mi TAG.
// No guarda ni ve claves: el inicio de sesión lo hace la persona en el portal.

const CONECTORES = [
  { portal: 'Costanera', inicio: 'https://www.costaneranorte.cl/Convenios.dll/', dominio: 'costaneranorte.cl', archivo: 'conectores/costanera.js' },
  { portal: 'Autopase', inicio: 'https://www.autopase.cl/', dominio: 'autopase.cl', archivo: 'conectores/autopase.js' },
  { portal: 'Vespucio Norte', inicio: 'https://www.vespucionorte.cl/', dominio: 'vespucionorte.cl', archivo: 'conectores/vespucionorte.js' },
  { portal: 'AVO', inicio: 'https://www.avo.cl/cliente/', dominio: 'avo.cl', archivo: 'conectores/avo.js' },
  { portal: 'RutaPass', inicio: 'https://oficina-virtual.rutapass.cl/privada/detalle-de-transitos', dominio: 'rutapass.cl', archivo: 'conectores/rutapass.js' }
];
const ESPERA_LOGIN_MS = 4 * 60 * 1000;
let corriendo = false;
let estados = {};

const aPaginas = async (msg) => {
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) { try { await chrome.tabs.sendMessage(t.id, msg); } catch (e) { /* pestaña sin puente */ } }
};
const progreso = (portal, estado, msg) => { estados[portal] = { estado, msg }; aPaginas({ type: 'progreso', estados }); };

const esperarCarga = (tabId) => new Promise((res) => {
  const f = (id, info) => { if (id === tabId && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(f); res(); } };
  chrome.tabs.onUpdated.addListener(f);
  chrome.tabs.get(tabId).then(t => { if (t.status === 'complete') { chrome.tabs.onUpdated.removeListener(f); res(); } }).catch(() => res());
});

async function correrLector(tabId, c) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['conectores/comun.js', c.archivo] });
  // cada conector deja su promesa en window.__mitagResultado
  const [{ result: r } = {}] = await chrome.scripting.executeScript({ target: { tabId }, func: () => window.__mitagResultado });
  return r;
}

async function leerPortal(c) {
  progreso(c.portal, 'leyendo');
  // reutilizar una pestaña ya abierta del portal (quizás con sesión) o abrir una nueva
  const abiertas = (await chrome.tabs.query({})).filter(t => t.url && new URL(t.url).hostname.endsWith(c.dominio));
  let tab = abiertas[0], propia = false;
  if (!tab) { tab = await chrome.tabs.create({ url: c.inicio, active: false }); propia = true; }
  const limite = Date.now() + ESPERA_LOGIN_MS;
  const acc = { crudas: [], cuentas: [] };
  const esperarNavegacion = () => new Promise(res => {
    const f = (id, info) => { if (id === tab.id && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(f); res(); } };
    chrome.tabs.onUpdated.addListener(f);
    setTimeout(() => { chrome.tabs.onUpdated.removeListener(f); res(); }, Math.max(1000, limite - Date.now()));
  });
  try {
    while (Date.now() < limite) {
      await esperarCarga(tab.id);
      let r;
      try { r = await correrLector(tab.id, c); } catch (e) { r = { estado: 'error', msg: String(e.message || e) }; }
      if (r && r.estado === 'ok') {
        const cuentas = [...acc.cuentas, ...(r.cuentas || [])];
        const crudas = [...acc.crudas, ...r.crudas];
        // si la boleta vino de una página y el detalle de otra, calcular pasadas y otros cargos
        const sin = cuentas.filter(x => x.pasadas == null).sort((a, b) => String(b.emision || b.vencimiento).localeCompare(String(a.emision || a.vencimiento)))[0];
        if (sin && r.crudas.length && acc.cuentas.length) { const pas = Math.round(r.crudas.reduce((s, x) => s + x.monto, 0)); sin.pasadas = pas; sin.otros = sin.monto - pas; }
        progreso(c.portal, 'ok', `${crudas.length} pasadas` + (cuentas.length ? ' · boleta' : ''));
        return { ...r, crudas, cuentas };
      }
      if (r && (r.estado === 'login' || r.estado === 'accion' || r.estado === 'parcial')) {
        if (r.estado === 'parcial') { acc.crudas.push(...(r.crudas || [])); acc.cuentas.push(...(r.cuentas || [])); }
        progreso(c.portal, r.estado === 'login' ? 'login' : 'accion', r.msg);
        await chrome.tabs.update(tab.id, { active: true });
        await esperarNavegacion();
        await new Promise(r => setTimeout(r, 1500));
        continue;
      }
      progreso(c.portal, 'error', (r && r.msg) || 'no se pudo leer');
      return acc.cuentas.length ? { estado: 'ok', ...acc } : null;
    }
    progreso(c.portal, 'error', 'se acabó el tiempo de espera');
    return acc.cuentas.length ? { estado: 'ok', ...acc } : null;
  } finally {
    if (propia) { try { await chrome.tabs.remove(tab.id); } catch (e) {} }
  }
}

async function actualizar() {
  if (corriendo) return;
  corriendo = true; estados = {};
  const { elegidos } = await chrome.storage.local.get('elegidos');
  const lista = CONECTORES.filter(c => !elegidos || elegidos.includes(c.portal));
  const payload = { crudas: [], cuentas: [], fuentes: {}, actualizado: new Date().toISOString() };
  try {
    for (const c of lista) {
      const r = await leerPortal(c);
      if (!r) continue;
      payload.crudas.push(...r.crudas);
      if (r.cuentas) payload.cuentas.push(...r.cuentas.map(x => ({ portal: c.portal, ...x })));
      if (r.patente && !payload.patente) payload.patente = r.patente;
      payload.fuentes[c.portal] = payload.actualizado;
    }
    await aPaginas({ type: 'datos', payload });
  } finally {
    corriendo = false;
    aPaginas({ type: 'fin' });
  }
}

chrome.runtime.onMessage.addListener((m) => { if (m && m.type === 'actualizar') actualizar(); });

// el ícono de la extensión abre Mi TAG
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getManifest().homepage_url;
  const [t] = await chrome.tabs.query({ url: url + '*' });
  if (t) chrome.tabs.update(t.id, { active: true }); else chrome.tabs.create({ url });
});
