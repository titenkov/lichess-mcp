import { z } from "zod";
import { path } from "../../lichess/path.ts";
import { isoDate } from "../format.ts";
import { defineTool, username } from "../tool.ts";

const Ok = z.object({ ok: z.literal(true) });

const Followed = z.object({
  username: z.string(),
  title: z.string().optional(),
  seenAt: z.number().optional(),
});

const Note = z.object({ text: z.string(), date: z.number() });

const listFollowing = defineTool({
  name: "list_following",
  title: "List followed players",
  description: "List the players the connected account follows.",
  access: "read",
  input: z.object({ max: z.int().min(1).max(200).default(50) }),
  async run({ max }, { lichess }) {
    const players = await lichess.ndjson("/api/rel/following", Followed, max);
    return {
      players: players.map(({ username, title, seenAt }) => ({
        username,
        title,
        lastSeenAt: isoDate(seenAt),
      })),
    };
  },
});

const setFollowing = defineTool({
  name: "set_following",
  title: "Follow or unfollow",
  description: "Follow or unfollow a player with the connected account.",
  access: "write",
  destructive: true,
  input: z.object({ username, following: z.boolean().describe("false to unfollow") }),
  async run({ username, following }, { lichess }) {
    const action = following ? "follow" : "unfollow";
    await lichess.post(path`/api/rel/${action}/${username}`, Ok);
    return { username, following };
  },
});

const getPlayerNotes = defineTool({
  name: "get_player_notes",
  title: "Get player notes",
  description: "Read the connected account's private notes about a player.",
  access: "read",
  input: z.object({ username }),
  async run({ username }, { lichess }) {
    const notes = await lichess.json(path`/api/user/${username}/note`, z.array(Note));
    return {
      username,
      notes: notes.map(({ text, date }) => ({ text, writtenAt: isoDate(date) })),
    };
  },
});

const addPlayerNote = defineTool({
  name: "add_player_note",
  title: "Add player note",
  description: "Add a private note about a player. Only the connected account can see it.",
  access: "write",
  input: z.object({ username, text: z.string().trim().min(1).max(2000) }),
  async run({ username, text }, { lichess }) {
    await lichess.post(path`/api/user/${username}/note`, Ok, { text });
    return { username, added: text };
  },
});

export const playerTools = [listFollowing, setFollowing, getPlayerNotes, addPlayerNote];
