# Mi TAG

Mira en qué pórticos, a qué hora y cuánto te cobran las autopistas de Santiago. Gratis y de código abierto.

- `docs/` · la página (estática; GitHub Pages la publica desde esta carpeta). Guarda los datos en el navegador de cada persona.
- `extension/` · extensión para Chrome/Edge que lee los portales con la sesión del usuario.
- `sync/` · servicio mínimo (Cloudflare Worker) que guarda datos **cifrados** para verlos en el celular.

## Cómo funciona

1. La persona aprieta **Actualizar** en la página.
2. La extensión abre cada portal. Si no hay sesión, espera a que la persona inicie sesión ahí mismo.
3. Un lector por portal (`extension/conectores/*.js`) corre dentro del portal, pide las páginas de detalle con esa sesión y devuelve filas normalizadas:
   `{fecha, hora, autopista, portico, tarifa: TBFP|TBP|TS|U|null, monto, estado}` y la boleta vigente.
4. La página junta todo (`docs/normaliza.js` deduce la tarifa cuando el portal no la informa) y lo guarda en `localStorage`.
5. Opcional: **Vincular un celular** genera una llave AES-256 que viaja solo en el código QR (después del `#`). El servidor recibe bytes cifrados.

Nadie ve claves: el inicio de sesión ocurre en el portal oficial. La extensión no paga ni cambia nada.

## Publicar (gratis)

### 1. Página en GitHub Pages
1. Crea una cuenta en github.com y un repositorio público llamado `mitag`.
2. Sube el contenido de esta carpeta.
3. En *Settings → Pages*, elige *Deploy from a branch*, rama `main`, carpeta `/docs`.
4. La dirección queda `https://TU-USUARIO.github.io/mitag/`.

### 2. Ajustar la extensión a esa dirección
En `extension/manifest.json` cambia `homepage_url` y el primer valor de `content_scripts.matches` por tu dirección (`https://TU-USUARIO.github.io/mitag/*`). Borra la línea de `localhost`.

### 3. Sincronización (Cloudflare, gratis)
1. Crea una cuenta en cloudflare.com.
2. *Workers & Pages → KV → Create namespace* llamado `MITAG`.
3. *Workers & Pages → Create Worker*, pega `sync/worker.js`, y en *Settings*:
   - *Bindings → KV namespace*: variable `MITAG` → el namespace del paso 2.
   - *Variables*: `ALLOWED_ORIGIN` = `https://TU-USUARIO.github.io`
4. Copia la URL del worker (`https://mitag-sync.TU-CUENTA.workers.dev`) en `docs/config.js` → `syncUrl`.

El plan gratis de Cloudflare permite 100.000 lecturas y 1.000 escrituras al día: alcanza para cientos de usuarios que actualicen a diario.

### 4. Extensión
- **Sin costo:** comprime `extension/` como `docs/mitag-extension.zip` y la gente la instala en modo desarrollador (instrucciones en `instalar.html`).
- **Tienda de Chrome:** cuenta de desarrollador (US$5, pago único), sube el zip y pon el enlace en `docs/config.js` → `tiendaUrl`. Edge Add-ons es gratis.

## Mantener los lectores
Si una concesionaria cambia su portal, el lector de ese portal deja de traer datos y la página muestra el error en Ajustes. Cada lector está en un solo archivo y usa las utilidades de `conectores/comun.js` (buscar tablas por encabezado, leer fechas y montos), así que el arreglo suele ser de pocas líneas.
