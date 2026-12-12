// Limpieza de nombres: largo, caracteres permitidos y filtro de malas palabras (ES/EN).
// No es perfecto (ningún filtro lo es), pero frena lo obvio, incluso con trucos como "P3L0TUD0" o "P.U.T.O".

// Se buscan DENTRO del nombre (son lo bastante específicas como para no dar falsos positivos)
const INSIDE = [
  // español
  'puta', 'puto', 'pelotud', 'concha', 'conchud', 'poronga', 'mierda', 'pendej', 'maricon', 'gilipoll',
  'chupal', 'mogolic', 'violador', 'pajer', 'garcha', 'culiao', 'verga', 'forro', 'chota', 'ojete',
  'follar', 'zorra', 'culear', 'cabron', 'sudaca', 'hijodeput', 'trolaz',
  // inglés
  'fuck', 'shit', 'cunt', 'nigg', 'fagg', 'bitch', 'whore', 'slut', 'asshole', 'retard', 'hitler',
  'rapist', 'penis', 'vagina', 'porn', 'wank', 'twat', 'dildo', 'jizz',
];

// Se rechazan solo si son una palabra entera (son cortas o aparecen dentro de palabras inocentes, como "cumbia")
const WHOLE = [
  'culo', 'orto', 'pija', 'trolo', 'marica', 'coger', 'cojer', 'perra', 'joto', 'cono', 'nazi', 'kkk',
  'hdp', 'ptm', 'ctm', 'lpm', 'cum', 'sex', 'sexo', 'tits', 'dick', 'cock', 'fag', 'rape', 'anal', 'nazis',
];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i' };

const FUN = ['MOSTACHO', 'PANCHITO', 'KETCHUPIN', 'MAYONESO', 'PEPINILLO', 'SALSITA', 'NUGGET', 'PAPAFRITA', 'MOSTAZITA', 'PANCETA'];

function squash(s) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[01345789@$!|]/g, (c) => LEET[c])
    .replace(/[^a-z]/g, '')
    .replace(/(.)\1+/g, '$1'); // "puuuuto" → "puto"
}

export function isBad(raw) {
  const whole = squash(raw);
  if (INSIDE.some((w) => whole.includes(w))) return true;
  if (WHOLE.includes(whole)) return true;
  const tokens = String(raw).split(/[\s._\-]+/).map(squash).filter(Boolean);
  return tokens.some((tk) => WHOLE.includes(tk));
}

// Devuelve un nombre válido: MAYÚSCULAS, máx. 10 caracteres, sin malas palabras ni repetidos en la sala
export function cleanName(raw, taken = new Set()) {
  let name = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9ÑÁÉÍÓÚÜ ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 10);
  if (!name || isBad(raw) || isBad(name)) name = FUN[Math.floor(Math.random() * FUN.length)];
  let final = name;
  for (let i = 2; taken.has(final); i++) final = name.slice(0, 9 - String(i).length) + '' + i;
  return final;
}
