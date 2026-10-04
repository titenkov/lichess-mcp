import type { Tool } from "../tool.ts";
import { accountTools } from "./account.ts";
import { gameTools } from "./games.ts";

export const tools: readonly Tool[] = [...accountTools, ...gameTools];
