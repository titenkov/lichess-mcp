import { exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGIN = "https://mcp.titenkov.com";
const ENDPOINT = `${ORIGIN}/lichess`;
const REDIRECT_URI = "https://app.example/callback";
const VERIFIER = "v".repeat(64);
const CHALLENGE = "w1TpKUdYE9hUAcNSeeSRFioHDxfUxuHho_JHAfZ_vDM";

const worker = (url: string, init?: RequestInit) =>
  exports.default.fetch(new Request(url, { redirect: "manual", ...init }));

/** Requests that would have gone to Lichess. */
let upstream: { url: URL; headers: Headers; body: string }[];

beforeEach(() => {
  upstream = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input as RequestInfo, init as RequestInit);
    const url = new URL(request.url);
    upstream.push({ url, headers: request.headers, body: await request.text() });
    switch (url.pathname) {
      case "/api/token":
        return url.host === "lichess.org" && upstream.at(-1)?.body.includes("code=good")
          ? Response.json({ access_token: "lichess-token", token_type: "Bearer" })
          : new Response("{}", { status: 400 });
      case "/api/account":
        return Response.json({ id: "ann", username: "Ann", perfs: {} });
      default:
        return new Response("{}", { status: 404 });
    }
  });
});
afterEach(() => vi.restoreAllMocks());

describe("discovery", () => {
  it("points an unauthenticated client to the login", async () => {
    const response = await worker(ENDPOINT, { method: "POST", body: "{}" });
    expect(response.status).toBe(401);
    const metadataUrl = /resource_metadata="([^"]+)"/.exec(
      response.headers.get("www-authenticate") ?? "",
    )?.[1];
    expect(metadataUrl).toBe(`${ORIGIN}/.well-known/oauth-protected-resource/lichess`);

    const resource = await (await worker(metadataUrl as string)).json();
    expect(resource).toMatchObject({ resource: ENDPOINT, authorization_servers: [ORIGIN] });

    const server = await (await worker(`${ORIGIN}/.well-known/oauth-authorization-server`)).json();
    expect(server).toMatchObject({
      issuer: ORIGIN,
      authorization_endpoint: `${ORIGIN}/oauth/authorize`,
      token_endpoint: `${ORIGIN}/oauth/token`,
      registration_endpoint: `${ORIGIN}/oauth/register`,
      client_id_metadata_document_supported: true,
    });
  });

  it("has a home page and nothing else", async () => {
    expect(await (await worker(`${ORIGIN}/`)).text()).toContain(ENDPOINT);
    expect((await worker(`${ORIGIN}/wp-admin`)).status).toBe(404);
  });
});

describe("login", () => {
  it("ends with a client that can read the account", async () => {
    const { accessToken, lichessScopes } = await connect({ write: false });
    expect(lichessScopes).toBe("study:read follow:read");

    const names = await listTools(accessToken);
    expect(names).toContain("list_games");
    expect(names).not.toContain("set_following");

    const result = await rpc(accessToken, "tools/call", { name: "get_profile", arguments: {} });
    expect(JSON.parse(result.content[0].text)).toMatchObject({ username: "Ann" });
    expect(upstream.at(-1)?.headers.get("authorization")).toBe("Bearer lichess-token");
  });

  it("offers the writing tools only when the user ticked the box", async () => {
    const { accessToken, lichessScopes } = await connect({ write: true });
    expect(lichessScopes).toBe("study:read follow:read follow:write note:write study:write");
    expect(await listTools(accessToken)).toContain("set_following");
  });

  it("says where access goes and warns only about apps on the user's computer", async () => {
    const cloud = await openConsent();
    expect(cloud.page).toContain("<strong>app.example</strong>");
    expect(cloud.page).not.toContain("app on your computer");

    const local = await openConsent("Test app", "http://localhost:9999/callback");
    expect(local.page).toContain("<strong>localhost</strong>");
    expect(local.page).toContain("app on your computer");
  });

  it("escapes the name an app gave itself", async () => {
    const { page } = await openConsent("<script>alert(1)</script>");
    expect(page).not.toContain("<script>");
    expect(page).toContain("not verified");
  });

  it("does not involve Lichess when the user cancels", async () => {
    const consent = await openConsent();
    const response = await submitConsent(consent, { decision: "deny" });
    expect(new URL(response.headers.get("location") as string).searchParams.get("error")).toBe(
      "access_denied",
    );
    expect(upstream).toHaveLength(0);
  });

  it("tells the app when Lichess refuses", async () => {
    const response = await returnFromLichess(await approve(await openConsent()), "bad");
    const location = new URL(response.headers.get("location") as string);
    expect(location.origin + location.pathname).toBe(REDIRECT_URI);
    expect(location.searchParams.get("error")).toBe("access_denied");
  });

  it("rejects a callback from another browser", async () => {
    const pending = await approve(await openConsent());
    const response = await returnFromLichess({ ...pending, cookie: "" }, "good");
    expect(response.status).toBe(400);
    expect(upstream).toHaveLength(0);
  });

  it("never redirects to an address the app did not register", async () => {
    const { clientId } = await register();
    const response = await worker(authorizeUrl(clientId, "https://evil.example/"));
    expect(response.status).toBe(400);
    expect(response.headers.has("location")).toBe(false);
  });
});

it("stops a client that asks too much", async () => {
  const { accessToken } = await connect({ write: false });
  const ping = () => post(accessToken, "ping", {});
  let response = await ping();
  // More than one minute's worth, in case a new minute starts on the way.
  for (let i = 0; i < 125 && response.status === 200; i++) response = await ping();
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe("60");
});

// The steps an MCP client and a browser take.

async function register(name = "Test app", redirectUri = REDIRECT_URI) {
  const response = await worker(`${ORIGIN}/oauth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: name,
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: "none",
    }),
  });
  const { client_id } = await response.json<{ client_id: string }>();
  return { clientId: client_id };
}

function authorizeUrl(clientId: string, redirectUri = REDIRECT_URI): string {
  return `${ORIGIN}/oauth/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    state: "client-state",
    code_challenge: CHALLENGE,
    code_challenge_method: "S256",
    resource: ENDPOINT,
  })}`;
}

async function openConsent(name?: string, redirectUri?: string) {
  const { clientId } = await register(name, redirectUri);
  const url = authorizeUrl(clientId, redirectUri);
  const response = await worker(url);
  expect(response.headers.get("x-frame-options")).toBe("DENY");
  const page = await response.text();
  const handle = /name="handle" value="([^"]+)"/.exec(page)?.[1] as string;
  return { clientId, url, page, handle, cookie: cookies(response) };
}

type Consent = Awaited<ReturnType<typeof openConsent>>;

function submitConsent(
  { url, handle, cookie }: Consent,
  { decision = "approve", write = false } = {},
): Promise<Response> {
  const form = new URLSearchParams({ handle, decision, scope: "lichess:read" });
  if (write) form.append("scope", "lichess:write");
  return worker(url, { method: "POST", headers: { Cookie: cookie }, body: form });
}

async function approve(consent: Consent, options?: { write: boolean }) {
  const response = await submitConsent(consent, options);
  const lichess = new URL(response.headers.get("location") as string);
  expect(lichess.origin + lichess.pathname).toBe("https://lichess.org/oauth");
  expect(lichess.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/oauth/callback`);
  return {
    state: lichess.searchParams.get("state") as string,
    scopes: lichess.searchParams.get("scope"),
    cookie: cookies(response),
  };
}

function returnFromLichess({ state, cookie }: { state: string; cookie: string }, code: string) {
  return worker(`${ORIGIN}/oauth/callback?${new URLSearchParams({ code, state })}`, {
    headers: { Cookie: cookie },
  });
}

async function connect({ write }: { write: boolean }) {
  const consent = await openConsent();
  const pending = await approve(consent, { write });
  const back = await returnFromLichess(pending, "good");
  const location = new URL(back.headers.get("location") as string);
  expect(location.searchParams.get("state")).toBe("client-state");

  const response = await worker(`${ORIGIN}/oauth/token`, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: location.searchParams.get("code") as string,
      client_id: consent.clientId,
      redirect_uri: REDIRECT_URI,
      code_verifier: VERIFIER,
    }),
  });
  const { access_token } = await response.json<{ access_token: string }>();
  return { accessToken: access_token, lichessScopes: pending.scopes };
}

function post(accessToken: string, method: string, params: object): Promise<Response> {
  return worker(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

// biome-ignore lint/suspicious/noExplicitAny: the shape depends on the method
async function rpc(accessToken: string, method: string, params: object): Promise<any> {
  const response = await post(accessToken, method, params);
  const text = await response.text();
  const json = text.startsWith("{") ? text : (/^data: (\{.*)$/m.exec(text)?.[1] ?? text);
  return JSON.parse(json).result;
}

async function listTools(accessToken: string): Promise<string[]> {
  const { tools } = await rpc(accessToken, "tools/list", {});
  return tools.map(({ name }: { name: string }) => name);
}

function cookies(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}
