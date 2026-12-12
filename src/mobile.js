// Cosas del celular: vibración, pantalla siempre encendida y pantalla completa.
const $ = (s) => document.querySelector(s);

// vibración (Android; en iPhone el navegador no la permite)
export function buzz(pattern) {
  if (!navigator.vibrate || navigator.userActivation?.hasBeenActive === false) return; // solo después de tocar la pantalla
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(pattern);
}

// que no se apague la pantalla mientras jugás
let wakeLock = null;
let wanted = false;
async function applyWake() {
  try {
    if (wanted && !wakeLock && document.visibilityState === 'visible' && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => (wakeLock = null));
    } else if (!wanted && wakeLock) {
      const w = wakeLock;
      wakeLock = null;
      await w.release();
    }
  } catch {
    wakeLock = null;
  }
}
export function keepAwake(on) {
  wanted = on;
  applyWake();
}
// el sistema la suelta al cambiar de app: la pedimos de nuevo al volver
document.addEventListener('visibilitychange', applyWake);

// pantalla completa (Android y compu; el iPhone solo lo permite agregando el juego a la pantalla de inicio)
const root = document.documentElement;
const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
const canFull = !standalone && !!(root.requestFullscreen || root.webkitRequestFullscreen);
export const isTouch = matchMedia('(pointer: coarse)').matches;
const isIOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

async function goFull() {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      return;
    }
    await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape').catch(() => {});
  } catch {}
}

// Al empezar a jugar en el celular: pantalla completa y horizontal (Android; el iPhone no lo permite y ahí
// queda el aviso para girarlo). El navegador solo lo deja hacer en el mismo toque de un botón.
let ours = false;
export function enterLandscape() {
  if (!isTouch || !canFull || document.fullscreenElement || document.webkitFullscreenElement) return;
  const req = (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
  Promise.resolve(req)
    .then(() => {
      ours = true;
      return screen.orientation?.lock?.('landscape');
    })
    .catch(() => {});
}
// al salir de la partida, dejamos el celular como estaba
export function exitLandscape() {
  if (!ours) return;
  ours = false;
  try {
    screen.orientation?.unlock?.();
  } catch {}
  if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {});
}

// Tamaño de los botones táctiles (se guarda en el teléfono)
function applyCtrlSize(size) {
  document.body.classList.toggle('big-ctrl', size === 'big');
  for (const b of document.querySelectorAll('#ctrlSeg [data-size]')) b.classList.toggle('on', b.dataset.size === size);
}

// iPhone: Safari no deja girar ni poner pantalla completa desde la web. Desde la pantalla de inicio sí se abre
// sin barras. Lo sugerimos al terminar una partida (no antes, para no frenar a quien recién llega),
// como mucho 3 veces y nunca más si lo cierran.
const TIP_KEY = 'pancho-hometip';
export function homeTip(ended) {
  const box = $('#homeTip');
  if (!ended) return box.classList.add('hidden');
  if (!isIOS || standalone || !box.classList.contains('hidden')) return;
  const seen = Number(localStorage.getItem(TIP_KEY) || 0);
  if (seen < 0 || seen >= 3 || homeTip.shownNow) return;
  homeTip.shownNow = true; // una vez por partida
  localStorage.setItem(TIP_KEY, String(seen + 1));
  box.classList.remove('hidden');
}
homeTip.reset = () => (homeTip.shownNow = false);

export function setupMobile() {
  applyCtrlSize(localStorage.getItem('pancho-ctrl') || 'normal');
  $('#ctrlSeg').onclick = (e) => {
    const size = e.target.closest('[data-size]')?.dataset.size;
    if (!size) return;
    localStorage.setItem('pancho-ctrl', size);
    applyCtrlSize(size);
  };
  $('#btnHomeTipClose').onclick = () => {
    localStorage.setItem(TIP_KEY, '-1');
    $('#homeTip').classList.add('hidden');
  };
  $('#btnFull').classList.toggle('hidden', !canFull || !isTouch);
  $('#btnFull').onclick = goFull;
  $('#btnRotateFull').classList.toggle('hidden', !canFull);
  $('#btnRotateFull').onclick = enterLandscape;
  $('#rotateIosTip').classList.toggle('hidden', !(isIOS && !standalone));
  $('#btnRotateSkip').onclick = () => document.body.classList.add('rotate-ok');
}
