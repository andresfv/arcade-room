// Contrato común de los motores de juego (ver specs/04-juego-asteroides.md).
// Un motor es código puro sin React: recibe un canvas y unos callbacks y devuelve su API.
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
