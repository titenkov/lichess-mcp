import { z } from "zod";
import type { LichessClient } from "../../lichess/client.ts";
import {
  Game,
  gameUrl,
  isOngoing,
  PERFS,
  type Player,
  parseGameId,
  summarize,
} from "../../lichess/game.ts";
import { path } from "../../lichess/path.ts";
import { defineTool, optionalUsername, resolveUsername, ToolError } from "../tool.ts";

const OngoingGames = z.object({
  nowPlaying: z.array(
    z.object({
      gameId: z.string(),
      color: z.enum(["white", "black"]),
      fen: z.string(),
      isMyTurn: z.boolean(),
      lastMove: z.string().optional(),
      opponent: z.object({ username: z.string(), rating: z.number().optional() }),
      rated: z.boolean(),
      secondsLeft: z.number().optional(),
      speed: z.string(),
    }),
  ),
});

export const gameId = z.string().describe("Game ID or lichess.org link");

/** Reads a game ID given by the model, or explains what is wrong with it. */
export function requireGameId(text: string): string {
  const id = parseGameId(text);
  if (!id) throw new ToolError(`"${text}" is not a Lichess game ID or link.`);
  return id;
}

export function fetchOngoingGames(lichess: LichessClient) {
  return lichess.json("/api/account/playing", OngoingGames, { nb: 50 });
}

const listGames = defineTool({
  name: "list_games",
  title: "List games",
  description:
    "List a player's finished games, most recent first, with result, opening and accuracy where Lichess has analysed the game.",
  access: "read",
  input: z.object({
    username: optionalUsername,
    max: z.int().min(1).max(100).default(20).describe("How many games to list"),
    since: z.iso.date().optional().describe("Played on or after this day, YYYY-MM-DD"),
    until: z.iso.date().optional().describe("Played before this day, YYYY-MM-DD"),
    perf: z.enum(PERFS).optional().describe("Time control or variant"),
    color: z.enum(["white", "black"]).optional().describe("Side the player had"),
    opponent: z.string().optional().describe("Only games against this player"),
    rated: z.boolean().optional(),
    analysed: z.boolean().optional().describe("Only games with (or without) computer analysis"),
  }),
  async run({ username, since, until, perf, opponent, ...filters }, context) {
    const name = await resolveUsername(username, context);
    const games = await context.lichess.ndjson(path`/api/games/user/${name}`, Game, filters.max, {
      ...filters,
      since: since && Date.parse(since),
      until: until && Date.parse(until),
      perfType: perf,
      vs: opponent,
      moves: false,
      opening: true,
      accuracy: true,
    });
    return {
      username: name,
      games: games.map((game) => {
        const side = sideOf(game, name);
        return {
          ...summarize(game),
          outcome: side && outcome(game, side),
          accuracy: side && game.players[side].analysis?.accuracy,
        };
      }),
    };
  },
});

const getGame = defineTool({
  name: "get_game",
  title: "Get game",
  description:
    "Get one game as PGN, with clock times and computer evaluations where available. Ongoing games lag three moves behind.",
  access: "read",
  input: z.object({ game: gameId }),
  run: ({ game }, { lichess }) =>
    lichess.pgn(path`/game/export/${requireGameId(game)}`, {
      clocks: true,
      evals: true,
      opening: true,
    }),
});

const listOngoingGames = defineTool({
  name: "list_ongoing_games",
  title: "List ongoing games",
  description: "List the connected account's games in progress, the most urgent first.",
  access: "read",
  input: z.object({}),
  async run(_, { lichess }) {
    const { nowPlaying } = await fetchOngoingGames(lichess);
    return {
      games: nowPlaying.map(({ gameId, opponent, ...game }) => ({
        id: gameId,
        url: gameUrl(gameId),
        opponent: opponent.username,
        opponentRating: opponent.rating,
        ...game,
      })),
    };
  },
});

const importGame = defineTool({
  name: "import_game",
  title: "Import game",
  description:
    "Import a game from PGN into Lichess and get its link. Imported games can be opened by anyone who has the link.",
  access: "write",
  input: z.object({ pgn: z.string().min(1).describe("PGN of a single game") }),
  run: ({ pgn }, { lichess }) =>
    lichess.post("/api/import", z.object({ id: z.string(), url: z.string() }), { pgn }),
});

export const gameTools = [listGames, getGame, listOngoingGames, importGame];

function sideOf(game: Game, username: string): "white" | "black" | undefined {
  const matches = (player: Player) => player.user?.name.toLowerCase() === username.toLowerCase();
  if (matches(game.players.white)) return "white";
  return matches(game.players.black) ? "black" : undefined;
}

function outcome(game: Game, side: "white" | "black"): string {
  if (isOngoing(game)) return "ongoing";
  if (game.winner) return game.winner === side ? "won" : "lost";
  return summarize(game).result === "*" ? "none" : "drawn";
}
