// Pantalla de compartir. Arma dos imágenes con la última escena del juego y el resultado:
//  - post (1200x630), para WhatsApp, X y LinkedIn
//  - historia (1080x1920), para Instagram, WhatsApp Estados y TikTok
// Los links de las redes solo pueden llevar texto, así que antes de abrirlos copiamos la imagen
// al portapapeles para que la persona la pegue. En el celular, el menú nativo comparte la imagen directo.
import { drawText, textWidth } from './font.js';
import { CREDIT_TEXT } from './shared.js';

const HEART = { '♥': '#e23b3b' };
import { drawLogo } from './render.js';
import { t } from './i18n.js';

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
let current = null;

const toBlob = (c) => new Promise((r) => c.toBlob(r, 'image/png'));

export async function openShare(gameCanvas, stats) {
  const style = { big: stats.big, sub: stats.players, cta: stats.cta, color: stats.win ? '#ffe36b' : '#ff6b5e' };
  const post = makeCard(gameCanvas, style);
  const story = makeStory(gameCanvas, { ...style, focusX: stats.focusX, host: new URL(stats.url).host });
  for (const k of ['post', 'story']) if (current?.[k]?.url) URL.revokeObjectURL(current[k].url);
  current = {
    full: `${stats.text} ${stats.url}`,
    stats,
    format: 'post',
    post: { canvas: post, preview: post.toDataURL('image/png') },
    story: { canvas: story, preview: story.toDataURL('image/png') },
  };

  $('#shareText').textContent = current.full;
  $('#shareWa').href = (isMobile() ? 'https://wa.me/?text=' : 'https://web.whatsapp.com/send?text=') + encodeURIComponent(current.full);
  $('#shareX').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(stats.text) + '&url=' + encodeURIComponent(stats.url);
  $('#shareIn').href = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(stats.url);
  setHint('');
  setFormat('post');
  $('#shareModal').classList.remove('hidden');

  // los PNG para compartir se arman atrás; la vista previa ya se ve
  const mine = current;
  for (const k of ['post', 'story']) {
    const blob = await toBlob(mine[k].canvas);
    if (current !== mine) return; // se abrió otro mientras tanto
    mine[k].blob = blob;
    mine[k].file = new File([blob], k === 'story' ? 'pancho-historia.png' : 'pancho.png', { type: 'image/png' });
    mine[k].url = URL.createObjectURL(blob);
  }
  updateNative();
}

function setFormat(format) {
  current.format = format;
  $('#shareImg').src = current[format].preview;
  $('#shareImg').classList.toggle('story', format === 'story');
  for (const b of document.querySelectorAll('#shareFormat [data-format]')) b.classList.toggle('on', b.dataset.format === format);
  updateNative();
}

function updateNative() {
  const f = current?.[current.format]?.file;
  $('#btnShareNative').classList.toggle('hidden', !(f && navigator.canShare?.({ files: [f] })));
}

function setHint(text) {
  $('#shareHint').textContent = text;
  $('#shareHint').classList.toggle('hidden', !text);
}

// copia la imagen del formato elegido; devuelve true si se pudo
function copyImage(format = current.format) {
  const blob = current?.[format]?.blob;
  if (!blob || !window.ClipboardItem || !navigator.clipboard?.write) return Promise.resolve(false);
  return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(
    () => true,
    () => false
  );
}

function download(format = current.format) {
  const a = document.createElement('a');
  a.href = current[format].url || current[format].preview;
  a.download = format === 'story' ? 'pancho-historia.png' : 'pancho.png';
  a.click();
}

async function nativeShare(format, withText = true) {
  const f = current?.[format]?.file;
  if (!f || !navigator.canShare?.({ files: [f] })) return false;
  try {
    await navigator.share(withText ? { files: [f], text: current.full } : { files: [f] });
  } catch {
    /* la persona canceló */
  }
  return true;
}

export function closeShare() {
  $('#shareModal')?.classList.add('hidden');
}

$('#btnShareClose').onclick = closeShare;
$('#shareModal').onclick = (e) => e.target.id === 'shareModal' && closeShare();
$('#shareFormat').onclick = (e) => {
  const f = e.target.closest('[data-format]')?.dataset.format;
  if (f && current) setFormat(f);
};

$('#btnShareNative').onclick = () => current && nativeShare(current.format);
$('#btnShareDownload').onclick = () => current && download();

$('#btnShareCopyImg').onclick = async () => {
  if (!current) return;
  setHint((await copyImage()) ? t('shareImgCopied') : t('shareNoClipboard'));
};

$('#btnShareCopy').onclick = async () => {
  if (!current) return;
  const b = $('#btnShareCopy');
  try {
    await navigator.clipboard.writeText(current.full);
    b.textContent = '✓';
  } catch {
    prompt('', current.full);
  }
  setTimeout(() => (b.textContent = t('shareCopy')), 1500);
};

// WhatsApp, X y LinkedIn: primero copiamos la imagen (con la pestaña todavía activa) y después abrimos el link.
// Si el navegador bloquea la pestaña nueva, el segundo toque ya va directo.
for (const id of ['#shareWa', '#shareX', '#shareIn']) {
  $(id).addEventListener('click', async (e) => {
    if (!current || current.opened?.[id]) return; // segundo toque: deja que el link abra solo
    e.preventDefault();
    const a = e.currentTarget;
    const app = a.textContent.trim();
    const ok = await Promise.race([copyImage(), new Promise((r) => setTimeout(() => r(false), 1500))]);
    const w = window.open(a.href, '_blank');
    if (w) w.opener = null;
    (current.opened ||= {})[id] = true;
    if (!w) setHint(t('sharePopupBlocked', { app }));
    else setHint(ok ? t('shareImgCopiedFor', { app }) : '');
  });
}

// Instagram no tiene link para compartir desde la web.
// Celular: menú nativo con la historia (ahí aparece Instagram → Historia). Compu: se descarga la historia.
$('#shareIg').onclick = async () => {
  if (!current) return;
  setFormat('story');
  if (isMobile() && (await nativeShare('story', false))) return setHint(t('shareIgMobile'));
  download('story');
  setHint(t('shareIgDesktop'));
};
