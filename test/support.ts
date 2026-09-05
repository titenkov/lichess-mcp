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
