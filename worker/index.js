// Servidor del juego en Cloudflare.
//  - El Worker recibe las conexiones /ws/CODIGO y las manda a la sala correspondiente.
//  - Cada sala es un Durable Object: corre la física, los bots y el lobby, y manda el estado a todos.
//  - Mientras la sala está en el lobby "hiberna" (no consume tiempo del plan gratis);
//    solo gasta mientras hay una partida en juego.
import { DurableObject } from 'cloudflare:workers';
import { Game } from '../src/sim.js';
import { MAX_PLAYERS, CODE_LEN, CODE_CHARS, BOT_NAMES, randomLook } from '../src/shared.js';
import { cleanName } from './names.js';
import { handleShots } from './shots.js';

export { Shot } from './shots.js';

const CODE_RE = new RegExp(`^/ws/([${CODE_CHARS}]{${CODE_LEN}})$`);
const STEP = 1 / 60;
const SNAP_EVERY = 1 / 20; // estado a los jugadores 20 veces por segundo (los mensajes salientes son gratis)
const END_LINGER = 5; // segundos que sigue la simulación después del final (festejo)
const MAX_MSGS_PER_SEC = 40; // anti-spam por jugador
const AWAY_GRACE = 30000; // ms que se guarda el lugar de alguien que se desconectó sin avisar (celular que cambia de red)

// La dirección del juego es crowddog.app. Los links viejos (crowd-dog….workers.dev) y www llevan ahí,
// así todo lo que se comparte usa el dominio propio (LinkedIn no arma vistas previas de workers.dev).
const HOME = 'crowddog.app';
const isOldHost = (h) => h.endsWith('.workers.dev') || h === 'www.' + HOME;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    // el juego ya abierto en la dirección vieja sigue conectándose (/ws); el resto se muda
    if (isOldHost(url.hostname) && !url.pathname.startsWith('/ws/')) {
      return Response.redirect(`https://${HOME}${url.pathname}${url.search}`, 301);
    }
    if (url.pathname === '/') return env.ASSETS.fetch(req);
    const m = url.pathname.match(CODE_RE);
    if (!m) return (await handleShots(req, env)) || new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    const stub = env.ROOMS.get(env.ROOMS.idFromName(m[1]));
    return stub.fetch(req);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.L = null; // estado del lobby (se guarda en el almacenamiento de la sala)
    this.game = null; // partida en curso (solo en memoria)
    this.timer = null;
    this.rate = new Map();
    // "ping" → "pong" lo responde Cloudflare solo, sin despertar la sala ni cobrar
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.L = (await ctx.storage.get('lobby')) || null;
      // si la sala se reinició en medio de una partida, volvemos al lobby
      if (this.L?.ph === 'play') this.L.ph = 'lobby';
    });
  }

  // ---------- conexiones ----------
  async fetch(req) {
    const url = new URL(req.url);
    const code = url.pathname.split('/').pop();
    const q = url.searchParams;
    const base = (q.get('id') || 'anon').replace(/[^a-z0-9]/gi, '').slice(0, 24) || 'anon';
    const tab = (q.get('tab') || '').replace(/[^a-z0-9]/gi, '').slice(0, 12);
    const pid = `${base}-${tab}`;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ pid, base });

    const err = this.join(server, {
      code, pid, base,
      name: q.get('name') || '',
      create: q.get('create') === '1',
      quick: q.get('quick') === '1',
    });
    if (err) {
      server.send(JSON.stringify({ t: 'err', code: err }));
      server.close(4000, err);
    } else {
      await this.save();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  join(ws, { code, pid, base, name, create, quick }) {
    if (create) {
      if (this.L?.created && this.humanCount() > 0) return 'exists';
      this.L = { code, created: true, mode: 'coop', time: 30, ph: 'lobby', admin: null, locked: false, quick, players: {}, bans: [], seq: 0 };
      this.stopLoop();
      this.game = null;
    } else if (!this.L?.created) {
      return 'notfound';
    }
    const L = this.L;
    if (L.bans.includes(base)) return 'banned';

    const existing = L.players[pid];
    if (existing) {
      // se reconectó: cerramos la conexión vieja y vuelve a su lugar
      delete existing.away;
      for (const other of this.socketsOf(pid)) if (other !== ws) other.close(4001, 'replaced');
    } else {
      if (L.locked) return 'locked';
      if (this.count() >= MAX_PLAYERS) {
        const bot = Object.keys(L.players).reverse().find((id) => L.players[id].bot);
        if (!bot) return 'full';
        this.removePlayer(bot); // las personas tienen prioridad sobre los bots
      }
      this.addPlayer(pid, { name, base, bot: false });
    }
    if (!L.admin || !L.players[L.admin]) L.admin = pid;

    ws.send(JSON.stringify({ t: 'welcome', you: pid }));
    // si entra (o vuelve) en plena partida, le mandamos el estado ya mismo
    if (this.game) ws.send(JSON.stringify({ t: 'st', d: this.game.snapshot() }));
    if (create && quick) {
      for (let i = 0; i < 7; i++) this.addBot();
      this.startGame();
    }
    this.broadcastLobby();
    return null;
  }

  async webSocketMessage(ws, raw) {
    const { pid } = ws.deserializeAttachment() || {};
    const L = this.L;
    if (!pid || !L?.players[pid] || typeof raw !== 'string' || raw.length > 500) return;
    if (!this.allow(pid)) return;
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }

    if (m.t === 'bye') return this.bye(pid);

    if (m.t === 'k') {
      const p = this.game?.players.get(pid);
      if (p) p.keys = Number(m.k) & 15;
      return;
    }

    // el celular está (o ya no está) en vertical: la cuenta regresiva lo espera
    if (m.t === 'ready') {
      this.game?.setReady(pid, !!m.v);
      return;
    }

    // de acá para abajo, solo quien administra la sala
    if (pid !== L.admin) return;
    switch (m.t) {
      case 'set':
        if (L.ph !== 'lobby') return;
        if (m.mode === 'coop' || m.mode === 'teams') L.mode = m.mode;
        if ([30, 45, 60].includes(m.time)) L.time = m.time;
        break;
      case 'shuffle':
        this.shuffleTeams();
        break;
      case 'bot':
        if (m.d > 0) this.addBot();
        else {
          const bot = Object.keys(L.players).reverse().find((id) => L.players[id].bot);
          if (bot) this.removePlayer(bot);
        }
        break;
      case 'kick': {
        const target = L.players[m.id];
        if (!target || m.id === pid) return;
        if (!target.bot && !L.bans.includes(target.base)) L.bans.push(target.base);
        for (const s of this.socketsOf(m.id)) {
          s.send(JSON.stringify({ t: 'kicked' }));
          s.close(4002, 'kicked');
        }
        this.removePlayer(m.id);
        break;
      }
      case 'lock':
        L.locked = !!m.v;
        break;
      case 'start':
      case 'again':
        this.startGame();
        break;
      case 'lobby':
        this.toLobby();
        break;
      default:
        return;
    }
    this.broadcastLobby();
    await this.save();
  }

  async webSocketClose(ws) {
    await this.leave(ws);
  }

  async webSocketError(ws) {
    await this.leave(ws);
  }

  // se cortó la conexión sin avisar: le guardamos el lugar un rato por si vuelve
  async leave(ws) {
    const { pid } = ws.deserializeAttachment() || {};
    const L = this.L;
    if (!L || !pid || !L.players[pid]) return;
    // si tiene otra conexión abierta (se reconectó), no lo sacamos
    if (this.socketsOf(pid).some((s) => s !== ws && s.readyState === WebSocket.OPEN)) return;
    L.players[pid].away = Date.now();
    const gp = this.game?.players.get(pid);
    if (gp) gp.keys = 0;
    this.broadcastLobby();
    await this.save();
    const alarm = await this.ctx.storage.getAlarm();
    if (!alarm) await this.ctx.storage.setAlarm(Date.now() + AWAY_GRACE);
  }

  // pasó el tiempo de espera: salen los que no volvieron
  async alarm() {
    const L = this.L;
    if (!L) return;
    const now = Date.now();
    let next = Infinity;
    for (const [pid, p] of Object.entries(L.players)) {
      if (!p.away) continue;
      if (now - p.away >= AWAY_GRACE) this.removePlayer(pid);
      else next = Math.min(next, p.away + AWAY_GRACE);
    }
    if (next < Infinity) await this.ctx.storage.setAlarm(next);
    await this.afterRemoval();
  }

  // salió a propósito (botón SALIR o cerró la pestaña): sale ya
  async bye(pid) {
    if (!this.L?.players[pid]) return;
    this.removePlayer(pid);
    await this.afterRemoval();
  }

  async afterRemoval() {
    if (this.humanCount() === 0) {
      // sala vacía: se borra
      this.stopLoop();
      this.game = null;
      this.L = null;
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    this.broadcastLobby();
    await this.save();
  }

  // ---------- jugadores ----------
  count() {
    return Object.keys(this.L.players).length;
  }

  humanCount() {
    return this.L ? Object.values(this.L.players).filter((p) => !p.bot).length : 0;
  }

  socketsOf(pid) {
    return this.ctx.getWebSockets().filter((s) => s.deserializeAttachment()?.pid === pid);
  }

  addPlayer(pid, { name, base, bot }) {
    const L = this.L;
    const taken = new Set(Object.values(L.players).map((p) => p.name));
    const sizes = [0, 0];
    for (const p of Object.values(L.players)) sizes[p.team]++;
    L.players[pid] = {
      name: bot ? name : cleanName(name, taken),
      base,
      bot,
      team: sizes[0] <= sizes[1] ? 0 : 1,
      look: randomLook(),
      seq: L.seq++,
    };
    this.game?.addPlayer({ id: pid, ...L.players[pid] });
  }

  addBot() {
    const L = this.L;
    if (this.count() >= MAX_PLAYERS) return;
    const used = new Set(Object.values(L.players).map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) || 'BOT' + Math.floor(Math.random() * 90 + 10);
    this.addPlayer('bot-' + Math.random().toString(36).slice(2, 8), { name, base: '', bot: true });
  }

  removePlayer(pid) {
    const L = this.L;
    delete L.players[pid];
    this.game?.removePlayer(pid);
    this.rate.delete(pid);
    if (L.admin === pid) {
      // pasa a ser admin la persona que está hace más tiempo
      const next = Object.entries(L.players)
        .filter(([, p]) => !p.bot)
        .sort((a, b) => a[1].seq - b[1].seq)[0];
      L.admin = next ? next[0] : null;
    }
  }

  shuffleTeams() {
    const ids = Object.keys(this.L.players).sort(() => Math.random() - 0.5);
    const first = Math.random() < 0.5 ? 0 : 1;
    ids.forEach((id, i) => (this.L.players[id].team = (i + first) % 2));
  }

  allow(pid) {
    const now = Date.now();
    let r = this.rate.get(pid);
    if (!r || now - r.t > 1000) this.rate.set(pid, (r = { t: now, n: 0 }));
    return ++r.n <= MAX_MSGS_PER_SEC;
  }

  // ---------- partida ----------
  startGame() {
    const L = this.L;
    const players = Object.entries(L.players).map(([id, p]) => ({ id, ...p }));
    this.game = new Game({ mode: L.mode, time: L.time, players });
    L.ph = 'play';
    this.startLoop();
  }

  toLobby() {
    this.stopLoop();
    this.game = null;
    this.L.ph = 'lobby';
    this.L.quick = false;
  }

  startLoop() {
    if (this.timer) return;
    this.last = Date.now();
    this.acc = 0;
    this.snapAcc = 0;
    this.pendingEv = [];
    this.timer = setInterval(() => this.tick(), 1000 / 60);
  }

  stopLoop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  tick() {
    const g = this.game;
    if (!g) return this.stopLoop();
    const now = Date.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.acc += dt;
    while (this.acc >= STEP) {
      g.step(STEP);
      this.acc -= STEP;
    }
    this.pendingEv.push(...g.events.splice(0));
    this.snapAcc += dt;
    const finished = g.phase === 'end' && g.endTimer > END_LINGER;
    if (this.snapAcc >= SNAP_EVERY || finished) {
      this.snapAcc = 0;
      const s = g.snapshot();
      s.ev = this.pendingEv.splice(0);
      this.broadcast({ t: 'st', d: s });
    }
    // la partida terminó: frenamos el reloj para que la sala vuelva a hibernar
    if (finished) this.stopLoop();
  }

  // ---------- envíos ----------
  broadcast(msg) {
    const data = JSON.stringify(msg);
    for (const s of this.ctx.getWebSockets()) {
      try {
        s.send(data);
      } catch {
        /* conexión cerrada */
      }
    }
  }

  broadcastLobby() {
    const L = this.L;
    if (!L) return;
    const players = {};
    for (const [id, p] of Object.entries(L.players)) players[id] = { name: p.name, team: p.team, look: p.look, bot: p.bot, away: !!p.away };
    this.broadcast({
      t: 'lobby',
      d: { code: L.code, mode: L.mode, time: L.time, ph: L.ph, admin: L.admin, locked: L.locked, quick: L.quick, max: MAX_PLAYERS, players },
    });
  }

  async save() {
    if (this.L) await this.ctx.storage.put('lobby', this.L);
  }
}
