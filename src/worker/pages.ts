import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";
import { KNIGHT } from "./knight.ts";
import { READ, WRITE } from "./scopes.ts";

const REPOSITORY = "https://github.com/titenkov/lichess-mcp";

const STYLE = `
  :root { color-scheme: dark; --text: #f2f0e9; --muted: #b5b3a7; --line: #34332f; --accent: #d39a62; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 3rem 1.5rem; background: #0b0b0b; color: var(--muted); font: 1rem/1.6 system-ui, sans-serif; text-align: center; }
  main { width: 100%; max-width: 32rem; }
  svg { color: var(--accent); }
  h1 { margin: 2rem 0 1rem; color: var(--text); font: 400 clamp(1.9rem, 6vw, 2.6rem)/1.2 ui-serif, "Iowan Old Style", Georgia, serif; letter-spacing: -.01em; text-wrap: balance; overflow-wrap: anywhere; }
  p { margin: 0 0 1rem; text-wrap: pretty; }
  strong { color: var(--text); font-weight: 500; overflow-wrap: anywhere; }
  code { display: block; padding: .9rem 1rem; border: 1px solid var(--line); border-radius: .6rem; color: var(--text); font: .95rem ui-monospace, monospace; overflow-wrap: anywhere; user-select: all; }
  ul { margin: 2rem 0; padding: 0; border: 1px solid var(--line); border-radius: .75rem; list-style: none; text-align: left; }
  li { padding: 1rem 1.25rem; }
  li + li { border-top: 1px solid var(--line); }
  li strong { display: block; }
  label { display: flex; gap: 1rem; align-items: center; justify-content: space-between; cursor: pointer; }
  input[type=checkbox] { flex: none; width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  .warning { color: var(--accent); }
  .actions { display: flex; flex-wrap: wrap; gap: .75rem; }
  button { flex: 1 1 10rem; padding: .8rem 1.25rem; border: 1px solid var(--line); border-radius: .6rem; background: none; color: var(--text); font: inherit; cursor: pointer; }
  button[value=approve] { order: 1; border-color: var(--text); background: var(--text); color: #0b0b0b; font-weight: 500; }
  button:hover { opacity: .85; }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  footer { margin-top: 2.5rem; font-size: .85rem; opacity: .7; }
  footer a { color: inherit; }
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
    ? `Published by <strong>${escapeHtml(details.clientDomain)}</strong>.`
    : "This app registered itself, so its name is not verified.";
  const local = details.redirectIsLoopback
    ? `<p class="warning">This gives access to an app on your computer. Continue only if you just started connecting from it.</p>`
    : "";
  return page(
    `Connect ${details.clientName} to Lichess`,
    `<h1>Connect ${name} to your Lichess account</h1>
    <p>${publisher} Access goes to <strong>${escapeHtml(details.redirectHost)}</strong>.</p>
    ${local}
    <form method="post">
      <input type="hidden" name="handle" value="${escapeHtml(handle)}">
      <input type="hidden" name="scope" value="${READ}">
      <ul>
        <li><strong>Read your account</strong> Profile, games, studies, notes and the players you follow</li>
        <li><strong>Analyse chess</strong> Evaluations, openings and endgame tables from Lichess, but never for your ongoing games</li>
        <li><label><span><strong>Make small changes</strong> Follow players, write private notes, import games and create studies</span>
          <input type="checkbox" name="scope" value="${WRITE}"${details.scope.includes(WRITE) ? " checked" : ""}></label></li>
      </ul>
      <p>It can't play moves, send messages or see your email address.</p>
      <div class="actions">
        <button name="decision" value="approve">Continue to Lichess</button>
        <button name="decision" value="deny">Cancel</button>
      </div>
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
<body><main>
${KNIGHT}
${body}
<footer><a href="${REPOSITORY}" target="_blank" rel="noopener">lichess-mcp</a> is not affiliated with Lichess. <a href="${REPOSITORY}/blob/main/PRIVACY.md" target="_blank" rel="noopener">Privacy</a></footer>
</main></body>
</html>`;
}

/** Clients choose their own names, so nothing they send is trusted as HTML. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
