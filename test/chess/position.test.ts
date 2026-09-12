import { describe, expect, it } from "vitest";
import {
  countPieces,
  createPosition,
  lineToSan,
  moveNumber,
  moveToSan,
  playMove,
  toBoard,
  toFen,
} from "../../src/chess/position.ts";

describe("createPosition", () => {
  it("plays SAN and UCI moves from the starting position", () => {
    const position = createPosition(undefined, ["e4", "e7e5", "Nf3"]);
    expect(toFen(position)).toBe("rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2");
    expect(toBoard(position)).toBe("rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R");
    expect(countPieces(position)).toBe(32);
  });

  it.each([
    ["nonsense", "not a fen", []],
    ["a missing king", "8/8/8/8/8/8/8/K7 w - - 0 1", []],
    ["an illegal move", undefined, ["e4", "Ke4"]],
    ["an illegal UCI move", undefined, ["e2e5"]],
  ])("rejects %s", (_, fen, moves) => {
    expect(() => createPosition(fen, moves)).toThrow(/Invalid FEN|Illegal move/);
  });
});

describe("notation", () => {
  it("converts UCI to SAN, including castling and promotion", () => {
    const castling = createPosition("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    expect(moveToSan(castling, "e1g1")).toBe("O-O");
    expect(moveToSan(castling, "e1h1")).toBe("O-O");
    expect(moveToSan(createPosition("8/P6k/8/8/8/8/8/K7 w - - 0 1"), "a7a8q")).toBe("a8=Q");
  });

  it("cuts a line at the first illegal move and leaves the position alone", () => {
    const start = createPosition();
    expect(lineToSan(start, ["e2e4", "c7c5", "e4e6"])).toEqual(["e4", "c5"]);
    expect(moveNumber(start)).toBe("1.");
    playMove(start, "e4");
    expect(moveNumber(start)).toBe("1...");
  });
});
