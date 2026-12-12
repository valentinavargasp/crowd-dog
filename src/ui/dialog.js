// Ventana de confirmación con el estilo del juego (en lugar del confirm() del navegador,
// que congela la partida y no combina con el resto). Uso: if (await ask({...})) { ... }
const $ = (s) => document.querySelector(s);
let resolver = null;

// primary: 'cancel' (por defecto, para acciones que conviene pensar, como salir) u 'ok' (cuando sí es lo recomendado)
export function ask({ title, text = '', ok, cancel, primary = 'cancel' }) {
  $('#dlgTitle').textContent = title;
  $('#dlgText').textContent = text;
  $('#dlgText').classList.toggle('hidden', !text);
  $('#dlgOk').textContent = ok;
  $('#dlgCancel').textContent = cancel;
  const main = primary === 'ok' ? $('#dlgOk') : $('#dlgCancel');
  const other = primary === 'ok' ? $('#dlgCancel') : $('#dlgOk');
  main.classList.remove('ghost');
  other.classList.add('ghost');
  main.parentElement.prepend(main); // la opción destacada, primera
  $('#dialog').classList.remove('hidden');
  main.focus(); // Enter elige la opción destacada (en salir, la segura: no te saca por error)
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
