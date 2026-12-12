// Constantes que usan tanto la página como el servidor de salas.
export const MAX_PLAYERS = 10; // por sala, contando bots
export const CODE_LEN = 5;
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin I ni O para que no se confundan con 1 y 0

// créditos (pie de la pantalla de inicio e imagen para compartir)
export const GITHUB_USER = 'valentinavargasp';
export const GITHUB_URL = `https://github.com/${GITHUB_USER}`;
export const CREDIT_TEXT = `MADE WITH ♥ BY GITHUB.COM/${GITHUB_USER}`; // la fuente pixelada no tiene un @ legible

export const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
export const HAIRS = ['#2b1a10', '#5a3a1a', '#c9a14a', '#111111', '#8a2b1a', '#d8d8d8', '#e8732c'];
export const SHIRTS = ['#4aa3ff', '#5ad16b', '#ff7ad1', '#ffffff', '#a77bff', '#ff9f40', '#3de0d0', '#c6ff4a'];
export const BOT_NAMES = ['CHORI', 'MOSTACHO', 'PANCHITO', 'SALSITA', 'MAYO', 'PAPAPAI', 'CHIMI', 'PANCETA', 'FAINA', 'MILANGA', 'ALFAJOR', 'MATECITO'];

export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const randomLook = () => ({ skin: pick(SKINS), hair: pick(HAIRS), shirt: pick(SHIRTS) });
