import { ChildNode, makePgn, Node, type PgnNodeData } from "chessops/pgn";
import { createPosition, lineToSan, playMove, toFen } from "./position.ts";

/** A position in which the side to move has to find the right line. */
export interface Exercise {
  title: string;
  fen: string;
  /** The right line in SAN or UCI, starting with the side to move. */
  solution: readonly string[];
  /** Shown before the first move. */
  task?: string | undefined;
  /** Shown once it is solved. */
  explanation?: string | undefined;
}

/** Writes exercises as PGN that Lichess turns into one interactive chapter each. */
export function toLessonPgn(exercises: readonly Exercise[]): string {
  return exercises.map(toChapter).join("\n\n");
}

function toChapter({ title, fen, solution, task, explanation }: Exercise): string {
  const start = createPosition(fen);
  const position = start.clone();
  const line = lineToSan(
    start,
    solution.map((move) => playMove(position, move)),
  );
  // The last move is the student's. A reply after it would be theirs to find as well.
  if (line.length % 2 === 0) line.pop();

  const moves = new Node<PgnNodeData>();
  let node = moves;
  for (const san of line) {
    const child = new ChildNode<PgnNodeData>({ san });
    node.children.push(child);
    node = child;
  }
  const cleanExplanation = cleanComment(explanation);
  if (cleanExplanation && node instanceof ChildNode) node.data.comments = [cleanExplanation];

  // A line break would end the header.
  const name = title.replace(/\s+/g, " ");
  const cleanTask = cleanComment(task);
  return makePgn({
    headers: new Map([
      ["Event", name],
      ["ChapterName", name],
      ["Result", "*"],
      ["FEN", toFen(start)],
      ["SetUp", "1"],
      ["Orientation", start.turn],
    ]),
    comments: cleanTask ? [cleanTask] : [],
    moves,
  });
}

/** A closing brace and line breaks would end or break a PGN comment. */
function cleanComment(text: string | undefined): string | undefined {
  const cleaned = text?.replace(/}/g, "").replace(/\s+/g, " ").trim();
  return cleaned || undefined;
}
