export type LichessErrorKind =
  "unauthenticated" | "forbidden" | "not_found" | "rate_limited" | "unavailable" | "unexpected";

/** A failed Lichess call, with a message written for the model (and the person) reading it. */
export class LichessError extends Error {
  override readonly name = "LichessError";
  readonly kind: LichessErrorKind;

  constructor(kind: LichessErrorKind, message: string, options?: ErrorOptions) {
    super(message, options);
    this.kind = kind;
  }
}

export function errorFromStatus(status: number, hasToken: boolean): LichessError {
  switch (status) {
    case 401:
      return new LichessError(
        "unauthenticated",
        hasToken
          ? "Lichess rejected the access token. It may have expired or been revoked: connect the account again."
          : "This needs a Lichess account. Connect one or set LICHESS_TOKEN when running locally.",
      );
    case 403:
      return new LichessError(
        "forbidden",
        "Lichess refused this request. The access token is probably missing a scope: connect the account again or create a new token.",
      );
    case 404:
      return new LichessError("not_found", "Lichess has nothing at this address.");
    case 429:
      return new LichessError(
        "rate_limited",
        "Lichess is rate limiting this client. Wait a full minute before trying again.",
      );
    default:
      return status >= 500
        ? new LichessError("unavailable", `Lichess is unavailable right now (HTTP ${status}).`)
        : new LichessError("unexpected", `Lichess rejected the request (HTTP ${status}).`);
  }
}
