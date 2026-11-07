import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";
import { READ, WRITE } from "./scopes.ts";

const STYLE = `
  :root { color-scheme: light dark; }
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 32rem; margin: 12vh auto; padding: 0 1.25rem; }
  h1 { font-size: 1.4rem; line-height: 1.3; }
  code { overflow-wrap: anywhere; }
  label { display: block; margin: 1.25rem 0; }
  button { font: inherit; padding: .5rem 1.25rem; margin-right: .5rem; border-radius: .4rem; border: 1px solid; cursor: pointer; }
  button[value=approve] { background: #3a6ea5; border-color: #3a6ea5; color: #fff; }
`;

export function homePage(endpoint: string): string {
  return page(
    "lichess-mcp",
    `<h1>lichess-mcp</h1>
    <p>An MCP server for your Lichess account. Add this address to your MCP client and log in with Lichess:</p>
    <p><code>${escapeHtml(endpoint)}</code></p>`,
  );
}

export function errorPage(message: string): string {
  return page(
    "Could not connect",
    `<h1>Could not connect</h1><p>${escapeHtml(message)}</p><p>Go back to your app and connect again.</p>`,
  );
}

export function consentPage(details: ConsentDescription, handle: string): string {
  const name = escapeHtml(details.clientName);
  const publisher = details.clientDomain
    ? `It is published by <strong>${escapeHtml(details.clientDomain)}</strong>.`
    : "It registered itself, so its name is not verified.";
  const local = details.redirectIsLoopback
    ? "<p><strong>This gives access to an app on your computer.</strong> Continue only if you just started connecting from it.</p>"
    : "";
  return page(
    `Connect ${details.clientName} to Lichess`,
    `<h1>Let ${name} use your Lichess account?</h1>
    <p>${publisher} Access goes to <strong>${escapeHtml(details.redirectHost)}</strong>.</p>
    ${local}
    <p>It will be able to read your profile, games, studies, notes and the players you follow. It can't play moves, send messages or see your email address.</p>
    <form method="post">
      <input type="hidden" name="handle" value="${escapeHtml(handle)}">
      <input type="hidden" name="scope" value="${READ}">
      <label><input type="checkbox" name="scope" value="${WRITE}"${details.scope.includes(WRITE) ? " checked" : ""}>
        Also let it follow players, write private notes and import games</label>
      <button name="decision" value="approve">Continue to Lichess</button>
      <button name="decision" value="deny">Cancel</button>
    </form>`,
  );
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
<body>${body}</body>
</html>`;
}

/** Clients choose their own names, so nothing they send is trusted as HTML. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
