import type { Tool } from "../tool.ts";
import { accountTools } from "./account.ts";
import { analysisTools } from "./analysis.ts";
import { gameTools } from "./games.ts";
import { playerTools } from "./players.ts";
import { studyTools } from "./studies.ts";

export const tools: readonly Tool[] = [
  ...accountTools,
  ...gameTools,
  ...analysisTools,
  ...studyTools,
  ...playerTools,
];
