// Registro de motores: id del juego en GAMES (app/data.ts) -> función que crea el motor.
// Los juegos sin motor registrado siguen con la simulación de GamePlayer.
import { createAsteroids } from "./asteroides/engine";
import type { CreateGame } from "./types";
export const GAME_ENGINES: Record<string, CreateGame> = {
  asteroides: createAsteroids,
};
export function getEngine(id: string): CreateGame | undefined {
  return Object.hasOwn(GAME_ENGINES, id) ? GAME_ENGINES[id] : undefined;
}
