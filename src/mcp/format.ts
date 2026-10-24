/** An ISO timestamp from the epoch milliseconds that Lichess uses. */
export function isoDate(timestamp: number): string;
export function isoDate(timestamp: number | undefined): string | undefined;
export function isoDate(timestamp: number | undefined): string | undefined {
  return timestamp === undefined ? undefined : new Date(timestamp).toISOString();
}
