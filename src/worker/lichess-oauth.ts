import { z } from "zod";
import { NAME, VERSION } from "../version.ts";

const SITE = "https://lichess.org";

const Token = z.object({ access_token: z.string() });

/** Lichess doesn't register OAuth clients. Any unique name will do, and it is shown to the user. */
export interface OAuthClient {
  id: string;
  redirectUri: string;
}

export async function authorizeUrl(
  client: OAuthClient,
  request: { state: string; verifier: string; scopes: readonly string[] },
): Promise<string> {
  const url = new URL("/oauth", SITE);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: client.id,
    redirect_uri: client.redirectUri,
    code_challenge_method: "S256",
    code_challenge: await challenge(request.verifier),
    scope: request.scopes.join(" "),
    state: request.state,
  }).toString();
  return url.href;
}

/** Swaps the code from the redirect for an access token, or returns undefined if it is refused. */
export async function exchangeCode(
  client: OAuthClient,
  { code, verifier }: { code: string; verifier: string },
): Promise<string | undefined> {
  const response = await fetch(new URL("/api/token", SITE), {
    method: "POST",
    headers: { "User-Agent": `${NAME}/${VERSION}` },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: client.id,
      redirect_uri: client.redirectUri,
      code,
      code_verifier: verifier,
    }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return undefined;
  }
  return Token.parse(await response.json()).access_token;
}

export function createVerifier(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function challenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
