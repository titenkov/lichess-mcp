import { z } from "zod";
import type { Engine } from "../engine/engine.ts";
import type { LichessClient } from "../lichess/client.ts";

export interface ToolContext {
  lichess: LichessClient;
  /** Only present where there is CPU time for it, which means not on the hosted server. */
  engine?: Engine | undefined;
}

export interface Tool {
  name: string;
  title: string;
  description: string;
  /** "write" tools change something on Lichess. */
  access: "read" | "write";
  /** Set when a write can undo something rather than only add to it, so that clients ask first. */
  destructive?: boolean;
  input: z.ZodObject;
  run(args: unknown, context: ToolContext): Promise<unknown>;
}

interface ToolDefinition<Input extends z.ZodObject> extends Omit<Tool, "input" | "run"> {
  input: Input;
  /** Returns text as it is or data to send as JSON. */
  run(args: z.output<Input>, context: ToolContext): Promise<unknown>;
}

export function defineTool<Input extends z.ZodObject>(definition: ToolDefinition<Input>): Tool {
  return {
    ...definition,
    run: (args, context) => definition.run(args as z.output<Input>, context),
  };
}

/** A problem with the request itself, explained to the model. */
export class ToolError extends Error {
  override readonly name = "ToolError";
}

const Username = z.string().trim().min(2).max(30);

export const username = Username.describe("Lichess username");
export const optionalUsername = Username.optional().describe(
  "Lichess username. Leave out for the connected account.",
);

/** The given username or else the connected account's. */
export async function resolveUsername(
  given: string | undefined,
  { lichess }: ToolContext,
): Promise<string> {
  if (given !== undefined) return given;
  const account = await lichess.json("/api/account", z.object({ username: z.string() }));
  return account.username;
}
