import pkg from "../package.json" with { type: "json" };

export const NAME = "lichess-mcp";
export const VERSION: string = pkg.version;
/** Lichess asks for a way to reach whoever is behind the requests. */
export const USER_AGENT = `${NAME}/${VERSION} (+https://github.com/titenkov/lichess-mcp)`;
