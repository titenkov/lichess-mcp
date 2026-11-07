/** The MCP endpoint. */
export const ENDPOINT = "/lichess";

export const ROUTES = {
  authorize: "/oauth/authorize",
  callback: "/oauth/callback",
  token: "/oauth/token",
  register: "/oauth/register",
} as const;
