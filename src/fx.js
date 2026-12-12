// Capa de efectos con WebGL. El juego se dibuja con Canvas 2D en una imagen interna de 384x216;
// acá esa imagen se sube a la placa de video y un shader la muestra en pantalla con:
//  - pantalla retro: líneas de TV, bordes curvos, viñeta y un poco de brillo en lo más claro
//  - golpes: un sacudón chico y separación de colores (aberración cromática)
//  - pancho armado: onda expansiva desde el pancho y un destello cálido
//  - estadio: dos reflectores que siguen la acción y el pancho que brilla cuando está por armarse
//  - festejo: confeti de papel que gira y se da vuelta (un segundo programa, con puntos)
// Siempre activos. Si el sistema pide "reducir movimiento", no hay sacudón ni onda.
// Si el navegador no tiene WebGL, la imagen se copia tal cual (el juego se ve como sin efectos).

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision mediump float;
uniform sampler2D uTex;   // imagen del juego, sin suavizar (pixel art nítido)
uniform sampler2D uSoft;  // la misma imagen suavizada, para el brillo
uniform vec2 uSrc;        // 384, 216
uniform float uCurve;
uniform float uScan;
uniform float uBloom;
uniform float uVig;
uniform float uAberr;     // en píxeles del juego
uniform vec2 uShake;      // en píxeles del juego
uniform vec3 uFlash;
uniform vec3 uWave;       // centro (uv) y radio; radio < 0 = apagada
uniform float uWaveAmp;
uniform vec4 uBeam;       // dirección de los dos reflectores (x, y cada uno)
uniform float uBeamI;     // intensidad de los reflectores
uniform vec3 uGlow;       // pancho: posición (uv) e intensidad del brillo
varying vec2 vUv;

// cono de luz desde o hacia dir, con bordes suaves y que se apaga con la distancia
float beam(vec2 p, vec2 o, vec2 dir, vec2 asp) {
  vec2 d = (p - o) * asp;
  float len = length(d) + 0.0001;
  return smoothstep(0.962, 0.99, dot(d / len, dir)) * (1.0 - smoothstep(0.5, 1.9, len));
}

void main() {
  // bordes curvos, como un televisor viejo
  vec2 c = vUv * 2.0 - 1.0;
  c += c * (c.yx * c.yx) * uCurve;
  vec2 uv = c * 0.5 + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec2 border = uv;
  uv += uShake / uSrc;

  // onda expansiva (se corrige el aspecto para que sea un círculo)
  if (uWave.z >= 0.0) {
    vec2 asp = vec2(uSrc.x / uSrc.y, 1.0);
    vec2 d = (uv - uWave.xy) * asp;
    float dist = length(d) + 0.0001;
    float x = dist - uWave.z;
    float ring = exp(-x * x * 900.0);
    uv -= (d / dist) * ring * uWaveAmp / asp;
  }

  // colores separados en los golpes
  vec2 ab = vec2(uAberr / uSrc.x, 0.0);
  vec3 col = vec3(
    texture2D(uTex, uv + ab).r,
    texture2D(uTex, uv).g,
    texture2D(uTex, uv - ab).b
  );

  // brillo: suma suave de lo más claro alrededor
  vec2 px = 1.6 / uSrc;
  vec3 b = vec3(0.0);
  b += max(texture2D(uSoft, uv + vec2(px.x, 0.0)).rgb - 0.55, 0.0);
  b += max(texture2D(uSoft, uv - vec2(px.x, 0.0)).rgb - 0.55, 0.0);
  b += max(texture2D(uSoft, uv + vec2(0.0, px.y)).rgb - 0.55, 0.0);
  b += max(texture2D(uSoft, uv - vec2(0.0, px.y)).rgb - 0.55, 0.0);
  b += max(texture2D(uSoft, uv + px * 1.5).rgb - 0.55, 0.0);
  b += max(texture2D(uSoft, uv - px * 1.5).rgb - 0.55, 0.0);
  b += max(texture2D(uSoft, uv + vec2(px.x, -px.y) * 1.5).rgb - 0.55, 0.0);
  b += max(texture2D(uSoft, uv + vec2(-px.x, px.y) * 1.5).rgb - 0.55, 0.0);
  col += b * (uBloom / 8.0);

  // reflectores del estadio y brillo del pancho
  vec2 asp2 = vec2(uSrc.x / uSrc.y, 1.0);
  if (uBeamI > 0.0) {
    col += vec3(1.0, 0.95, 0.82) * uBeamI * (beam(uv, vec2(0.06, 0.0), uBeam.xy, asp2) + beam(uv, vec2(0.94, 0.0), uBeam.zw, asp2));
  }
  if (uGlow.z > 0.0) {
    vec2 g = (uv - uGlow.xy) * asp2;
    col += vec3(1.0, 0.78, 0.35) * uGlow.z * exp(-dot(g, g) * 45.0);
  }

  // líneas de TV: una por cada fila de píxeles del juego
  float row = fract(uv.y * uSrc.y);
  float line = pow(0.5 + 0.5 * cos(row * 6.2832), 6.0);
  col *= (1.0 - uScan * line) * (1.0 + uScan * 0.12);

  // viñeta: oscurece un poco las esquinas
  vec2 q = border * (1.0 - border);
  col *= mix(1.0, pow(clamp(q.x * q.y * 16.0, 0.0, 1.0), 0.18), uVig);

  col += uFlash;
  gl_FragColor = vec4(col, 1.0);
}`;

// Confeti: cada papelito es un punto; su recorrido se calcula en el shader a partir de su número y el
// tiempo, así que no hay nada que actualizar cuadro a cuadro. Mitad sale disparado desde las esquinas de
// abajo, mitad cae desde arriba. Se dibuja en cuadraditos del tamaño de los píxeles del juego.
const CONF_N = 240;
const CONF_VERT = `
attribute float aId;
uniform float uT;
uniform float uPx;        // píxeles de pantalla por píxel del juego
uniform float uOnlyRain;  // 1 = sin cañones (reducir movimiento)
uniform vec3 uC0, uC1, uC2, uC3, uC4, uC5;
varying vec3 vCol;
varying float vA, vRot, vFlip;
float h(float n) { return fract(sin(n * 12.9898 + 78.233) * 43758.5453); }
void main() {
  float id = aId;
  float h1 = h(id), h2 = h(id + 11.0), h3 = h(id + 23.0), h4 = h(id + 37.0), h5 = h(id + 51.0), h6 = h(id + 67.0);
  bool cannon = mod(id, 2.0) < 1.0 && uOnlyRain < 0.5;
  float delay = cannon ? h4 * 0.25 : h4 * 1.2;
  float t = max(uT - delay, 0.0);
  vec2 pos;
  if (cannon) {
    float side = mod(id, 4.0) < 2.0 ? 0.0 : 1.0;
    vec2 v0 = vec2((side > 0.5 ? -1.0 : 1.0) * (0.22 + 0.4 * h1), -(0.95 + 0.75 * h2));
    float k = 2.4;
    float e = (1.0 - exp(-k * t)) / k;
    pos = vec2(side > 0.5 ? 1.02 : -0.02, 1.02) + v0 * e;
    pos.y += (0.09 + 0.06 * h3) * (t - e);
  } else {
    pos = vec2(h1, -0.04 - h2 * 0.5) + vec2(0.0, (0.1 + 0.07 * h3) * t);
  }
  pos.x += sin(t * (2.0 + 2.0 * h5) + h6 * 6.28) * 0.025 * min(t, 1.0);
  vA = clamp((6.0 - t) / 1.2, 0.0, 1.0) * step(delay, uT);
  vRot = h6 * 6.28 + t * (2.0 + 4.0 * h5);
  vFlip = cos(t * (5.0 + 6.0 * h2) + h1 * 6.28);
  float c = floor(h3 * 6.0);
  vCol = c < 1.0 ? uC0 : c < 2.0 ? uC1 : c < 3.0 ? uC2 : c < 4.0 ? uC3 : c < 5.0 ? uC4 : uC5;
  gl_Position = vec4(pos.x * 2.0 - 1.0, 1.0 - pos.y * 2.0, 0.0, 1.0);
  gl_PointSize = uPx * 4.0;
}`;
const CONF_FRAG = `
precision mediump float;
varying vec3 vCol;
varying float vA, vRot, vFlip;
void main() {
  if (vA <= 0.0) discard;
  vec2 q = (floor(gl_PointCoord * 4.0) + 0.5) / 4.0 - 0.5; // en píxeles del juego, como el resto
  float cs = cos(vRot), sn = sin(vRot);
  vec2 r = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
  if (abs(r.x) > 0.42 * abs(vFlip) + 0.1 || abs(r.y) > 0.26) discard;
  gl_FragColor = vec4(vCol * (vFlip > 0.0 ? 1.0 : 0.65), vA); // el revés del papel, más oscuro
}`;

const hex3 = (c) => {
  const n = parseInt(c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Display {
  constructor(canvas) {
    this.canvas = canvas;
    this.kick = 0; // golpes recientes (0..1)
    this.flash = [0, 0, 0];
    this.wave = null; // { x, y, t }
    this.lastHit = 0;
    this.time = 0;
    this.beam = [0.25, 0.97, -0.25, 0.97]; // direcciones actuales (se acercan suave al objetivo)
    this.conf = null; // { t, colors }
    this.gl = null;
    try {
      this.initGL();
    } catch {
      this.gl = null;
    }
    if (!this.gl) this.init2D();
  }

  get webgl() {
    return !!this.gl;
  }

  init2D() {
    this.gl = null;
    this.canvas.width = 384;
    this.canvas.height = 216;
    this.ctx = this.canvas.getContext('2d');
    if (this.ctx) this.ctx.imageSmoothingEnabled = false;
  }

  initGL() {
    const gl = this.canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) return;
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    // los dos programas leen su único dato del atributo 0
    const program = (vs, fs, attr) => {
      const p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, attr);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    };
    const prog = program(VERT, FRAG, 'aPos');
    this.prog = prog;
    gl.useProgram(prog);
    gl.enableVertexAttribArray(0);

    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // confeti (si este programa falla en algún equipo, el juego sigue sin confeti)
    try {
      this.cprog = program(CONF_VERT, CONF_FRAG, 'aId');
      this.cbuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cbuf);
      gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: CONF_N }, (_, i) => i), gl.STATIC_DRAW);
      this.cu = {};
      for (const n of ['uT', 'uPx', 'uOnlyRain', 'uC0', 'uC1', 'uC2', 'uC3', 'uC4', 'uC5']) this.cu[n] = gl.getUniformLocation(this.cprog, n);
    } catch {
      this.cprog = null;
    }

    const tex = (unit, filter) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.tex = [tex(0, gl.NEAREST), tex(1, gl.LINEAR)];
    this.u = {};
    for (const n of ['uTex', 'uSoft', 'uSrc', 'uCurve', 'uScan', 'uBloom', 'uVig', 'uAberr', 'uShake', 'uFlash', 'uWave', 'uWaveAmp', 'uBeam', 'uBeamI', 'uGlow']) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
    gl.uniform1i(this.u.uTex, 0);
    gl.uniform1i(this.u.uSoft, 1);
    gl.uniform2f(this.u.uSrc, 384, 216);

    // si la placa de video se reinicia (pasa en algunas notebooks), seguimos sin efectos
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      const fresh = this.canvas.cloneNode(false);
      this.canvas.replaceWith(fresh);
      this.canvas = fresh;
      this.init2D();
    });
    this.gl = gl;
  }

  // ¿hay confeti por placa de video? (si no, lo dibuja render.js)
  get confettiReady() {
    return !!(this.gl && this.cprog);
  }

  // ---- disparadores ----
  hit() {
    if (reducedMotion()) return;
    const now = performance.now();
    if (now - this.lastHit < 90) return; // con muchos jugadores hay golpes todo el tiempo
    this.lastHit = now;
    this.kick = Math.min(1, this.kick + 0.45);
  }

  // golpe seco al perder: un sacudón corto (lo hace el shader, sin mover el dibujo)
  thud() {
    if (reducedMotion()) return;
    this.kick = 1;
  }

  burst(x, y) {
    this.flash = [0.32, 0.26, 0.08];
    if (!reducedMotion()) this.wave = { x: x / 384, y: y / 216, t: 0 };
  }

  pulse(r, g, b) {
    this.flash = [r, g, b];
  }

  confetti(colors) {
    const cs = colors.map(hex3);
    this.conf = { t: 0, colors: Array.from({ length: 6 }, (_, i) => cs[i % cs.length]) };
  }

  // ---- dibujo de cada cuadro ----
  // scene (de render.js): dónde está el pancho, qué tan cerca está de armarse y si la tribuna festeja
  present(src, dt, scene) {
    if (!this.gl) {
      this.ctx?.drawImage(src, 0, 0);
      return;
    }
    const gl = this.gl;

    // resolución real del lienzo en pantalla (con tope para no gastar de más)
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.min(1920, Math.round(this.canvas.clientWidth * dpr)) || 384;
    const h = Math.round((w * 216) / 384);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);

    for (let i = 0; i < 2; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    }

    // los efectos se apagan solos con el tiempo
    this.kick = Math.max(0, this.kick - dt * 6);
    this.flash = this.flash.map((v) => Math.max(0, v - dt * 0.9));
    let wave = [0, 0, -1];
    let waveAmp = 0;
    if (this.wave) {
      this.wave.t += dt;
      const t = this.wave.t;
      wave = [this.wave.x, this.wave.y, t * 0.9];
      waveAmp = 0.018 * Math.max(0, 1 - t / 1.4);
      if (t > 1.4) this.wave = null;
    }

    // las líneas de TV necesitan al menos 3 píxeles de pantalla por fila del juego, si no hacen moiré
    const scanFade = Math.max(0, Math.min(1, (h / 216 - 2) / 1.5));
    const k = this.kick;
    gl.uniform1f(this.u.uCurve, 0.035);
    gl.uniform1f(this.u.uScan, 0.32 * scanFade);
    gl.uniform1f(this.u.uBloom, 0.9);
    gl.uniform1f(this.u.uVig, 0.8);
    gl.uniform1f(this.u.uAberr, 0.25 + k * 1.3);
    gl.uniform2f(this.u.uShake, (Math.random() - 0.5) * 1.4 * k, (Math.random() - 0.5) * 1.4 * k);
    gl.uniform3f(this.u.uFlash, ...this.flash);
    gl.uniform3f(this.u.uWave, ...wave);
    gl.uniform1f(this.u.uWaveAmp, waveAmp);
    this.lights(scene, dt);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.drawConfetti(dt, h / 216);
  }

  // Reflectores: apuntan a donde está el pancho, con un vaivén lento; en el festejo barren el estadio.
  lights(scene, dt) {
    const gl = this.gl;
    const still = reducedMotion();
    this.time += dt;
    const t = this.time;
    const near = scene?.near || 0;
    const party = scene?.party || 0;
    const asp = 384 / 216;
    const aim = (ox, tx, ty) => {
      const dx = (tx - ox) * asp;
      const dy = ty;
      const l = Math.hypot(dx, dy) || 1;
      return [dx / l, dy / l];
    };
    let tx1 = (scene?.x ?? 192) / 384;
    let tx2 = tx1;
    let ty = Math.min(0.95, (scene?.y ?? 120) / 216 + 0.1);
    if (!still) {
      tx1 += Math.sin(t * 0.7) * 0.08;
      tx2 += Math.sin(t * 0.9 + 2) * 0.08;
      if (party) {
        tx1 = 0.5 + Math.sin(t * 2.1) * 0.45;
        tx2 = 0.5 + Math.cos(t * 1.7) * 0.45;
        ty = 0.6;
      }
    }
    const target = [...aim(0.06, tx1, ty), ...aim(0.94, tx2, ty)];
    const k = Math.min(1, dt * 3);
    this.beam = this.beam.map((v, i) => v + (target[i] - v) * k);
    gl.uniform4f(this.u.uBeam, ...this.beam);
    gl.uniform1f(this.u.uBeamI, 0.12 + near * 0.08 + party * 0.1);
    const glow = near * 0.3 * (still ? 1 : 0.85 + 0.15 * Math.sin(t * 10));
    gl.uniform3f(this.u.uGlow, (scene?.bx ?? 0) / 384, (scene?.by ?? 0) / 216, glow);
  }

  drawConfetti(dt, px) {
    if (!this.conf || !this.cprog) return;
    const gl = this.gl;
    this.conf.t += dt;
    if (this.conf.t > 9) {
      this.conf = null;
      return;
    }
    gl.useProgram(this.cprog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cbuf);
    gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);
    gl.uniform1f(this.cu.uT, this.conf.t);
    gl.uniform1f(this.cu.uPx, px);
    gl.uniform1f(this.cu.uOnlyRain, reducedMotion() ? 1 : 0);
    this.conf.colors.forEach((c, i) => gl.uniform3f(this.cu['uC' + i], ...c));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS, 0, CONF_N);
    gl.disable(gl.BLEND);
    gl.useProgram(this.prog);
  }
}
