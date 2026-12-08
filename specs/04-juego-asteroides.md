# SPEC 04 — Juego real de Asteroids en el cuadro CRT

> **Status:** Implementado
> **Depends on:** SPEC 01
> **Date:** 2026-11-25
> **Objective:** Portar el juego de referencia `references/started-games/02-asteroids` a un motor TypeScript que se dibuja dentro del cuadro CRT de `/juegos/asteroides/jugar`, conectado al HUD, la pausa y el modal de fin de partida de la plataforma.

---

## Por qué existe esta spec

Hoy `/juegos/[id]/jugar` muestra una simulación: `app/components/game-player.tsx` suma puntos aleatorios cada 220 ms y el cuadro `.crt-screen` solo enseña una animación decorativa (`.game-arena`). Esta spec conecta el primer juego real. El cuadro CRT ya tiene proporción 4:3, igual que el canvas de 800×600 del juego de referencia, así que el juego se dibuja ahí sin cambiar el layout. Además deja un registro de motores (`games/index.ts`) para que los siguientes juegos se conecten igual, cada uno en su propia spec.

---

## Scope

**In:**

- Nueva ficha `asteroides` en `GAMES` de `app/data.ts`, con portada CSS propia `cover-asteroides` en `app/globals.css`.
- Carpeta `games/` en la raíz con tipos comunes (`games/types.ts`), registro de motores (`games/index.ts`) y el motor de Asteroids (`games/asteroides/`).
- Port de `game.js` a TypeScript sin globals: misma física, puntuación, niveles, vidas, invencibilidad al reaparecer, partículas y power-up de triple disparo (`3x`).
- Paleta neón de la app en el canvas (cian, magenta, amarillo, verde) con brillo suave. La lógica no cambia.
- El canvas se monta dentro de `.crt-screen` en lugar de `.game-arena` cuando el juego tiene motor registrado.
- HUD de la plataforma (Jugador, Puntuación, Vidas, Nivel) alimentado por el motor. Se quitan del canvas el HUD propio y el overlay `GAME OVER`. Solo el contador `3x` del power-up queda dentro del canvas.
- Botones existentes conectados al motor: PAUSA/REANUDAR pausa y reanuda; FIN termina la partida y abre el modal; JUGAR DE NUEVO reinicia.
- Perder la última vida abre el mismo modal `FIN DEL JUEGO`; GUARDAR PUNTUACIÓN usa `saveScore` (`av_scores`) como hoy.
- Atajos `P` y `Escape` para alternar pausa, y auto-pausa cuando la pestaña se oculta (`visibilitychange`). Aplican en `GamePlayer` a todos los juegos.
- Controles solo de teclado: `←` `→` rotar, `↑` propulsar, `Espacio` disparar.
- Los juegos sin motor registrado siguen con la simulación actual.
- Documentar `games/` y el registro en `CLAUDE.md`.

**Out of scope (para futuras specs):**

- Controles táctiles o botones en pantalla para móvil.
- Sonido.
- Portar los demás juegos del catálogo.
- Cambios en la ficha `rocas` (ROCKS): sigue en el catálogo, simulada.
- Ranking real del juego: el leaderboard del detalle y el Salón siguen con `seededScores`.
- Puntuaciones o sesión en Supabase.
- Etiquetas del detalle (`TECLADO / TÁCTIL`, `RETRO 1985`): siguen fijas para todos los juegos.
- Renderizado HiDPI (`devicePixelRatio`) del canvas.
- Medidas antitrampa sobre la puntuación enviada.
- Tests automatizados.

---

## Data model

Nueva entrada en `GAMES` (`app/data.ts`), al final del array. Texto y cifras ficticias, como el resto del catálogo:

```ts
{
  id: "asteroides",
  title: "ASTEROIDS",
  short: "Rota, propulsa y dispara en un campo de asteroides.",
  long: "Tu nave vectorial flota en un espacio sin bordes: lo que sale por un lado entra por el otro. Cada roca destruida se parte en fragmentos más rápidos. Atrapa el cristal 3x para disparar en abanico durante cinco segundos.",
  cat: "SHOOTER",
  cover: "cover-asteroides",
  color: "cyan",
  best: 52300,
  plays: "8.7K",
}
```

Contrato común de motores (`games/types.ts`):

```ts
export interface GameStats {
  score: number;
  lives: number;
  level: number;
}

export interface GameCallbacks {
  /** Se llama al iniciar y cada vez que cambia score, lives o level. */
  onStats: (stats: GameStats) => void;
  /** Se llama una sola vez por partida, al perder la última vida. */
  onGameOver: (finalScore: number) => void;
}

export interface GameInstance {
  pause: () => void;
  resume: () => void;
  /** Nueva partida: score 0, 3 vidas, nivel 1. Queda en marcha (no pausada). */
  restart: () => void;
  /** Cancela requestAnimationFrame y quita todos los listeners. */
  destroy: () => void;
}

export type CreateGame = (
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
) => GameInstance;
```

Registro (`games/index.ts`):

```ts
export const GAME_ENGINES: Record<string, CreateGame> = {
  asteroides: createAsteroids,
};
export function getEngine(id: string): CreateGame | undefined;
```

Reglas del motor de Asteroids:

- Resolución interna fija 800×600 (atributos `width`/`height` del canvas). El CSS escala el canvas al 100% de `.crt-screen`.
- Constantes de juego idénticas a `game.js`: `RADII`, `SPEEDS`, `POINTS` (20/50/100), velocidad de bala 520, cooldown 0.2 s, `POWERUP_DROP_CHANCE = 0.15`, garantizado a las 5 destrucciones, uno por nivel, `POWERUP_DURATION = 5`, `POWERUP_TTL = 12`, `dt` máximo 0.05 s.
- Estados internos: `'playing' | 'dead' | 'gameover'`, más un flag `paused`. En pausa no se ejecuta `update`; se sigue dibujando el último frame. Al reanudar, el primer `dt` es 0.
- En `'gameover'` el motor deja de leer input de juego y no reinicia con `Espacio`. Solo `restart()` empieza otra partida.
- Paleta (constantes en el motor, mismos valores que `globals.css`): nave `#00f5ff`, asteroides `#ff006e`, balas `#f5ff00`, power-up y contador `3x` `#00ff88`, partículas del color del objeto destruido, llama del propulsor `#f5ff00`. Fondo `#000`. Brillo con `shadowBlur` ≤ 10.
- Input: listeners `keydown`/`keyup` en `window`, registrados al crear y quitados en `destroy()`. Se ignoran eventos cuyo `target` sea `input`, `textarea`, `select` o `contentEditable`. Para `ArrowLeft`, `ArrowRight`, `ArrowUp` y `Space` se llama `preventDefault()` (evita scroll y la activación del botón enfocado). Al pausar se vacía el estado de teclas.

---

## Estructura de archivos

```
games/
  types.ts                 # GameStats, GameCallbacks, GameInstance, CreateGame
  index.ts                 # GAME_ENGINES y getEngine(id)
  asteroides/
    entities.ts            # utilidades, constantes y clases Bullet, Asteroid, PowerUp, Ship, Particle
    engine.ts              # createAsteroids: estado, input, update, draw, loop y API
app/
  data.ts                  # (modificado) ficha asteroides
  globals.css              # (modificado) cover-asteroides y estilo del canvas en .crt-screen
  components/
    game-canvas.tsx        # nuevo: Client Component que monta el motor en un <canvas>
    game-player.tsx        # (modificado) usa GameCanvas si hay motor; atajos y auto-pausa
CLAUDE.md                  # (modificado) documenta games/ y el registro
```

---

## Implementation plan

Antes de escribir código, consultar en `node_modules/next/dist/docs/` la guía de Client Components y la de Cache Components (requisito de `AGENTS.md`). Diseñar la portada con `/frontend-design` (requisito de `CLAUDE.md`).

1. **Ficha en el catálogo.** Añadir la entrada `asteroides` a `GAMES` y la clase `cover-asteroides` en `globals.css`. La portada debe distinguirse de `cover-rocas`: contornos vectoriales poligonales y nave triangular en neón. Verificar: `/biblioteca` muestra la tarjeta ASTEROIDS, `/juegos/asteroides` muestra el detalle y `/juegos/asteroides/jugar` muestra aún la simulación.
2. **Contrato y registro.** Crear `games/types.ts` y `games/index.ts` con `GAME_ENGINES` vacío y `getEngine`. Verificar: `pnpm build` y `pnpm lint` pasan.
3. **Entidades.** Crear `games/asteroides/entities.ts` portando utilidades (`wrap`, `dist`, `rand`, `randInt`), constantes y las cinco clases. Cada `draw` recibe el `CanvasRenderingContext2D` como parámetro y usa la paleta neón. `Ship.update` recibe el estado de teclas como parámetro. Verificar: `pnpm build` y `pnpm lint` pasan.
4. **Motor.** Crear `games/asteroides/engine.ts` con `createAsteroids` según el Data model: estado, input, `update`, `draw` sin HUD ni overlay excepto el contador `3x`, loop con `requestAnimationFrame`, callbacks y la API `pause`/`resume`/`restart`/`destroy`. Registrarlo en `GAME_ENGINES`. Verificar: `pnpm build` y `pnpm lint` pasan.
5. **Canvas en el CRT.** Crear `app/components/game-canvas.tsx`: renderiza `<canvas width={800} height={600}>`, crea el motor en `useEffect` y llama `destroy()` en el cleanup. Recibe `paused` y aplica `pause`/`resume`; expone `restart` al padre. En `game-player.tsx`, si `getEngine(game.id)` existe, montar `GameCanvas` dentro de `.crt-screen` en lugar de `.game-arena`, desactivar el intervalo simulado y alimentar `run` con `onStats`. `onGameOver` abre el modal. FIN pausa el motor y abre el modal con la puntuación actual. JUGAR DE NUEVO llama `restart`. Añadir en `globals.css` el estilo del canvas (`display: block`, `width: 100%`, `height: 100%`). Verificar: se juega ASTEROIDS dentro del cuadro y el HUD se actualiza.
6. **Atajos y auto-pausa.** En `game-player.tsx`, `P` y `Escape` alternan la pausa mientras no hay modal abierto, y `visibilitychange` con `document.hidden` pone `paused` en `true`. Verificar: ambos funcionan en ASTEROIDS y en un juego simulado.
7. **Documentación.** En `CLAUDE.md`, describir `games/`, el contrato `CreateGame` y cómo registrar un motor en `GAME_ENGINES`. Actualizar la frase de "Proyecto" que dice que todo se simula.

---

## Acceptance criteria

- [x] `pnpm build` termina sin errores.
- [x] `pnpm lint` termina sin errores ni advertencias.
- [x] `/biblioteca` muestra la tarjeta ASTEROIDS con la portada `cover-asteroides`, y ROCKS sigue presente.
- [x] `/juegos/asteroides/jugar` dibuja el juego dentro de `.crt-screen`, que conserva scanlines y viñeta por encima del canvas.
- [x] `/juegos/rocas/jugar` y el resto de juegos siguen mostrando la simulación actual.
- [x] `←` `→` rotan la nave, `↑` la propulsa y `Espacio` dispara.
- [x] Pulsar `Espacio` o las flechas durante la partida no hace scroll en la página.
- [x] Destruir un asteroide grande, mediano y pequeño suma 20, 50 y 100 puntos, y el HUD de la plataforma lo refleja.
- [x] Al perder una vida, el contador de Vidas del HUD baja en uno y la nave reaparece parpadeando.
- [x] Al limpiar todos los asteroides, el Nivel del HUD sube en uno.
- [x] Recoger el power-up muestra `3x` con cuenta atrás en el canvas y dispara tres balas durante 5 s.
- [x] El canvas no muestra `SCORE`, `NIVEL`, iconos de vidas ni el texto `GAME OVER`.
- [x] Nave, asteroides, balas y power-up se dibujan en cian, magenta, amarillo y verde respectivamente.
- [x] PAUSA congela el juego y muestra `EN PAUSA`; REANUDAR continúa sin salto de posición.
- [x] `P` y `Escape` alternan la pausa.
- [x] Cambiar de pestaña y volver deja el juego en pausa.
- [x] Perder la última vida abre el modal `FIN DEL JUEGO` con la puntuación final.
- [x] FIN abre el modal con la puntuación actual y el juego queda detenido.
- [x] GUARDAR PUNTUACIÓN añade a `av_scores` una entrada con `game: "asteroides"` y la puntuación final.
- [x] Escribir las iniciales en el modal no mueve ni dispara la nave.
- [x] JUGAR DE NUEVO empieza una partida con puntuación 0, 3 vidas y nivel 01.
- [x] Salir con SALIR y volver a entrar no duplica la velocidad del juego ni deja listeners de teclado activos (en desarrollo, con el doble montaje de StrictMode, el juego corre a velocidad normal).
- [x] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/asteroides/jugar`.
- [x] `CLAUDE.md` documenta `games/`, `CreateGame` y `GAME_ENGINES`.

---

## Decisions

- **Sí:** nueva ficha `asteroides`. Decisión del usuario; ROCKS sigue como juego simulado.
- **No:** reutilizar o renombrar `rocas`. Cambiaría la URL y el texto menciona OVNIs que el juego no tiene.
- **Sí:** reutilizar el cuadro CRT de `/jugar`. Decisión del usuario: los juegos se muestran donde hoy está el demo. Ya es 4:3, igual que el canvas.
- **Sí:** portar `game.js` a un módulo TypeScript sin globals con API `pause`/`resume`/`restart`/`destroy`. Queda bajo TS y ESLint, y se limpia al navegar.
- **No:** iframe con el juego en `public/`. Obliga a usar `postMessage` y deja el código fuera de TS y ESLint.
- **No:** cargar `game.js` con `<Script>`. Sus globals y listeners se duplican al navegar entre páginas del App Router.
- **Sí:** carpeta `games/` en la raíz y registro `GAME_ENGINES`. Motor puro sin React, import `@/games/...`, escala a juegos futuros.
- **No:** `app/games/` ni `lib/games/`.
- **Sí:** separar `entities.ts` y `engine.ts`. Mantiene cada paso del plan en un tamaño revisable.
- **Sí:** HUD y modal de la plataforma; el motor solo informa por callbacks. Evita información duplicada.
- **No:** mantener el HUD del canvas a la vez.
- **Sí:** el contador `3x` queda en el canvas. Es información de partida que el HUD de la plataforma no tiene.
- **Sí:** paleta neón de la app. Encaja con el CRT; formas y lógica no cambian.
- **No:** leer los colores con `getComputedStyle`. Las constantes en el motor son más simples; se duplican cuatro valores de `globals.css`.
- **Sí:** mantener el power-up de triple disparo tal cual.
- **Sí:** solo teclado. Táctil va en su propia spec.
- **Sí:** `P`/`Escape` y auto-pausa por `visibilitychange`, en `GamePlayer` para todos los juegos. Mismo comportamiento en juegos reales y simulados.
- **Sí:** FIN termina sin confirmación y JUGAR DE NUEVO reinicia, como hoy.
- **No:** reinicio con `Espacio` dentro del canvas. Lo sustituye el modal de la plataforma.
- **Sí:** `preventDefault` en las teclas del juego e ignorar eventos desde campos de texto. Evita scroll, activar botones enfocados y mover la nave al escribir iniciales.
- **Sí:** ficha añadida al final de `GAMES`. No altera el orden actual del catálogo.
- **No:** renderizado HiDPI. El escalado CSS de 800×600 basta para esta versión.

---

## Risks

| Risk                                                                               | Mitigation                                                                                                        |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| StrictMode monta el efecto dos veces en desarrollo y deja dos loops activos        | `destroy()` cancela el `requestAnimationFrame` y quita listeners; el cleanup de `useEffect` siempre lo llama.     |
| Teclas "pegadas" si se suelta una flecha con la pestaña oculta o el juego en pausa | Vaciar el estado de teclas al pausar y en `blur`.                                                                 |
| `Espacio` activa el botón enfocado (PAUSA, FIN) a la vez que dispara               | `preventDefault()` en las teclas del juego.                                                                       |
| Salto grande de `dt` al reanudar tras una pausa larga                              | Primer `dt` tras reanudar es 0 y `dt` sigue limitado a 0.05 s.                                                    |
| Acceso a `window` o `canvas` durante el render en servidor (Cache Components)      | El motor solo se crea dentro de `useEffect` en un Client Component.                                               |
| Las capas `::before`/`::after` de `.crt-screen` dejan de cubrir el canvas          | Comprobar el orden de apilado; si hace falta, dar `z-index` a las capas o `position: relative` al canvas.         |
| La puntuación se guarda desde el cliente y se puede falsear                        | Aceptado: las puntuaciones siguen simuladas en `localStorage`. La validación llegará con la spec de puntuaciones. |

---

## What is **not** in this spec

- Controles táctiles.
- Sonido.
- Otros juegos del catálogo.
- Cambios en ROCKS.
- Ranking real y puntuaciones en Supabase.
- Etiquetas por juego en el detalle.
- Canvas HiDPI.
- Antitrampa.
- Tests automatizados.

Cada uno, si llega, va en su propia spec.
