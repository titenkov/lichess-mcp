import { parsePgn } from "chessops/pgn";
import { describe, expect, it } from "vitest";
import { toLessonPgn } from "../../src/chess/lesson.ts";

const SCHOLARS = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";

describe("toLessonPgn", () => {
  it("writes a chapter per exercise, seen from the side that has to move", () => {
    const pgn = toLessonPgn([
      {
        title: "Weak spot",
        fen: SCHOLARS,
        solution: ["h5f7"],
        task: "Look",
        explanation: "f7 {!}",
      },
      { title: "Reply", fen: "4k3/8/8/8/8/8/8/4K2R b K - 0 1", solution: ["Kd7"] },
    ]);
    const [first, second] = parsePgn(pgn);
    expect(Object.fromEntries(first?.headers ?? [])).toMatchObject({
      ChapterName: "Weak spot",
      FEN: SCHOLARS,
      Orientation: "white",
    });
    expect(first?.comments).toEqual(["Look"]);
    expect([...(first?.moves.mainline() ?? [])]).toMatchObject([
      { san: "Qxf7#", comments: ["f7 {!"] },
    ]);
    expect(second?.headers.get("Orientation")).toBe("black");
  });

  it("ends with a move of the student", () => {
    const [game] = parsePgn(
      toLessonPgn([{ title: "Opening", fen: SCHOLARS, solution: ["Nf3", "Nxh5"] }]),
    );
    expect([...(game?.moves.mainline() ?? [])].map(({ san }) => san)).toEqual(["Nf3"]);
  });

  it("keeps a title from adding headers and rejects illegal moves", () => {
    const pgn = toLessonPgn([{ title: 'A"]\n[White "x', fen: SCHOLARS, solution: ["Nf3"] }]);
    expect(parsePgn(pgn)[0]?.headers.get("White")).toBe("?");
    expect(() => toLessonPgn([{ title: "A", fen: SCHOLARS, solution: ["Nf6"] }])).toThrow(
      "Illegal move",
    );
  });

  it("keeps comments from breaking the PGN", () => {
    const [game] = parsePgn(
      toLessonPgn([
        {
          title: "Mate",
          fen: SCHOLARS,
          solution: ["Qxf7#"],
          task: "Look } now\nline",
          explanation: "Good } move",
        },
      ]),
    );
    expect(game?.comments).toEqual(["Look now line"]);
    expect([...(game?.moves.mainline() ?? [])][0]?.comments).toEqual(["Good move"]);
  });
});
