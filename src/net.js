// Conexión con el servidor de salas (Cloudflare Durable Objects) por WebSocket.

// Identificador de este navegador (sirve para que una expulsión no se esquive recargando la página)
function browserId() {
  let id = localStorage.getItem('pancho-id');
  if (!id) {
    id = Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
    localStorage.setItem('pancho-id', id);
  }
  return id;
}

// Identificador de esta pestaña (permite abrir varias pestañas como jugadores distintos).
// Se guarda en sessionStorage: si el celular recarga la pestaña, volvés a tu mismo lugar.
// (Dentro de un iframe, como en dev.html, cada cuadro es un jugador distinto: ahí no se guarda.)
const FRAME_TAB = Math.random().toString(36).slice(2, 10);
function tabId() {
  if (window !== window.top) return FRAME_TAB;
  let id = sessionStorage.getItem('pancho-tab');
  if (!id) {
    id = FRAME_TAB;
    sessionStorage.setItem('pancho-tab', id);
  }
  return id;
}

const PING_EVERY = 5000;
const SILENCE_LIMIT = 12000; // si no llega nada en este tiempo, la conexión murió (pasa al cambiar wifi ↔ datos)

export function connect({ code, name, create = false, quick = false, onMessage, onClose }) {
  const q = new URLSearchParams({ id: browserId(), tab: tabId(), name });
  if (create) q.set('create', '1');
  if (quick) q.set('quick', '1');
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws/${code}?${q}`);
  let lastData = Date.now();
  let closed = false;
  let pingAt = 0;
  let rtt = 150; // demora ida y vuelta (ms), suavizada

  const finish = (e) => {
    if (closed) return;
    closed = true;
    clearInterval(ping);
    ws.onclose = ws.onmessage = null;
    try {
      ws.close();
    } catch {}
    onClose?.(e);
  };

  // mantiene viva la conexión (Cloudflare responde "pong" sin despertar la sala) y detecta cortes silenciosos
  const ping = setInterval(() => {
    if (ws.readyState === 1) {
      ws.send('ping');
      pingAt = Date.now();
    }
    if (Date.now() - lastData > SILENCE_LIMIT) finish({ code: 4999, reason: 'silent' });
  }, PING_EVERY);

  ws.onmessage = (e) => {
    lastData = Date.now();
    if (e.data === 'pong') {
      if (pingAt) rtt = rtt * 0.6 + (Date.now() - pingAt) * 0.4;
      pingAt = 0;
      return;
    }
    try {
      onMessage(JSON.parse(e.data));
    } catch (err) {
      console.error(err);
    }
  };
  ws.onclose = (e) => finish(e);

  return {
    // devuelve si el mensaje salió (no sale mientras se está conectando o reconectando)
    send(msg) {
      if (ws.readyState !== 1) return false;
      ws.send(JSON.stringify(msg));
      return true;
    },
    get rtt() {
      return rtt;
    },
    get alive() {
      return !closed && Date.now() - lastData < SILENCE_LIMIT;
    },
    // bye: avisar que te vas a propósito, así el servidor no te guarda el lugar
    close(bye = false) {
      if (bye && ws.readyState === 1) ws.send(JSON.stringify({ t: 'bye' }));
      closed = true;
      clearInterval(ping);
      ws.onclose = ws.onmessage = null;
      ws.close();
    },
  };
}
