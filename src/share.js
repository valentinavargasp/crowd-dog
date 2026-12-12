// Pantalla de compartir. Arma dos imágenes con la última escena del juego y el resultado:
//  - post (1200x630), para WhatsApp, X y LinkedIn
//  - historia (1080x1920), para Instagram, WhatsApp Estados y TikTok
import { drawText, textWidth } from './font.js';
import { CREDIT_TEXT } from './shared.js';

const HEART = { '♥': '#e23b3b' };
import { drawLogo } from './render.js';
import { t, getLang } from './i18n.js';

const $ = (s) => document.querySelector(s);
const BG = '#0b0e24';
const FRAME = '#2c3570';

const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));

// Todo se dibuja en baja resolución y se escala sin suavizado: queda en pixel art.
function upscale(lo, k) {
  const out = document.createElement('canvas');
  out.width = lo.width * k;
  out.height = lo.height * k;
  const o = out.getContext('2d');
  o.imageSmoothingEnabled = false;
  o.drawImage(lo, 0, 0, out.width, out.height);
  return out;
}

function lowCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = BG;
  g.fillRect(0, 0, w, h);
  return [c, g];
}

// el texto más grande que entra en el ancho disponible
function fitScale(text, maxW, scales) {
  return scales.find((s) => textWidth(text, s) <= maxW) || scales[scales.length - 1];
}

// ---------- post horizontal: 400x210 → 1200x630 ----------
export function makeCard(gameCanvas, { big, sub, cta, color = '#ffe36b' }) {
  const [lo, g] = lowCanvas(400, 210);
  // escena del juego, recortando el techo (el marcador queda tapado por la franja de arriba)
  g.drawImage(gameCanvas, 0, 24, 384, 186, 8, 0, 384, 186);
  g.fillStyle = FRAME;
  g.fillRect(0, 0, 8, 210);
  g.fillRect(392, 0, 8, 210);

  // franja de arriba: marca
  g.fillStyle = 'rgba(8,8,20,0.88)';
  g.fillRect(0, 0, 400, 20);
  g.fillStyle = '#e23b3b';
  g.fillRect(0, 20, 400, 1);
  drawText(g, t('brand1'), 10, 5, '#f2c230', { scale: 2, outline: '#000' });
  drawText(g, 'GRATIS / FREE', 390, 8, '#9fb0ff', { align: 'right' });

  // franja de abajo: resultado
  g.fillStyle = 'rgba(8,8,20,0.92)';
  g.fillRect(0, 172, 400, 38);
  g.fillStyle = color;
  g.fillRect(0, 172, 400, 1);
  drawText(g, big, 12, 181, color, { scale: textWidth(big, 3) < 230 ? 3 : 2, outline: '#000' });
  drawText(g, sub, 388, 181, '#ffffff', { align: 'right' });
  drawText(g, cta, 388, 193, '#f2c230', { align: 'right' });
  drawText(g, CREDIT_TEXT, 388, 203, '#9fb0ff', { align: 'right', colors: HEART });
  return upscale(lo, 3);
}

// ---------- historia vertical: 360x640 → 1080x1920 ----------
// Instagram tapa arriba (barra de progreso y perfil) y abajo (caja de respuesta):
// el contenido queda entre y=70 y y=560.
export function makeStory(gameCanvas, { big, sub, cta, color = '#ffe36b', focusX = 192, host = '' }) {
  const W = 360;
  const H = 640;
  const [lo, g] = lowCanvas(W, H);

  // fondo: franjas suaves y papelitos
  for (let y = 0; y < H; y += 8) {
    g.fillStyle = y % 16 ? '#0d1130' : BG;
    g.fillRect(0, y, W, 4);
  }
  const conf = ['#e23b3b', '#f2c230', '#5fd16a', '#5aa7ff', '#ff8ad8'];
  for (let i = 0; i < 90; i++) {
    g.fillStyle = conf[i % conf.length];
    g.fillRect((i * 97) % W, (i * 53 + (i % 7) * 31) % H, 2, 2);
  }

  // logo y nombre
  const logo = document.createElement('canvas');
  logo.width = 90;
  logo.height = 34;
  drawLogo(logo);
  g.drawImage(logo, W / 2 - 135, 70, 270, 102);
  const b1 = t('brand1');
  drawText(g, b1, W / 2, 174, '#f2c230', { scale: fitScale(b1, 330, [7, 6, 5, 4]), align: 'center', outline: '#9a1f1f' });
  const b2 = t('brand2');
  drawText(g, b2, W / 2, 218, '#ffffff', { scale: fitScale(b2, 344, [3, 2]), align: 'center', outline: '#000' });

  // escena del juego (casi completa: se recortan 32 px a los costados, del lado opuesto al pancho)
  const cw = 352;
  const sx = Math.max(0, Math.min(384 - cw, Math.round(focusX - cw / 2)));
  g.fillStyle = '#000';
  g.fillRect(0, 242, W, 198);
  g.fillStyle = FRAME;
  g.fillRect(2, 244, W - 4, 194);
  g.drawImage(gameCanvas, sx, 24, cw, 190, 4, 246, cw, 190);

  // resultado
  drawText(g, big, W / 2, 456, color, { scale: fitScale(big, 344, [5, 4, 3]), align: 'center', outline: '#000' });
  drawText(g, sub, W / 2, 488, '#ffffff', { scale: 3, align: 'center' });
  drawText(g, cta, W / 2, 510, '#f2c230', { scale: 3, align: 'center', outline: '#000' });
  if (host) drawText(g, host, W / 2, 534, '#9fb0ff', { scale: fitScale(host, 344, [2, 1]), align: 'center' });
  drawText(g, CREDIT_TEXT, W / 2, 549, '#9fb0ff', { align: 'center', colors: HEART });
  return upscale(lo, 3);
}

// ---------- modal ----------
// Las redes no reciben imágenes por link: muestran la vista previa de la página que compartís.
// Por eso subimos la imagen del resultado y compartimos su página propia (/r/ID): en WhatsApp, LinkedIn
// y X aparece la imagen de esta partida sola, y quien la toca entra al juego.
// Celular: además, el menú del teléfono manda la imagen adjunta. Instagram tiene su botón (historia vertical).
let current = null;

const toBlob = (c) => new Promise((r) => c.toBlob(r, 'image/png'));

export async function openShare(gameCanvas, stats) {
  const style = { big: stats.big, sub: stats.players, cta: stats.cta, color: stats.win ? '#ffe36b' : '#ff6b5e' };
  const mine = {
    full: `${stats.text} ${stats.url}`,
    stats,
    post: { canvas: makeCard(gameCanvas, style) },
    story: { canvas: makeStory(gameCanvas, { ...style, focusX: stats.focusX, host: new URL(stats.url).host }) },
  };
  for (const k of ['post', 'story']) if (current?.[k]?.url) URL.revokeObjectURL(current[k].url);
  current = mine;
  // los PNG tienen que estar listos antes de mostrar los botones: el menú del celular solo se abre
  // en el mismo toque, sin esperas
  for (const k of ['post', 'story']) {
    const blob = await toBlob(mine[k].canvas);
    if (current !== mine) return; // se abrió otro mientras tanto
    mine[k].blob = blob;
    mine[k].file = new File([blob], k === 'story' ? 'crowd-dog-historia.png' : 'crowd-dog.png', { type: 'image/png' });
    mine[k].url = URL.createObjectURL(blob);
  }

  mine.link = stats.url;
  mine.ready = uploadShot(mine);
  const mobile = isMobile() && !!navigator.canShare?.({ files: [mine.post.file] });
  mine.mobile = mobile;
  $('#shareMobile').classList.toggle('hidden', !mobile);
  setLinks(mine);
  $('#btnShareNativeDesk').classList.toggle('hidden', mobile || !navigator.canShare?.({ files: [mine.post.file] }));
  showImage('post');
  setHint('');
  $('#shareModal').classList.remove('hidden');
  (mobile ? $('#btnShareNative') : $('#btnShareClose')).focus();
}

// sube la imagen del post; mientras tanto los botones usan el link del juego
async function uploadShot(mine) {
  try {
    const q = new URLSearchParams({ t: mine.stats.text, l: getLang() });
    const res = await fetch('/api/shot?' + q, {
      method: 'POST',
      body: mine.post.blob,
      headers: { 'content-type': 'image/png' },
      signal: AbortSignal.timeout?.(8000), // con datos móviles lentos no esperamos para siempre
    });
    if (!res.ok) throw new Error(res.status);
    mine.link = (await res.json()).url;
    mine.full = `${mine.stats.text} ${mine.link}`;
  } catch {
    /* sin conexión o error del servidor: compartimos el link del juego (con la imagen general) */
  }
  if (current === mine) {
    setLinks(mine);
  }
}


function setLinks(mine) {
  const text = encodeURIComponent(mine.full);
  $('#shareWa').href = (mine.mobile ? 'https://wa.me/?text=' : 'https://web.whatsapp.com/send?text=') + text;
  // el editor de LinkedIn arma la vista previa con el primer link del texto
  $('#shareIn').href = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(mine.link);
  $('#shareX').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(mine.stats.text) + '&url=' + encodeURIComponent(mine.link);
}

function showImage(format) {
  $('#shareImg').src = current[format].url;
  $('#shareImg').classList.toggle('story', format === 'story');
}

function setHint(text) {
  $('#shareHint').textContent = text;
  $('#shareHint').classList.toggle('hidden', !text);
}

function download(format = 'post') {
  const a = document.createElement('a');
  a.href = current[format].url;
  a.download = current[format].file.name;
  a.click();
}

export function closeShare() {
  $('#shareModal')?.classList.add('hidden');
}

$('#btnShareClose').onclick = closeShare;
$('#shareModal').addEventListener('click', (e) => {
  if (e.target.id === 'shareModal') closeShare();
});

// ---------- celular ----------
// Menú de compartir del sistema. Si el anterior todavía no terminó (pasa al volver de otra app en algunos
// teléfonos), el navegador rechaza el nuevo: lo avisamos en vez de no hacer nada.
function systemShare(data, hint = '') {
  setHint(hint);
  navigator.share(data).catch((err) => {
    if (err?.name === 'InvalidStateError' || err?.name === 'NotAllowedError') setHint(t('shareBusy'));
  });
}

$('#btnShareNative').onclick = () => {
  if (!current) return;
  showImage('post');
  systemShare({ files: [current.post.file], text: current.full });
};
// (si la subida todavía no terminó, el texto lleva el link del juego: el menú del teléfono no puede esperar)

// Instagram no deja que una página abra la cámara de historias con una imagen: lo más directo es el
// menú del teléfono con la imagen vertical sola (Instagram aparece ahí con la opción "Historia").
// El link queda copiado para sumarlo con el sticker de enlace.

// ---------- compu ----------
// Links oficiales de cada red (no se puede adjuntar un archivo por link: la imagen llega como vista
// previa del link del resultado, que la red arma leyendo sus etiquetas og:*).
//  - WhatsApp: celular https://wa.me/?text=… (abre la app); compu https://web.whatsapp.com/send?text=…
//    (wa.me en la compu muestra antes una página intermedia de WhatsApp)
//  - LinkedIn: https://www.linkedin.com/sharing/share-offsite/?url=…  (solo acepta el link; el título de la
//    tarjeta es el resultado, y la persona escribe su comentario)
//  - X: https://twitter.com/intent/tweet?text=…&url=…
// Mientras se sube la imagen (menos de un segundo) los botones esperan, así nunca se comparte el link viejo.
for (const id of ['#shareWa', '#shareIn', '#shareX']) {
  $(id).addEventListener('click', (e) => {
    if (!current) return e.preventDefault();
    setHint(t('shareOpening', { app: e.currentTarget.dataset.app }));
  });
}

// LinkedIn en el celular: si la app está instalada, se queda con el link de arriba y abre el inicio sin el
// contenido (problema conocido de LinkedIn). Por eso ahí usamos el menú del sistema: elegís LinkedIn y se
// abre el editor con la imagen adjunta y el texto.
$('#shareIn').addEventListener('click', (e) => {
  if (!current?.mobile) return;
  e.preventDefault();
  showImage('post');
  systemShare({ files: [current.post.file], text: current.full }, t('shareInMobile'));
});

// "Más opciones": el menú de compartir del sistema, con la imagen adjunta (Chrome y Safari en Mac/Windows)
$('#btnShareNativeDesk').onclick = () => {
  if (!current) return;
  showImage('post');
  systemShare({ files: [current.post.file], text: current.full });
};

// Instagram no recibe links ni imágenes desde una página: en el celular, el menú del sistema con la
// historia vertical (Instagram → Historia) y el link copiado para el sticker "Enlace"; en la compu, se descarga.
$('#shareIg').onclick = () => {
  if (!current) return;
  showImage('story');
  if (current.mobile && navigator.canShare?.({ files: [current.story.file] })) {
    navigator.clipboard?.writeText(current.link).catch(() => {});
    return systemShare({ files: [current.story.file] }, t('shareIgMobile'));
  }
  download('story');
  setHint(t('shareIgDesktop'));
};

// ---------- extras (los dos) ----------
$('#btnShareDownload').onclick = () => {
  if (!current) return;
  const story = $('#shareImg').classList.contains('story');
  download(story ? 'story' : 'post');
  setHint(t('shareSaved'));
};

$('#btnShareCopy').onclick = async () => {
  if (!current) return;
  try {
    await navigator.clipboard.writeText(current.full);
    setHint(t('shareTextCopied'));
  } catch {
    prompt('', current.full);
  }
};
