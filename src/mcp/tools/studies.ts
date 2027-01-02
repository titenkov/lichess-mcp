import { z } from "zod";
import { path } from "../../lichess/path.ts";
import { isoDate } from "../format.ts";
import { defineTool, optionalUsername, resolveUsername, ToolError } from "../tool.ts";

/** Big studies would otherwise fill the model's whole context. */
const MAX_PGN_LENGTH = 60_000;

const Study = z.object({ id: z.string(), name: z.string(), updatedAt: z.number() });

export function studyUrl(id: string): string {
  return `https://lichess.org/study/${id}`;
}

/** Reads a study link given by the model or explains what is wrong with it. */
export function requireStudyId(text: string): { id: string; chapter: string | undefined } {
  const [, id, chapter] =
    /^(?:(?:https?:\/\/)?lichess\.org\/study\/)?(\w{8})(?:\/(\w{8}))?(?:[/?#].*)?$/.exec(
      text.trim(),
    ) ?? [];
  if (!id) throw new ToolError(`"${text}" is not a Lichess study ID or link.`);
  return { id, chapter };
}

const listStudies = defineTool({
  name: "list_studies",
  title: "List studies",
  description:
    "List a player's studies or the studies the connected account contributes to. Private and unlisted ones are only included for the connected account.",
  access: "read",
  input: z.object({
    username: optionalUsername,
    max: z.int().min(1).max(200).default(50),
    role: z
      .enum(["owned", "contributing"])
      .default("owned")
      .describe("owned: studies the player owns; contributing: studies you contribute to"),
  }),
  async run({ username, max, role }, context) {
    if (role === "contributing" && username !== undefined) {
      throw new ToolError(
        "Contributing studies are only available for the connected account. Leave out username.",
      );
    }
    const name = await resolveUsername(username, context);
    const endpoint = role === "contributing" ? "/api/study/member" : path`/api/study/by/${name}`;
    const studies = await context.lichess.ndjson(endpoint, Study, max + 1);
    const truncated = studies.length > max;
    return {
      username: name,
      studies: (truncated ? studies.slice(0, max) : studies).map(({ id, name, updatedAt }) => ({
        id,
        name,
        url: studyUrl(id),
        updatedAt: isoDate(updatedAt),
      })),
      ...(truncated ? { truncated: true } : {}),
    };
  },
});

const getStudy = defineTool({
  name: "get_study",
  title: "Get study",
  description: "Get a study or a single chapter as PGN with comments and variations.",
  access: "read",
  input: z.object({
    study: z.string().describe("Study ID or link. A link to a chapter gets that chapter only."),
  }),
  async run({ study }, { lichess }) {
    const { id, chapter } = requireStudyId(study);
    const pgn = await lichess.pgn(
      chapter ? path`/api/study/${id}/${chapter}.pgn` : path`/api/study/${id}.pgn`,
    );
    if (pgn.length <= MAX_PGN_LENGTH) return pgn;
    return `${pgn.slice(0, MAX_PGN_LENGTH)}\n\n[Cut off: the study is ${pgn.length} characters long. Ask for single chapters instead.]`;
  },
});

export const studyTools = [listStudies, getStudy];
