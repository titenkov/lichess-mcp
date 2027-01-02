import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { PERFS } from "../lichess/game.ts";

const perf = z.enum(PERFS.slice(0, 6)).optional().describe("Time control, e.g. blitz or rapid");

/** Ready-made requests, which clients show as slash commands or menu entries. */
export function registerPrompts(
  server: McpServer,
  { allowWrites }: { allowWrites: boolean },
): void {
  const register = (
    name: string,
    title: string,
    description: string,
    write: (within: string) => string,
  ) =>
    server.registerPrompt(
      name,
      { title, description, argsSchema: z.object({ perf }) },
      ({ perf }) => ({
        messages: [
          { role: "user", content: { type: "text", text: write(perf ? ` in ${perf}` : "") } },
        ],
      }),
    );

  register(
    "review_last_loss",
    "Review my last loss",
    "Find out where your last lost game went wrong",
    (
      within,
    ) => `Find my most recent lost game${within} on Lichess, looking through enough recent games to find it, and analyse it.
Tell me in plain words where it was decided, what I overlooked and what I should have played.
Cover the two or three most important moments only. End with one thing to remember next time.`,
  );

  register(
    "train_on_my_mistakes",
    "Train on my mistakes",
    "Solve positions you got wrong in your own games",
    (within) => `Find the mistakes in my recent games${within} on Lichess and train me on them.
First sum up in a few sentences what I keep getting wrong.
Then give me the exercises one at a time. For each, show the position as a board, say whose move it is and wait for my answer. Never show the solution, the move I played or the evaluation before I have answered.
If I answer with a different move than the solution, evaluate it before you call it wrong: there can be more than one good move.
Explain the idea after each one.${
      allowWrites
        ? "\nAt the end, offer to save the exercises as a private Lichess study so I can repeat them on a real board."
        : ""
    }`,
  );

  register(
    "progress_report",
    "Progress report",
    "See how your last month went",
    (within) => `How did my last 30 days${within} on Lichess go?
Look at my rating, my results, the openings I did well and badly with and the mistakes that cost me the most.
Finish with the one thing that would help me most.`,
  );
}
