import { z } from "zod";

export const PERFS = [
  "ultraBullet",
  "bullet",
  "blitz",
  "rapid",
  "classical",
  "correspondence",
  "chess960",
  "crazyhouse",
  "antichess",
  "atomic",
  "horde",
  "kingOfTheHill",
  "racingKings",
  "threeCheck",
] as const;

const Player = z.object({
  user: z.object({ name: z.string(), title: z.string().optional() }).optional(),
  aiLevel: z.number().optional(),
  rating: z.number().optional(),
  ratingDiff: z.number().optional(),
  analysis: z
    .object({
      inaccuracy: z.number(),
      mistake: z.number(),
      blunder: z.number(),
      accuracy: z.number().optional(),
    })
    .optional(),
});

export const Game = z.object({
  id: z.string(),
  rated: z.boolean(),
  variant: z.string(),
  speed: z.string(),
  createdAt: z.number(),
  status: z.string(),
  winner: z.enum(["white", "black"]).optional(),
  players: z.object({ white: Player, black: Player }),
  opening: z.object({ eco: z.string(), name: z.string() }).optional(),
  clock: z.object({ initial: z.number(), increment: z.number() }).optional(),
  /** Plies at which the middlegame and the endgame started. */
  division: z.object({ middle: z.number().optional(), end: z.number().optional() }).optional(),
  /** Hundredths of a second left after each move. */
  clocks: z.array(z.number()).optional(),
  initialFen: z.string().optional(),
  moves: z.string().optional(),
  analysis: z
    .array(
      z.object({
        eval: z.number().optional(),
        mate: z.number().optional(),
        variation: z.string().optional(),
        judgment: z.object({ name: z.string() }).optional(),
      }),
    )
    .optional(),
});

export type Game = z.output<typeof Game>;
export type Player = z.output<typeof Player>;

export function isOngoing(game: Game): boolean {
  return game.status === "created" || game.status === "started";
}

export function gameUrl(id: string): string {
  return `https://lichess.org/${id}`;
}

/** Finds the 8-character game ID in an ID or a lichess.org link. */
export function parseGameId(text: string): string | undefined {
  // Links to a player's own side of a game carry a 12-character ID.
  return /^(?:(?:https?:\/\/)?lichess\.org\/)?(\w{8})(?:\w{4})?(?:[/?#].*)?$/.exec(
    text.trim(),
  )?.[1];
}

export function sideOf(game: Game, username: string): "white" | "black" | undefined {
  const matches = (player: Player) => player.user?.name.toLowerCase() === username.toLowerCase();
  if (matches(game.players.white)) return "white";
  return matches(game.players.black) ? "black" : undefined;
}

export function describePlayer({ user, aiLevel, rating }: Player): string {
  if (aiLevel !== undefined) return `Stockfish level ${aiLevel}`;
  if (!user) return "Anonymous";
  const name = user.title ? `${user.title} ${user.name}` : user.name;
  return rating === undefined ? name : `${name} (${rating})`;
}

export function result(game: Game): string {
  if (isOngoing(game)) return "*";
  if (game.winner) return game.winner === "white" ? "1-0" : "0-1";
  // Aborted games have no result either.
  return ["aborted", "noStart", "unknownFinish"].includes(game.status) ? "*" : "1/2-1/2";
}

/** The facts worth listing about a game, in a form that costs few tokens. */
export function summarize(game: Game) {
  return {
    id: game.id,
    url: gameUrl(game.id),
    playedAt: new Date(game.createdAt).toISOString(),
    speed: game.speed,
    variant: game.variant === "standard" ? undefined : game.variant,
    timeControl: game.clock && `${game.clock.initial / 60}+${game.clock.increment}`,
    rated: game.rated,
    white: describePlayer(game.players.white),
    black: describePlayer(game.players.black),
    result: result(game),
    status: game.status,
    opening: game.opening && `${game.opening.eco} ${game.opening.name}`,
  };
}
