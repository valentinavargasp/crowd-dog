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
const fingers = new Map(); // dedo (pointerId) → botón que tiene abajo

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

  // Botones táctiles: seguimos cada dedo y miramos qué botón tiene abajo. Así se puede deslizar de ◀ a ▶
  // sin levantar el dedo, y un botón nunca queda "apretado" si el dedo se va.
  const pad = document.querySelector('#touch');
  const btns = [...pad.querySelectorAll('.tbtn')];
  const bitAt = (x, y) => Number(document.elementFromPoint(x, y)?.closest?.('.tbtn')?.dataset.k || 0);
  const refresh = () => {
    let k = 0;
    for (const v of fingers.values()) k |= v;
    if (k & 4 && !(touch & 4)) buzz(15); // empujón: vibración cortita
    touch = k;
    for (const b of btns) b.classList.toggle('on', !!(k & Number(b.dataset.k)));
  };
  pad.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.tbtn')) return;
    e.preventDefault();
    unlockAudio();
    fingers.set(e.pointerId, bitAt(e.clientX, e.clientY));
    refresh();
  });
  pad.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, bitAt(e.clientX, e.clientY));
    refresh();
  });
  const lift = (e) => {
    if (fingers.delete(e.pointerId)) refresh();
  };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, lift);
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
