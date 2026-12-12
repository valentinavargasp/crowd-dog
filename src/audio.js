// Sonidos chiptune generados con WebAudio (sin archivos).
let ac = null;
let muted = false;
let lastHit = 0;

export function unlockAudio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
  }
  if (ac.state === 'suspended') ac.resume();
}

// solo para pruebas en desarrollo: permite grabar los sonidos en un contexto offline
if (import.meta.env?.DEV) window.__audio = { setContext: (c) => (ac = c) };

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(f0, f1, dur, type = 'square', vol = 0.06, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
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
function crowd(t, dur, vol) {
  const master = ac.createGain();
  master.gain.setValueAtTime(0.0001, t);
  master.gain.exponentialRampToValueAtTime(vol, t + 0.35);
  master.gain.setValueAtTime(vol, t + dur * 0.5);
  master.gain.linearRampToValueAtTime(0, t + dur);
  master.connect(ac.destination);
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
    voices.connect(bp).connect(g).connect(ac.destination);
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
    if (!ac || muted) return;
    const t = ac.currentTime + 0.05;
    crowd(t, 5, 0.14);
    yell(t, 5, 0.85);
  },
  fail() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.94, 0.22, 'sawtooth', 0.045, i * 0.17));
  },
};
