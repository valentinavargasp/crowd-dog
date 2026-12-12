// Todo el dibujo en pixel art, generado por código (sin assets externos).
import { W, H, FEET, OBJ_FLOOR, TEAM, SAUSAGE_REST_Y } from './sim.js';
import { drawText, textWidth } from './font.js';
import { t } from './i18n.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Estadio ----------
const CROWD_SHIRTS = ['#b3242c', '#b3242c', '#c9333a', '#9e1f26', '#e8e3e0', '#d9d4d0', '#6b6f7d', '#24305e', '#b3242c'];
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
// en KETCHUP VS MOSTAZA la tribuna se divide: izquierda roja, derecha amarilla
const TEAM_SHIRTS = [
  ['#b3242c', '#c9333a', '#9e1f26', '#b3242c', '#e8e3e0'],
  ['#e0b021', '#f2c230', '#c99a18', '#e0b021', '#e8e3e0'],
];

// El estadio se arma en capas para que la hinchada pueda moverse:
//  back  = techo, luces, bandeja y gradas (sin gente)
//  gente = cada persona es un recorte de un "atlas" (sentada o con los brazos arriba)
//  sombra = arriba más oscuro (se pinta encima de la gente)
//  front = baranda, pasillo y campo
// Con la tribuna tranquila se usan dos cuadros ya armados (lo más barato).
// Cuando el pancho se acerca, la gente cercana se dibuja una por una: levanta los brazos y salta.
function makeStadium(teams = false) {
  const r = rng(112);
  const crowd = [];
  const combos = new Map(); // remera+piel+gorra → lugar en el atlas
  for (let y = 36; y < 186; y += 7) {
    for (let x = 1 + Math.floor(r() * 3); x < W - 2; x += 5 + Math.floor(r() * 2)) {
      if (r() < 0.06) continue;
      const list = teams ? TEAM_SHIRTS[x < W / 2 ? 0 : 1] : CROWD_SHIRTS;
      const shirt = list[Math.floor(r() * list.length)];
      const skin = SKINS[Math.floor(r() * SKINS.length)];
      const cap = r() < 0.35 ? (r() < 0.7 ? '#c9333a' : '#eee') : null;
      const up = [r() < 0.3, r() < 0.3];
      const key = shirt + skin + cap;
      if (!combos.has(key)) combos.set(key, { i: combos.size, shirt, skin, cap });
      crowd.push({ x, y, up, sp: combos.get(key).i, ph: r() * 6.28 });
    }
  }

  // atlas: cada combinación en dos poses, en celdas de 5x7 (la persona va de x-1 a x+3 y de y-3 a y+3)
  const CW = 5, CH = 7;
  const atlas = canvas(combos.size * CW, CH * 2);
  const ag = atlas.getContext('2d');
  const person = (g, x, y, c, up) => {
    g.fillStyle = c.shirt;
    g.fillRect(x, y + 1, 3, 3);
    if (up) {
      g.fillRect(x - 1, y - 2, 1, 3);
      g.fillRect(x + 3, y - 2, 1, 3);
      g.fillStyle = c.skin;
      g.fillRect(x - 1, y - 3, 1, 1);
      g.fillRect(x + 3, y - 3, 1, 1);
    }
    g.fillStyle = c.skin;
    g.fillRect(x, y - 2, 3, 3);
    if (c.cap) {
      g.fillStyle = c.cap;
      g.fillRect(x, y - 2, 3, 1);
    }
  };
  for (const c of combos.values()) for (const pose of [0, 1]) person(ag, c.i * CW + 1, pose * CH + 3, c, pose);

  const layer = (paint) => {
    const c = canvas(W, H);
    paint(c.getContext('2d'));
    return c;
  };
  const back = layer((g) => {
    g.fillStyle = '#070a1c';
    g.fillRect(0, 0, W, H);
    // luces del techo
    for (let x = 6; x < W; x += 24) {
      g.fillStyle = '#2c3570';
      g.fillRect(x - 1, 1, 9, 4);
      g.fillStyle = '#fff6c8';
      g.fillRect(x, 2, 7, 2);
    }
    // bandeja superior + cartel LED
    g.fillStyle = '#10163a';
    g.fillRect(0, 7, W, 22);
    g.fillStyle = '#1b2a6b';
    g.fillRect(0, 26, W, 5);
    g.fillStyle = '#3550c9';
    g.fillRect(0, 26, W, 1);
    drawText(g, '112', 4, 33, '#9fb0ff');
    // gradas
    for (let y = 36; y < 188; y += 7) {
      g.fillStyle = y % 14 === 1 ? '#22192a' : '#1c1524';
      g.fillRect(0, y - 1, W, 7);
    }
  });
  const shade = (g) => {
    const grad = g.createLinearGradient(0, 30, 0, 188);
    grad.addColorStop(0, 'rgba(5,6,20,0.7)');
    grad.addColorStop(1, 'rgba(5,6,20,0.25)');
    g.fillStyle = grad;
    g.fillRect(0, 30, W, 158);
  };
  const front = layer((g) => {
    // baranda
    g.fillStyle = '#5d6478';
    g.fillRect(0, 186, W, 4);
    g.fillStyle = '#a7aec2';
    g.fillRect(0, 186, W, 1);
    for (let x = 0; x < W; x += 16) {
      g.fillStyle = '#3c4152';
      g.fillRect(x, 190, 2, 10);
    }
    // pasillo de la primera fila
    g.fillStyle = '#2f3343';
    g.fillRect(0, 190, W, 10);
    // campo
    for (let x = 0; x < W; x += 24) {
      g.fillStyle = (x / 24) % 2 ? '#2a8034' : '#2f8f3a';
      g.fillRect(x, 200, 24, 16);
    }
    g.fillStyle = '#e9f2e9';
    g.fillRect(0, 201, W, 1);
    for (let x = 12; x < W; x += 48) g.fillRect(x, 205, 1, 8);
  });

  // dibuja la tribuna completa; pose(p) → [brazos arriba, cuánto salta en px]
  const compose = (g, pose) => {
    g.drawImage(back, 0, 0);
    for (const p of crowd) {
      const [up, dy] = pose(p);
      g.drawImage(atlas, p.sp * CW, up ? CH : 0, CW, CH, p.x - 1, p.y - 3 - dy, CW, CH);
    }
    shade(g);
    g.drawImage(front, 0, 0);
  };
  const frames = [0, 1].map((f) => layer((g) => compose(g, (p) => [p.up[f], 0])));
  return { frames, compose, crowd };
}

// ---------- Pan ----------
// Coordenadas locales: lx -37..36, ly -10..13 → sprite 74x24, origen (37,10)
const BUN = { w: 74, h: 24, ox: 37, oy: 10 };
const SAUS = { w: 78, h: 14, ox: 39, oy: 7 };

function rrInside(lx, ly, x0, y0, x1, y1, rad) {
  if (lx < x0 || lx > x1 || ly < y0 || ly > y1) return false;
  const cx = lx < x0 + rad ? x0 + rad : lx > x1 - rad ? x1 - rad : lx;
  const cy = ly < y0 + rad ? y0 + rad : ly > y1 - rad ? y1 - rad : ly;
  return (lx - cx) ** 2 + (ly - cy) ** 2 <= rad * rad + 0.5;
}

function makeBunLayer(front, team) {
  const c = canvas(BUN.w, BUN.h);
  const g = c.getContext('2d');
  const inside = (lx, ly) => {
    const k = (lx / 36) ** 2;
    const top = front ? -4 - 3 * k : -6 - 4 * k;
    return ly >= top && rrInside(lx, ly, -36, -12, 35, 13, 7);
  };
  for (let py = 0; py < BUN.h; py++) {
    for (let px = 0; px < BUN.w; px++) {
      const lx = px - BUN.ox;
      const ly = py - BUN.oy;
      if (!inside(lx, ly)) continue;
      const edge = !inside(lx - 1, ly) || !inside(lx + 1, ly) || !inside(lx, ly - 1) || !inside(lx, ly + 1);
      let col;
      if (edge) col = '#5a3218';
      else if (!front) col = ly < -3 ? '#e2a95e' : '#b97a3c';
      else {
        const k = (lx / 36) ** 2;
        const top = -4 - 3 * k;
        const d = ly - top;
        if (d <= 1) col = '#fff0cc';
        else if (ly < 1) col = '#f6d79a';
        else if (ly < 7) col = '#e8a052';
        else if (ly < 10) col = '#d48a3e';
        else col = '#b06c2c';
        // costillas del pan
        if (((lx + 40) % 9 === 0) && ly > top + 2 && ly < 10) col = ly < 1 ? '#e2b675' : '#c77d36';
        if (d === 1 && (lx + 40) % 9 === 4) col = '#ffffff';
      }
      g.fillStyle = col;
      g.fillRect(px, py, 1, 1);
    }
  }
  if (front && team >= 0) {
    const t = TEAM[team];
    g.fillStyle = '#2a1608';
    g.fillRect(BUN.ox - 6, BUN.oy + 1, 12, 7);
    g.fillStyle = t.color;
    g.fillRect(BUN.ox - 5, BUN.oy + 2, 10, 5);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(BUN.ox - 5, BUN.oy + 2, 10, 1);
  }
  return c;
}

function makeSausage(team) {
  const c = canvas(SAUS.w, SAUS.h);
  const g = c.getContext('2d');
  const inside = (lx, ly) => {
    const cx = Math.max(-32, Math.min(31, lx));
    return (lx - cx) ** 2 + ly * ly <= 6.4 * 6.4;
  };
  for (let py = 0; py < SAUS.h; py++) {
    for (let px = 0; px < SAUS.w; px++) {
      const lx = px - SAUS.ox;
      const ly = py - SAUS.oy;
      if (!inside(lx, ly)) continue;
      const edge = !inside(lx - 1, ly) || !inside(lx + 1, ly) || !inside(lx, ly - 1) || !inside(lx, ly + 1);
      let col;
      if (edge) col = '#5c1414';
      else if (ly <= -4) col = '#f07a68';
      else if (ly >= 3) col = '#a52f2f';
      else col = '#d9473f';
      if (!edge && ly === -3 && lx > -26 && lx < 18) col = '#ffc2b0';
      g.fillStyle = col;
      g.fillRect(px, py, 1, 1);
    }
  }
  // mostaza en zigzag arriba
  const sauce = team === 0 ? '#fff3e0' : '#ffd23a';
  g.fillStyle = sauce;
  for (let lx = -26; lx <= 24; lx++) {
    const ly = -2 + (Math.floor((lx + 30) / 3) % 2 ? 0 : -1);
    g.fillRect(lx + SAUS.ox, ly + SAUS.oy, 1, 1);
  }
  if (team >= 0) {
    g.fillStyle = '#fff';
    g.fillRect(SAUS.ox - 4, SAUS.oy - 3, 8, 7);
    g.fillStyle = TEAM[team].color;
    g.fillRect(SAUS.ox - 3, SAUS.oy - 2, 6, 5);
  }
  return c;
}

// ---------- Personas ----------
// número estable por jugador, para que cada uno tome y festeje a su ritmo
function seedOf(id = '') {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 1000) / 1000;
}

function drawPerson(g, p, t) {
  const seed = seedOf(p.id);
  const f = p.facing > 0 ? 1 : -1;
  const x = Math.round(p.x);
  // festejo: saltitos (solo el dibujo; la posición real no cambia)
  const party = !!p.celebrate;
  const hop = party ? Math.round(Math.abs(Math.sin(t * 7 + seed * 6.28)) * 4) : 0;
  const y = Math.round(p.y) - hop;
  const L = p.look;
  const shirt = p.team === 0 || p.team === 1 ? TEAM[p.team].color : L.shirt;
  const shirtDark = p.team === 0 || p.team === 1 ? TEAM[p.team].dark : 'rgba(0,0,0,0.35)';
  const idle = !party && p.idle && !p.armsUp;
  // tomando gaseosa: cada ~3 s se lleva el vaso a la boca un ratito
  const sip = idle && (t * 0.33 + seed) % 1 < 0.28;
  const up = party || p.armsUp;
  const step = Math.floor((p.walk || 0) / 5) % 2;
  const parts = [];
  const add = (c, px, py, w, h) => parts.push([c, px, py, w, h]);
  // piernas
  add('#2b2f45', x - 2, y - 3, 2, step ? 3 : 2);
  add('#2b2f45', x + 1, y - 3, 2, step ? 2 : 3);
  // torso
  add(shirt, x - 2, y - 8, 5, 5);
  // brazos
  const armDown = (ax) => {
    add(shirt, ax, y - 8, 1, 3);
    add(L.skin, ax, y - 5, 1, 1);
  };
  const armUp = (ax, lift = 0) => {
    add(shirt, ax, y - 11 + lift, 1, 4 - lift);
    add(L.skin, ax, y - 13 + lift, 1, 2);
  };
  if (party) {
    // agita los brazos: uno bien arriba y el otro un poco más abajo, alternando
    const w = Math.floor(t * 8 + seed * 10) % 2;
    armUp(x - 3, w ? 0 : 1);
    armUp(x + 3, w ? 1 : 0);
  } else if (up) {
    armUp(x - 3);
    armUp(x + 3);
  } else if (idle) {
    const cupArm = x + 3 * f;
    armDown(x - 3 * f);
    if (sip) {
      add(shirt, cupArm, y - 8, 1, 2); // brazo doblado hacia la boca
      add(L.skin, cupArm, y - 10, 1, 2);
    } else {
      armDown(cupArm);
    }
  } else {
    armDown(x - 3);
    armDown(x + 3);
  }
  // cabeza
  add(L.skin, x - 2, y - 13, 5, 5);
  // contorno
  g.fillStyle = '#0c0b14';
  for (const [, px, py, w, h] of parts) g.fillRect(px - 1, py - 1, w + 2, h + 2);
  for (const [c, px, py, w, h] of parts) {
    g.fillStyle = c;
    g.fillRect(px, py, w, h);
  }
  // sombra de remera
  g.fillStyle = shirtDark;
  g.fillRect(x - 2, y - 4, 5, 1);
  // pelo
  g.fillStyle = L.hair;
  g.fillRect(x - 2, y - 14, 5, 2);
  g.fillRect(x - 2 - (p.facing > 0 ? 1 : -5), y - 13, 1, 2);
  // ojos (cerrados mientras toma un trago)
  g.fillStyle = '#111';
  const ex = p.facing > 0 ? 1 : 0;
  if (sip) {
    g.fillRect(x - 2 + ex, y - 10, 1, 1);
    g.fillRect(x + ex, y - 10, 1, 1);
  } else {
    g.fillRect(x - 2 + ex, y - 11, 1, 1);
    g.fillRect(x + ex, y - 11, 1, 1);
  }
  if (up) {
    g.fillRect(x - 1 + ex, y - 9, 2, party ? 2 : 1); // boca abierta (gritando, si festeja)
  }
  // vaso de gaseosa: rojo con franja blanca y sorbete
  if (idle) {
    const cx = sip ? (f > 0 ? x + 2 : x - 3) : f > 0 ? x + 4 : x - 5;
    const cy = sip ? y - 11 : y - 7;
    g.fillStyle = '#0c0b14';
    g.fillRect(cx - 1, cy - 1, 4, 5);
    g.fillStyle = '#e23b3b';
    g.fillRect(cx, cy, 2, 3);
    g.fillStyle = '#ffffff';
    g.fillRect(cx, cy + 1, 2, 1);
    // sorbete: hacia arriba con el vaso abajo, hacia la boca mientras toma
    g.fillStyle = '#f4f4f4';
    if (sip) g.fillRect(f > 0 ? cx - 1 : cx + 2, cy, 1, 1);
    else g.fillRect(cx + (f > 0 ? 0 : 1), cy - 2, 1, 1);
  }
}

// gaviota: dos cuadros (alas arriba / alas abajo), mirando a la derecha
const GULL = [
  ['G...........G', '.GW.......WG.', '..WW.....WW..', '...WWWWWWWKO.', '....WWWWW....'],
  ['.............', '.............', '...WWWWWWWKO.', '..WWWWWWWW...', '.GW......WG..', 'G..........G.'],
];
const GULL_COLORS = { W: '#f4f4f4', G: '#9aa2b4', K: '#0c0b14', O: '#ffb02e' };

export class Renderer {
  constructor(cv) {
    this.c = cv;
    this.g = cv.getContext('2d');
    this.stadia = {}; // uno por modo (en equipos la tribuna tiene dos colores)
    this.winT = -1; // segundos desde que entró el pancho (-1 = no hay festejo)
    this.winTeam = -1;
    this.olaT = -1; // segundos desde que arrancó la ola (-1 = no hay)
    this.scene = null; // dónde está el pancho y cuánta emoción hay (lo usan las luces de fx.js)
    this.spr = {};
    for (const team of [-1, 0, 1]) {
      this.spr[team] = {
        back: makeBunLayer(false, team),
        front: makeBunLayer(true, team),
        saus: makeSausage(team),
      };
    }
    this.parts = [];
    this.rain = [];
    this.t = 0;
  }

  pop(x, y) {
    const colors = ['#fff', '#ffe36b', '#ff9a3d'];
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * 50;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0.35, g: 80, c: colors[i % 3], sz: 1 });
    }
  }

  // colores del festejo según quién ganó
  static palette(team) {
    return team === 0 ? ['#e23b3b', '#ff8a8a', '#fff'] : team === 1 ? ['#f2c230', '#ffe38a', '#fff'] : ['#e23b3b', '#f2c230', '#4aa3ff', '#5ad16b', '#fff', '#ff7ad1'];
  }

  // gpuConfetti: el confeti lo dibuja la placa de video (fx.js); acá solo si no hay WebGL
  celebrate(win, team, gpuConfetti = false) {
    if (!win) return;
    this.winT = 0;
    this.winTeam = team;
    const palette = Renderer.palette(team);
    for (let i = 0; i < (gpuConfetti ? 0 : 160); i++) {
      this.parts.push({
        x: Math.random() * W, y: -Math.random() * 80, vx: (Math.random() - 0.5) * 30, vy: 20 + Math.random() * 40,
        life: 4, g: 10, c: palette[i % palette.length], sz: Math.random() < 0.3 ? 2 : 1, sway: Math.random() * 6,
      });
    }
    // lluvia de panchitos
    for (let i = 0; i < 26; i++) {
      this.rain.push({ x: Math.random() * W, y: -10 - Math.random() * 120, vy: 40 + Math.random() * 40, life: 5 });
    }
  }

  ola() {
    this.olaT = 0;
  }

  // Qué tan cerca está la salchicha de su pan (0 lejos … 1 casi adentro) y dónde pasa la acción.
  // En equipos, también cuánto le falta a cada uno (teams[0] ketchup, teams[1] mostaza).
  sceneOf(view) {
    let best = null;
    const teams = [0, 0];
    const nearOf = (d) => Math.max(0, Math.min(1, 1 - (d - 15) / 130)) ** 1.5;
    for (const bun of view.bodies) {
      if (bun.kind !== 0) continue;
      for (const s of view.bodies) {
        if (s.kind !== 1 || s.team !== bun.team) continue;
        const d = Math.hypot(s.x - bun.x, s.y - bun.y);
        if (bun.team === 0 || bun.team === 1) teams[bun.team] = nearOf(d);
        if (!best || d < best.d) best = { d, x: (s.x + bun.x) / 2, y: (s.y + bun.y) / 2, bx: bun.x, by: bun.y };
      }
    }
    if (!best) return { near: 0, x: W / 2, y: H / 2, bx: W / 2, by: H / 2, teams };
    const play = view.phase === 'play';
    return { near: play ? nearOf(best.d) : 0, ...best, teams: play ? teams : [0, 0] };
  }

  drawStands(view, dt) {
    const g = this.g;
    const teams = view.mode === 'teams';
    const key = teams ? 'teams' : 'coop';
    const st = (this.stadia[key] ||= makeStadium(teams));
    const sc = (this.scene = this.sceneOf(view));
    if (view.phase !== 'end') this.winT = -1;
    if (this.winT >= 0) this.winT += dt;
    if (this.olaT >= 0) this.olaT = this.olaT > 3 ? -1 : this.olaT + dt;
    const winT = this.winT;
    sc.party = winT >= 0 && winT < 8 ? 1 : 0;
    const gull = this.gullState(view, st.crowd);
    const calm = Math.floor(this.t * 2.5) % 2;
    if (sc.near < 0.08 && winT < 0 && this.olaT < 0 && !gull) return g.drawImage(st.frames[calm], 0, 0);

    const t = this.t;
    const olaX = this.olaT * 200 - 30; // la ola cruza de izquierda a derecha
    const side = (p) => (p.x < W / 2 ? 0 : 1);
    st.compose(g, (p) => {
      // el que se quedó sin pancho protesta con los brazos arriba
      if (gull && p === gull.victim && gull.u > 0.4) return [Math.floor(t * 8) % 2 === 0, 0];
      // la ola: una franja de gente que se para y salta
      if (this.olaT >= 0 && Math.abs(p.x - olaX) < 16) return [true, Math.abs(p.x - olaX) < 8 ? 3 : 1];
      // festejo: la tribuna se pone de pie en ola desde el centro (en equipos, solo la mitad del que ganó)
      if (winT >= 0 && (!teams || this.winTeam < 0 || side(p) === this.winTeam) && winT * 170 > Math.abs(p.x - W / 2)) {
        return [true, Math.round(Math.abs(Math.sin(t * 9 + p.ph)) * 2)];
      }
      // el pancho está por entrar: la gente cercana se agita
      const dx = (p.x - sc.x) / 120;
      const lvl = sc.near * Math.exp(-dx * dx);
      if (lvl < 0.15) return [p.up[calm], 0];
      const up = lvl > 0.4 || Math.floor(t * 6 + p.ph) % 2 === 0;
      const dy = lvl > 0.5 ? Math.round(Math.abs(Math.sin(t * 9 + p.ph)) * 2 * lvl) : 0;
      return [up, dy];
    });
    if (gull) this.drawGull(gull);
  }

  // Gaviota de fondo (sorpresa 'g'): baja en picada sobre alguien de la tribuna, le saca el pancho y se va.
  gullState(view, crowd) {
    const sp = view.special;
    if (!sp || sp[0] !== 'g') return (this.gull = null);
    const [, u, dir, x] = sp;
    if (!this.gull || this.gull.x !== x) {
      // la víctima: alguien de la mitad de la tribuna, cerca de x
      let victim = crowd[0];
      for (const p of crowd) if (p.y > 90 && p.y < 150 && Math.abs(p.x - x) < Math.abs(victim.x - x)) victim = p;
      this.gull = { x, victim };
    }
    this.gull.u = u;
    this.gull.dir = dir;
    return this.gull;
  }

  drawGull({ u, dir, victim }) {
    const g = this.g;
    const vx = victim.x + 1;
    const vy = victim.y - 6;
    // el pancho de la víctima (lo tiene levantado hasta que llega la gaviota)
    const grab = 0.4;
    let gx;
    let gy;
    if (u < grab) {
      const k = u / grab;
      gx = vx - dir * (1 - k) * 220;
      gy = vy - (1 - k) * (1 - k) * 90; // baja en curva
    } else {
      const k = (u - grab) / (1 - grab);
      gx = vx + dir * k * 260;
      gy = vy - k * k * 140 - k * 20; // sube y se va
    }
    const mini = (x, y) => {
      g.fillStyle = '#5a3218';
      g.fillRect(x - 4, y - 1, 9, 4);
      g.fillStyle = '#e8a052';
      g.fillRect(x - 3, y + 1, 7, 2);
      g.fillStyle = '#d9473f';
      g.fillRect(x - 3, y, 7, 1);
    };
    if (u < grab) mini(vx, vy - 2);
    else mini(Math.round(gx), Math.round(gy) + 5);
    // gaviota en pixel art: alas en V que aletean, pico naranja; mira hacia donde vuela
    const frame = GULL[Math.floor(this.t * 9) % 2];
    const x0 = Math.round(gx) - 6;
    const y0 = Math.round(gy) - 2;
    for (let row = 0; row < frame.length; row++) {
      for (let col = 0; col < 13; col++) {
        const c = frame[row][dir > 0 ? col : 12 - col];
        if (c === '.') continue;
        g.fillStyle = GULL_COLORS[c];
        g.fillRect(x0 + col, y0 + row, 1, 1);
      }
    }
  }

  // Viento (sorpresa 'w'): rayitas de aire que cruzan la cancha y un cartel con la dirección
  drawWind(view) {
    const sp = view.special;
    if (!sp || sp[0] !== 'w') return;
    const g = this.g;
    const [, u, dir] = sp;
    const k = Math.sin(Math.PI * u);
    for (let i = 0; i < 22; i++) {
      const y = 40 + ((i * 37) % 140);
      const len = 6 + (i % 4) * 3;
      const sp2 = 140 + (i % 5) * 30;
      const x = ((((i * 53 + this.t * sp2 * dir) % (W + 40)) + W + 40) % (W + 40)) - 20;
      g.fillStyle = `rgba(230,240,255,${(0.18 + 0.25 * k).toFixed(2)})`;
      g.fillRect(Math.round(x), y, len, 1);
    }
    if (Math.floor(this.t * 3) % 3) {
      const label = dir > 0 ? t('cvWind') + ' >>' : '<< ' + t('cvWind');
      drawText(g, label, W / 2, 30, '#bfe3ff', { align: 'center', outline: '#0c0b14' });
    }
  }

  // Aderezo: cuando entra el pancho, cae un chorro en zigzag sobre la salchicha (queda en la imagen para compartir).
  // Todos juntos: ketchup y mostaza cruzados. Equipos: el color del que ganó.
  drawSauce(view) {
    if (view.phase !== 'end' || !view.result?.win || this.winT < 0) return;
    const team = view.result.team;
    const bun = view.bodies.find((b) => b.kind === 0 && b.team === team);
    if (!bun) return;
    const g = this.g;
    const prog = Math.max(0, Math.min(1, (this.winT - 0.4) / 1.1));
    if (!prog) return;
    const KET = ['#ff2d2d', '#4a0a0c', 0];
    const MOS = ['#ffd21f', '#5a3f05', 3.5];
    const sauces = team === 1 ? [[...MOS.slice(0, 2), 0]] : team === 0 ? [KET] : [KET, MOS];
    const top = SAUSAGE_REST_Y - 6; // borde de arriba de la salchicha, en coordenadas del pan
    const x0 = -28;
    const x1 = x0 + Math.round(56 * prog);
    g.save();
    g.translate(Math.round(bun.x), Math.round(bun.y));
    g.rotate(bun.a);
    for (const [col, dark, ph] of sauces) {
      for (let x = x0; x <= x1; x++) {
        const tri = Math.abs((((x + ph) % 7) + 7) % 7 - 3.5) - 1.75; // zigzag de ±1,75 px
        const y = Math.round(top + tri);
        // trazo de 2 px con borde oscuro arriba y abajo (si no, el ketchup se pierde sobre la salchicha)
        g.fillStyle = dark;
        g.fillRect(x, y - 1, 1, 4);
        g.fillStyle = col;
        g.fillRect(x, y, 1, 2);
        if ((x + 40) % 6 === 0) {
          g.fillStyle = 'rgba(255,255,255,0.75)'; // brillo de la salsa
          g.fillRect(x, y, 1, 1);
        }
      }
      // el chorro que va cayendo mientras se dibuja
      if (prog < 1) {
        g.fillStyle = col;
        g.fillRect(x1, top - 40, 1, 40);
      }
    }
    g.restore();
  }

  draw(view, dt) {
    const g = this.g;
    this.t += dt;
    g.imageSmoothingEnabled = false;
    g.save();
    this.drawStands(view, dt);

    // inflables: fondo del pan → salchicha → frente del pan
    const drawBody = (b, img, o) => {
      g.save();
      g.translate(Math.round(b.x), Math.round(b.y));
      g.rotate(b.a);
      g.drawImage(img, -o.ox, -o.oy);
      g.restore();
    };
    // sombras sobre la tribuna
    for (const b of view.bodies) {
      const d = Math.max(0, OBJ_FLOOR - b.y);
      const w = Math.max(10, (b.kind === 0 ? 50 : 40) - d * 0.15);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(Math.round(b.x - w / 2), 184, Math.round(w), 2);
    }
    for (const b of view.bodies) if (b.kind === 0) drawBody(b, this.spr[b.team].back, BUN);
    for (const b of view.bodies) if (b.kind === 1) drawBody(b, this.spr[b.team].saus, SAUS);
    for (const b of view.bodies) if (b.kind === 0) drawBody(b, this.spr[b.team].front, BUN);
    this.drawSauce(view);
    this.drawWind(view);

    // jugadores (el propio al final para que se vea arriba)
    const players = [...view.players].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0));
    for (const p of players) drawPerson(g, p, this.t);
    for (const p of players) {
      const col = p.me ? '#ffffff' : 'rgba(255,255,255,0.55)';
      drawText(g, p.name, p.x, p.y - (p.celebrate ? 27 : 22), col, { align: 'center', outline: '#0c0b14' });
      if (p.me) {
        const bob = Math.floor(this.t * 4) % 2;
        // primera partida: cartelito de ayuda arriba de tu muñeco
        if (view.tutorial && view.phase === 'play' && view.time - view.timeLeft < 10 && Math.floor(this.t * 3) % 3) {
          const tx = Math.max(60, Math.min(W - 60, p.x));
          drawText(g, t('cvTutorial'), tx, p.y - 40, '#ffe36b', { align: 'center', outline: '#0c0b14' });
        }
        g.fillStyle = '#ffe36b';
        const ay = Math.round(p.y) - (p.celebrate ? 34 : 29) + bob;
        g.fillRect(Math.round(p.x) - 2, ay, 5, 1);
        g.fillRect(Math.round(p.x) - 1, ay + 1, 3, 1);
        g.fillRect(Math.round(p.x), ay + 2, 1, 1);
      }
    }

    // partículas
    this.parts = this.parts.filter((q) => (q.life -= dt) > 0);
    for (const q of this.parts) {
      q.vy += q.g * dt;
      q.x += (q.vx + (q.sway ? Math.sin(this.t * 3 + q.sway) * 12 : 0)) * dt;
      q.y += q.vy * dt;
      g.fillStyle = q.c;
      g.fillRect(Math.round(q.x), Math.round(q.y), q.sz, q.sz);
    }
    this.rain = this.rain.filter((q) => (q.life -= dt) > 0);
    for (const q of this.rain) {
      q.y += q.vy * dt;
      const x = Math.round(q.x), y = Math.round(q.y);
      g.fillStyle = '#5a3218';
      g.fillRect(x - 1, y - 1, 11, 5);
      g.fillStyle = '#d9473f';
      g.fillRect(x - 1, y, 11, 2);
      g.fillStyle = '#e8a052';
      g.fillRect(x, y + 1, 9, 2);
      g.fillStyle = '#ffd23a';
      g.fillRect(x + 2, y, 1, 1);
      g.fillRect(x + 5, y, 1, 1);
    }

    this.drawHud(view);
    g.restore();
  }

  drawHud(view) {
    const g = this.g;
    // marcador
    const secs = Math.ceil(view.timeLeft);
    const bx = W / 2 - 22;
    g.fillStyle = '#0c0b14';
    g.fillRect(bx - 1, 8, 46, 17);
    g.fillStyle = '#1a1a24';
    g.fillRect(bx, 9, 44, 15);
    const low = view.phase === 'play' && secs <= 5;
    const blink = low && Math.floor(this.t * 6) % 2;
    drawText(g, String(Math.max(0, secs)).padStart(2, '0'), W / 2, 11, blink ? '#ffffff' : '#ff4b3e', { scale: 2, align: 'center' });

    if (view.mode === 'teams') {
      const counts = [0, 0];
      for (const p of view.players) if (p.team === 0 || p.team === 1) counts[p.team]++;
      drawText(g, `${t('team0')} (${counts[0]})`, bx - 6, 14, TEAM[0].color, { align: 'right', outline: '#0c0b14' });
      drawText(g, `(${counts[1]}) ${t('team1')}`, bx + 50, 14, TEAM[1].color, { outline: '#0c0b14' });
    } else {
      drawText(g, t('cvCoop'), bx - 6, 14, '#ffe36b', { align: 'right', outline: '#0c0b14' });
      drawText(g, t('cvInStands', { n: view.players.length }), bx + 50, 14, '#9fb0ff', { outline: '#0c0b14' });
    }

    if (view.phase === 'countdown' && view.waiting) {
      // alguien está girando el celular: en vez del número, un aviso que titila
      if (Math.floor(this.t * 2) % 2) drawText(g, t('cvWaitRotate'), W / 2, 88, '#ffe36b', { scale: 1, align: 'center', outline: '#0c0b14' });
      drawText(g, t(view.touch ? 'cvKeysTouch' : 'cvKeys'), W / 2, 140, '#9fb0ff', { align: 'center', outline: '#0c0b14' });
    } else if (view.phase === 'countdown') {
      const n = Math.ceil(view.countdown);
      drawText(g, n > 0 ? String(n) : t('cvGo'), W / 2, 80, '#ffe36b', { scale: 8, align: 'center', outline: '#0c0b14' });
      const msg = view.mode === 'teams' ? t('cvGoalTeams') : t('cvGoalCoop');
      drawText(g, msg, W / 2, 130, '#fff', { scale: 1, align: 'center', outline: '#0c0b14' });
      drawText(g, t(view.touch ? 'cvKeysTouch' : 'cvKeys'), W / 2, 140, '#9fb0ff', { align: 'center', outline: '#0c0b14' });
    } else if (view.phase === 'play' && view.timeLeft > view.time - 0.8) {
      drawText(g, t('cvGo'), W / 2, 80, '#ffe36b', { scale: 8, align: 'center', outline: '#0c0b14' });
    }
    // primera partida: los controles quedan a la vista los primeros segundos
    if (view.tutorial && view.phase === 'play' && view.time - view.timeLeft < 8) {
      const msg = t(view.touch ? 'cvKeysTouch' : 'cvKeys');
      const tw = textWidth(msg, 1) + 12;
      g.fillStyle = 'rgba(8,8,20,0.75)';
      g.fillRect(Math.round(W / 2 - tw / 2), 31, Math.round(tw), 11);
      drawText(g, msg, W / 2, 33, '#ffe36b', { align: 'center' });
    }

    if (view.phase === 'end' && view.result) {
      const r = view.result;
      let title, sub, col;
      if (view.mode === 'teams') {
        if (r.win) {
          title = t('cvWinTeam', { team: t('team' + r.team) });
          sub = t('cvWinTeamSub');
          col = TEAM[r.team].color;
        } else {
          title = t('cvDraw');
          sub = t('cvDrawSub');
          col = '#ffffff';
        }
      } else if (r.win) {
        title = t('cvWin');
        sub = t('cvWinSub', { t: (view.time - view.timeLeft).toFixed(1) });
        col = '#ffe36b';
      } else {
        title = t('cvFail');
        // en lugar de solo "se acabó el tiempo", qué tan cerca quedaron: eso es lo que hace pedir revancha
        const c = r.close;
        sub = c == null ? t('cvFailSub') : c >= 75 ? t('cvClose3') : c >= 40 ? t('cvClose2') : t('cvClose1');
        col = '#ff6b5e';
      }
      const extra = view.record || '';
      const h = extra ? 56 : 46;
      const tw = Math.max(textWidth(title, 3), textWidth(sub, 1), textWidth(extra, 1)) + 24;
      g.fillStyle = 'rgba(8,8,20,0.8)';
      g.fillRect(Math.round(W / 2 - tw / 2), 60, Math.round(tw), h);
      g.fillStyle = col;
      g.fillRect(Math.round(W / 2 - tw / 2), 60, Math.round(tw), 2);
      g.fillRect(Math.round(W / 2 - tw / 2), 58 + h, Math.round(tw), 2);
      drawText(g, title, W / 2, 70, col, { scale: 3, align: 'center', outline: '#0c0b14' });
      drawText(g, sub, W / 2, 92, '#ffffff', { align: 'center' });
      if (extra) drawText(g, extra, W / 2, 102, '#ffe36b', { align: 'center' });
    }
  }
}

// Dibuja el logo en un canvas chico (pantalla de inicio)
// Fondo de la pantalla de inicio: la misma tribuna del juego, alentando.
// Solo dibuja cuando cambia el cuadro (2 por segundo) y solo mientras se ve el inicio.
export function startBackdrop(cv) {
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const { frames } = makeStadium();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0;
  let last = -1;
  const loop = (ms) => {
    const f = still ? 0 : Math.floor(ms / 400) % frames.length;
    if (f !== last) {
      g.drawImage(frames[f], 0, 0);
      last = f;
    }
    raf = requestAnimationFrame(loop);
  };
  return {
    run(on) {
      cancelAnimationFrame(raf);
      raf = on ? requestAnimationFrame(loop) : 0;
    },
  };
}

export function drawLogo(cv) {
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const bun = { back: makeBunLayer(false, -1), front: makeBunLayer(true, -1), saus: makeSausage(-1) };
  g.clearRect(0, 0, cv.width, cv.height);
  const cx = cv.width / 2;
  const cy = cv.height / 2 + 4;
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.12);
  g.drawImage(bun.back, -BUN.ox, -BUN.oy);
  g.drawImage(bun.saus, -SAUS.ox, -9 - SAUS.oy);
  g.drawImage(bun.front, -BUN.ox, -BUN.oy);
  g.restore();
}
