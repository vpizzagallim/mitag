// Mi TAG · sincronización cifrada computador → celular
// El servidor solo guarda bytes cifrados con AES-GCM. La llave viaja en el código QR (después del #),
// que nunca se envía al servidor.
(function (g) {
  const LS = 'mitag.sync';
  const cfg = () => (g.MITAG_CONFIG && g.MITAG_CONFIG.syncUrl || '').replace(/\/$/, '');
  const b64u = {
    enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    dec: (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
  };
  const rand = (n) => b64u.enc(crypto.getRandomValues(new Uint8Array(n)));
  const leer = () => { try { return JSON.parse(localStorage.getItem(LS)) || null; } catch (e) { return null; } };
  const guardar = (v) => { try { v ? localStorage.setItem(LS, JSON.stringify(v)) : localStorage.removeItem(LS); } catch (e) {} };
  const llave = (k, uso) => crypto.subtle.importKey('raw', b64u.dec(k), 'AES-GCM', false, [uso]);

  async function comprimir(txt) {
    const bytes = new TextEncoder().encode(txt);
    if (!g.CompressionStream) return new Uint8Array([0, ...bytes]);
    const gz = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    return new Uint8Array([1, ...new Uint8Array(gz)]);
  }
  async function descomprimir(u8) {
    if (u8[0] === 0) return new TextDecoder().decode(u8.slice(1));
    return await new Response(new Blob([u8.slice(1)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  async function cifrar(obj, k) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await llave(k, 'encrypt'), await comprimir(JSON.stringify(obj)));
    const out = new Uint8Array(12 + ct.byteLength); out.set(iv); out.set(new Uint8Array(ct), 12); return out;
  }
  async function descifrar(buf, k) {
    const u8 = new Uint8Array(buf);
    const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: u8.slice(0, 12)}, await llave(k, 'decrypt'), u8.slice(12));
    return JSON.parse(await descomprimir(new Uint8Array(pt)));
  }

  let msg = '';
  const S = {
    esLector: () => { const v = leer(); return !!(v && v.rol === 'lector'); },
    async subir() {
      const v = leer(), s = g.MiTag.estado;
      if (!cfg() || !v || v.rol !== 'escritor' || !s || s.demo) return;
      const body = await cifrar({crudas: s.crudas, cuentas: s.cuentas, patente: s.patente, actualizado: s.actualizado}, v.key);
      const r = await fetch(`${cfg()}/v/${v.id}`, {method: 'PUT', headers: {'x-token': v.token, 'content-type': 'application/octet-stream'}, body});
      msg = r.ok ? 'Datos enviados al celular ✓' : 'No se pudo enviar (' + r.status + ')';
      g.dash.draw('ajSync');
    },
    subirSiVinculado() { S.subir().catch(e => { msg = 'No se pudo enviar: ' + e.message; g.dash.draw('ajSync'); }); },
    async bajar(avisar) {
      const v = leer(); if (!cfg() || !v || v.rol !== 'lector') return;
      g.MiTagBtn && g.MiTagBtn('Bajando');
      try {
        const r = await fetch(`${cfg()}/v/${v.id}`, {cache: 'no-store'});
        if (r.status === 404) { msg = 'Tu computador todavía no envía datos. Aprieta Actualizar allá.'; }
        else if (!r.ok) { msg = 'No se pudo bajar (' + r.status + ')'; }
        else { const data = await descifrar(await r.arrayBuffer(), v.key); g.MiTag.recibir(data, {reemplazar: true}); msg = 'Al día ✓'; }
      } catch (e) { msg = 'No se pudo bajar: ' + e.message; }
      g.MiTagBtn && g.MiTagBtn(null);
      g.dash.draw('ajSync');
      if (avisar && msg && !msg.endsWith('✓')) alert(msg);
    },
    async iniciar() {
      const m = location.hash.match(/vincular=([\w-]+)\.([\w-]+)/);
      if (m) {
        guardar({rol: 'lector', id: m[1], key: m[2]});
        try { history.replaceState(null, '', location.pathname); } catch (e) {}
      }
      if (S.esLector()) await S.bajar(false);
    },
    olvidar() { guardar(null); }
  };

  async function nuevoVinculo() {
    const v = leer();
    if (v && v.rol === 'escritor') { try { await fetch(`${cfg()}/v/${v.id}`, {method: 'DELETE', headers: {'x-token': v.token}}); } catch (e) {} }
    guardar({rol: 'escritor', id: rand(16), key: rand(32), token: rand(24)});
    await S.subir();
  }

  g.dash.draw('ajSync', (el) => {
    el.replaceChildren();
    const p = (t, cls) => { const x = document.createElement('p'); x.style.margin = '0 0 10px'; x.style.fontSize = '13.5px'; x.style.lineHeight = '1.5'; if (cls) x.className = cls; x.textContent = t; el.append(x); return x; };
    const b = (t, fn, pri) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'tsel' + (pri ? ' pri' : ''); x.textContent = t; x.onclick = fn; return x; };
    if (!cfg()) { p('La sincronización con el celular todavía no está activada en este sitio.', 'muted'); return; }
    const v = leer(), s = g.MiTag.estado;
    if (v && v.rol === 'lector') {
      p('Este equipo está vinculado a tu computador. Toca "Actualizar" para bajar lo último que se leyó allá.');
      p('Tip: en Safari usa Compartir → "Agregar a inicio" para dejar Mi TAG como app.', 'muted');
      const acts = document.createElement('div'); acts.className = 'acts';
      acts.append(b('Desvincular este equipo', () => { S.olvidar(); g.dash.draw('ajSync'); }));
      el.append(acts);
    } else if (v && v.rol === 'escritor') {
      const url = location.origin + location.pathname + '#vincular=' + v.id + '.' + v.key;
      p('Escanea este código con la cámara de tu celular. Se abrirá Mi TAG ya vinculado; cada vez que actualices aquí, los datos le llegan cifrados.');
      const q = document.createElement('div'); q.className = 'qr';
      if (g.qrcode) { const qr = g.qrcode(0, 'M'); qr.addData(url); qr.make(); q.innerHTML = qr.createSvgTag({cellSize: 4, margin: 0, scalable: true}); }
      el.append(q);
      const c = document.createElement('code'); c.className = 'lnk'; c.textContent = url; el.append(c);
      p('Este enlace contiene la llave de tus datos: no lo publiques.', 'muted').style.marginTop = '8px';
      const acts = document.createElement('div'); acts.className = 'acts';
      acts.append(b('Enviar ahora', () => S.subirSiVinculado()), b('Cambiar llave (desvincula los celulares)', async () => { if (confirm('Los celulares vinculados dejarán de recibir datos. ¿Seguir?')) { await nuevoVinculo(); g.dash.draw('ajSync'); } }));
      el.append(acts);
    } else if (s && !s.demo && (s.crudas || []).length) {
      p('Vincula tu celular para ver Mi TAG ahí. Tus datos viajan cifrados y solo tus equipos tienen la llave.');
      el.append(b('Vincular un celular', async () => { await nuevoVinculo(); g.dash.draw('ajSync'); }, true));
    } else {
      p('Si estás en el celular: abre Mi TAG en tu computador, ve a Ajustes → "Vincular un celular" y escanea el código.');
    }
    if (msg) p(msg, 'muted').style.marginTop = '10px';
  });

  g.MiTagSync = S;
})(window);
