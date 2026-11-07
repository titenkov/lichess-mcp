import {
  AuthorizationError,
  authorizationErrorRedirect,
  CimdFetchError,
} from "@cloudflare/workers-oauth-provider";
import { z } from "zod";
import { LichessClient } from "../lichess/client.ts";
import { authorizeUrl, createVerifier, exchangeCode, type OAuthClient } from "./lichess-oauth.ts";
import { consentPage, errorPage, homePage } from "./pages.ts";
import { ENDPOINT, ROUTES } from "./routes.ts";
import { toLichessScopes } from "./scopes.ts";

type Env = Cloudflare.Env;

/** What a grant holds. The OAuth provider encrypts it with a key only the token holder has. */
export interface Props {
  lichessToken: string;
}

const Account = z.object({ id: z.string(), username: z.string() });

/**
 * The pages around logging in. The user first agrees to give this app access, then logs in on
 * lichess.org, and the resulting Lichess token is stored inside the grant for the app.
 */
export const loginHandler = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const route = `${request.method} ${new URL(request.url).pathname}`;
    try {
      switch (route) {
        case "GET /":
          return html(homePage(env.ORIGIN + ENDPOINT));
        case `GET ${ROUTES.authorize}`:
          return await askConsent(request, env);
        case `POST ${ROUTES.authorize}`:
          return await handleConsent(request, env);
        case `GET ${ROUTES.callback}`:
          return await finishLogin(request, env);
        default:
          return new Response("Not found", { status: 404 });
      }
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return error.redirectTo
          ? redirect(error.redirectTo)
          : html(errorPage(error.description), { status: 400 });
      }
      if (error instanceof CimdFetchError) {
        return html(errorPage("This app could not be verified."), { status: 400 });
      }
      throw error;
    }
  },
};

async function askConsent(request: Request, { OAUTH_PROVIDER: oauth }: Env): Promise<Response> {
  const authRequest = await oauth.parseAuthRequest(request);
  const details = await oauth.describeConsent(authRequest);
  const { handle, headers } = await oauth.beginConsent(authRequest);
  return html(consentPage(details, handle), { headers });
}

async function handleConsent(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const form = await request.formData();
  const handle = String(form.get("handle"));
  if (form.get("decision") !== "approve") {
    const { headers } = await oauth.denyConsent(request, handle);
    return new Response(null, { status: 302, headers });
  }

  const approved = await oauth.approveConsent(request, handle, {
    scope: form.getAll("scope").map(String),
  });
  const verifier = createVerifier();
  const { state, headers } = await oauth.beginUpstream(approved.request, {
    data: { verifier },
    headers: approved.headers,
  });
  const scopes = toLichessScopes(approved.request.scope);
  return redirect(await authorizeUrl(oauthClient(env), { state, verifier, scopes }), headers);
}

async function finishLogin(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const {
    request: authRequest,
    data,
    headers,
  } = await oauth.finishUpstream<{ verifier: string }>(request);

  const code = new URL(request.url).searchParams.get("code");
  const lichessToken =
    code && (await exchangeCode(oauthClient(env), { code, verifier: data.verifier }));
  if (!lichessToken)
    return redirect(authorizationErrorRedirect(authRequest, "access_denied"), headers);

  const account = await new LichessClient({ token: lichessToken }).json("/api/account", Account);
  const { redirectTo } = await oauth.completeAuthorization({
    request: authRequest,
    userId: account.id,
    metadata: {},
    scope: authRequest.scope,
    props: { lichessToken } satisfies Props,
  });
  return redirect(redirectTo, headers);
}

function oauthClient({ ORIGIN }: Env): OAuthClient {
  return { id: new URL(ORIGIN).host, redirectUri: ORIGIN + ROUTES.callback };
}

function redirect(location: string, headers = new Headers()): Response {
  headers.set("Location", location);
  return new Response(null, { status: 302, headers });
}

function html(body: string, { headers = new Headers(), status = 200 } = {}): Response {
  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(body, { status, headers });
}
