export const READ = "lichess:read";
export const WRITE = "lichess:write";

/** The least Lichess has to grant for the tools behind each of our scopes. */
const LICHESS_SCOPES: Record<string, readonly string[]> = {
  [READ]: ["study:read", "puzzle:read"],
  [WRITE]: ["study:write"],
};

export function toLichessScopes(scopes: readonly string[]): string[] {
  return scopes.flatMap((scope) => LICHESS_SCOPES[scope] ?? []);
}
