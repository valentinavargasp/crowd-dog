// Controles: teclado, botones táctiles y joystick. Todo se junta en un número de 4 bits:
// 1 = izquierda, 2 = derecha, 4 = saltar/empujar, 8 = bajar rápido.
import { unlockAudio } from './audio.js';
import { buzz } from './mobile.js';

const KEYMAP = {
  ArrowLeft: 1, KeyA: 1,
  ArrowRight: 2, KeyD: 2,
  ArrowUp: 4, KeyW: 4, Space: 4,
  ArrowDown: 8, KeyS: 8,
};

let kb = 0;
let touch = 0;
const fingers = new Map(); // dedo (pointerId) → { dir: es del pad, bit: tecla que aprieta }

// active(): si estamos en la pantalla del juego (fuera de ella las teclas no se capturan)
export function setupInput(active) {
  window.addEventListener('keydown', (e) => {
    const bit = KEYMAP[e.code];
    if (!bit || !active()) return;
    e.preventDefault();
    unlockAudio();
    kb |= bit;
  });
  window.addEventListener('keyup', (e) => {
    const bit = KEYMAP[e.code];
    if (bit) kb &= ~bit;
  });

  // Controles táctiles, como un joystick de consola:
  //  - el dedo que empieza en ◀ ▶ maneja la dirección hasta que lo levantás, aunque se corra de los botones
  //    (antes, si el dedo se iba un poco, el botón se soltaba o tomaba la flecha contraria);
  //  - la dirección se decide por el lado del centro del pad, con un margen para que no tiemble en el medio;
  //  - el dedo que empieza en el botón rojo salta hasta que lo levantás.
  const pad = document.querySelector('#touch');
  const dpad = pad.querySelector('.dpad');
  const btns = [...pad.querySelectorAll('.tbtn')];
  const MARGIN = 14; // px que hay que pasar el centro para cambiar de dirección
  const dirAt = (x, prev) => {
    const r = dpad.getBoundingClientRect();
    const mid = r.left + r.width / 2;
    if (prev === 1 && x < mid + MARGIN) return 1;
    if (prev === 2 && x > mid - MARGIN) return 2;
    return x < mid ? 1 : 2;
  };
  const refresh = () => {
    let k = 0;
    for (const f of fingers.values()) k |= f.bit;
    if (k & 4 && !(touch & 4)) buzz(15); // empujón: vibración cortita
    touch = k;
    for (const b of btns) b.classList.toggle('on', !!(k & Number(b.dataset.k)));
  };
  pad.addEventListener('pointerdown', (e) => {
    const inDpad = dpad.contains(e.target);
    const isJump = !!e.target.closest('.tbtn.jump');
    if (!inDpad && !isJump) return;
    e.preventDefault();
    unlockAudio();
    try {
      e.target.setPointerCapture(e.pointerId); // los movimientos de este dedo siguen llegando aunque salga del botón
    } catch {}
    fingers.set(e.pointerId, inDpad ? { dir: true, bit: dirAt(e.clientX, 0) } : { dir: false, bit: 4 });
    refresh();
  });
  pad.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f?.dir) return;
    const bit = dirAt(e.clientX, f.bit);
    if (bit !== f.bit) {
      f.bit = bit;
      refresh();
    }
  });
  const lift = (e) => {
    if (fingers.delete(e.pointerId)) refresh();
  };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, lift);

  // iPhone: Safari ignora "user-scalable=no" y a veces el touch-action, así que dos toques seguidos en ▲
  // agrandaban la pantalla. Cancelar el final del toque en los controles y la cancha lo evita (el juego ya
  // leyó el toque con los eventos "pointer", que llegan antes). Lo mismo con el pellizco mientras jugás.
  const noZoom = (e) => e.cancelable && e.preventDefault();
  for (const el of [pad, document.querySelector('.stage')]) {
    el.addEventListener('touchend', noZoom, { passive: false });
    el.addEventListener('dblclick', noZoom);
  }
  document.addEventListener('gesturestart', (e) => active() && e.preventDefault());
  releaseAll = () => {
    kb = 0;
    fingers.clear();
    refresh();
  };
  document.addEventListener('visibilitychange', () => document.hidden && releaseAll());
  window.addEventListener('blur', () => releaseAll());

  // en el juego, un toque largo no abre el menú de copiar/compartir
  document.addEventListener('contextmenu', (e) => active() && e.preventDefault());
}

function gamepadKeys() {
  let k = 0;
  for (const gp of navigator.getGamepads?.() || []) {
    if (!gp) continue;
    const ax = gp.axes[0] || 0;
    if (ax < -0.35 || gp.buttons[14]?.pressed) k |= 1;
    if (ax > 0.35 || gp.buttons[15]?.pressed) k |= 2;
    if (gp.buttons[0]?.pressed || gp.buttons[1]?.pressed || gp.buttons[12]?.pressed) k |= 4;
    if ((gp.axes[1] || 0) > 0.5 || gp.buttons[13]?.pressed) k |= 8;
  }
  return k;
}

// teclas apretadas ahora, sumando todo menos la cámara (esa la suma main.js)
export function deviceKeys() {
  return kb | touch | gamepadKeys();
}

// soltar todo (al salir de la partida, para que no quede una tecla "pegada"); la arma setupInput
export let releaseAll = () => {};
