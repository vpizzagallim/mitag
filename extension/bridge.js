// Mi TAG · puente entre la página web y la extensión.
// Solo corre en el sitio oficial (ver "matches" del manifest) y solo atiende mensajes de esa misma página.
(() => {
  const VERSION = chrome.runtime.getManifest().version;
  const enviar = (m) => window.postMessage({ src: 'mitag-ext', ...m }, location.origin);

  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.src !== 'mitag-page') return;
    const t = e.data.type;
    if (t === 'ping') enviar({ type: 'pong', version: VERSION });
    if (t === 'actualizar') chrome.runtime.sendMessage({ type: 'actualizar' });
  });

  chrome.runtime.onMessage.addListener((m) => {
    if (m && (m.type === 'progreso' || m.type === 'datos' || m.type === 'fin')) enviar(m);
  });

  enviar({ type: 'pong', version: VERSION });
})();
