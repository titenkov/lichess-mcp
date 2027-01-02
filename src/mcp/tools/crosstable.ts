import { z } from "zod";
import { path } from "../../lichess/path.ts";
import { defineTool, username } from "../tool.ts";

const Crosstable = z.object({
  users: z.record(z.string(), z.number()),
  nbGames: z.number(),
});

const getCrosstable = defineTool({
  name: "get_crosstable",
  title: "Get crosstable",
  description:
    "Get the head-to-head record between two players: total games and each player's score in points (a win is 1 and a draw is 0.5).",
  access: "read",
  input: z.object({ player1: username, player2: username }),
  async run({ player1, player2 }, { lichess }) {
    const table = await lichess.json(path`/api/crosstable/${player1}/${player2}`, Crosstable);
    return { players: table.users, games: table.nbGames };
  },
});

export const crosstableTools = [getCrosstable];
