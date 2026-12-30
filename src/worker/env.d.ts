import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";

declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof import("./index.ts");
    }
    interface Env {
      /** Where the server lives, without a trailing slash. */
      ORIGIN: string;
      OAUTH_KV: KVNamespace;
      USER_LIMIT: RateLimit;
      OAUTH_PROVIDER: OAuthHelpers;
    }
  }
}
