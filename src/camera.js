// Modo cámara: detecta tu cuerpo con MediaPipe y lo convierte en los mismos controles que el teclado.
//  - Te corrés hacia un costado → tu muñeco camina para ese lado
//  - Levantás un brazo por encima del hombro → salta y empuja
// El video se procesa en tu compu: no se manda a ningún lado, solo viajan los controles.

const MP_VERSION = '1.3.0';
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';

const DEAD_ZONE = 0.07; // cuánto te tenés que correr del centro para caminar
const ARM_UP = 0.04; // cuánto más arriba del hombro tiene que estar la muñeca

// Índices de MediaPipe Pose
const NOSE = 0, L_SHOULDER = 11, R_SHOULDER = 12, L_WRIST = 15, R_WRIST = 16;

export class CameraControl {
  constructor() {
    this.active = false;
    this.loading = false;
    this.status = 'off'; // clave de texto: ver camSt_* en i18n.js
    this.keys = 0;
    this.center = 0.5;
    this.bodyX = null;
    this.pose = null; // últimos puntos detectados (ya espejados)
    this.previews = [];
    this.onChange = () => {};
  }

  setStatus(s) {
    this.status = s;
    this.onChange();
  }

  async start() {
    if (this.active || this.loading) return;
    this.loading = true;
    this.setStatus('asking');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
        audio: false,
      });
    } catch (e) {
      this.loading = false;
      this.setStatus(e.name === 'NotAllowedError' ? 'denied' : 'nocam');
      return;
    }
    this.video = document.createElement('video');
    this.video.srcObject = this.stream;
    this.video.muted = true;
    this.video.playsInline = true;
    await this.video.play();

    this.setStatus('loading');
    try {
      if (!this.landmarker) this.landmarker = await createLandmarker();
    } catch (e) {
      console.error(e);
      this.stop();
      this.setStatus('failed');
      return;
    }
    this.loading = false;
    this.active = true;
    this.center = 0.5;
    this.bodyX = null;
    this.setStatus('center');
    this.lastVideoTime = -1;
    this.loop();
  }

  stop() {
    this.active = false;
    this.loading = false;
    this.keys = 0;
    this.pose = null;
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.setStatus('off');
    this.drawPreviews();
  }

  // "Este es mi centro": te quedás quieto donde vas a jugar y apretás el botón
  recenter() {
    if (this.bodyX != null) this.center = this.bodyX;
  }

  loop = () => {
    if (!this.active) return;
    const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = v.currentTime;
      const res = this.landmarker.detectForVideo(v, performance.now());
      this.interpret(res.landmarks?.[0]);
    }
    this.drawPreviews();
    this.raf = requestAnimationFrame(this.loop);
  };

  interpret(lm) {
    if (!lm) {
      this.keys = 0;
      this.pose = null;
      if (this.status !== 'lost') this.setStatus('lost');
      return;
    }
    // espejamos para que tu derecha sea la derecha de la pantalla
    const p = (i) => ({ x: 1 - lm[i].x, y: lm[i].y, v: lm[i].visibility ?? 1 });
    const ls = p(L_SHOULDER), rs = p(R_SHOULDER), lw = p(L_WRIST), rw = p(R_WRIST), nose = p(NOSE);
    this.pose = { ls, rs, lw, rw, nose };

    const x = (ls.x + rs.x) / 2;
    this.bodyX = this.bodyX == null ? x : this.bodyX + (x - this.bodyX) * 0.5; // suavizado
    const shoulderY = Math.min(ls.y, rs.y);
    const armUp = (w) => w.v > 0.4 && w.y < shoulderY - ARM_UP;

    let k = 0;
    const dx = this.bodyX - this.center;
    if (dx < -DEAD_ZONE) k |= 1;
    else if (dx > DEAD_ZONE) k |= 2;
    if (armUp(lw) || armUp(rw)) k |= 4;
    this.keys = k;

    const label = [k & 4 && 'up', k & 1 ? 'left' : k & 2 ? 'right' : !(k & 4) && 'still'].filter(Boolean).join(' ');
    if (label !== this.status) this.setStatus(label);
  }

  drawPreviews() {
    for (const cv of this.previews) {
      if (!cv.isConnected || cv.offsetParent === null) continue;
      const g = cv.getContext('2d');
      const w = cv.width, h = cv.height;
      g.fillStyle = '#050716';
      g.fillRect(0, 0, w, h);
      if (!this.active || !this.video) continue;
      // video espejado
      g.save();
      g.translate(w, 0);
      g.scale(-1, 1);
      g.globalAlpha = 0.55;
      g.drawImage(this.video, 0, 0, w, h);
      g.restore();
      // zona muerta (el centro)
      g.fillStyle = 'rgba(242,194,48,0.15)';
      g.fillRect((this.center - DEAD_ZONE) * w, 0, DEAD_ZONE * 2 * w, h);
      g.fillStyle = '#f2c230';
      g.fillRect(this.center * w - 1, 0, 2, h);
      if (!this.pose) continue;
      const { ls, rs, lw, rw, nose } = this.pose;
      const dot = (pt, c, r = 4) => {
        g.fillStyle = c;
        g.fillRect(pt.x * w - r / 2, pt.y * h - r / 2, r, r);
      };
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(lw.x * w, lw.y * h);
      g.lineTo(ls.x * w, ls.y * h);
      g.lineTo(rs.x * w, rs.y * h);
      g.lineTo(rw.x * w, rw.y * h);
      g.stroke();
      const up = this.keys & 4;
      dot(nose, '#ffffff', 6);
      dot(ls, '#9fb0ff');
      dot(rs, '#9fb0ff');
      dot(lw, up ? '#e23b3b' : '#5ad16b', 7);
      dot(rw, up ? '#e23b3b' : '#5ad16b', 7);
      // línea de los hombros: arriba de esto = saltar
      g.fillStyle = 'rgba(226,59,59,0.6)';
      g.fillRect(0, (Math.min(ls.y, rs.y) - ARM_UP) * h, w, 1);
    }
  }
}

async function createLandmarker() {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  try {
    return await PoseLandmarker.createFromOptions(fileset, opts('GPU')); // usa WebGL
  } catch {
    return await PoseLandmarker.createFromOptions(fileset, opts('CPU'));
  }
}
