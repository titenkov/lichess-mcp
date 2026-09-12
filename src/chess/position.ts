import type { Position } from "chessops/chess";
import { INITIAL_FEN, makeBoardFen, makeFen, parseFen } from "chessops/fen";
import { makeSan, makeSanAndPlay, parseSan } from "chessops/san";
import type { Move } from "chessops/types";
import { makeUci, parseUci } from "chessops/util";
import { setupPosition } from "chessops/variant";

export type { Position };

/** Input that isn't legal chess, explained so the caller can fix it. */
export class InvalidPositionError extends Error {
  override readonly name = "InvalidPositionError";
}

/** Sets up a standard chess position and plays `moves` (SAN or UCI) on it. */
export function createPosition(fen: string = INITIAL_FEN, moves: readonly string[] = []): Position {
  const position = parseFen(fen.trim()).chain((setup) => setupPosition("chess", setup));
  if (position.isErr) throw new InvalidPositionError(`Invalid FEN: ${position.error.message}`);
  for (const move of moves) playMove(position.value, move);
  return position.value;
}

/** Plays a move given in SAN or UCI and returns it as UCI. */
export function playMove(position: Position, text: string): string {
  const move = parseSan(position, text) ?? legalUci(position, text);
  if (!move) throw new InvalidPositionError(`Illegal move ${text} in ${toFen(position)}`);
  position.play(move);
  return makeUci(move);
}

export function toFen(position: Position): string {
  return makeFen(position.toSetup());
}

/** The piece placement alone, for telling whether two boards look the same. */
export function toBoard(position: Position): string {
  return makeBoardFen(position.board);
}

export function countPieces(position: Position): number {
  return position.board.occupied.size();
}

/** Rewrites a line of UCI moves as SAN, stopping at the first move that isn't legal. */
export function lineToSan(position: Position, uciMoves: readonly string[]): string[] {
  const board = position.clone();
  const line: string[] = [];
  for (const uci of uciMoves) {
    const move = legalUci(board, uci);
    if (!move) break;
    line.push(makeSanAndPlay(board, move));
  }
  return line;
}

export function moveToSan(position: Position, uci: string): string {
  const move = legalUci(position, uci);
  return move ? makeSan(position, move) : uci;
}

/** "12." before a white move, "12..." before a black one. */
export function moveNumber(position: Position): string {
  return `${position.fullmoves}${position.turn === "white" ? "." : "..."}`;
}

function legalUci(position: Position, text: string): Move | undefined {
  const move = parseUci(text);
  return move && position.isLegal(move) ? move : undefined;
}
