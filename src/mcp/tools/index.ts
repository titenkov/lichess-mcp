import type { Tool } from "../tool.ts";
import { accountTools } from "./account.ts";
import { analysisTools } from "./analysis.ts";
import { crosstableTools } from "./crosstable.ts";
import { gameTools } from "./games.ts";
import { puzzleTools } from "./puzzles.ts";
import { studyTools } from "./studies.ts";
import { trainingTools } from "./training.ts";

export const tools: readonly Tool[] = [
  ...accountTools,
  ...gameTools,
  ...analysisTools,
  ...trainingTools,
  ...studyTools,
  ...puzzleTools,
  ...crosstableTools,
];
