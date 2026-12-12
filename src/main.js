import './style.css';
import { connect } from './net.js';
import { stepPlayer, FEET, W, TEAM, IDLE_AFTER } from './sim.js';
import { Renderer, drawLogo, startBackdrop } from './render.js';
import { Display } from './fx.js';
import { sfx, unlockAudio, cycleSound, soundMode, music, ambience } from './audio.js';
import { CameraControl } from './camera.js';
import { t, getLang, setLang, applyDom } from './i18n.js';
import { openShare, closeShare } from './share.js';
import { setupInput, deviceKeys, releaseAll } from './input.js';
import { buzz, keepAwake, setupMobile, enterLandscape, exitLandscape, isTouch, homeTip } from './mobile.js';
import { ask, dialogOpen } from './ui/dialog.js';
import { MAX_PLAYERS, CODE_LEN, CODE_CHARS, SKINS, HAIRS, SHIRTS, pick } from './shared.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const now = () => performance.now();

// El servidor (un Durable Object por sala) corre la partida. Acá solo:
//  - mandamos las teclas (solo cuando cambian),
//  - movemos nuestro muñeco al instante (predicción) para que no se sienta lag,
//  - suavizamos lo que manda el servidor y lo dibujamos.
const S = {
  screen: 'home',
  room: '',
  net: null,
  myPid: null,
  lobby: { mode: 'coop', time: 30, ph: 'lobby', admin: null, locked: false, quick: false, max: MAX_PLAYERS, players: {} },
  snap: null,
  snapAt: 0,
  gid: null,
  me: null,
  cv: null,
  sentKeys: -1,
  sentAt: 0,
  resultKey: null,
  lastTick: null,
  leaving: false,
  best: {}, // mejor tiempo de cada sala (para el cartel de récord)
  record: '',
};

if (import.meta.env.DEV) window.__pancho = S; // para depurar desde la consola

// el juego se dibuja en una imagen interna de 384x216; Display la muestra en pantalla con efectos WebGL
const frameCanvas = document.createElement('canvas');
frameCanvas.width = 384;
frameCanvas.height = 216;
const renderer = new Renderer(frameCanvas);
const display = new Display($('#cv'));
if (import.meta.env.DEV) Object.assign(window, { __display: display, __renderer: renderer });
drawLogo($('#logo'));
for (const slot of $$('.credits-slot')) {
  const c = $('#home .credits').cloneNode(true);
  c.classList.toggle('compact', slot.classList.contains('compact'));
  slot.replaceWith(c);
}
const backdrop = startBackdrop($('#homeBg'));
document.body.classList.add('on-home');
backdrop.run(true);

const isAdmin = () => S.myPid && S.lobby.admin === S.myPid;

// ---------- pantallas ----------
function show(id) {
  S.screen = id;
  for (const s of $$('.screen')) s.classList.toggle('hidden', s.id !== id);
  document.body.classList.toggle('in-game', id === 'game');
  document.body.classList.toggle('on-home', id === 'home');
  backdrop.run(id === 'home');
  music.set(id === 'lobby' ? 'lobby' : id === 'game' ? 'game' : 'off');
  if (id !== 'game') ambience(0);
  if (id !== 'game') document.body.classList.remove('ended');
  keepAwake(id === 'game');
  $('#btnLang').classList.toggle('hidden', id !== 'home'); // el idioma se elige en el inicio
  if (id !== 'game') {
    homeTip(false);
    closeShare();
    releaseAll();
    exitLandscape();
  }
}

function goHome(msg = '') {
  S.leaving = true;
  stopReconnect();
  S.net?.close(true);
  S.net = null;
  S.myPid = null;
  S.snap = null;
  S.gid = null;
  history.replaceState(null, '', location.pathname);
  setInvite(null);
  show('home');
  $('#homeMsg').textContent = msg;
}

// ---------- idioma ----------
function refreshTexts() {
  applyDom();
  for (const s of $$('#btnLang [data-l]')) s.classList.toggle('on', s.dataset.l === getLang());
  cam.onChange();
  if (S.screen === 'lobby') renderLobby();
}
$('#btnLang').onclick = () => {
  setLang(getLang() === 'es' ? 'en' : 'es');
  refreshTexts();
};

// ---------- inicio ----------
const params = new URLSearchParams(location.search);
const validCode = (c) => c.length === CODE_LEN && [...c].every((ch) => CODE_CHARS.includes(ch));
$('#code').maxLength = CODE_LEN;

// ---------- apodo ----------
// Si no elegiste uno, te proponemos uno divertido al azar (y con el dado lo cambiás).
function randomNick() {
  // nunca el mismo que ya está escrito, así el dado siempre cambia algo
  const words = t('nickWords').split(' ').filter((w) => w !== $('#name').value);
  return pick(words).slice(0, 10);
}
// El campo arranca vacío ("ESCRIBÍ UN APODO"). No recordamos nombres entre visitas.
// ?nombre=... solo lo usan las páginas de prueba (dev.html).
localStorage.removeItem('pancho-name'); // nombre que guardaban las versiones anteriores
if (params.get('nombre')) $('#name').value = params.get('nombre').toUpperCase().slice(0, 10);
$('#btnDice').onclick = () => {
  $('#name').value = randomNick();
  $('#name').focus();
};

function myName() {
  const n = $('#name').value.trim().toUpperCase().slice(0, 10);
  return n || randomNick();
}

// ---------- llegaste con un link de invitación ----------
function setInvite(code) {
  S.invite = code;
  $('#inviteBox').classList.toggle('hidden', !code);
  $('#homeInvite').classList.toggle('hidden', !code);
  $('#homeNormal').classList.toggle('hidden', !!code);
  $('#home').classList.toggle('invited', !!code);
  if (code) $('#inviteCode').textContent = code;
}
$('#btnEnter').onclick = () => enterRoom(S.invite);
$('#btnNotInvited').onclick = () => {
  history.replaceState(null, '', location.pathname);
  setInvite(null);
  $('#homeMsg').textContent = '';
};

function genCode() {
  return Array.from({ length: CODE_LEN }, () => pick(CODE_CHARS)).join('');
}

const ERRORS = { notfound: 'notFound', full: 'roomFull', banned: 'banned', locked: 'roomLocked' };

function enterRoom(code, { create = false, quick = false, tries = 0, rejoin = false } = {}) {
  unlockAudio();
  const name = rejoin ? S.myName : myName();
  S.myName = name;
  S.room = code;
  S.leaving = false;
  if (!rejoin) {
    S.myPid = null;
    $('#homeMsg').textContent = create ? '' : t('searching');
  }
  const net = connect({
    code, name, create, quick,
    onMessage: (m) => {
      if (m.t === 'err') {
        net.close();
        if (rejoin) return goHome(t('connLost')); // la sala ya no existe
        if (m.code === 'exists' && tries < 3) return enterRoom(genCode(), { create, quick, tries: tries + 1 });
        // la sala puede estar creándose en este mismo momento: reintentamos un par de veces
        if (m.code === 'notfound' && tries < 3) {
          S.leaving = true;
          return setTimeout(() => enterRoom(code, { tries: tries + 1 }), 800);
        }
        return goHome(t(ERRORS[m.code] || 'connErr', { msg: m.code }));
      }
      onMsg(m);
    },
    onClose: (e) => {
      if (S.net !== net || S.leaving) return;
      // 4001: entraste con esta misma pestaña desde otro lado
      if (S.myPid && e?.code !== 4001) return startReconnect();
      goHome(S.myPid ? t('connLost') : t('connErr', { msg: '' }));
    },
  });
  S.net = net;
}

// ---------- reconexión ----------
// En el celular la conexión se corta seguido (wifi ↔ datos, bloquear la pantalla). El servidor te guarda
// el lugar 30 segundos: mientras tanto reintentamos solos, sin sacarte de la sala.
const RECONNECT_FOR = 28000;
function startReconnect() {
  if (!S.reconnect) S.reconnect = { since: Date.now(), tries: 0, timer: 0 };
  $('#reconnecting').classList.remove('hidden');
  clearTimeout(S.reconnect.timer);
  const r = S.reconnect;
  if (Date.now() - r.since > RECONNECT_FOR) return goHome(t('connLost'));
  const wait = r.tries === 0 ? 0 : Math.min(4000, 500 * 2 ** (r.tries - 1));
  r.tries++;
  r.timer = setTimeout(() => {
    if (navigator.onLine === false) return startReconnect();
    enterRoom(S.room, { rejoin: true });
  }, wait);
}
function stopReconnect() {
  if (!S.reconnect) return;
  clearTimeout(S.reconnect.timer);
  S.reconnect = null;
  $('#reconnecting').classList.add('hidden');
}
// al volver a la pestaña o recuperar internet, reintentar ya mismo
const retryNow = () => {
  if (S.leaving || !S.myPid) return;
  if (S.reconnect) {
    S.reconnect.tries = 0;
    startReconnect();
  } else if (S.net && !S.net.alive) {
    S.net.close();
    startReconnect();
  }
};
window.addEventListener('online', retryNow);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && retryNow());

$('#btnQuick').onclick = () => {
  enterLandscape(); // la partida con bots arranca enseguida
  enterRoom(genCode(), { create: true, quick: true });
};
$('#btnCreate').onclick = () => enterRoom(genCode(), { create: true });
function joinTyped() {
  const code = $('#code').value.trim().toUpperCase();
  if (code.length !== CODE_LEN) return ($('#homeMsg').textContent = t('codeLen', { n: CODE_LEN }));
  // los códigos no usan I ni O (se confunden con 1 y 0): si aparecen, esa sala no existe
  if ([...code].some((c) => !CODE_CHARS.includes(c))) return ($('#homeMsg').textContent = t('notFound'));
  enterRoom(code);
}
$('#btnJoin').onclick = joinTyped;
$('#code').addEventListener('keydown', (e) => e.key === 'Enter' && joinTyped());

// ---------- mensajes del servidor ----------
function onMsg(m) {
  if (m.t === 'welcome') {
    stopReconnect();
    S.sentKeys = -1; // al reconectar el servidor te soltó las teclas: hay que volver a mandarlas
    S.myPid = m.you;
    history.replaceState(null, '', '?sala=' + S.room);
    $('#homeMsg').textContent = '';
  } else if (m.t === 'lobby') {
    S.lobby = m.d;
    if (m.d.ph === 'lobby') {
      if (S.screen !== 'lobby') {
        S.snap = null;
        show('lobby');
      }
      renderLobby();
    }
  } else if (m.t === 'st') {
    onSnapshot(m.d);
    if (S.screen !== 'game') show('game');
  } else if (m.t === 'kicked') {
    goHome(t('kicked'));
  }
}

// cerrar la pestaña = irse a propósito. (En el celular, pasar a otra app no dispara esto:
// ahí la conexión se corta sola y te guardamos el lugar.)
window.addEventListener('pagehide', (e) => {
  if (e.persisted) return;
  S.leaving = true;
  S.net?.close(true);
});

// ---------- lobby ----------
const send = (msg) => S.net?.send(msg);

$('#modeSeg').onclick = (e) => {
  const mode = e.target.closest('[data-mode]')?.dataset.mode;
  if (mode && isAdmin()) send({ t: 'set', mode });
};
$('#timeSeg').onclick = (e) => {
  const time = Number(e.target.closest('[data-time]')?.dataset.time);
  if (time && isAdmin()) send({ t: 'set', time });
};
$('#btnShuffle').onclick = () => send({ t: 'shuffle' });
$('#btnAddBot').onclick = () => send({ t: 'bot', d: 1 });
$('#btnRemoveBot').onclick = () => send({ t: 'bot', d: -1 });
$('#btnLock').onclick = () => send({ t: 'lock', v: !S.lobby.locked });
$('#btnStart').onclick = async () => {
  unlockAudio();
  enterLandscape(); // tiene que ser en el mismo toque, antes de cualquier espera
  const list = Object.values(S.lobby.players);
  const alone = list.filter((p) => !p.bot).length === 1 && !list.some((p) => p.bot);
  if (alone) {
    const bots = await ask({ title: t('aloneTitle'), text: t('aloneText'), ok: t('aloneBots'), cancel: t('aloneSolo'), primary: 'ok' });
    if (bots) for (let i = 0; i < 3; i++) send({ t: 'bot', d: 1 });
  }
  send({ t: 'start' });
};
$('#btnAgain').onclick = () => {
  closeShare();
  send({ t: 'again' });
};
$('#btnBack').onclick = () => send({ t: 'lobby' });
$('#btnLeave').onclick = () => goHome();
$('#btnExit').onclick = () => confirmExit();
// Sonido en tres pasos: todo → sin música → silencio
function setMuteBtn(m) {
  $('#btnMute .ico').textContent = { all: '🔊', sfx: '🔉', off: '🔇' }[m];
  $('#btnMute').title = t({ all: 'sndAllTip', sfx: 'sndSfxTip', off: 'sndOffTip' }[m]);
  $('#btnMute').setAttribute('aria-label', $('#btnMute').title);
}
$('#btnMute').onclick = () => {
  unlockAudio();
  setMuteBtn(cycleSound());
};
$('#btnShare').onclick = () => {
  const v = buildView();
  if (v?.result) openShare(renderer.c, shareStats(v));
};
const roomUrl = () => location.origin + location.pathname + '?sala=' + S.room;
// en el celular: el menú de compartir del teléfono (WhatsApp, etc.) con el link de la sala
$('#btnShareLink').classList.toggle('hidden', !navigator.share || !matchMedia('(pointer: coarse)').matches);
$('#btnShareLink').onclick = () => navigator.share({ title: 'Crowd Dog', text: t('inviteText'), url: roomUrl() }).catch(() => {});
$('#btnCopy').onclick = async () => {
  const url = roomUrl();
  try {
    await navigator.clipboard.writeText(url);
    $('#btnCopy').textContent = t('copied');
  } catch {
    prompt(t('copyPrompt'), url);
  }
  setTimeout(() => ($('#btnCopy').textContent = t('copyLink')), 1500);
};
$('#playersWrap').onclick = (e) => {
  const id = e.target.closest('[data-kick]')?.dataset.kick;
  if (!id || !isAdmin()) return;
  const p = S.lobby.players[id];
  if (!p) return;
  if (p.bot) return send({ t: 'kick', id });
  ask({ title: t('kickTitle', { name: p.name }), text: t('kickConfirm', { name: p.name }), ok: t('kickOk'), cancel: t('cancel') }).then(
    (yes) => yes && send({ t: 'kick', id }),
  );
};

// ---------- salir de la partida ----------
// Durante la partida pide confirmación (para no salir por tocar sin querer); al terminar, sale directo.
async function confirmExit() {
  const playing = S.snap && S.snap.ph !== 'end';
  if (playing) {
    const others = Object.values(S.lobby.players).filter((p) => !p.bot).length > 1;
    const yes = await ask({
      title: t('exitTitle'),
      text: others ? t('exitTextOthers') : t('exitTextSolo'),
      ok: t('leave'),
      cancel: t('keepPlaying'),
    });
    if (!yes) return;
  }
  goHome();
}
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || S.screen !== 'game' || dialogOpen()) return;
  if (!$('#shareModal').classList.contains('hidden')) return closeShare();
  confirmExit();
});

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function chip(id, p) {
  const color = S.lobby.mode === 'teams' ? TEAM[p.team]?.color : p.look.shirt;
  const tags = (id === S.lobby.admin ? ' 👑' : '') + (p.bot ? ' 🤖' : '') + (p.away ? ' 📵' : '');
  const kick = isAdmin() && id !== S.myPid ? `<button class="kick" data-kick="${esc(id)}" title="${esc(t('kick'))}">✖</button>` : '';
  return `<span class="chip ${id === S.myPid ? 'me' : ''} ${p.away ? 'away' : ''}" title="${p.away ? esc(t('awayTip')) : ''}"><i style="background:${color}"></i>${esc(p.name)}${tags}${kick}</span>`;
}

function renderLobby() {
  const L = S.lobby;
  const admin = isAdmin();
  const entries = Object.entries(L.players).sort((a, b) => (a[1].bot ? 1 : 0) - (b[1].bot ? 1 : 0));
  const full = entries.length >= L.max;
  $('#roomCode').textContent = S.room;
  $('#roomLink').textContent = roomUrl().replace(/^https?:\/\//, '');
  // si todavía no entró nadie más, invitar es lo más importante de la pantalla
  const alone = entries.filter(([, p]) => !p.bot).length <= 1;
  $('#inviteCard').classList.toggle('alone', alone);
  $('#hostControls').classList.toggle('hidden', !admin);
  $('#guestInfo').classList.toggle('hidden', admin);
  $('#btnStart').classList.toggle('hidden', !admin);
  for (const b of $$('#modeSeg [data-mode]')) b.classList.toggle('on', b.dataset.mode === L.mode);
  for (const b of $$('#timeSeg [data-time]')) b.classList.toggle('on', Number(b.dataset.time) === L.time);
  $('#btnShuffle').classList.toggle('hidden', L.mode !== 'teams');
  $('#btnAddBot').disabled = full;
  $('#btnRemoveBot').disabled = !entries.some(([, p]) => p.bot);
  $('#btnLock').textContent = L.locked ? t('unlockRoom') : t('lockRoom');
  $('#btnLock').classList.toggle('on', L.locked);
  $('#lockedNote').classList.toggle('hidden', !L.locked);
  $('#guestMode').textContent = (L.mode === 'teams' ? t('modeTeams') : t('modeCoop')) + ` · ${L.time} ${t('secs')}`;

  const wrap = $('#playersWrap');
  wrap.classList.toggle('teams', L.mode === 'teams');
  const count = `${entries.length}/${L.max}`;
  if (L.mode === 'teams') {
    wrap.innerHTML = [0, 1]
      .map((tm) => {
        const list = entries.filter(([, p]) => p.team === tm);
        return `<div class="team-col" style="border-color:${TEAM[tm].color}">
          <h3 style="color:${TEAM[tm].color}">${t('team' + tm)} (${list.length})</h3>
          <div class="chips">${list.map(([id, p]) => chip(id, p)).join('')}</div></div>`;
      })
      .join('');
  } else {
    wrap.innerHTML = `<div class="team-col"><h3 style="color:var(--mostaza)">${t('inStands', { n: count })}</h3>
      <div class="chips">${entries.map(([id, p]) => chip(id, p)).join('')}</div></div>`;
  }
  $('#fullNote').classList.toggle('hidden', !full);
  $('#fullNote').textContent = t('roomFullNote', { n: L.max });
}

// ---------- snapshots ----------
function onSnapshot(s) {
  if (s.g !== S.gid) {
    S.gid = s.g;
    const mp = s.p[S.myPid];
    S.me = { x: mp ? mp[0] : W / 2, y: FEET, vx: 0, vy: 0, onGround: true, facing: 1, walk: 0, cd: 0 };
    S.cv = { bodies: s.b.map(toBody), players: new Map() };
    S.resultKey = null;
    S.lastTick = null;
  }
  S.snap = s;
  S.snapAt = now();
  syncReady();
  if (s.ev) handleEvents(s.ev);
}

// ¿Este celular está listo para jugar? (no está en vertical, o eligió "seguir así")
const portrait = matchMedia('(orientation: portrait)');
function syncReady() {
  if (S.screen !== 'game' || S.snap?.ph !== 'countdown') return;
  const ready = !(isTouch && portrait.matches && !document.body.classList.contains('rotate-ok'));
  if (S.readySent?.gid === S.gid && S.readySent.v === ready) return;
  S.readySent = { gid: S.gid, v: ready };
  send({ t: 'ready', v: ready });
}
portrait.addEventListener('change', syncReady);
$('#btnRotateSkip').addEventListener('click', () => setTimeout(syncReady));

function toBody(b) {
  return { kind: b[0], team: b[1], x: b[2], y: b[3], a: b[4] };
}

function lerpAngle(a, b, f) {
  let d = b - a;
  d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return a + d * f;
}

function update(dt, keys) {
  const s = S.snap;
  if (!s || !S.me) return;
  // terminada la partida nadie se mueve (el servidor ya no lo acepta): así no te vas para un costado solo
  if (s.ph === 'end') keys = 0;

  // nuestras teclas: solo se mandan cuando cambian (cada mensaje entrante cuesta en el plan gratis)
  if (keys !== S.sentKeys && now() - S.sentAt > 40) {
    S.sentAt = now();
    if (send({ t: 'k', k: keys })) S.sentKeys = keys; // si no salió (reconectando), se reintenta en el próximo cuadro
  }

  // nuestro muñeco se mueve al instante; si se desfasa del servidor, lo corregimos suave
  S.me.still = keys ? 0 : (S.me.still || 0) + dt;

  // en pasos chicos, para que un cuadro lento (pestaña cargada) no haga que vayamos más lento que el servidor
  for (let left = Math.min(dt, 0.5); left > 0; left -= 1 / 60) stepPlayer(S.me, keys, Math.min(left, 1 / 60));
  if (!S.me.onGround || keys & 4) S.me.cd = 0.1;
  const mine = s.p[S.myPid];
  const moving = keys & 3;
  if (mine) {
    const dx = mine[0] - S.me.x;
    // lo que manda el servidor llega con demora: mientras caminás, la diferencia esperable es lo que avanzás
    // en ese tiempo. Solo saltamos a su posición si la diferencia es mayor (con datos móviles lentos, antes
    // te hacía volver para atrás una y otra vez).
    const lag = (S.net?.rtt || 150) / 1000 + 0.1;
    if (Math.abs(dx) > 40 + (moving ? 105 * lag : 0)) S.me.x = mine[0];
    else if (!moving && Math.abs(dx) > 1) S.me.x += dx * Math.min(1, dt * 4);
  }

  // inflables y demás jugadores: interpolados
  // adelantamos los inflables según su velocidad solo mientras llegan datos; si el servidor ya paró, no
  const age = (now() - S.snapAt) / 1000;
  const ahead = age < 0.25 ? age : 0;
  const f = 1 - Math.exp(-dt * 14);
  s.b.forEach((b, i) => {
    const v = S.cv.bodies[i] || (S.cv.bodies[i] = toBody(b));
    v.x += (b[2] + b[5] * ahead - v.x) * f;
    v.y += (b[3] + b[6] * ahead - v.y) * f;
    v.a = lerpAngle(v.a, b[4] + b[7] * ahead, f);
  });
  for (const [id, p] of Object.entries(s.p)) {
    if (id === S.myPid) continue;
    let v = S.cv.players.get(id);
    if (!v) S.cv.players.set(id, (v = { x: p[0], y: p[1], walk: 0 }));
    const ox = v.x;
    v.x += (p[0] - v.x) * f;
    v.y += (p[1] - v.y) * f;
    v.walk += Math.abs(v.x - ox);
    v.armsUp = !!(p[2] & 1);
    v.idle = !!(p[2] & 2);
    v.facing = p[3];
  }
  for (const id of S.cv.players.keys()) if (!s.p[id]) S.cv.players.delete(id);
}

function playerInfo(id) {
  return S.lobby.players[id] || { name: '?', team: null, bot: false, look: { skin: SKINS[0], hair: HAIRS[0], shirt: SHIRTS[0] } };
}

function buildView() {
  const s = S.snap;
  if (!s || !S.cv) return null;
  const teams = s.m === 'teams';
  const players = [];
  // al ganar, festejan todos (o solo el equipo ganador)
  const won = s.ph === 'end' && s.r?.win;
  const celebrates = (team) => won && (s.m !== 'teams' || team === s.r.team);
  for (const [id, v] of S.cv.players) {
    const info = playerInfo(id);
    players.push({ id, ...v, name: info.name, look: info.look, team: teams ? info.team : null, me: false, celebrate: celebrates(info.team) });
  }
  if (S.me && s.p[S.myPid]) {
    const info = playerInfo(S.myPid);
    players.push({
      id: S.myPid, x: S.me.x, y: S.me.y, walk: S.me.walk, facing: S.me.facing,
      armsUp: !S.me.onGround || S.me.cd > 0, name: info.name, look: info.look,
      team: teams ? info.team : null, me: true,
      idle: (S.me.still || 0) >= IDLE_AFTER, celebrate: celebrates(info.team),
    });
  }
  return {
    mode: s.m, phase: s.ph, time: S.lobby.time, timeLeft: s.tl, countdown: s.cd, result: s.r, gid: s.g,
    tutorial: !localStorage.getItem('pancho-tut'),
    touch: isTouch,
    waiting: s.w || 0,
    special: s.sp || null,
    record: s.ph === 'end' ? S.record : '',
    bodies: S.cv.bodies, players,
  };
}

// ---------- eventos → efectos ----------
function handleEvents(ev) {
  for (const e of ev) {
    if (e[0] === 'h') {
      renderer.pop(e[1], e[2]);
      display.hit();
      sfx.hit();
    } else if (e[0] === 'ok') display.burst(e[1], e[2]);
    else if (e[0] === 'go') {
      display.pulse(0.18, 0.18, 0.18);
      sfx.go();
    }
    else if (e[0] === 't') sfx.tick();
    else if (e[0] === 'ola') {
      renderer.ola();
      sfx.ola();
    } else if (e[0] === 'wind') sfx.wind(e[1]);
    else if (e[0] === 'gull') sfx.gull();
  }
}

// Tribuna y música según lo que pasa: suben cuando el pancho está por entrar; "¡uuuh!" si se escapa
function crowdSound(v, dt) {
  const sc = renderer.scene || { near: 0 };
  const play = v.phase === 'play';
  // en equipos la tribuna alienta del lado del equipo que va mejor (ketchup a la izquierda, mostaza a la derecha)
  const pan = v.mode === 'teams' && sc.teams ? (sc.teams[1] - sc.teams[0]) * 0.8 : (sc.x / W) * 1.2 - 0.6;
  ambience(v.phase === 'end' ? 0.012 : 0.018 + (play ? sc.near * 0.05 : 0), pan);
  const tension = play && (v.timeLeft <= 10 || sc.near > 0.6);
  music.set(v.phase === 'end' ? 'off' : tension ? 'tension' : 'game');
  S.oohCd = Math.max(0, (S.oohCd || 0) - dt);
  if (!play) return (S.peakNear = 0);
  S.peakNear = Math.max(S.peakNear || 0, sc.near);
  if (S.peakNear > 0.7 && sc.near < 0.35) {
    S.peakNear = 0;
    if (!S.oohCd) {
      sfx.ooh();
      S.oohCd = 3;
    }
  }
}

function watchView(v) {
  const key = v.result ? v.gid + ':' + JSON.stringify(v.result) : null;
  if (key && key !== S.resultKey) {
    S.resultKey = key;
    const mine = playerInfo(S.myPid).team;
    const iWon = v.result.win && (v.mode !== 'teams' || v.result.team === mine);
    renderer.celebrate(v.result.win, v.result.team, display.confettiReady);
    if (v.result.win && display.confettiReady) display.confetti(Renderer.palette(v.result.team));
    S.record = '';
    if (v.result.win && v.mode !== 'teams') {
      const secs = Math.round((v.time - v.timeLeft) * 10) / 10;
      const prev = S.best[S.room];
      if (prev != null) S.record = secs < prev ? t('cvRecordNew') : t('cvRecord', { t: prev.toFixed(1) });
      S.best[S.room] = Math.min(prev ?? Infinity, secs);
    }
    if (!v.result.win) display.thud();
    if (iWon) {
      sfx.win();
      sfx.cheer();
      buzz([40, 60, 40, 60, 120]);
    } else {
      sfx.fail();
      buzz(200);
    }
  }
  if (v.phase === 'play') {
    const sec = Math.ceil(v.timeLeft);
    if (sec !== S.lastTick && sec <= 5 && sec > 0) sfx.tick();
    S.lastTick = sec;
  }
  const ended = v.phase === 'end';
  const admin = isAdmin();
  document.body.classList.toggle('ended', ended);
  if (ended) localStorage.setItem('pancho-tut', '1');
  else homeTip.reset();
  homeTip(ended);
  $('#btnShare').classList.toggle('hidden', !ended);
  $('#btnAgain').classList.toggle('hidden', !(admin && ended));
  $('#btnBack').classList.toggle('hidden', !(admin && ended));
  $('#btnBack').textContent = S.lobby.quick ? t('invite') : t('backLobby');
  $('#waitAdmin').classList.toggle('hidden', !(ended && !admin));
  // al final, el admin vuelve al lobby (ahí está SALIR); el invitado no decide eso, así que mantiene SALIR
  $('#btnExit').classList.toggle('hidden', admin && ended);
}

function shareStats(v) {
  const r = v.result;
  const secs = Math.max(0, v.time - v.timeLeft);
  const fmt = (n) => n.toLocaleString(getLang() === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const humans = v.players.filter((p) => !playerInfo(p.id).bot).length;
  let text;
  if (!r.win) text = v.mode === 'teams' ? t('shareDraw') : t('shareFail', { t: v.time });
  else if (v.mode === 'teams') text = t('shareTeams', { team: t('team' + r.team), t: fmt(secs) });
  else if (humans <= 1) text = t('shareWinSolo', { t: fmt(secs) });
  else text = t('shareWin', { t: fmt(secs), n: humans });
  // dónde está el pancho (el del equipo ganador, si hay): la historia vertical recorta la escena ahí
  const focus = v.bodies.filter((b) => v.mode !== 'teams' || !r.win || b.team === r.team);
  const focusX = focus.length ? focus.reduce((a, b) => a + b.x, 0) / focus.length : 192;
  return {
    win: r.win,
    focusX,
    big: r.win ? t('cardWin', { t: fmt(secs) }) : t('cardFail'),
    players: t('cardPlayers', { n: v.players.length }),
    cta: t('cardCta'),
    text,
    url: location.origin + location.pathname,
  };
}

// ---------- controles y celular (ver input.js y mobile.js) ----------
setupInput(() => S.screen === 'game' && !dialogOpen());
setupMobile();

// ---------- modo cámara ----------
const cam = new CameraControl();
cam.previews = $$('.cam-preview');
cam.onChange = () => {
  const st = cam.status.split(' ').map((k) => t('camSt_' + k)).join(' ');
  for (const el of $$('.cam-status')) el.textContent = st;
  if (cam.active || cam.loading) $('#camPanel').open = true;
  for (const b of $$('.cam-toggle')) {
    b.classList.toggle('on', cam.active);
    b.title = cam.active ? t('camOff') : t('camOn');
    b.setAttribute('aria-label', b.title);
    if (!b.classList.contains('icon')) b.textContent = cam.active ? t('camOff') : cam.loading ? t('camLoadingBtn') : t('camOn');
  }
  for (const b of $$('.cam-center')) b.classList.toggle('hidden', !cam.active);
  $('.cam-mini').classList.toggle('hidden', !cam.active && !cam.loading);
};
for (const b of $$('.cam-toggle')) {
  b.onclick = () => {
    unlockAudio();
    if (cam.active) cam.stop();
    else cam.start();
  };
}
for (const b of $$('.cam-center')) b.onclick = () => cam.recenter();

function readKeys() {
  if (S.screen !== 'game' || dialogOpen()) return 0;
  return deviceKeys() | (cam.active ? cam.keys : 0);
}

// ---------- loop ----------
let lastFrame = now();
function frame() {
  const tNow = now();
  const dt = Math.min(0.5, (tNow - lastFrame) / 1000);
  lastFrame = tNow;
  if (S.screen === 'game') {
    update(dt, readKeys());
    const v = buildView();
    if (v) {
      renderer.draw(v, dt);
      display.present(frameCanvas, dt, renderer.scene);
      watchView(v);
      crowdSound(v, dt);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

refreshTexts();
setMuteBtn(soundMode());

// arranque automático (útil para probar: ?crear=ABCDE o ?sala=ABCDE&auto=1)
const autoCode = (params.get('crear') || params.get('sala') || '').toUpperCase();
if (params.get('crear') && validCode(autoCode)) enterRoom(autoCode, { create: true });
else if (params.get('sala') && params.get('auto') && validCode(autoCode)) enterRoom(autoCode);
else if (params.get('sala') && validCode(autoCode)) setInvite(autoCode);
else setInvite(null);
