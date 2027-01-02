import { z } from "zod";
import { formatScore } from "../../chess/evaluation.ts";
import { toLessonPgn } from "../../chess/lesson.ts";
import { moveNumber, type Position, toFen } from "../../chess/position.ts";
import { findMistakes, type Mistake, replay } from "../../chess/review.ts";
import { type Theme, themeOf } from "../../chess/theme.ts";
import type { Engine } from "../../engine/engine.ts";
import { describePlayer, Game, gameUrl, isOngoing, PERFS, sideOf } from "../../lichess/game.ts";
import { path } from "../../lichess/path.ts";
import { evaluateGame } from "../evaluate-game.ts";
import { defineTool, optionalUsername, resolveUsername, ToolError } from "../tool.ts";
import { requireStudyId, studyUrl } from "./studies.ts";

/** Clients give up on a tool after a minute, so the engine doesn't start on a game after this. */
const ENGINE_BUDGET_MS = 25_000;
/** Finding clear mistakes in many games takes less precision than reviewing one. */
const GAME_TIME_MS = 3_000;
const LINE_LENGTH = 6;
const MATE_LENGTH = 9;
/** Below this share of the starting time a player counts as short of time. */
const LOW_ON_TIME = 0.1;

type Phase = "opening" | "middlegame" | "endgame";

interface FoundMistake extends Mistake {
  game: Game;
  side: "white" | "black";
  position: Position;
  played: string;
  phase: Phase;
  theme: Theme;
  secondsLeft: number | undefined;
}

const findMistakesTool = defineTool({
  name: "find_mistakes",
  title: "Find mistakes",
  description:
    "Go through a player's recent finished games, find out where they go wrong (phase, kind of mistake, opening, time trouble) and get their costliest mistakes as exercises. Uses games Lichess has analysed plus, if there is one, a local Stockfish for the others.",
  access: "read",
  input: z.object({
    username: optionalUsername,
    games: z.int().min(1).max(50).default(20).describe("How many games to go through"),
    since: z.iso.date().optional().describe("Played on or after this day, YYYY-MM-DD"),
    perf: z.enum(PERFS.slice(0, 6)).optional().describe("Time control"),
    color: z.enum(["white", "black"]).optional().describe("Side the player had"),
    blundersOnly: z.boolean().default(false),
    exercises: z.int().min(0).max(20).default(8).describe("How many exercises to return"),
  }),
  async run({ username, games: max, since, perf, color, blundersOnly, exercises }, context) {
    const name = await resolveUsername(username, context);
    const { lichess, engine } = context;
    const fetched = await lichess.ndjson(path`/api/games/user/${name}`, Game, max + 1, {
      max: max + 1,
      since: since && Date.parse(since),
      perfType: perf ?? PERFS.slice(0, 6).join(","),
      color,
      // Without an engine the other games are of no use.
      analysed: engine ? undefined : true,
      evals: true,
      clocks: true,
      division: true,
      opening: true,
    });
    const truncated = fetched.length > max;
    const games = truncated ? fetched.slice(0, max) : fetched;

    const { mistakes, reviewed } = await collect(games, name, engine);
    if (reviewed.length === 0) {
      throw new ToolError(
        "None of these games has computer analysis. Request it on lichess.org for a few games and try again. When run locally, lichess-mcp can analyse them with its own Stockfish.",
      );
    }
    const relevant = mistakes.filter(
      ({ judgment }) => judgment === "blunder" || (judgment === "mistake" && !blundersOnly),
    );
    return {
      username: name,
      gamesReviewed: reviewed.length,
      gamesSkipped: games.length - reviewed.length || undefined,
      mistakes: relevant.length,
      ...(truncated ? { truncated: true } : {}),
      patterns: describePatterns(relevant, reviewed, name),
      exercises: relevant
        .filter(({ before }) => before.bestLine?.length)
        .sort((a, b) => b.loss - a.loss)
        .slice(0, exercises)
        .map(toExercise),
    };
  },
});

const createTrainingStudy = defineTool({
  name: "create_training_study",
  title: "Create training study",
  description:
    "Save exercises to Lichess as a study with one interactive chapter each, where the user has to find the moves on the board. Creates a private study or adds to an existing one.",
  access: "write",
  input: z.object({
    name: z.string().trim().min(2).max(100).describe("Name of the new study"),
    study: z.string().optional().describe("ID or link of a study to add to instead"),
    visibility: z.enum(["private", "unlisted", "public"]).default("private"),
    exercises: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(80).describe("Must not give the solution away"),
          fen: z.string(),
          solution: z
            .array(z.string())
            .min(1)
            .max(MATE_LENGTH)
            .describe("Moves in SAN, starting and ending with the side to move"),
          task: z.string().max(1000).optional().describe("Shown before the first move"),
          explanation: z.string().max(2000).optional().describe("Shown once it is solved"),
        }),
      )
      .min(1)
      .max(30),
  }),
  async run({ name, study, visibility, exercises }, { lichess }) {
    // Before anything is created: this fails on illegal moves.
    const pgn = toLessonPgn(exercises);
    const id = study ? requireStudyId(study).id : await createStudy();
    const url = studyUrl(id);
    try {
      const { chapters = [], error } = await lichess.post(
        path`/api/study/${id}/import-pgn`,
        Imported,
        { pgn, mode: "gamebook" },
      );
      return { url, chapters: chapters.length, error: error ?? undefined };
    } catch (error) {
      if (study || !(error instanceof Error)) throw error;
      throw new ToolError(`Created ${url}, but could not add the exercises. ${error.message}`);
    }

    async function createStudy(): Promise<string> {
      const everyone = "everyone";
      const created = await lichess.post("/api/study", z.object({ id: z.string() }), {
        name,
        visibility,
        computer: everyone,
        explorer: everyone,
        cloneable: everyone,
        shareable: everyone,
        chat: "member",
      });
      return created.id;
    }
  },
});

const Imported = z.object({
  chapters: z.array(z.object({ id: z.string() })).optional(),
  error: z.string().nullish(),
});

export const trainingTools = [findMistakesTool, createTrainingStudy];

async function collect(games: readonly Game[], username: string, engine: Engine | undefined) {
  const deadline = Date.now() + ENGINE_BUDGET_MS;
  const mistakes: FoundMistake[] = [];
  const reviewed: Game[] = [];
  for (const game of games) {
    const side = sideOf(game, username);
    if (!side || !game.moves || isOngoing(game) || !isStandard(game)) continue;

    const moves = game.moves.split(" ");
    const positions = replay(moves, game.initialFen);
    const available = Date.now() < deadline ? engine : undefined;
    const evaluated = await evaluateGame(game, positions, available, {
      timeMs: GAME_TIME_MS,
      deadline,
    });
    if (!evaluated) continue;

    reviewed.push(game);
    for (const mistake of findMistakes(positions, evaluated.evaluations)) {
      const position = positions[mistake.ply] as Position;
      if (position.turn !== side) continue;
      mistakes.push({
        ...mistake,
        game,
        side,
        position,
        played: moves[mistake.ply] as string,
        phase: phaseOf(game, mistake.ply),
        theme: themeOf(mistake, side),
        secondsLeft: secondsLeft(game, mistake.ply),
      });
    }
  }
  return { mistakes, reviewed };
}

function describePatterns(
  mistakes: readonly FoundMistake[],
  games: readonly Game[],
  username: string,
) {
  const timed = mistakes.filter(({ secondsLeft }) => secondsLeft !== undefined);
  return {
    byPhase: tally(mistakes.map(({ phase }) => phase)),
    byKind: tally(mistakes.map(({ theme }) => theme)),
    byColor: perGames(
      mistakes.map(({ side }) => side),
      games.map((game) => sideOf(game, username) ?? ""),
    ),
    shortOfTime: timed.length
      ? `${timed.filter(isShortOfTime).length} of ${timed.length}`
      : undefined,
    byOpening: perGames(
      mistakes.map(({ game }) => openingOf(game)),
      games.map(openingOf),
    ),
  };
}

function toExercise(mistake: FoundMistake) {
  const { game, side, position, before, after } = mistake;
  const line = before.bestLine ?? [];
  const isMate = line.slice(0, MATE_LENGTH).some((move) => move.endsWith("#"));
  return {
    game: `${gameUrl(game.id)}/${side}#${mistake.ply}`,
    opponent: describePlayer(game.players[side === "white" ? "black" : "white"]),
    fen: toFen(position),
    played: `${moveNumber(position)} ${mistake.played}`,
    judgment: mistake.judgment,
    evaluation: { before: formatScore(before.score), after: formatScore(after.score) },
    phase: mistake.phase,
    kind: mistake.theme,
    secondsLeft: mistake.secondsLeft,
    // Past the first move there is often more than one good way, except on the way to mate.
    solution: isMate ? line.slice(0, MATE_LENGTH) : line.slice(0, 1),
    line: line.slice(0, LINE_LENGTH).join(" "),
  };
}

function isStandard({ variant }: Game): boolean {
  return variant === "standard" || variant === "fromPosition";
}

function phaseOf({ division }: Game, ply: number): Phase {
  if (division?.end !== undefined && ply >= division.end) return "endgame";
  return division?.middle !== undefined && ply >= division.middle ? "middlegame" : "opening";
}

/** The time a player had when it was their turn, which is what their previous move left them. */
function secondsLeft({ clock, clocks }: Game, ply: number): number | undefined {
  if (!clock || !clocks) return undefined;
  const left = clocks[ply - 2];
  return left === undefined ? clock.initial : Math.round(left / 100);
}

function isShortOfTime({ game, secondsLeft }: FoundMistake): boolean {
  return secondsLeft !== undefined && secondsLeft < (game.clock?.initial ?? 0) * LOW_ON_TIME;
}

/** The family alone: "Sicilian Defense" rather than every variation of it. */
function openingOf({ opening }: Game): string {
  return opening?.name.split(":")[0] ?? "Unknown";
}

/** Counts how often each value occurs, the most frequent first. */
function tally(values: readonly string[]): Record<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]));
}

/** The groups with the most mistakes, next to how many games they come from. */
function perGames(mistakes: readonly string[], games: readonly string[]) {
  const played = tally(games);
  return Object.fromEntries(
    Object.entries(tally(mistakes))
      .slice(0, 5)
      .map(([group, count]) => [group, { mistakes: count, games: played[group] }]),
  );
}
