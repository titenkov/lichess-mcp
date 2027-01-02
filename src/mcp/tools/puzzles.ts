import { parsePgn } from "chessops/pgn";
import { z } from "zod";
import { createPosition, lineToSan, type Position, toFen } from "../../chess/position.ts";
import { replay } from "../../chess/review.ts";
import { path } from "../../lichess/path.ts";
import { defineTool, ToolError } from "../tool.ts";

const PuzzlePerformance = z.object({
  firstWins: z.number(),
  nb: z.number(),
  performance: z.number(),
  puzzleRatingAvg: z.number(),
  replayWins: z.number(),
});

const PuzzleAndGame = z.object({
  game: z.object({ pgn: z.string() }),
  puzzle: z.object({
    id: z.string(),
    initialPly: z.number(),
    plays: z.number(),
    rating: z.number(),
    fen: z.string().optional(),
    lastMove: z.string().optional(),
    solution: z.array(z.string()),
    themes: z.array(z.string()),
  }),
});

const PuzzleDashboard = z.object({
  days: z.number(),
  global: PuzzlePerformance,
  themes: z.record(z.string(), z.object({ results: PuzzlePerformance, theme: z.string() })),
});

const getPuzzle = defineTool({
  name: "get_puzzle",
  title: "Get puzzle",
  description:
    "Get a Lichess puzzle to solve: today's daily puzzle, one by ID or a new one matched to the connected account. The solution and themes stay hidden until reveal is true; only reveal after the user has answered.",
  access: "read",
  input: z.object({
    puzzle: z
      .string()
      .optional()
      .describe("Puzzle ID or lichess.org/training link. Leave out for the daily puzzle."),
    fresh: z
      .boolean()
      .default(false)
      .describe("Get a new puzzle matched to the connected account instead of the daily puzzle"),
    theme: z.string().optional().describe("Theme or opening to filter a fresh puzzle"),
    difficulty: z
      .enum(["easiest", "easier", "normal", "harder", "hardest"])
      .optional()
      .describe("Difficulty of a fresh puzzle"),
    color: z.enum(["white", "black"]).optional().describe("Colour to play in a fresh puzzle"),
    reveal: z.boolean().default(false).describe("Show the solution and themes"),
  }),
  async run({ puzzle, fresh, theme, difficulty, color, reveal }, { lichess }) {
    if (puzzle && fresh) {
      throw new ToolError("Give a puzzle ID or ask for a fresh puzzle, not both.");
    }
    const data = puzzle
      ? await lichess.json(path`/api/puzzle/${parsePuzzleId(puzzle)}`, PuzzleAndGame)
      : fresh
        ? await lichess.json("/api/puzzle/next", PuzzleAndGame, {
            angle: theme,
            difficulty,
            color,
          })
        : await lichess.json("/api/puzzle/daily", PuzzleAndGame);
    const position = positionOf(data);
    return {
      id: data.puzzle.id,
      url: `https://lichess.org/training/${data.puzzle.id}`,
      rating: data.puzzle.rating,
      plays: data.puzzle.plays,
      fen: toFen(position),
      turn: position.turn,
      ...(data.puzzle.lastMove ? { lastMove: data.puzzle.lastMove } : {}),
      ...(reveal
        ? {
            themes: data.puzzle.themes,
            solution: lineToSan(position, data.puzzle.solution),
          }
        : {}),
    };
  },
});

const getPuzzleDashboard = defineTool({
  name: "get_puzzle_dashboard",
  title: "Get puzzle dashboard",
  description:
    "Get the connected account's puzzle results over recent days: overall performance and results by theme.",
  access: "read",
  input: z.object({
    days: z.int().min(1).max(365).default(30).describe("How many days to look back"),
  }),
  async run({ days }, { lichess }) {
    const dashboard = await lichess.json(
      path`/api/puzzle/dashboard/${String(days)}`,
      PuzzleDashboard,
    );
    return {
      days: dashboard.days,
      overall: dashboard.global,
      themes: Object.values(dashboard.themes)
        .map(({ theme, results }) => ({ theme, ...results }))
        .sort((a, b) => b.nb - a.nb),
    };
  },
});

export const puzzleTools = [getPuzzle, getPuzzleDashboard];

/** Reads a puzzle ID from an ID or a lichess.org/training link. */
export function parsePuzzleId(text: string): string {
  const [, id] =
    /^(?:(?:https?:\/\/)?lichess\.org\/training\/)?(\w{5})(?:[/?#].*)?$/.exec(text.trim()) ?? [];
  if (!id) throw new ToolError(`"${text}" is not a Lichess puzzle ID or link.`);
  return id;
}

function positionOf({ game, puzzle }: z.output<typeof PuzzleAndGame>): Position {
  if (puzzle.fen) return createPosition(puzzle.fen);
  const [parsed] = parsePgn(game.pgn);
  const moves = [...(parsed?.moves.mainline() ?? [])].map((node) => node.san);
  const position = replay(moves, parsed?.headers.get("FEN"))[puzzle.initialPly];
  if (!position) throw new ToolError("Lichess did not send the position of this puzzle.");
  return position;
}
