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
  window.addEventListener('blur', () => (kb = 0));

  for (const b of document.querySelectorAll('.tbtn')) {
    const bit = Number(b.dataset.k);
    const on = (e) => {
      e.preventDefault();
      unlockAudio();
      touch |= bit;
      b.classList.add('on');
      if (bit === 4) buzz(15); // empujón: vibración cortita
    };
    const off = (e) => {
      e.preventDefault();
      touch &= ~bit;
      b.classList.remove('on');
    };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('pointerleave', off);
  }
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

// soltar todo (al salir de la partida, para que no quede una tecla "pegada")
export function releaseAll() {
  kb = 0;
  touch = 0;
  for (const b of document.querySelectorAll('.tbtn.on')) b.classList.remove('on');
}
