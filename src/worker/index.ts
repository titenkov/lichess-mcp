import { env } from "cloudflare:workers";
import { OAuthProvider, type OAuthResourceContext } from "@cloudflare/workers-oauth-provider";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { LichessClient } from "../lichess/client.ts";
import { createServer } from "../mcp/server.ts";
import { loginHandler, type Props } from "./login.ts";
import { ENDPOINT, ROUTES } from "./routes.ts";
import { READ, WRITE } from "./scopes.ts";

const DAY = 24 * 60 * 60;

/** Serves MCP without sessions: everything a request needs comes with its access token. */
const mcpHandler = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext): Promise<Response> {
    const { props, auth } = ctx as OAuthResourceContext<Props>;
    const { success } = await env.USER_LIMIT.limit({ key: auth.userId ?? "" });
    if (!success) {
      return new Response("Too many requests. Wait a minute before trying again.", {
        status: 429,
        headers: { "Retry-After": "60" },
      });
    }
    const lichess = new LichessClient({ token: props.lichessToken });
    const allowWrites = auth.scope.includes(WRITE);
    return createMcpHandler(() => createServer({ lichess, allowWrites })).fetch(request);
  },
};

export default new OAuthProvider<Cloudflare.Env>({
  apiRoute: ENDPOINT,
  apiHandler: mcpHandler,
  defaultHandler: loginHandler,
  authorizeEndpoint: ROUTES.authorize,
  tokenEndpoint: ROUTES.token,
  // Newer clients identify themselves with a metadata document, older ones register.
  clientIdMetadataDocumentEnabled: true,
  clientRegistrationEndpoint: ROUTES.register,
  scopesSupported: [READ, WRITE],
  // Stay connected as long as the server is used. Lichess tokens last a year.
  refreshTokenIdleTTL: 60 * DAY,
  resourceMetadata: {
    resource: env.ORIGIN + ENDPOINT,
    authorization_servers: [env.ORIGIN],
    resource_name: "Lichess",
  },
});
