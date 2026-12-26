import type { Tool } from "../tool.ts";
import { accountTools } from "./account.ts";
import { analysisTools } from "./analysis.ts";
import { gameTools } from "./games.ts";
import { playerTools } from "./players.ts";
import { studyTools } from "./studies.ts";
import { trainingTools } from "./training.ts";

export const tools: readonly Tool[] = [
  ...accountTools,
  ...gameTools,
  ...analysisTools,
  ...trainingTools,
  ...studyTools,
  ...playerTools,
];
