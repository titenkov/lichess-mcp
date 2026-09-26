import type { Tool } from "../tool.ts";
import { accountTools } from "./account.ts";

export const tools: readonly Tool[] = [...accountTools];
