// Ventana de confirmación con el estilo del juego (en lugar del confirm() del navegador,
// que congela la partida y no combina con el resto). Uso: if (await ask({...})) { ... }
const $ = (s) => document.querySelector(s);
let resolver = null;

export function ask({ title, text = '', ok, cancel }) {
  $('#dlgTitle').textContent = title;
  $('#dlgText').textContent = text;
  $('#dlgText').classList.toggle('hidden', !text);
  $('#dlgOk').textContent = ok;
  $('#dlgCancel').textContent = cancel;
  $('#dialog').classList.remove('hidden');
  $('#dlgCancel').focus(); // la opción segura queda elegida: Enter no te saca por error
  return new Promise((res) => (resolver = res));
}

export const dialogOpen = () => !$('#dialog').classList.contains('hidden');

function close(answer) {
  $('#dialog').classList.add('hidden');
  resolver?.(answer);
  resolver = null;
}

$('#dlgOk').onclick = () => close(true);
$('#dlgCancel').onclick = () => close(false);
$('#dialog').addEventListener('click', (e) => e.target.id === 'dialog' && close(false)); // tocar afuera = cancelar
document.addEventListener(
  'keydown',
  (e) => {
    if (e.key !== 'Escape' || !dialogOpen()) return;
    e.stopImmediatePropagation();
    close(false);
  },
  true,
);
