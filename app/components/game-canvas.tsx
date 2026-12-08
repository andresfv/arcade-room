"use client";
import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  type Ref,
} from "react";
import type { CreateGame, GameInstance, GameStats } from "@/games/types";
export interface GameCanvasHandle {
  restart: () => void;
}
interface GameCanvasProps {
  createGame: CreateGame;
  paused: boolean;
  onStats: (stats: GameStats) => void;
  onGameOver: (finalScore: number) => void;
  title: string;
  ref?: Ref<GameCanvasHandle>;
}
// Monta un motor de games/ en un <canvas> de 800×600. El motor solo se crea en useEffect
// (nunca en el render en servidor) y se destruye en el cleanup, también en el doble montaje de StrictMode.
export function GameCanvas({
  createGame,
  paused,
  onStats,
  onGameOver,
  title,
  ref,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameInstance | null>(null);
  const handleStats = useEffectEvent((stats: GameStats) => onStats(stats));
  const handleGameOver = useEffectEvent((score: number) => onGameOver(score));
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = createGame(canvas, {
      onStats: (stats) => handleStats(stats),
      onGameOver: (score) => handleGameOver(score),
    });
    gameRef.current = game;
    return () => {
      game.destroy();
      gameRef.current = null;
    };
  }, [createGame]);
  useEffect(() => {
    if (paused) gameRef.current?.pause();
    else gameRef.current?.resume();
  }, [paused, createGame]);
  useImperativeHandle(
    ref,
    () => ({ restart: () => gameRef.current?.restart() }),
    [],
  );
  return (
    <canvas
      ref={canvasRef}
      width={800}
      height={600}
      role="img"
      aria-label={`Partida de ${title}`}
    />
  );
}
