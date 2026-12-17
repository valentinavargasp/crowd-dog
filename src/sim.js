// Simulación del juego. La corre el servidor de cada sala (worker/index.js); la página reusa stepPlayer para mover a su jugador al instante.
// Mundo en píxeles de la pantalla interna (384x216).

export const W = 384;
export const H = 216;
export const FEET = 199; // altura de los pies de los jugadores
export const OBJ_FLOOR = 182; // "manos de la tribuna": piso donde rebotan los inflables
export const CEIL = 26; // debajo del marcador

export const TEAM = [
  { name: 'KETCHUP', color: '#e23b3b', dark: '#8f1f1f' },
  { name: 'MOSTAZA', color: '#f2c230', dark: '#9a7412' },
];

const P = { grav: 560, jump: 225, speed: 105, cut: 0.45 };
// grav: qué tan rápido caen los inflables (bajo = flotan). hit: fuerza del cabezazo.
// tame: cuánto pierde el golpe si el inflable ya va rápido hacia ese lado (0 = nada, 1 = mucho).
const OBJ = { grav: 65, hit: 125, tame: 1, cd: 0.22, maxV: 230, maxW: 5 };
// Rebotes (0 = no rebota, 1 = devuelve toda la velocidad). Bajos para que los inflables se puedan guiar.
const BOUNCE = { wall: 0.3, ceil: 0.2, floor: 0.3 };
// La tribuna de fondo empuja un poco hacia arriba lo que toca sus manos: [mínimo, extra al azar]
const CROWD_KICK = [10, 12];
// Ayuda para encajar: cerca del pan y casi alineada, la salchicha se acomoda sola los últimos centímetros
// (como la ayuda para apuntar de otros juegos; no se ve, se siente más justo).
const ASSIST = { range: 30, angle: 0.9, pull: 40, turn: 8, damp: 6 };
// Qué cuenta como "armado": salchicha sobre el pan (en px locales del pan), casi paralela, quieta un rato
const FIT = { x: 22, yMin: -20, yMax: 0, angle: 0.6, hold: 0.2, decay: 1 };

// Geometría compartida con el render (offsets en px locales)
export const SAUSAGE_REST_Y = -9; // donde queda la salchicha cuando está dentro del pan

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

function angleDiff(a) {
  a = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return a;
}
// La salchicha es simétrica: da igual si está al revés
function angleDiffModPi(a) {
  a = angleDiff(a);
  if (a > Math.PI / 2) a -= Math.PI;
  if (a < -Math.PI / 2) a += Math.PI;
  return a;
}

// ---------- Jugadores ----------
export const IDLE_AFTER = 3; // segundos sin tocar nada

export function stepPlayer(p, keys, dt) {
  const mv = (keys & 2 ? 1 : 0) - (keys & 1 ? 1 : 0);
  p.vx = mv * P.speed;
  if (mv) p.facing = mv;
  if (keys & 4 && p.onGround) {
    p.vy = -P.jump;
    p.onGround = false;
  }
  // salto variable: si soltás, cortás el salto
  if (!(keys & 4) && p.vy < 0) p.vy *= Math.pow(P.cut, dt * 10);
  if (keys & 8 && !p.onGround) p.vy += P.grav * dt * 1.5;
  p.vy += P.grav * dt;
  p.x = clamp(p.x + p.vx * dt, 5, W - 5);
  p.y += p.vy * dt;
  if (p.y >= FEET) {
    p.y = FEET;
    p.vy = 0;
    p.onGround = true;
  }
  p.walk = (p.walk || 0) + Math.abs(p.vx * dt);
  p.cd = Math.max(0, (p.cd || 0) - dt);
}

// ---------- Cuerpos inflables ----------
function makeBody(kind, team, x, y, a) {
  const isBun = kind === 0;
  const m = isBun ? 1.6 : 1.0;
  return {
    kind, // 0 = pan, 1 = salchicha
    team, // -1 coop, 0/1 equipos
    x, y, a,
    vx: 0, vy: 0, w: 0,
    m,
    I: m * 1800,
    circles: isBun
      ? [-28, -14, 0, 14, 28].map((cx) => ({ x: cx, y: 5, r: 8 }))
      : [-30, -15, 0, 15, 30].map((cx) => ({ x: cx, y: 0, r: 6 })),
    floorCd: 0,
    locked: null,
  };
}

function worldCircles(b) {
  const c = Math.cos(b.a);
  const s = Math.sin(b.a);
  return b.circles.map((k) => ({ x: b.x + k.x * c - k.y * s, y: b.y + k.x * s + k.y * c, r: k.r }));
}

function applyImpulse(b, rx, ry, jx, jy) {
  b.vx += jx / b.m;
  b.vy += jy / b.m;
  b.w += (rx * jy - ry * jx) / b.I;
}

// contacto contra una pared fija. (px,py) = punto de contacto, (nx,ny) normal hacia adentro
function wallContact(b, px, py, nx, ny, pen, e, mu) {
  b.x += nx * pen * 0.8;
  b.y += ny * pen * 0.8;
  const rx = px - b.x;
  const ry = py - b.y;
  const vpx = b.vx - b.w * ry;
  const vpy = b.vy + b.w * rx;
  const vn = vpx * nx + vpy * ny;
  if (vn >= 0) return false;
  const rn = rx * ny - ry * nx;
  const j = (-(1 + e) * vn) / (1 / b.m + (rn * rn) / b.I);
  applyImpulse(b, rx, ry, j * nx, j * ny);
  // fricción
  const tx = -ny;
  const ty = nx;
  const vt = vpx * tx + vpy * ty;
  const rt = rx * ty - ry * tx;
  const jt = clamp(-vt / (1 / b.m + (rt * rt) / b.I), -mu * j, mu * j);
  applyImpulse(b, rx, ry, jt * tx, jt * ty);
  return true;
}

function assist(pr, dt) {
  if (!ASSIST.range) return;
  const b = pr.bun;
  const s = pr.saus;
  const c = Math.cos(b.a);
  const sn = Math.sin(b.a);
  // punto donde queda la salchicha cuando está adentro
  const tx = b.x - SAUSAGE_REST_Y * sn;
  const ty = b.y + SAUSAGE_REST_Y * c;
  const dx = tx - s.x;
  const dy = ty - s.y;
  const d = Math.hypot(dx, dy);
  const da = angleDiffModPi(b.a - s.a);
  if (d > ASSIST.range || Math.abs(da) > ASSIST.angle) return;
  // solo si viene desde arriba del pan (desde abajo lo tiene que esquivar ella)
  const ly = (s.x - b.x) * -sn + (s.y - b.y) * c;
  if (ly > 4) return;
  // más fuerte cuanto más cerca y mejor alineada
  const k = (1 - d / ASSIST.range) * (1 - Math.abs(da) / ASSIST.angle);
  s.vx += (dx * ASSIST.pull * k - (s.vx - b.vx) * ASSIST.damp * k) * dt;
  s.vy += (dy * ASSIST.pull * k - (s.vy - b.vy) * ASSIST.damp * k) * dt;
  s.w += (da * ASSIST.turn * k - (s.w - b.w) * ASSIST.damp * 0.5 * k) * dt;
}

function bodyContact(A, B) {
  const ca = worldCircles(A);
  const cb = worldCircles(B);
  for (const a of ca) {
    for (const b of cb) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = a.r + b.r;
      if (d >= minD || d < 0.0001) continue;
      const nx = dx / d;
      const ny = dy / d;
      const pen = minD - d;
      const tot = A.m + B.m;
      A.x -= nx * pen * 0.5 * (B.m / tot);
      A.y -= ny * pen * 0.5 * (B.m / tot);
      B.x += nx * pen * 0.5 * (A.m / tot);
      B.y += ny * pen * 0.5 * (A.m / tot);
      const px = a.x + nx * a.r;
      const py = a.y + ny * a.r;
      const rax = px - A.x, ray = py - A.y;
      const rbx = px - B.x, rby = py - B.y;
      const vax = A.vx - A.w * ray, vay = A.vy + A.w * rax;
      const vbx = B.vx - B.w * rby, vby = B.vy + B.w * rbx;
      const vrel = (vbx - vax) * nx + (vby - vay) * ny;
      if (vrel >= 0) continue;
      const rna = rax * ny - ray * nx;
      const rnb = rbx * ny - rby * nx;
      const k = 1 / A.m + 1 / B.m + (rna * rna) / A.I + (rnb * rnb) / B.I;
      const j = (-(1 + 0.25) * vrel) / k;
      applyImpulse(A, rax, ray, -j * nx, -j * ny);
      applyImpulse(B, rbx, rby, j * nx, j * ny);
    }
  }
}

// ---------- Juego ----------
const HOLD_MAX = 12; // segundos máximos esperando que giren el celular

// Sorpresas: como mucho una por partida, y nunca en los últimos 5 segundos.
//  - viento ('w'): empuja suave los inflables hacia un costado (a los dos panchos por igual en equipos)
//  - gaviota ('g'): solo de fondo, le roba el pancho a alguien de la tribuna (no toca el juego)
const SPECIAL = { w: { dur: 6, force: 22 }, g: { dur: 4.5 } };
function planSpecial(time) {
  const r = Math.random();
  const kind = r < 0.4 ? 'w' : r < 0.8 ? 'g' : null;
  if (!kind) return null;
  const dur = SPECIAL[kind].dur;
  const earliest = 5;
  const latest = time - 5 - dur;
  if (latest <= earliest) return null;
  return { kind, at: earliest + Math.random() * (latest - earliest), dur, dir: Math.random() < 0.5 ? -1 : 1, x: Math.round(60 + Math.random() * (W - 120)), started: false };
}

// La ola: si todos los jugadores (al menos 2 personas, sin contar bots) saltan casi a la vez
const OLA_WINDOW = 0.45;
const OLA_COOLDOWN = 8;
let gidCounter = 1;

export const TUNING = { OBJ, BOUNCE, CROWD_KICK, ASSIST, FIT };

export class Game {
  constructor({ mode, time, players }) {
    this.mode = mode; // 'coop' | 'teams'
    this.time = time;
    this.timeLeft = time;
    this.phase = 'countdown'; // countdown → play → end
    this.countdown = 3.2;
    this.notReady = new Set(); // jugadores con el celular todavía en vertical
    this.held = 0; // cuánto se lleva esperando (como mucho HOLD_MAX)
    this.endTimer = 0;
    this.result = null; // { win: bool, team: -1|0|1 }
    this.gid = Date.now() % 100000 + gidCounter++;
    this.events = [];
    this.clock = 0;
    this.olaCd = 0;
    this.special = planSpecial(time);
    this.players = new Map();
    players.forEach((pl, i) => this.addPlayer(pl, (i + 0.5) / players.length));

    this.bodies = [];
    this.pairs = [];
    if (mode === 'teams') {
      // cada equipo tiene sus piezas cruzadas: hay que atravesar la cancha
      this.addPair(0, 84, 96, 232, 64);
      this.addPair(1, 300, 96, 152, 64);
    } else {
      this.addPair(-1, 110, 100, 280, 64);
    }
    this.recomputeBalance();
  }

  addPair(team, bunX, bunY, sausX, sausY) {
    const bun = makeBody(0, team, bunX, bunY, 0.15 * (Math.random() - 0.5));
    const saus = makeBody(1, team, sausX, sausY, 0.6 * (Math.random() - 0.5) + 0.35);
    this.bodies.push(bun, saus);
    this.pairs.push({ team, bun, saus, hold: 0, done: false, d0: Math.hypot(sausX - bunX, sausY - bunY), best: Infinity });
  }

  addPlayer(pl, frac = Math.random()) {
    const x = 16 + (W - 32) * frac;
    this.players.set(pl.id, {
      id: pl.id,
      team: pl.team,
      bot: !!pl.bot,
      x, y: FEET, vx: 0, vy: 0,
      onGround: true, facing: Math.random() < 0.5 ? -1 : 1,
      keys: 0, cd: 0, walk: 0,
      remote: false, tx: x, ty: FEET, rvy: 0,
      botT: 0, botRole: Math.random() < 0.5 ? 0 : 1, botJit: (Math.random() - 0.5) * 16,
      botLazy: Math.random() * 0.3,
    });
    this.recomputeBalance();
  }

  removePlayer(id) {
    this.players.delete(id);
    this.recomputeBalance();
  }

  // Más gente → cada uno empuja un poco menos. Equipos desparejos → el chico empuja más.
  recomputeBalance() {
    const n = Math.max(1, this.players.size);
    this.globalMult = clamp(Math.sqrt(6 / n), 0.55, 1.5);
    const sizes = [0, 0];
    for (const p of this.players.values()) if (p.team === 0 || p.team === 1) sizes[p.team]++;
    const mx = Math.max(sizes[0], sizes[1], 1);
    this.teamMult = sizes.map((s) => (s ? mx / s : 1));
  }

  mult(p) {
    let m = this.globalMult;
    if (this.mode === 'teams' && (p.team === 0 || p.team === 1)) m *= this.teamMult[p.team];
    return m;
  }

  remoteInput(id, d) {
    const p = this.players.get(id);
    if (!p) return;
    p.remote = true;
    p.keys = d.k;
    p.tx = d.x;
    p.ty = d.y;
    p.rvy = d.vy;
  }

  botKeys(p, dt) {
    p.botT -= dt;
    if (p.botT > 0) return p.keys;
    p.botT = 0.08 + Math.random() * 0.14;
    if (Math.random() < p.botLazy * 0.3) return 0;
    let pair = this.pairs[0];
    if (this.mode === 'teams') pair = this.pairs.find((pp) => pp.team === p.team) || pair;
    const target = p.botRole === 0 ? pair.bun : pair.saus;
    const other = p.botRole === 0 ? pair.saus : pair.bun;
    const side = Math.sign(target.x - other.x) || 1;
    const goalX = target.x + side * 10 + p.botJit;
    let k = 0;
    if (goalX < p.x - 4) k |= 1;
    else if (goalX > p.x + 4) k |= 2;
    const dy = FEET - target.y;
    if (Math.abs(target.x - p.x) < 26 && dy > 0 && dy < 95 && Math.random() < 0.55) k |= 4;
    return k;
  }

  step(dt) {
    // jugadores
    for (const p of this.players.values()) {
      if (p.remote) {
        const f = Math.min(1, dt * 20);
        const ox = p.x;
        p.x += (p.tx - p.x) * f;
        p.y += (p.ty - p.y) * f;
        p.vy = p.rvy;
        p.onGround = p.ty >= FEET - 0.5;
        p.walk += Math.abs(p.x - ox);
        p.cd = Math.max(0, p.cd - dt);
      } else {
        // al terminar nadie se mueve más: los que estaban en el aire aterrizan y quedan quietos
        if (this.phase === 'end') p.keys = 0;
        else if (p.bot) p.keys = this.phase === 'countdown' ? 0 : this.botKeys(p, dt);
        stepPlayer(p, p.keys, dt);
      }
      // cuánto hace que no toca nada (a los 3 s se pone a tomar gaseosa)
      p.still = p.keys ? 0 : (p.still || 0) + dt;
      // despegue de un salto (para la ola)
      if (p.wasGround && !p.onGround && p.vy < 0) p.jumpAt = this.clock;
      p.wasGround = p.onGround;
    }
    this.clock += dt;
    this.checkOla(dt);

    if (this.phase === 'countdown') {
      if (this.waiting()) {
        this.held += dt;
        return;
      }
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      if (Math.ceil(this.countdown) !== before && this.countdown > 0) this.events.push(['t']);
      if (this.countdown <= 0) {
        this.phase = 'play';
        this.events.push(['go']);
      }
      return; // los inflables esperan quietos
    }

    if (this.phase === 'end') {
      this.settle(dt);
      this.endTimer += dt;
      return;
    }

    // inflables
    const wind = this.windForce();
    if (this.phase === 'play') for (const pr of this.pairs) if (!pr.done) assist(pr, dt);
    for (const b of this.bodies) {
      if (b.locked) continue;
      b.vy += OBJ.grav * dt;
      b.vx += wind * dt;
      b.vx *= Math.exp(-0.5 * dt);
      b.vy *= Math.exp(-0.35 * dt);
      b.w *= Math.exp(-1.4 * dt);
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > OBJ.maxV) {
        b.vx *= OBJ.maxV / sp;
        b.vy *= OBJ.maxV / sp;
      }
      b.w = clamp(b.w, -OBJ.maxW, OBJ.maxW);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.a += b.w * dt;
      b.floorCd = Math.max(0, b.floorCd - dt);
    }

    // choques entre inflables
    for (let i = 0; i < this.bodies.length; i++) {
      for (let j = i + 1; j < this.bodies.length; j++) {
        const A = this.bodies[i];
        const B = this.bodies[j];
        if (A.locked || B.locked) continue;
        bodyContact(A, B);
      }
    }

    // paredes, techo y "manos de la tribuna"
    for (const b of this.bodies) {
      if (b.locked) continue;
      for (const k of worldCircles(b)) {
        if (k.x - k.r < 0) wallContact(b, k.x - k.r, k.y, 1, 0, k.r - k.x, BOUNCE.wall, 0.2);
        if (k.x + k.r > W) wallContact(b, k.x + k.r, k.y, -1, 0, k.x + k.r - W, BOUNCE.wall, 0.2);
        if (k.y - k.r < CEIL) wallContact(b, k.x, k.y - k.r, 0, 1, CEIL - (k.y - k.r), BOUNCE.ceil, 0.2);
        if (k.y + k.r > OBJ_FLOOR) {
          wallContact(b, k.x, k.y + k.r, 0, -1, k.y + k.r - OBJ_FLOOR, BOUNCE.floor, 0.3);
          // la tribuna de fondo también manotea un poquito
          if (b.floorCd <= 0) {
            b.floorCd = 0.35;
            applyImpulse(b, k.x - b.x, 0, (Math.random() - 0.5) * 20, -(CROWD_KICK[0] + Math.random() * CROWD_KICK[1]) * b.m);
          }
        }
      }
    }

    // golpes de los jugadores
    for (const p of this.players.values()) this.tryHit(p);

    // salchichas trabadas siguen a su pan
    for (const pr of this.pairs) {
      if (!pr.done) continue;
      const b = pr.bun;
      const s = pr.saus;
      s.x = b.x - SAUSAGE_REST_Y * Math.sin(b.a);
      s.y = b.y + SAUSAGE_REST_Y * Math.cos(b.a);
      s.a = b.a + pr.flip;
    }

    if (this.phase === 'play') {
      this.checkAssembly(dt);
      this.timeLeft -= dt;
      if (this.phase === 'play' && this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.finish({ win: false, team: -1, close: this.closeness() });
      }
    }
  }

  // Sorpresa en curso: [tipo, avance 0..1, dirección, x] o null
  specialNow() {
    const sp = this.special;
    if (!sp || this.phase !== 'play') return null;
    const u = (this.time - this.timeLeft - sp.at) / sp.dur;
    if (u < 0 || u > 1) return null;
    if (!sp.started) {
      sp.started = true;
      this.events.push([sp.kind === 'w' ? 'wind' : 'gull', sp.dir]);
    }
    return [sp.kind, u, sp.dir, sp.x];
  }

  windForce() {
    const sp = this.specialNow();
    if (!sp || sp[0] !== 'w') return 0;
    return sp[2] * SPECIAL.w.force * Math.sin(Math.PI * sp[1]); // sube, sopla y se calma
  }

  checkOla(dt) {
    this.olaCd = Math.max(0, this.olaCd - dt);
    if (this.olaCd > 0 || this.phase === 'end') return;
    const humans = [...this.players.values()].filter((p) => !p.bot);
    if (humans.length < 2) return;
    if (humans.every((p) => p.jumpAt != null && this.clock - p.jumpAt < OLA_WINDOW)) {
      this.olaCd = OLA_COOLDOWN;
      this.events.push(['ola']);
    }
  }

  tryHit(p) {
    if (p.cd > 0) return;
    const hx = p.x;
    const hy = p.y - 12;
    const hr = 6;
    const rising = p.vy < -20;
    for (const b of this.bodies) {
      const target = b.locked ? b.locked : b; // si está armado, empujás el pan
      for (const k of worldCircles(b)) {
        const dx = k.x - hx;
        const dy = k.y - hy;
        const d = Math.hypot(dx, dy);
        if (d >= hr + k.r) continue;
        let nx = dx / (d || 1) + p.vx / 450;
        let ny = dy / (d || 1) - 0.9; // siempre hacia arriba
        const l = Math.hypot(nx, ny) || 1;
        nx /= l;
        ny /= l;
        // si ya va rápido hacia donde lo empujás, el golpe suma menos: se guía en vez de salir disparado
        const along = target.vx * nx + target.vy * ny;
        const tame = clamp(1 - Math.max(0, along) / OBJ.maxV * OBJ.tame, 0.35, 1);
        const mag = OBJ.hit * this.mult(p) * (rising ? 1.15 : 0.8) * tame;
        const px = k.x - (dx / (d || 1)) * k.r;
        const py = k.y - (dy / (d || 1)) * k.r;
        applyImpulse(target, px - target.x, py - target.y, nx * mag, ny * mag);
        p.cd = OBJ.cd;
        if (p.vy < 0 && !p.remote) p.vy *= 0.4;
        this.events.push(['h', Math.round(px), Math.round(py)]);
        return;
      }
    }
  }

  checkAssembly(dt) {
    for (const pr of this.pairs) {
      if (pr.done) continue;
      const b = pr.bun;
      const s = pr.saus;
      const dx = s.x - b.x;
      const dy = s.y - b.y;
      const c = Math.cos(-b.a);
      const sn = Math.sin(-b.a);
      const lx = dx * c - dy * sn;
      const ly = dx * sn + dy * c;
      const da = angleDiffModPi(s.a - b.a);
      pr.best = Math.min(pr.best, Math.hypot(dx, dy)); // lo más cerca que estuvieron (para el cartel del final)
      const ok = Math.abs(lx) < FIT.x && ly > FIT.yMin && ly < FIT.yMax && Math.abs(da) < FIT.angle;
      if (ok) pr.hold += dt;
      else pr.hold = Math.max(0, pr.hold - dt * FIT.decay);
      if (pr.hold > FIT.hold) {
        pr.done = true;
        pr.flip = Math.abs(angleDiff(s.a - b.a)) > Math.PI / 2 ? Math.PI : 0;
        s.locked = b;
        b.m += s.m;
        b.I += s.I;
        b.w *= 0.3;
        this.events.push(['ok', Math.round(s.x), Math.round(s.y)]);
        this.finish({ win: true, team: pr.team });
        return;
      }
    }
  }

  // 0 a 100: cuánto se acercó la salchicha al pan en toda la partida (el mejor par, si hay equipos)
  closeness() {
    let best = 0;
    for (const pr of this.pairs) {
      const c = (pr.d0 - pr.best) / Math.max(1, pr.d0 - 10); // a ~10 de distancia ya está casi adentro
      best = Math.max(best, c);
    }
    return Math.round(Math.max(0, Math.min(1, best)) * 100);
  }

  finish(result) {
    this.phase = 'end';
    this.result = result;
    this.endTimer = 0;
    this.events.push([result.win ? 'win' : 'fail']);
    this.planRest();
  }

  // A dónde va cada inflable cuando termina la partida, para que todo quede quieto y prolijo
  // antes de que el servidor deje de mandar datos (si no, quedaban congelados en el aire).
  //  - el pancho ganador sube al centro, derecho, como un trofeo
  //  - lo demás cae y queda acostado sobre la tribuna, sin encimarse
  planRest() {
    const resting = [];
    for (const pr of this.pairs) {
      if (this.result.win && pr.done) {
        pr.bun.rest = { x: W / 2, y: 140, a: pr.bun.a - angleDiff(pr.bun.a) };
      } else {
        for (const b of [pr.bun, pr.saus]) {
          const a = b.kind === 0 ? b.a - angleDiff(b.a) : b.a - angleDiffModPi(b.a);
          b.rest = { x: clamp(b.x, 44, W - 44), y: b.kind === 0 ? OBJ_FLOOR - 10 : OBJ_FLOOR - 4, a };
          resting.push(b);
        }
      }
    }
    resting.sort((p, q) => p.rest.x - q.rest.x);
    // si hay un pancho ganador en el centro, lo del equipo que perdió va a los costados
    if (this.result.win && resting.length === 2) {
      resting[0].rest.x = 64;
      resting[1].rest.x = W - 64;
      return;
    }
    // separarlos: cada inflable mide ~70 px de ancho
    const GAP = 76;
    for (let i = 1; i < resting.length; i++) {
      resting[i].rest.x = Math.max(resting[i].rest.x, resting[i - 1].rest.x + GAP);
    }
    const over = resting.length ? resting[resting.length - 1].rest.x - (W - 44) : 0;
    if (over > 0) for (const b of resting) b.rest.x -= over;
    for (let i = resting.length - 2; i >= 0; i--) {
      resting[i].rest.x = Math.min(resting[i].rest.x, resting[i + 1].rest.x - GAP);
    }
  }

  settle(dt) {
    const k = 1 - Math.exp(-dt * 3); // llega suave en ~2 segundos
    for (const b of this.bodies) {
      b.vx = b.vy = b.w = 0;
      if (b.locked || !b.rest) continue;
      b.x += (b.rest.x - b.x) * k;
      b.y += (b.rest.y - b.y) * k;
      b.a += (b.rest.a - b.a) * k;
    }
    for (const pr of this.pairs) {
      if (!pr.done) continue;
      const b = pr.bun;
      pr.saus.x = b.x - SAUSAGE_REST_Y * Math.sin(b.a);
      pr.saus.y = b.y + SAUSAGE_REST_Y * Math.cos(b.a);
      pr.saus.a = b.a + pr.flip;
    }
  }

  // Antes de arrancar esperamos (un máximo de HOLD_MAX) a que todos tengan el celular en horizontal:
  // si no, el que estaba girando la pantalla se pierde el comienzo.
  setReady(id, ready) {
    if (this.phase !== 'countdown' || !this.players.has(id)) return;
    if (ready) this.notReady.delete(id);
    else this.notReady.add(id);
  }

  waiting() {
    for (const id of this.notReady) if (!this.players.has(id)) this.notReady.delete(id);
    return this.phase === 'countdown' && this.notReady.size > 0 && this.held < HOLD_MAX ? this.notReady.size : 0;
  }

  snapshot() {
    const p = {};
    for (const [id, pl] of this.players) {
      // flags: 1 = brazos arriba (salta/empuja), 2 = quieto hace rato
      const flags = (pl.cd > 0.05 || !pl.onGround ? 1 : 0) | ((pl.still || 0) >= IDLE_AFTER ? 2 : 0);
      p[id] = [r1(pl.x), r1(pl.y), flags, pl.facing];
    }
    return {
      g: this.gid,
      ph: this.phase,
      m: this.mode,
      tl: r1(this.timeLeft),
      cd: r2(this.countdown),
      w: this.waiting(),
      sp: (() => {
        const v = this.specialNow();
        return v && [v[0], r2(v[1]), v[2], v[3]];
      })(),
      r: this.result,
      b: this.bodies.map((b) => [b.kind, b.team, r1(b.x), r1(b.y), r2(b.a), r1(b.vx), r1(b.vy), r2(b.w)]),
      p,
    };
  }
}
