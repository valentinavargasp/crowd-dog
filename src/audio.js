// Sonidos chiptune generados con WebAudio (sin archivos): efectos, música y tribuna.
// Todo pasa por dos canales: efectos (incluye la tribuna) y música, para poder sacar solo la música.
let ac = null;
let lastHit = 0;
let sfxBus = null;
let musicBus = null;

// 'all' = todo · 'sfx' = sin música · 'off' = silencio (se guarda en el teléfono)
const MODES = ['all', 'sfx', 'off'];
let mode = MODES.includes(localStorage.getItem('pancho-sound')) ? localStorage.getItem('pancho-sound') : 'all';
const off = () => !ac || mode === 'off';

export function unlockAudio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    sfxBus = ac.createGain();
    musicBus = ac.createGain();
    sfxBus.connect(ac.destination);
    musicBus.connect(ac.destination);
    applyMode();
  }
  if (ac.state === 'suspended') ac.resume();
  music.sync();
}

function applyMode() {
  if (!ac) return;
  sfxBus.gain.value = mode === 'off' ? 0 : 1;
  musicBus.gain.value = mode === 'all' ? 0.55 : 0;
}

export function soundMode() {
  return mode;
}

export function cycleSound() {
  mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
  localStorage.setItem('pancho-sound', mode);
  applyMode();
  music.sync();
  return mode;
}

// solo para pruebas en desarrollo: permite grabar los sonidos en un contexto offline
if (import.meta.env?.DEV) window.__audio = { setContext: (c) => (ac = c) };

function tone(f0, f1, dur, type = 'square', vol = 0.06, delay = 0, out = sfxBus) {
  if (off()) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// ruido blanco reutilizable (base del sonido de la tribuna y de los aplausos)
let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  return src;
}

// rugido de la tribuna: ruido filtrado que sube, se sostiene y se apaga, con "olas" de voces
function crowd(t, dur, vol, pan = null) {
  const master = ac.createGain();
  master.gain.setValueAtTime(0.0001, t);
  master.gain.exponentialRampToValueAtTime(vol, t + 0.35);
  master.gain.setValueAtTime(vol, t + dur * 0.5);
  master.gain.linearRampToValueAtTime(0, t + dur);
  if (pan && ac.createStereoPanner) {
    // la tribuna "viaja" de un lado al otro (la ola)
    const p = ac.createStereoPanner();
    p.pan.setValueAtTime(pan[0], t);
    p.pan.linearRampToValueAtTime(pan[1], t + dur);
    master.connect(p).connect(sfxBus);
  } else master.connect(sfxBus);
  for (const [freq, q, v] of [[420, 0.7, 1], [1100, 0.9, 0.7], [2400, 1.2, 0.35]]) {
    const n = noise();
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ac.createGain();
    g.gain.value = v;
    // olas: la intensidad sube y baja como miles de voces
    const lfo = ac.createOscillator();
    const depth = ac.createGain();
    lfo.frequency.value = 1.5 + Math.random() * 2;
    depth.gain.value = v * 0.35;
    lfo.connect(depth).connect(g.gain);
    n.connect(bp).connect(g).connect(master);
    n.start(t, Math.random());
    n.stop(t + dur + 0.05);
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
  }
}

// grito de la tribuna: muchas voces diciendo "¡aaah!" a la vez. Cada voz es una onda con su propio tono
// (graves y agudas), que sube al arrancar el grito y tiembla un poco; todas pasan por filtros que imitan
// la forma de la boca abierta (vocal "a"). Algunas voces agudas tiran un "¡uuuh!" que sube.
function yell(t, dur, vol) {
  const voices = ac.createGain();
  voices.gain.setValueAtTime(0.0001, t);
  voices.gain.exponentialRampToValueAtTime(vol, t + 0.25);
  voices.gain.setValueAtTime(vol, t + dur * 0.5);
  voices.gain.linearRampToValueAtTime(0, t + dur); // se apaga de a poco, como una tribuna
  // formantes de la vocal "a"
  for (const [freq, q, v] of [[750, 4, 1], [1200, 5, 0.55], [2600, 7, 0.22]]) {
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ac.createGain();
    g.gain.value = v;
    voices.connect(bp).connect(g).connect(sfxBus);
  }
  for (let i = 0; i < 40; i++) {
    const high = i % 3 === 0; // un tercio de voces agudas
    const f0 = high ? 300 + Math.random() * 180 : 140 + Math.random() * 120;
    const start = t + Math.random() * 0.35;
    const end = t + dur * (0.85 + Math.random() * 0.15);
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 0.8, start);
    o.frequency.exponentialRampToValueAtTime(f0, start + 0.25);
    // "¡uuuh!": algunas agudas suben de golpe a mitad del grito
    if (high && Math.random() < 0.5) {
      const w = start + 0.6 + Math.random() * 1.2;
      o.frequency.setValueAtTime(f0, w);
      o.frequency.exponentialRampToValueAtTime(f0 * 1.5, w + 0.35);
      o.frequency.exponentialRampToValueAtTime(f0 * 1.15, w + 0.9);
    }
    // temblor natural de la voz
    const vib = ac.createOscillator();
    const vibDepth = ac.createGain();
    vib.frequency.value = 4.5 + Math.random() * 3;
    vibDepth.gain.value = f0 * 0.018;
    vib.connect(vibDepth).connect(o.frequency);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.03, start + 0.2);
    g.gain.setValueAtTime(0.03, end - 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(g).connect(voices);
    o.start(start);
    o.stop(end + 0.05);
    vib.start(start);
    vib.stop(end + 0.05);
  }
}

export const sfx = {
  hit() {
    const now = performance.now();
    if (now - lastHit < 45) return;
    lastHit = now;
    const f = 180 + Math.random() * 140;
    tone(f, f * 2.2, 0.09, 'square', 0.035);
  },
  tick() {
    tone(880, 880, 0.07, 'square', 0.05);
  },
  go() {
    tone(523, 1046, 0.3, 'square', 0.07);
  },
  win() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, f, 0.15, 'square', 0.06, i * 0.11));
  },
  // festejo de estadio: la tribuna grita "¡aaah!" sobre el rugido de fondo
  cheer() {
    if (off()) return;
    const t = ac.currentTime + 0.05;
    crowd(t, 5, 0.14);
    yell(t, 5, 0.85);
  },
  fail() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.94, 0.22, 'sawtooth', 0.045, i * 0.17));
  },
  // "¡uuuh!": casi entra. Muchas voces con la vocal "u" que suben un poquito y caen desilusionadas.
  ooh() {
    if (off()) return;
    const t = ac.currentTime + 0.02;
    const dur = 1.6;
    const voices = ac.createGain();
    voices.gain.setValueAtTime(0.0001, t);
    voices.gain.exponentialRampToValueAtTime(0.7, t + 0.18);
    voices.gain.setValueAtTime(0.7, t + 0.6);
    voices.gain.linearRampToValueAtTime(0, t + dur);
    for (const [freq, q, v] of [[320, 5, 1], [800, 6, 0.35]]) {
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = q;
      const g = ac.createGain();
      g.gain.value = v;
      voices.connect(bp).connect(g).connect(sfxBus);
    }
    for (let i = 0; i < 30; i++) {
      const f0 = 150 + Math.random() * 170;
      const st = t + Math.random() * 0.12;
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, st);
      o.frequency.exponentialRampToValueAtTime(f0 * 1.12, st + 0.3);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.78, st + dur);
      const g = ac.createGain();
      g.gain.value = 0.03;
      o.connect(g).connect(voices);
      o.start(st);
      o.stop(t + dur + 0.05);
    }
    crowd(t, dur, 0.05);
  },
  // la ola: el rugido cruza el estadio de izquierda a derecha
  ola() {
    if (off()) return;
    const t = ac.currentTime + 0.02;
    crowd(t, 2.4, 0.13, [-0.9, 0.9]);
    yell(t + 0.3, 1.8, 0.4);
  },
  // viento: ráfaga de ruido grave que sube y baja, del lado de donde sopla
  wind(dir = 1) {
    if (off()) return;
    const t = ac.currentTime + 0.02;
    const dur = 6;
    const n = noise();
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.linearRampToValueAtTime(900, t + dur / 2);
    lp.frequency.linearRampToValueAtTime(300, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + dur / 2);
    g.gain.linearRampToValueAtTime(0, t + dur);
    let node = n.connect(lp).connect(g);
    if (ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.setValueAtTime(-0.7 * dir, t);
      p.pan.linearRampToValueAtTime(0.7 * dir, t + dur);
      node = node.connect(p);
    }
    node.connect(sfxBus);
    n.start(t);
    n.stop(t + dur + 0.05);
  },
  // gaviota: dos graznidos agudos; después la tribuna se ríe un poco
  gull() {
    if (off()) return;
    for (const d of [0, 0.22, 1.5]) {
      tone(1500, 950, 0.14, 'sawtooth', 0.025, d);
      tone(1700, 1100, 0.1, 'square', 0.012, d + 0.03);
    }
    crowd(ac.currentTime + 1.7, 1.4, 0.05);
  },
};

// ---------- tribuna de fondo ----------
// Un murmullo constante que sube cuando el pancho está por entrar y suena del lado donde pasa la acción.
let amb = null;
export function ambience(level, pan = 0) {
  if (!ac) return;
  if (!amb && level > 0) {
    const n = noise();
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 0.6;
    const g = ac.createGain();
    g.gain.value = 0;
    const lfo = ac.createOscillator();
    const depth = ac.createGain();
    lfo.frequency.value = 0.35;
    depth.gain.value = 0.006;
    lfo.connect(depth).connect(g.gain);
    let node = n.connect(bp).connect(g);
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (p) node = node.connect(p);
    node.connect(sfxBus);
    n.start();
    lfo.start();
    amb = { n, g, p, lfo };
  }
  if (!amb) return;
  const t = ac.currentTime;
  amb.g.gain.setTargetAtTime(level, t, 0.4);
  amb.p?.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.5);
  if (level === 0) {
    const a = amb;
    amb = null;
    setTimeout(() => {
      a.n.stop();
      a.lfo.stop();
    }, 2500);
  }
}

// ---------- música ----------
// Un tema original de 4 compases (Do · Sol · La menor · Fa), en capas:
//  lobby   → bajo y bombo, tranquilo
//  game    → + caja y melodía
//  tension → más rápido, + arpegio y platillos (últimos 10 segundos o pancho a punto de entrar)
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
const BASS = [36, 31, 33, 29];
const ARP = [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]];
const LEAD = [
  [79, -1, 79, 81, 79, -1, 76, -1],
  [74, -1, 74, 76, 74, -1, -1, -1],
  [72, -1, 72, 74, 76, -1, 79, -1],
  [77, -1, 76, -1, 74, -1, -1, -1],
];
const LAYERS = { lobby: { bpm: 112, lead: false, snare: false, arp: false }, game: { bpm: 128, lead: true, snare: true, arp: false }, tension: { bpm: 152, lead: true, snare: true, arp: true } };

function note(m, t, dur, type, vol) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = midi(m);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicBus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function drum(kind, t) {
  if (kind === 'kick') {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(musicBus);
    o.start(t);
    o.stop(t + 0.18);
    return;
  }
  const n = noise();
  const f = ac.createBiquadFilter();
  f.type = kind === 'hat' ? 'highpass' : 'bandpass';
  f.frequency.value = kind === 'hat' ? 7000 : 1800;
  const g = ac.createGain();
  const len = kind === 'hat' ? 0.04 : 0.12;
  g.gain.setValueAtTime(kind === 'hat' ? 0.05 : 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  n.connect(f).connect(g).connect(musicBus);
  n.start(t, Math.random());
  n.stop(t + len + 0.02);
}

export const music = {
  want: 'off',
  playing: null,
  timer: 0,
  next: 0,
  step: 0,
  // 'off' | 'lobby' | 'game' | 'tension'
  set(state) {
    if (state === this.want) return;
    this.want = state;
    this.sync();
  },
  sync() {
    const run = ac && mode === 'all' && this.want !== 'off';
    if (!run) {
      clearInterval(this.timer);
      this.timer = 0;
      this.playing = null;
      return;
    }
    if (!this.timer) {
      this.next = ac.currentTime + 0.1;
      this.step = 0;
      this.timer = setInterval(() => this.schedule(), 50);
    }
    this.playing = this.want;
  },
  // programa las notas de los próximos 0,2 s (así el ritmo no depende de cuándo corre el temporizador)
  schedule() {
    if (ac.state !== 'running') return;
    if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;
    while (this.next < ac.currentTime + 0.2) {
      const L = LAYERS[this.playing] || LAYERS.lobby;
      const s16 = 60 / L.bpm / 4;
      const st = this.step % 64; // 4 compases de 16 semicorcheas
      const bar = st >> 4;
      const pos = st & 15;
      const t = this.next;
      if (pos % 2 === 0) note(BASS[bar] + (pos % 8 === 4 ? 12 : 0), t, s16 * 1.8, 'triangle', 0.16);
      if (pos % 4 === 0 && pos % 8 === 0) drum('kick', t);
      if (L.snare && pos % 8 === 4) drum('snare', t);
      if (L.arp) {
        drum('hat', t);
        note(ARP[bar][pos % 4] + 12, t, s16 * 0.9, 'square', 0.025);
      }
      if (L.lead && pos % 2 === 0) {
        const m = LEAD[bar][pos >> 1];
        if (m > 0) note(m, t, s16 * 1.7, 'square', 0.035);
      }
      this.next += s16;
      this.step++;
    }
  },
};
