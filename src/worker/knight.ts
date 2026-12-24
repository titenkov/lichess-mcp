const PIXELS = [
  ".....#..#.....",
  ".....#####....",
  "....#######...",
  "...###.#####..",
  "..##########..",
  ".############.",
  "#############.",
  "####.########.",
  ".##.#########.",
  "...#########..",
  "..#########...",
  "..########....",
  "..#########...",
  "..............",
  ".###########..",
  "#############.",
];

/** A pixel-art knight, drawn in the current text colour. */
export const KNIGHT = `<svg viewBox="0 0 14 16" width="84" height="96" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="${toPath(PIXELS)}"/></svg>`;

function toPath(rows: readonly string[]): string {
  return rows
    .flatMap((row, y) =>
      [...row.matchAll(/#+/g)].map(
        ({ index, 0: run }) => `M${index} ${y}h${run.length}v1h-${run.length}z`,
      ),
    )
    .join("");
}
