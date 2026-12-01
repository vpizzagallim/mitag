// Mi TAG · servicio de sincronización (Cloudflare Worker + KV)
// Guarda un bloque cifrado por vínculo. No puede leer el contenido: la llave nunca llega aquí.
//   PUT    /v/:id   cabecera x-token  -> guarda (el primer PUT fija el token)
//   GET    /v/:id                     -> devuelve el bloque
//   DELETE /v/:id   cabecera x-token  -> borra
// Variables: KV namespace "MITAG", variable ALLOWED_ORIGIN (p.ej. https://usuario.github.io)

const MAX = 512 * 1024;           // 512 KB por vínculo
const TTL = 60 * 60 * 24 * 400;   // se borra solo si no se actualiza en ~13 meses

async function sha256(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env) {
    const origin = env.ALLOWED_ORIGIN || '*';
    const cors = {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET,PUT,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,x-token',
      'access-control-max-age': '86400',
      'vary': 'origin'
    };
    const res = (body, status = 200, extra = {}) => new Response(body, {status, headers: {...cors, ...extra}});
    if (req.method === 'OPTIONS') return res(null, 204);

    const m = new URL(req.url).pathname.match(/^\/v\/([A-Za-z0-9_-]{16,64})$/);
    if (!m) return res('Mi TAG sync', 404);
    const id = m[1];

    if (req.method === 'GET') {
      const v = await env.MITAG.get('d:' + id, 'arrayBuffer');
      return v ? res(v, 200, {'content-type': 'application/octet-stream', 'cache-control': 'no-store'}) : res('no existe', 404);
    }

    const token = req.headers.get('x-token') || '';
    if (token.length < 24) return res('token inválido', 401);
    const th = await sha256(token);
    const guardado = await env.MITAG.get('t:' + id);
    if (guardado && guardado !== th) return res('token incorrecto', 403);

    if (req.method === 'DELETE') {
      await env.MITAG.delete('d:' + id); await env.MITAG.delete('t:' + id);
      return res(null, 204);
    }
    if (req.method === 'PUT') {
      const body = await req.arrayBuffer();
      if (body.byteLength > MAX) return res('demasiado grande', 413);
      await env.MITAG.put('t:' + id, th, {expirationTtl: TTL}); // fija el token o renueva el plazo
      await env.MITAG.put('d:' + id, body, {expirationTtl: TTL});
      return res(null, 204);
    }
    return res('método no permitido', 405);
  }
};
