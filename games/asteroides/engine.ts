// Motor de Asteroids (port de references/started-games/02-asteroids/game.js).
// Sin HUD ni overlay en el canvas: score, vidas y nivel se informan por callbacks
// y la plataforma los muestra. Solo el contador del power-up 3x se dibuja aquí.
import type { CreateGame, GameStats } from "../types";
import {
  Asteroid,
  Bullet,
  COLORS,
  H,
  MAX_DT,
  POINTS,
  POWERUP_DROP_CHANCE,
  POWERUP_DURATION,
  POWERUP_GUARANTEED_KILLS,
  Particle,
  PowerUp,
  Ship,
  W,
  dist,
  rand,
  type Keys,
} from "./entities";
type State = "playing" | "dead" | "gameover";
/** Teclas del juego: se les hace preventDefault (evita scroll y activar botones enfocados). */
const GAME_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "Space"]);
const SAFE_DIST = 130;
const RESPAWN_DELAY = 2;
function isTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}
export const createAsteroids: CreateGame = (canvas, callbacks) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Asteroids: el canvas no tiene contexto 2D");
  canvas.width = W;
  canvas.height = H;
  // ── Estado ──────────────────────────────────────────────────────────────────
  let ship = new Ship();
  let bullets: Bullet[] = [];
  let asteroids: Asteroid[] = [];
  let particles: Particle[] = [];
  let powerUps: PowerUp[] = [];
  let score = 0;
  let lives = 3;
  let level = 1;
  let state: State = "playing";
  let deadTimer = 0;
  let powerUpSpawned = false;
  let killsSinceSpawn = 0;
  let paused = false;
  let lastTime: number | null = null;
  let rafId = 0;
  let lastStats: GameStats | null = null;
  // ── Input ───────────────────────────────────────────────────────────────────
  let keys: Keys = {};
  let justPressed: Keys = {};
  function clearKeys() {
    keys = {};
    justPressed = {};
  }
  function pressed(code: string) {
    const val = justPressed[code];
    justPressed[code] = false;
    return val;
  }
  function onKeyDown(e: KeyboardEvent) {
    if (isTextTarget(e.target)) return;
    // En pausa o en gameover el motor no lee input de juego.
    if (paused || state === "gameover") return;
    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    if (!keys[e.code]) justPressed[e.code] = true;
    keys[e.code] = true;
  }
  function onKeyUp(e: KeyboardEvent) {
    if (isTextTarget(e.target)) return;
    if (!GAME_KEYS.has(e.code)) return;
    keys[e.code] = false;
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", clearKeys);
  // ── Stats ───────────────────────────────────────────────────────────────────
  function emitStats() {
    if (
      lastStats &&
      lastStats.score === score &&
      lastStats.lives === lives &&
      lastStats.level === level
    )
      return;
    lastStats = { score, lives, level };
    callbacks.onStats(lastStats);
  }
  // ── Lógica (igual que game.js) ──────────────────────────────────────────────
  function spawnAsteroids(count: number) {
    for (let i = 0; i < count; i++) {
      let x: number;
      let y: number;
      do {
        x = rand(0, W);
        y = rand(0, H);
      } while (Math.hypot(x - W / 2, y - H / 2) < SAFE_DIST);
      asteroids.push(new Asteroid(x, y, 3));
    }
  }
  function initGame() {
    ship = new Ship();
    bullets = [];
    asteroids = [];
    particles = [];
    powerUps = [];
    powerUpSpawned = false;
    killsSinceSpawn = 0;
    score = 0;
    lives = 3;
    level = 1;
    state = "playing";
    spawnAsteroids(4);
  }
  function nextLevel() {
    level++;
    bullets = [];
    particles = [];
    powerUps = [];
    powerUpSpawned = false;
    killsSinceSpawn = 0;
    ship.reset();
    spawnAsteroids(3 + level);
  }
  function explode(x: number, y: number, count: number, color: string) {
    for (let i = 0; i < count; i++) particles.push(new Particle(x, y, color));
  }
  function killShip() {
    explode(ship.x, ship.y, 14, COLORS.ship);
    ship.dead = true;
    lives--;
    if (lives <= 0) {
      state = "gameover";
      clearKeys();
      emitStats();
      callbacks.onGameOver(score);
    } else {
      state = "dead";
      deadTimer = RESPAWN_DELAY;
    }
  }
  function updateParticles(dt: number) {
    particles.forEach((p) => p.update(dt));
    particles = particles.filter((p) => !p.dead);
  }
  function update(dt: number) {
    if (state === "gameover") {
      // Sin reinicio con Espacio: solo restart() empieza otra partida.
      updateParticles(dt);
      return;
    }
    if (state === "dead") {
      deadTimer -= dt;
      updateParticles(dt);
      asteroids.forEach((a) => a.update(dt));
      if (deadTimer <= 0) {
        state = "playing";
        ship.reset();
      }
      return;
    }
    // Disparar
    if (pressed("Space")) bullets.push(...ship.tryShoot());
    ship.update(dt, keys);
    bullets.forEach((b) => b.update(dt));
    asteroids.forEach((a) => a.update(dt));
    particles.forEach((p) => p.update(dt));
    powerUps.forEach((p) => p.update(dt));
    bullets = bullets.filter((b) => !b.dead);
    particles = particles.filter((p) => !p.dead);
    powerUps = powerUps.filter((p) => !p.dead);
    for (const p of powerUps) {
      if (!p.dead && dist(ship, p) < ship.radius + p.radius) {
        p.dead = true;
        ship.tripleShot = POWERUP_DURATION;
      }
    }
    // Bala vs asteroide
    const newAsteroids: Asteroid[] = [];
    for (const b of bullets) {
      for (const a of asteroids) {
        if (!a.dead && !b.dead && dist(b, a) < a.radius) {
          b.dead = true;
          a.dead = true;
          score += POINTS[a.size];
          explode(a.x, a.y, a.size * 5, COLORS.asteroid);
          newAsteroids.push(...a.split());
          if (!powerUpSpawned) {
            killsSinceSpawn++;
            const guaranteed = killsSinceSpawn >= POWERUP_GUARANTEED_KILLS;
            if (guaranteed || Math.random() < POWERUP_DROP_CHANCE) {
              powerUps.push(new PowerUp(a.x, a.y));
              powerUpSpawned = true;
            }
          }
        }
      }
    }
    asteroids = asteroids.filter((a) => !a.dead).concat(newAsteroids);
    bullets = bullets.filter((b) => !b.dead);
    // Nave vs asteroide
    if (ship.invincible <= 0) {
      for (const a of asteroids) {
        if (dist(ship, a) < ship.radius + a.radius * 0.82) {
          killShip();
          break;
        }
      }
    }
    // Nivel completado
    if (asteroids.length === 0) nextLevel();
  }
  // ── Draw ────────────────────────────────────────────────────────────────────
  function drawTripleShot(c: CanvasRenderingContext2D) {
    if (ship.tripleShot <= 0) return;
    c.save();
    c.shadowColor = COLORS.powerUp;
    c.shadowBlur = 8;
    c.fillStyle = COLORS.powerUp;
    c.font = "15px monospace";
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    c.fillText(`3x  ${ship.tripleShot.toFixed(1)}s`, 14, 26);
    c.restore();
  }
  function draw(c: CanvasRenderingContext2D) {
    c.fillStyle = COLORS.background;
    c.fillRect(0, 0, W, H);
    particles.forEach((p) => p.draw(c));
    asteroids.forEach((a) => a.draw(c));
    powerUps.forEach((p) => p.draw(c));
    bullets.forEach((b) => b.draw(c));
    ship.draw(c);
    drawTripleShot(c);
  }
  // ── Loop ────────────────────────────────────────────────────────────────────
  function frame(ts: number) {
    rafId = requestAnimationFrame(frame);
    // En pausa no hay update ni redibujo: el canvas conserva el último frame.
    if (paused) return;
    const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, MAX_DT);
    lastTime = ts;
    update(dt);
    if (ctx) draw(ctx);
    emitStats();
  }
  initGame();
  emitStats();
  rafId = requestAnimationFrame(frame);
  // ── API ─────────────────────────────────────────────────────────────────────
  return {
    pause() {
      paused = true;
      clearKeys();
    },
    resume() {
      if (!paused) return;
      paused = false;
      lastTime = null; // primer dt tras reanudar = 0
    },
    restart() {
      clearKeys();
      initGame();
      paused = false;
      lastTime = null;
      emitStats();
    },
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearKeys);
      clearKeys();
    },
  };
};
