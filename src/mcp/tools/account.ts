import { z } from "zod";
import { PERFS } from "../../lichess/game.ts";
import { path } from "../../lichess/path.ts";
import { isoDate } from "../format.ts";
import { defineTool, optionalUsername, resolveUsername } from "../tool.ts";

const Perf = z.object({
  games: z.number(),
  rating: z.number(),
  prog: z.number(),
  prov: z.boolean().optional(),
});

const User = z.object({
  username: z.string(),
  title: z.string().optional(),
  disabled: z.boolean().optional(),
  createdAt: z.number().optional(),
  seenAt: z.number().optional(),
  // Puzzle storm, racer and streak live here too, but they have no rating.
  perfs: z.record(z.string(), z.unknown()).default({}),
  count: z
    .object({ all: z.number(), win: z.number(), loss: z.number(), draw: z.number() })
    .optional(),
  playTime: z.object({ total: z.number() }).nullish(),
});

const PerfStats = z.object({
  perf: z.object({
    glicko: z.object({ rating: z.number(), provisional: z.boolean().optional() }),
    progress: z.number(),
  }),
  rank: z.number().nullish(),
  percentile: z.number().nullish(),
  stat: z.object({
    highest: z.object({ int: z.number(), at: z.string() }).nullish(),
    lowest: z.object({ int: z.number(), at: z.string() }).nullish(),
    count: z.object({
      all: z.number(),
      rated: z.number(),
      win: z.number(),
      loss: z.number(),
      draw: z.number(),
      opAvg: z.number().nullish(),
    }),
  }),
});

const RatingHistory = z.array(
  z.object({
    name: z.string(),
    points: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])),
  }),
);

const perf = z.enum(PERFS).describe("Time control or variant");

const getProfile = defineTool({
  name: "get_profile",
  title: "Get profile",
  description: "Get a player's profile: ratings per time control, game counts and playing time.",
  access: "read",
  input: z.object({ username: optionalUsername }),
  async run({ username }, { lichess }) {
    const user = await lichess.json(username ? path`/api/user/${username}` : "/api/account", User);
    return {
      username: user.username,
      title: user.title,
      url: `https://lichess.org/@/${encodeURIComponent(user.username)}`,
      closed: user.disabled,
      createdAt: isoDate(user.createdAt),
      lastSeenAt: isoDate(user.seenAt),
      hoursPlayed: user.playTime && Math.round(user.playTime.total / 3600),
      games: user.count,
      ratings: Object.fromEntries(
        Object.entries(user.perfs).flatMap(([name, value]) => {
          const parsed = Perf.safeParse(value);
          if (!parsed.success || parsed.data.games === 0) return [];
          const { rating, games, prog, prov } = parsed.data;
          return [[name, { rating, games, recentProgress: prog, provisional: prov }]];
        }),
      ),
    };
  },
});

const getPerformance = defineTool({
  name: "get_performance",
  title: "Get performance",
  description:
    "Get a player's statistics in one time control: rating, percentile, peak, results and average opponent.",
  access: "read",
  input: z.object({ username: optionalUsername, perf }),
  async run({ username, perf }, context) {
    const name = await resolveUsername(username, context);
    const stats = await context.lichess.json(path`/api/user/${name}/perf/${perf}`, PerfStats);
    const { highest, lowest, count } = stats.stat;
    return {
      username: name,
      perf,
      rating: Math.round(stats.perf.glicko.rating),
      provisional: stats.perf.glicko.provisional,
      recentProgress: stats.perf.progress,
      rank: stats.rank ?? undefined,
      percentile: stats.percentile ?? undefined,
      highest: highest && { rating: highest.int, on: highest.at.slice(0, 10) },
      lowest: lowest && { rating: lowest.int, on: lowest.at.slice(0, 10) },
      games: { all: count.all, rated: count.rated },
      results: { wins: count.win, losses: count.loss, draws: count.draw },
      averageOpponent: count.opAvg ?? undefined,
    };
  },
});

const getRatingHistory = defineTool({
  name: "get_rating_history",
  title: "Get rating history",
  description:
    "Get a player's rating over time in one time control, at most one point per day, oldest first. Lichess generates it on demand only for authenticated requests, so without a token the points can be empty.",
  access: "read",
  input: z.object({
    username: optionalUsername,
    perf,
    since: z.iso.date().optional().describe("Leave out earlier points, YYYY-MM-DD"),
  }),
  async run({ username, perf, since = "" }, context) {
    const name = await resolveUsername(username, context);
    const history = await context.lichess.json(
      path`/api/user/${name}/rating-history`,
      RatingHistory,
    );
    // The history is keyed by display name: "King of the Hill" rather than kingOfTheHill.
    const entry = history.find(({ name }) => normalize(name) === normalize(perf));
    const points = (entry?.points ?? [])
      .map(([year, month, day, rating]) => ({ date: toDate(year, month, day), rating }))
      .filter(({ date }) => date >= since);
    return { username: name, perf, points: points.map(({ date, rating }) => [date, rating]) };
  },
});

export const accountTools = [getProfile, getPerformance, getRatingHistory];

/** Lichess counts months from zero. */
function toDate(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

function normalize(perf: string): string {
  return perf.toLowerCase().replace(/[^a-z0-9]/g, "");
}
