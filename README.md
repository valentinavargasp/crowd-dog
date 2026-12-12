<div align="center">

# 🌭 Crowd Dog

**Toda la tribuna. Un pan. Una salchicha. Poco tiempo.**

Juego multijugador en pixel art para jugar con amigos desde el navegador.
Entre todos tienen que empujar una salchicha inflable gigante hasta meterla en el pan antes de que se acabe el tiempo.

Gratis · Sin descargas · Sin cuentas · En compu, celular y tablet

[**▶ Jugar ahora en crowddog.app**](https://crowddog.app)

<img src=".github/media/gameplay.gif" alt="Partida de Crowd Dog: los jugadores empujan el pan y la salchicha hasta armar el pancho" width="768" />

<sub>🇬🇧 [English summary below](#in-english)</sub>

</div>

---

## La idea

Inspirado en un video viral donde una tribuna entera intenta meter una salchicha inflable gigante en un pan, pasándola de mano en mano.

Crowd Dog nació para jugar en las reuniones de un equipo y hoy está abierto a cualquiera: amigos, familia, compañeros de trabajo, una clase o un evento. Se juega en partidas cortas, nadie tiene que instalar nada y alcanza con pasar un link.

## Empezar en 30 segundos

1. Entrá a **[crowddog.app](https://crowddog.app)** y elegí un apodo.
2. Tocá **Crear sala con amigos** y pasales el link, o **Probar solo con bots** para jugar ya.
3. Cuando estén todos, el admin de la sala toca **¡A jugar!**

## Cómo se juega

Cada jugador es un hincha en la tribuna. Los inflables flotan sobre la gente: saltás debajo para empujarlos con la cabeza. El pancho se arma cuando la salchicha queda apoyada dentro del pan y alineada.

| Modo | Objetivo |
|---|---|
| 🌭 **Todos juntos** | Un pan y una salchicha. Gana todo el equipo o nadie. |
| 🔴 **Ketchup vs Mostaza** 🟡 | Dos equipos, cada uno con su pancho. Gana el primero en armarlo, y vale sabotear al otro. Si los equipos quedan desparejos, el más chico empuja más fuerte. |

**Controles**

| Acción | Teclado | Pantalla táctil | Joystick | Cámara |
|---|---|---|---|---|
| Moverse | ← → o A D | ◀ ▶ | Palanca o cruz | Correrse hacia un costado |
| Saltar y empujar | Espacio, ↑ o W | ▲ | Botón A / ✕ | Levantar un brazo |
| Bajar rápido | ↓ o S | — | Abajo | — |

## Características

**Para jugar con otros**
- **Multijugador en tiempo real** de hasta 10 jugadores por sala, con link para invitar o código de 5 letras.
- **Jugar ya:** una partida instantánea con bots, sin crear sala.
- **Admin de sala:** elige el modo y el tiempo, suma bots, expulsa jugadores y puede cerrar la sala. Si el admin se va, el rol pasa a otro jugador y la partida sigue.
- **Modo cámara:** opcional, se juega moviendo el cuerpo frente a la webcam ([MediaPipe Pose](https://developers.google.com/mediapipe/solutions/vision/pose_landmarker)). El video se procesa en el dispositivo de cada jugador y nunca se envía.
- **Español e inglés**, con detección automática del idioma.

**Un estadio con vida**
- **La tribuna reacciona:** se agita cuando el pancho está por entrar y se pone de pie en ola cuando gana el equipo. En Ketchup vs Mostaza la hinchada está dividida por colores y festeja solo la mitad del que ganó.
- **Sorpresas:** en algunas partidas sopla viento que corre los inflables, o una gaviota le roba el pancho a alguien de la tribuna. Como mucho una por partida, y nunca en los últimos segundos. También hay algún secreto que se descubre jugando con amigos.
- **Música y sonido de estadio:** música chiptune que se acelera en los momentos de tensión, el murmullo de la tribuna, un "¡uuuh!" cuando casi entra y un festejo de estadio al ganar. El botón de sonido permite dejar todo, sacar solo la música o silenciar.
- **Efectos con WebGL:** pantalla de TV retro, reflectores que siguen el pancho, brillo cuando está por armarse, sacudón en cada golpe y confeti de papel al ganar. Respetan la opción de "reducir movimiento" del sistema. Si el dispositivo no tiene WebGL, el juego se ve igual, sin efectos.
- **Final con aderezo:** el pancho ganador sube al centro como un trofeo y le cae ketchup, mostaza o los dos en zigzag.
- **Detalles:** si alguien pasa 3 segundos sin tocar nada, su muñeco se pone a tomar gaseosa, y todos lo ven.

**Hecho para el celular**
- En horizontal la cancha ocupa toda la pantalla y los controles quedan encima, transparentes. Los botones vienen en dos tamaños, normal y grande.
- Si alguien está girando el teléfono, la cuenta regresiva lo espera.
- Pantalla completa en Android, la pantalla no se apaga mientras jugás y vibra al empujar.
- **Instalable como app.** En iPhone, el juego sugiere "Agregar a inicio" para jugar sin las barras de Safari.
- **Reconexión automática:** si se corta la conexión (pasa seguido al cambiar de wifi a datos), el juego reintenta solo y te devuelve a tu lugar. El servidor lo guarda 30 segundos.

**Compartir el resultado**
- Al final se generan dos imágenes con el resultado: un post horizontal (WhatsApp, LinkedIn, X) y una historia vertical 9:16 (Instagram, WhatsApp Estados, TikTok).
- Cada resultado tiene su propio link (`/r/ID`) cuya vista previa es la imagen de esa partida. En el celular la imagen se adjunta directo desde el menú de compartir del teléfono.

**Cuidado y seguridad**
- **Filtro de apodos:** reemplaza malas palabras en español e inglés, incluso escritas con trucos.
- **Sin cuentas ni datos personales.** Más detalle en [Privacidad](#privacidad).
- **Todo dibujado y sonado por código:** sprites, estadio, fuente pixel, música y efectos se generan en el momento, sin archivos de imagen ni de audio.

## Capturas

<table>
  <tr>
    <td width="50%"><img src=".github/media/home.png" alt="Pantalla de inicio" /><br /><sub>Inicio: jugar ya con bots o crear una sala</sub></td>
    <td width="50%"><img src=".github/media/lobby.png" alt="Lobby con dos equipos" /><br /><sub>Lobby: el admin arma los equipos y elige el tiempo</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src=".github/media/teams.png" alt="Partida Ketchup contra Mostaza" /><br /><sub>Ketchup vs Mostaza: cada equipo con su pancho</sub></td>
    <td width="50%"><img src=".github/media/share-card.png" alt="Imagen para compartir el resultado" /><br /><sub>La imagen que se genera para compartir el resultado</sub></td>
  </tr>
</table>

## Tecnología

| Parte | Herramienta |
|---|---|
| Página | JavaScript sin frameworks, Canvas 2D, [Vite](https://vite.dev) |
| Efectos visuales | WebGL: shaders propios para la pantalla retro, las luces y el confeti |
| Servidor de salas | [Cloudflare Workers](https://developers.cloudflare.com/workers/) + [Durable Objects](https://developers.cloudflare.com/durable-objects/) con WebSockets |
| Física | Motor propio: cuerpos rígidos armados con círculos e impulsos |
| Modo cámara | [MediaPipe Pose Landmarker](https://developers.google.com/mediapipe/solutions/vision/pose_landmarker) sobre WebGL |
| Sonido | Web Audio API: música, tribuna y efectos chiptune generados en el momento |
| Hosting | Cloudflare, en el plan gratis |

## Cómo funciona

```mermaid
flowchart LR
    A[Navegador<br/>jugador 1] -- teclas --> R
    B[Navegador<br/>jugador 2] -- teclas --> R
    C[Navegador<br/>jugador N] -- teclas --> R
    R[Sala<br/>Durable Object] -- estado 20 veces/s --> A
    R -- estado --> B
    R -- estado --> C
```

- Cada sala es un **Durable Object**: un pequeño servidor de Cloudflare que existe mientras la sala tiene gente. Corre la física, los bots, las sorpresas y las reglas, así que nadie puede hacer trampa, todos ven lo mismo y la partida no depende del dispositivo de ningún jugador.
- Los jugadores mandan **solo sus teclas**, y solo cuando cambian. El servidor responde con el estado del juego 20 veces por segundo.
- Para que no se sienta demora, cada navegador **mueve a su propio jugador al instante** y lo corrige suave si se desfasa del servidor, teniendo en cuenta la demora de cada conexión. Lo demás se interpola para que se vea fluido.
- Todo lo que es solo visual o sonoro (efectos, música, tribuna) corre en el dispositivo de cada jugador, sin costo de servidor.
- Mientras la sala está en el lobby, Cloudflare la **hiberna** y no consume recursos.

## Correrlo en tu compu

Necesitás [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run dev
```

- `http://localhost:5173`: el juego.
- `http://localhost:5173/dev.html`: cuatro jugadores en la misma pantalla, para probar sin más gente. Hacé click en un cuadro para controlar ese jugador.

`npm run dev` levanta la página y el servidor de salas juntos, con el mismo motor que usa Cloudflare en internet.

## Publicarlo

Cada cambio que llega a la rama `main` se publica solo, con Workers Builds de Cloudflare. También se puede publicar a mano:

```bash
npm run deploy
```

Compila la página y la sube a Cloudflare Workers junto con el servidor de salas. La primera vez pide iniciar sesión con `npx wrangler login`. Todo entra en el plan gratis (los Durable Objects usan SQLite, que es lo que habilita el plan gratis).

## Estructura del proyecto

```
├── index.html          Pantallas (inicio, lobby, juego) y etiquetas para la vista previa del link
├── dev.html            Cuatro jugadores en una pantalla, para probar
├── src/
│   ├── main.js         Pantallas, lobby y dibujo de cada cuadro
│   ├── net.js          Conexión con la sala por WebSocket (y medición de la demora)
│   ├── input.js        Controles: teclado, pad táctil y joystick
│   ├── mobile.js       Celular: vibración, pantalla encendida, pantalla completa y tamaño de botones
│   ├── ui/dialog.js    Ventana de confirmación (salir, expulsar)
│   ├── sim.js          Física, jugadores, bots, sorpresas y reglas (la corre el servidor)
│   ├── render.js       Estadio, tribuna, jugadores y pancho en pixel art
│   ├── fx.js           Efectos con WebGL: pantalla retro, luces, golpes y confeti
│   ├── camera.js       Modo cámara: pose del cuerpo → controles
│   ├── share.js        Imagen del resultado y menú para compartir
│   ├── i18n.js         Textos en español e inglés
│   ├── audio.js        Música, tribuna y efectos de sonido
│   ├── font.js         Fuente pixel 3×5 para el texto del juego
│   └── shared.js       Constantes compartidas con el servidor
├── worker/
│   ├── index.js        Servidor: conexiones y salas (Durable Objects)
│   ├── shots.js        Imágenes de resultados compartidos y su página /r/ID
│   └── names.js        Limpieza y filtro de apodos
├── public/
│   ├── og.png          Imagen de la vista previa del link
│   ├── privacidad.html Página de privacidad
│   └── manifest.webmanifest + icon-*.png   Para instalarlo como app
├── .github/media/      Imágenes del README
├── LICENSE             Licencia MIT
├── wrangler.jsonc      Configuración de Cloudflare
├── vite.config.js      Configuración de Vite
└── .env.production     Dirección pública del juego (no es secreta)
```

## Ajustes rápidos

| Qué | Dónde |
|---|---|
| Máximo de jugadores por sala | `MAX_PLAYERS` en `src/shared.js` |
| Dificultad: caída, fuerza del golpe, tolerancia para armarlo | `OBJ` y `checkAssembly` en `src/sim.js` |
| Sorpresas: cuáles salen, cada cuánto y con qué fuerza | `SPECIAL` y `planSpecial` en `src/sim.js` |
| Música: melodía, tempo y capas | `LEAD`, `BASS` y `LAYERS` en `src/audio.js` |
| Intensidad de los efectos y las luces | `present()` y `lights()` en `src/fx.js` |
| Sensibilidad del modo cámara | `DEAD_ZONE` y `ARM_UP` en `src/camera.js` |
| Palabras bloqueadas en los apodos | `worker/names.js` |
| Nombre del juego y textos | `brand1` (nombre), `brand2` (subtítulo) y el resto en `src/i18n.js` |
| Dirección pública (vista previa del link) | `.env.production` |

## Privacidad

- **Cámara:** es opcional. La imagen se procesa en el navegador de cada jugador y nunca sale de su dispositivo. Por la red solo viajan los controles (izquierda, derecha, saltar).
- **Datos:** el juego no tiene cuentas ni guarda datos personales. Del lado del servidor solo existe el apodo que cada uno elige, mientras la sala está abierta, y la imagen de los resultados que se comparten, que se borra sola a los 90 días.
- **En el navegador** quedan guardadas tus preferencias (idioma, sonido, tamaño de los botones) y un identificador anónimo, que sirve para que una persona expulsada no vuelva a entrar a la misma sala. No hay cookies ni publicidad.
- El detalle completo está en la [página de privacidad](https://crowddog.app/privacidad.html), que también se ve desde el juego.

## Ideas y errores

¿Encontraste un error o tenés una idea para el juego? Abrí un [issue](https://github.com/valentinavargasp/crowd-dog/issues) contando qué pasó y en qué dispositivo.

## In English

**Crowd Dog** is a free multiplayer pixel-art party game that runs in the browser. The whole stadium crowd has to push a giant inflatable sausage into its bun before time runs out. Play together (🌭 everyone vs. the clock) or in teams (🔴 Ketchup vs. Mustard 🟡), with up to 10 players per room, on desktop, phone or tablet, using the keyboard, touch, a gamepad or your webcam. No downloads, no accounts: create a room and share the link at **[crowddog.app](https://crowddog.app)**. The game is available in English and Spanish.

## Créditos

Made with ❤️ by [@valentinavargasp](https://github.com/valentinavargasp).

## Licencia

[MIT](LICENSE): podés usar, modificar y compartir el código libremente, siempre que mantengas el aviso de autoría.
