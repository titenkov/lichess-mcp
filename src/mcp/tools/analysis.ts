import { z } from "zod";
import { formatScore, type Judgment, type Score } from "../../chess/evaluation.ts";
import {
  countPieces,
  createPosition,
  lineToSan,
  type Position,
  toBoard,
  toFen,
} from "../../chess/position.ts";
import { finalScore, type PositionEvaluation, replay, reviewGame } from "../../chess/review.ts";
import type { Engine } from "../../engine/engine.ts";
import type { LichessClient } from "../../lichess/client.ts";
import { LichessError } from "../../lichess/errors.ts";
import { Game, isOngoing, summarize } from "../../lichess/game.ts";
import { path } from "../../lichess/path.ts";
import { defineTool, type ToolContext, ToolError } from "../tool.ts";
import { fetchOngoingGames, gameId, requireGameId } from "./games.ts";

/** What Lichess assumes the starting position is worth. */
const START_SCORE: Score = { cp: 15 };
const TABLEBASE_PIECES = 7;
const POSITION_TIME_MS = 2_000;
const GAME_TIME_MS = 20_000;

const CloudEval = z.object({
  depth: z.number(),
  pvs: z.array(
    z.object({ moves: z.string(), cp: z.number().optional(), mate: z.number().optional() }),
  ),
});

const Category = z.enum([
  "win",
  "syzygy-win",
  "maybe-win",
  "cursed-win",
  "draw",
  "blessed-loss",
  "maybe-loss",
  "syzygy-loss",
  "loss",
  "unknown",
]);
type Category = z.output<typeof Category>;

const Tablebase = z.object({
  category: Category,
  dtm: z.number().nullish(),
  moves: z.array(z.object({ san: z.string(), category: Category, dtm: z.number().nullish() })),
});

const Explorer = z.object({
  white: z.number(),
  draws: z.number(),
  black: z.number(),
  opening: z.object({ eco: z.string(), name: z.string() }).nullish(),
  moves: z.array(
    z.object({
      san: z.string(),
      averageRating: z.number().nullish(),
      white: z.number(),
      draws: z.number(),
      black: z.number(),
    }),
  ),
});

const positionInput = {
  fen: z.string().optional().describe("Position as FEN. Leave out for the starting position."),
  moves: z
    .array(z.string())
    .max(600)
    .default([])
    .describe('Moves to play from there first, as SAN or UCI, e.g. ["e4", "c5"]'),
};

const evaluatePosition = defineTool({
  name: "evaluate_position",
  title: "Evaluate position",
  description:
    "Evaluate a standard chess position and get the best lines. Uses the endgame tablebase for up to 7 pieces, then the Lichess cloud, then a local Stockfish if there is one.",
  access: "read",
  input: z.object({
    ...positionInput,
    lines: z.int().min(1).max(5).default(3).describe("How many candidate moves to show"),
  }),
  async run({ fen, moves, lines }, context) {
    const position = createPosition(fen, moves);
    const about = {
      fen: toFen(position),
      turn: position.turn,
      url: `https://lichess.org/analysis/${toFen(position).replaceAll(" ", "_")}`,
    };

    const final = finalScore(position);
    if (final) return { ...about, result: "mate" in final ? "checkmate" : "draw" };

    await refuseOngoing(position, context);

    const evaluation =
      (await fromTablebase(position, lines, context.lichess)) ??
      (await fromCloud(position, lines, context.lichess)) ??
      (await fromEngine(position, lines, context.engine));
    if (!evaluation) {
      throw new ToolError(
        `Lichess has no stored evaluation for this position. Open ${about.url} to analyse it in the browser, or run lichess-mcp locally, where it comes with Stockfish.`,
      );
    }
    return { ...about, ...evaluation };
  },
});

const exploreOpenings = defineTool({
  name: "explore_openings",
  title: "Explore openings",
  description:
    "See which moves were played in a position and how they scored, among master games or all rated Lichess games.",
  access: "read",
  input: z.object({
    ...positionInput,
    database: z.enum(["masters", "lichess"]).default("masters"),
    speeds: z
      .array(z.enum(["ultraBullet", "bullet", "blitz", "rapid", "classical", "correspondence"]))
      .optional()
      .describe("Only for the lichess database"),
    ratings: z
      .array(z.enum(["0", "1000", "1200", "1400", "1600", "1800", "2000", "2200", "2500"]))
      .optional()
      .describe("Rating groups by lower bound. Only for the lichess database"),
  }),
  async run({ fen, moves, database, speeds, ratings }, context) {
    const position = createPosition(fen, moves);
    await refuseOngoing(position, context);

    const query = { fen: toFen(position), moves: 12, topGames: 0 };
    const explored = await context.lichess.explorer(
      `/${database}`,
      Explorer,
      database === "masters"
        ? query
        : {
            ...query,
            recentGames: 0,
            speeds: speeds?.join(","),
            ratings: ratings?.join(","),
          },
    );
    return {
      fen: query.fen,
      opening: explored.opening ? `${explored.opening.eco} ${explored.opening.name}` : undefined,
      ...share(explored),
      moves: explored.moves.map((move) => ({
        move: move.san,
        ...share(move),
        averageRating: move.averageRating ?? undefined,
      })),
    };
  },
});

const analyzeGame = defineTool({
  name: "analyze_game",
  title: "Analyze game",
  description:
    "Review a finished game: accuracy of both players and every inaccuracy, mistake and blunder with a better line. Uses the computer analysis stored on Lichess, or a local Stockfish if there is none.",
  access: "read",
  input: z.object({ game: gameId }),
  async run({ game: reference }, { lichess, engine }) {
    const game = await lichess.json(path`/game/export/${requireGameId(reference)}`, Game, {
      evals: true,
      accuracy: true,
      opening: true,
      clocks: false,
    });
    if (isOngoing(game)) throw new ToolError("This game is still being played.");
    if (game.variant !== "standard" && game.variant !== "fromPosition") {
      throw new ToolError(`Only standard chess can be analysed, and this game is ${game.variant}.`);
    }

    const moves = game.moves ? game.moves.split(" ") : [];
    const positions = replay(moves, game.initialFen);
    const { source, evaluations } = await evaluateGame(game, positions, engine);
    const review = reviewGame(positions, moves, evaluations);
    return {
      ...summarize(game),
      source,
      accuracy: { white: review.white, black: review.black },
      keyMoments: review.keyMoments,
    };
  },
});

export const analysisTools = [analyzeGame, evaluatePosition, exploreOpenings];

/** Help during a game is cheating, so a position on one of the account's boards is off limits. */
async function refuseOngoing(position: Position, { lichess }: ToolContext): Promise<void> {
  if (!lichess.authenticated) return;
  const board = toBoard(position);
  const { nowPlaying } = await fetchOngoingGames(lichess);
  if (nowPlaying.some((game) => game.fen.split(" ")[0] === board)) {
    throw new ToolError(
      "This position is on the board in one of your ongoing games. Getting help with it would break the Lichess fair play rules.",
    );
  }
}

async function fromTablebase(position: Position, lines: number, lichess: LichessClient) {
  if (countPieces(position) > TABLEBASE_PIECES || position.castles.castlingRights.nonEmpty()) {
    return undefined;
  }
  const { category, dtm, moves } = await lichess.tablebase("/standard", Tablebase, {
    fen: toFen(position),
  });
  if (category === "unknown") return undefined;
  return {
    source: "endgame tablebase",
    /** For the side to move. */
    result: category,
    pliesToMate: dtm == null ? undefined : Math.abs(dtm),
    // Best first. A move's category is about the opponent, who is then to move.
    moves: moves.slice(0, lines).map((move) => ({
      move: move.san,
      result: opposite(move.category),
      pliesToMate: move.dtm == null ? undefined : Math.abs(move.dtm),
    })),
  };
}

function opposite(category: Category): Category {
  const opposites: Partial<Record<Category, Category>> = {
    "cursed-win": "blessed-loss",
    "blessed-loss": "cursed-win",
  };
  const swapped = category.replace(/win|loss/, (word) => (word === "win" ? "loss" : "win"));
  return opposites[category] ?? Category.parse(swapped);
}

async function fromCloud(position: Position, lines: number, lichess: LichessClient) {
  try {
    const { depth, pvs } = await lichess.json("/api/cloud-eval", CloudEval, {
      fen: toFen(position),
      multiPv: lines,
    });
    return describe("Lichess cloud", position, {
      depth,
      lines: pvs.map((pv) => ({ score: toScore(pv), moves: pv.moves.split(" ") })),
    });
  } catch (error) {
    if (error instanceof LichessError && error.kind === "not_found") return undefined;
    throw error;
  }
}

async function fromEngine(position: Position, lines: number, engine: Engine | undefined) {
  if (!engine) return undefined;
  const analysis = await engine.analyse(toFen(position), { timeMs: POSITION_TIME_MS, lines });
  return describe(engine.name, position, analysis);
}

function describe(
  source: string,
  position: Position,
  { depth, lines }: { depth: number; lines: { score: Score; moves: string[] }[] },
) {
  return {
    source,
    depth,
    lines: lines.map(({ score, moves }) => ({
      evaluation: formatScore(score),
      line: lineToSan(position, moves).slice(0, 10).join(" "),
    })),
  };
}

async function evaluateGame(
  game: Game,
  positions: readonly Position[],
  engine: Engine | undefined,
): Promise<{ source: string; evaluations: PositionEvaluation[] }> {
  if (game.analysis) {
    return { source: "Lichess", evaluations: fromStoredAnalysis(game.analysis, positions) };
  }
  if (!engine) {
    throw new ToolError(
      `Lichess has no computer analysis of this game yet. Open ${summarize(game).url}, request one there and try again. When run locally, lichess-mcp can do it with its own Stockfish.`,
    );
  }

  const timeMs = Math.round(Math.min(200, Math.max(50, GAME_TIME_MS / positions.length)));
  const evaluations: PositionEvaluation[] = [];
  for (const position of positions) {
    const final = finalScore(position);
    if (final) {
      evaluations.push({ score: final });
      continue;
    }
    const { lines } = await engine.analyse(toFen(position), { timeMs });
    const [best] = lines;
    if (!best) throw new Error(`${engine.name} returned no line for ${toFen(position)}`);
    evaluations.push({ score: best.score, bestLine: lineToSan(position, best.moves) });
  }
  return { source: engine.name, evaluations };
}

/**
 * Lichess stores an entry per move: the evaluation after it, plus a verdict and a better line when
 * it was bad. Those two are about the position before the move.
 */
function fromStoredAnalysis(
  analysis: NonNullable<Game["analysis"]>,
  positions: readonly Position[],
): PositionEvaluation[] {
  const scores: Score[] = [START_SCORE];
  for (const [index, entry] of analysis.entries()) {
    const position = positions[index + 1];
    if (!position) break;
    scores.push(finalScore(position) ?? toScore(entry));
  }
  // The analysis leaves out a final checkmate.
  const last = positions[scores.length];
  const final = last && finalScore(last);
  if (final) scores.push(final);

  return scores.map((score, ply) => ({
    score,
    bestLine: analysis[ply]?.variation?.split(" "),
    judgment: toJudgment(analysis[ply]?.judgment?.name),
  }));
}

function toScore({ mate, cp, eval: evaluation }: { mate?: number; cp?: number; eval?: number }) {
  return mate === undefined ? { cp: cp ?? evaluation ?? 0 } : { mate };
}

function toJudgment(name: string | undefined): Judgment | null {
  const judgments: readonly Judgment[] = ["inaccuracy", "mistake", "blunder"];
  return judgments.find((judgment) => judgment === name?.toLowerCase()) ?? null;
}

function share({ white, draws, black }: { white: number; draws: number; black: number }) {
  const games = white + draws + black;
  const percent = (part: number) => (games === 0 ? 0 : Math.round((1000 * part) / games) / 10);
  return { games, whiteWins: percent(white), draws: percent(draws), blackWins: percent(black) };
}
