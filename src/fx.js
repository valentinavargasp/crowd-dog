// Capa de efectos con WebGL. El juego se dibuja con Canvas 2D en una imagen interna de 384x216;
// acá esa imagen se sube a la placa de video y un shader la muestra en pantalla con:
//  - pantalla retro: líneas de TV, bordes curvos, viñeta y un poco de brillo en lo más claro
//  - golpes: un sacudón chico y separación de colores (aberración cromática)
//  - pancho armado: onda expansiva desde el pancho y un destello cálido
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
varying vec2 vUv;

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

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Display {
  constructor(canvas) {
    this.canvas = canvas;
    this.kick = 0; // golpes recientes (0..1)
    this.flash = [0, 0, 0];
    this.wave = null; // { x, y, t }
    this.lastHit = 0;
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
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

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
    for (const n of ['uTex', 'uSoft', 'uSrc', 'uCurve', 'uScan', 'uBloom', 'uVig', 'uAberr', 'uShake', 'uFlash', 'uWave', 'uWaveAmp']) {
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

  // ---- dibujo de cada cuadro ----
  present(src, dt) {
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
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
