import type { z } from "zod";
import { USER_AGENT } from "../version.ts";
import { errorFromStatus, LichessError } from "./errors.ts";
import { readNdjson } from "./ndjson.ts";

export type Query = Record<string, string | number | boolean | undefined>;

export interface LichessClientOptions {
  token?: string | undefined;
  fetch?: typeof fetch;
  now?: () => number;
}

interface RequestOptions {
  method?: "GET" | "POST";
  query?: Query;
  accept: string;
  form?: Record<string, string>;
}

const SITE = "https://lichess.org";
const EXPLORER = "https://explorer.lichess.org";
const TABLEBASE = "https://tablebase.lichess.org";

const TIMEOUT_MS = 30_000;
const RATE_LIMIT_PAUSE_MS = 60_000;

/**
 * Talks to the Lichess HTTP API by its house rules: one request at a time and a full minute of
 * silence after a 429. Nothing is retried, so a write can never happen twice.
 */
export class LichessClient {
  readonly #token: string | undefined;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  #queue: Promise<unknown> = Promise.resolve();
  #pausedUntil = 0;

  constructor(options: LichessClientOptions = {}) {
    this.#token = options.token;
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.#now = options.now ?? Date.now;
  }

  get authenticated(): boolean {
    return this.#token !== undefined;
  }

  json<T>(path: string, schema: z.ZodType<T>, query?: Query): Promise<T> {
    return this.#getJson(SITE, path, schema, query);
  }

  explorer<T>(path: string, schema: z.ZodType<T>, query?: Query): Promise<T> {
    return this.#getJson(EXPLORER, path, schema, query);
  }

  tablebase<T>(path: string, schema: z.ZodType<T>, query?: Query): Promise<T> {
    return this.#getJson(TABLEBASE, path, schema, query);
  }

  ndjson<T>(path: string, schema: z.ZodType<T>, limit: number, query?: Query): Promise<T[]> {
    return this.#send(SITE, path, { query, accept: "application/x-ndjson" }, async (response) => {
      const items = response.body ? await readNdjson(response.body, limit) : [];
      return items.map((item) => parse(schema, item, path));
    });
  }

  pgn(path: string, query?: Query): Promise<string> {
    return this.#send(SITE, path, { query, accept: "application/x-chess-pgn" }, (response) =>
      response.text(),
    );
  }

  post<T>(path: string, schema: z.ZodType<T>, form: Record<string, string> = {}): Promise<T> {
    return this.#send(
      SITE,
      path,
      { method: "POST", form, accept: "application/json" },
      async (response) => parse(schema, await response.json(), path),
    );
  }

  #getJson<T>(host: string, path: string, schema: z.ZodType<T>, query?: Query): Promise<T> {
    return this.#send(host, path, { query, accept: "application/json" }, async (response) =>
      parse(schema, await response.json(), path),
    );
  }

  /** Queues a request behind the previous one, until its body has been read. */
  #send<T>(
    host: string,
    path: string,
    options: RequestOptions,
    read: (response: Response) => Promise<T>,
  ): Promise<T> {
    const result = this.#queue.then(() => this.#perform(host, path, options, read));
    this.#queue = result.catch(() => {});
    return result;
  }

  async #perform<T>(
    host: string,
    path: string,
    { method = "GET", query = {}, accept, form }: RequestOptions,
    read: (response: Response) => Promise<T>,
  ): Promise<T> {
    if (this.#now() < this.#pausedUntil) throw errorFromStatus(429, this.authenticated);

    const url = new URL(path, host);
    for (const [name, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(name, String(value));
    }

    const headers: Record<string, string> = {
      Accept: accept,
      "User-Agent": USER_AGENT,
    };
    // The tablebase is public and has no use for the token.
    if (this.#token !== undefined && host !== TABLEBASE) {
      headers.Authorization = `Bearer ${this.#token}`;
    }

    try {
      const response = await this.#fetch(url, {
        method,
        headers,
        body: form && new URLSearchParams(form),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 429) this.#pausedUntil = this.#now() + RATE_LIMIT_PAUSE_MS;
      if (!response.ok) {
        const detail = await readErrorDetail(response);
        throw errorFromStatus(response.status, this.authenticated, detail);
      }
      return await read(response);
    } catch (error) {
      if (error instanceof LichessError) throw error;
      throw new LichessError("unavailable", "Could not get a usable response from Lichess.", {
        cause: error,
      });
    }
  }
}

async function readErrorDetail(response: Response): Promise<string | undefined> {
  try {
    const text = (await response.text()).trim();
    if (!text || text.startsWith("<")) return undefined;
    let message = text;
    try {
      const body: unknown = JSON.parse(text);
      if (
        typeof body === "object" &&
        body !== null &&
        "error" in body &&
        typeof body.error === "string"
      ) {
        message = body.error;
      }
    } catch {
      // Plain text errors are already useful.
    }
    return message.replace(/\s+/g, " ").trim().slice(0, 300) || undefined;
  } catch {
    return undefined;
  }
}

function parse<T>(schema: z.ZodType<T>, data: unknown, path: string): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new LichessError("unexpected", `Lichess sent an unexpected response for ${path}.`, {
    cause: result.error,
  });
}
