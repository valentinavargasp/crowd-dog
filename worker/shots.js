// Imágenes de resultados para compartir.
// WhatsApp, LinkedIn y X no aceptan una imagen por link: lo que muestran es la vista previa de la página
// que compartís (sus etiquetas og:image). Por eso cada resultado tiene su propia página /r/ID, cuya
// vista previa es la imagen de esa partida. Quien la abre va directo al juego.
// Cada imagen vive en su propio Durable Object y se borra sola a los 90 días.
import { DurableObject } from 'cloudflare:workers';

const ID_CHARS = 'abcdefghijkmnpqrstuvwxyz23456789';
const ID_RE = /^\/r\/([a-z0-9]{10})(\.png)?$/;
const MAX_BYTES = 600 * 1024;
const KEEP_MS = 90 * 24 * 3600 * 1000;
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => ID_CHARS[b % ID_CHARS.length]).join('');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// solo aceptamos el PNG que arma el juego: 1200x630
function isCard(buf) {
  const b = new Uint8Array(buf);
  if (b.length < 33 || b.length > MAX_BYTES || PNG_SIG.some((v, i) => b[i] !== v)) return false;
  const dv = new DataView(buf);
  return dv.getUint32(16) === 1200 && dv.getUint32(20) === 630;
}

export async function handleShots(req, env) {
  const url = new URL(req.url);

  // subir: POST /api/shot  (cuerpo = PNG, ?t=texto del resultado, ?l=idioma)
  if (url.pathname === '/api/shot') {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    if (Number(req.headers.get('content-length') || 0) > MAX_BYTES) return new Response('Too large', { status: 413 });
    const buf = await req.arrayBuffer();
    if (!isCard(buf)) return new Response('Bad image', { status: 400 });
    const text = (url.searchParams.get('t') || '').replace(/\s+/g, ' ').slice(0, 160);
    const lang = url.searchParams.get('l') === 'en' ? 'en' : 'es';
    const id = newId();
    await env.SHOTS.get(env.SHOTS.idFromName(id)).put(buf, text, lang);
    return Response.json({ id, url: `${url.origin}/r/${id}` });
  }

  const m = url.pathname.match(ID_RE);
  if (!m) return null;
  const shot = await env.SHOTS.get(env.SHOTS.idFromName(m[1])).read(!!m[2]);
  if (!shot) return Response.redirect(url.origin + '/', 302);

  // la imagen
  if (m[2]) {
    return new Response(shot.png, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' } });
  }

  // la página: las redes leen las etiquetas; las personas van al juego
  const es = shot.lang === 'es';
  const title = shot.text || 'Crowd Dog 🌭';
  const desc = es ? 'Jugá gratis en el navegador con tus amigos: 2 a 10 jugadores, partidas cortas.' : 'Play free in your browser with friends: 2 to 10 players, short rounds.';
  const img = `${url.origin}/r/${m[1]}.png`;
  const html = `<!doctype html><html lang="${shot.lang}"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url.origin}/r/${m[1]}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Crowd Dog">
<meta property="og:url" content="${url.origin}/r/${m[1]}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${img}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${img}">
<link rel="icon" href="/favicon.png">
<script>location.replace('/')</script>
</head><body style="background:#0b0e24;color:#fff;font-family:sans-serif;text-align:center;padding:40px">
<p><a href="/" style="color:#ffe36b">${es ? 'Jugar a Crowd Dog' : 'Play Crowd Dog'}</a></p>
</body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}

export class Shot extends DurableObject {
  async put(png, text, lang) {
    await this.ctx.storage.put({ png, text, lang });
    await this.ctx.storage.setAlarm(Date.now() + KEEP_MS);
  }

  async read(withPng) {
    const [png, text, lang] = await Promise.all([withPng ? this.ctx.storage.get('png') : null, this.ctx.storage.get('text'), this.ctx.storage.get('lang')]);
    if (lang === undefined) return null;
    return { png, text, lang };
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
