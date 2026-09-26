import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { LichessClient } from "../src/lichess/client.ts";
import { createServer, type ServerOptions } from "../src/mcp/server.ts";

/** A stand-in for fetch that records requests and answers each path from a table. */
export interface RecordedRequest {
  method: string;
  url: URL;
  headers: Headers;
  body: string;
}

export type Route = unknown | Response | ((request: RecordedRequest) => unknown | Response);

export function fakeLichess(routes: Record<string, Route>) {
  const requests: RecordedRequest[] = [];

  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input as RequestInfo, init);
    const recorded = {
      method: request.method,
      url: new URL(request.url),
      headers: request.headers,
      body: await request.text(),
    };
    requests.push(recorded);

    const route = routes[`${recorded.method} ${recorded.url.pathname}`];
    const answer = typeof route === "function" ? route(recorded) : route;
    if (answer === undefined) return new Response("{}", { status: 404 });
    return answer instanceof Response ? answer : Response.json(answer);
  };

  return { fetch: fetch as typeof globalThis.fetch, requests };
}

export function ndjson(...items: unknown[]): Response {
  return new Response(items.map((item) => `${JSON.stringify(item)}\n`).join(""));
}

/** Connects a client to an in-process server and returns a function that calls tools. */
export async function connect(
  options: Partial<ServerOptions> & { routes?: Record<string, Route> },
) {
  const { routes = {}, ...rest } = options;
  const lichess = fakeLichess(routes);
  const server = createServer({
    lichess: new LichessClient({ token: "token", fetch: lichess.fetch }),
    allowWrites: true,
    ...rest,
  });
  const client = new Client({ name: "test", version: "0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const { content, isError } = await client.callTool({ name, arguments: args });
    const [block] = content as { text: string }[];
    const text = block?.text ?? "";
    if (isError) throw new Error(text);
    return text.startsWith("{") ? JSON.parse(text) : text;
  };
  return { client, call, requests: lichess.requests };
}
