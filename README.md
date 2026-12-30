<div align="center">

<img src=".github/assets/banner.svg" alt="lichess-mcp, an MCP server for Lichess" width="100%">

# Talk to your Lichess account from any AI agent

Review your [Lichess](https://lichess.org) games, train on your own mistakes and explore positions.<br>
Works with Claude, Codex, Cursor and any other [MCP](https://modelcontextprotocol.io) client.

[![npm](https://img.shields.io/npm/v/%40titenkov%2Flichess-mcp?logo=npm&color=d39a62)](https://www.npmjs.com/package/@titenkov/lichess-mcp)
[![CI](https://github.com/titenkov/lichess-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/titenkov/lichess-mcp/actions/workflows/ci.yml)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-d39a62)](LICENSE)
[![Node.js 22+](https://img.shields.io/badge/node-22%2B-5fa04e?logo=nodedotjs&logoColor=white)](https://nodejs.org)

[Quick start](#-quick-start) · [Example](#-example) · [Training](#-train-on-your-mistakes) · [Tools](#-tools) · [Fair play](#-fair-play) · [Privacy](#-privacy) · [Development](#-development)

</div>

## ✨ What you can ask

- 📈 "How did I do in rapid this month?"
- 🔍 "Review my last loss. What was the first real mistake?"
- 🎯 "What do I keep getting wrong in blitz? Train me on it."
- 📖 "Which openings do I lose with as Black?"
- 🏆 "What are the mainlines after 1. e4 c5 2. Nf3 d6 3. d4?"

## 🚀 Quick start

There are two ways to connect. Start with the hosted server: there is nothing to install. Run it locally if you want Stockfish to analyse games and positions that Lichess has no evaluation for.

### ☁️ Hosted

Add this address to your client and log in with Lichess when it asks:

```
https://mcp.titenkov.com/lichess
```

<details>
<summary><b>Claude Code</b></summary>

```bash
claude mcp add --transport http lichess https://mcp.titenkov.com/lichess
```

Then run `/mcp` and choose `lichess` to log in.

</details>

<details>
<summary><b>Claude on the web and desktop</b></summary>

Open the connector settings, add a custom connector and paste the address.

</details>

<details>
<summary><b>Codex</b></summary>

```bash
codex mcp add lichess --url https://mcp.titenkov.com/lichess
```

</details>

<details>
<summary><b>Cursor and other clients</b></summary>

Most clients take a JSON entry like this one. In Cursor it goes into `~/.cursor/mcp.json`.

```json
{
  "mcpServers": {
    "lichess": { "url": "https://mcp.titenkov.com/lichess" }
  }
}
```

</details>

### 💻 Local

The local version includes Stockfish 19.

**Claude Desktop:** download [lichess-mcp.mcpb](https://github.com/titenkov/lichess-mcp/releases/latest/download/lichess-mcp.mcpb), open it and paste a [Lichess token](https://lichess.org/account/oauth/token/create?scopes[]=study:read&scopes[]=follow:read&scopes[]=follow:write&scopes[]=note:write&scopes[]=study:write&description=lichess-mcp).

**Every other client** runs the npm package, which needs Node.js 22 or newer:

1. [Create a Lichess token](https://lichess.org/account/oauth/token/create?scopes[]=study:read&scopes[]=follow:read&scopes[]=follow:write&scopes[]=note:write&scopes[]=study:write&description=lichess-mcp). The link selects the permissions for you. Untick the three `write` ones if you only want to read. Without a token you can still look up public data, except for opening statistics from Lichess games. Those from master games work.
2. Add the server to your client with the token in place of `lip_...`:

<details open>
<summary><b>Claude Code</b></summary>

```bash
claude mcp add lichess --env LICHESS_TOKEN=lip_... -- npx -y @titenkov/lichess-mcp
```

</details>

<details>
<summary><b>Codex</b></summary>

```bash
codex mcp add lichess --env LICHESS_TOKEN=lip_... -- npx -y @titenkov/lichess-mcp
```

</details>

<details>
<summary><b>Cursor and other clients</b></summary>

```json
{
  "mcpServers": {
    "lichess": {
      "command": "npx",
      "args": ["-y", "@titenkov/lichess-mcp"],
      "env": { "LICHESS_TOKEN": "lip_..." }
    }
  }
}
```

</details>

## 💬 Example

> **Review this game: lichess.org/L07dBpjM**

Your agent calls `analyze_game`, which returns the accuracy of both players and every move that lost ground:

|          | Accuracy | Inaccuracies | Mistakes | Blunders |
| -------- | -------- | ------------ | -------- | -------- |
| ⚪ White | 90%      | 2            | 0        | 1        |
| ⚫ Black | 98%      | 0            | 0        | 0        |

| Move    | Judgment   | Evaluation    | Better was |
| ------- | ---------- | ------------- | ---------- |
| 34. Bd3 | Blunder    | -1.08 → -3.79 | 34. Nxc6+  |
| 35. Nc2 | Inaccuracy | -3.26 → -4.44 | 35. Kg3    |
| 37. Kg3 | Inaccuracy | -4.15 → -5.23 | 37. c5     |

It explains the result in plain words. Then you can ask about any position, such as "why was 34. Nxc6+ better?"

## 🎯 Train on your mistakes

> **What do I keep getting wrong in blitz? Train me on it.**

`find_mistakes` goes through your recent games and shows where they slip away: in which phase, in which openings, by overlooking a capture or a mate or by running short of time. Your costliest mistakes become exercises that your agent goes through with you.

To repeat them on a real board, ask for a study. `create_training_study` saves the exercises to Lichess as private interactive lessons.

The hosted server uses games that have computer analysis on Lichess. The local one also analyses others with Stockfish, as many as it manages in about half a minute.

## 💡 Prompts

Clients that support MCP prompts offer these as commands. In Claude Code, type `/` and look for `lichess`. Each takes an optional time control.

| Prompt                 | What it does                                    |
| ---------------------- | ----------------------------------------------- |
| `review_last_loss`     | Finds out where your last lost game went wrong  |
| `train_on_my_mistakes` | Lets you solve positions you got wrong yourself |
| `progress_report`      | Looks back at your last 30 days                 |

## 🧰 Tools

| Tool                       | What it does                                                       |
| -------------------------- | ------------------------------------------------------------------ |
| **Account**                |                                                                    |
| `get_profile`              | Ratings, game counts and playing time                              |
| `get_performance`          | Statistics for one time control                                    |
| `get_rating_history`       | Rating over time                                                   |
| **Games**                  |                                                                    |
| `list_games`               | Finished games, filtered by date, time control, colour or opponent |
| `get_game`                 | One game as PGN with clocks and evaluations                        |
| `list_ongoing_games`       | Your games in progress                                             |
| `import_game` ✏️           | Import a PGN                                                       |
| **Analysis**               |                                                                    |
| `analyze_game`             | Accuracy, mistakes and better lines for a finished game            |
| `evaluate_position`        | Best lines from the tablebase, the Lichess cloud or Stockfish      |
| `explore_openings`         | How moves scored in master games or on Lichess                     |
| **Training**               |                                                                    |
| `find_mistakes`            | Patterns in your mistakes and the costliest ones as exercises      |
| `create_training_study` ✏️ | Exercises saved as an interactive Lichess study                    |
| **Studies**                |                                                                    |
| `list_studies`             | A player's studies                                                 |
| `get_study`                | A study or chapter as PGN                                          |
| **Players**                |                                                                    |
| `list_following`           | Players you follow                                                 |
| `set_following` ✏️         | Follow or unfollow a player                                        |
| `get_player_notes`         | Your private notes about a player                                  |
| `add_player_note` ✏️       | Write a private note about a player                                |

✏️ changes something on Lichess. The hosted server offers these tools only if you allow it when you connect. The local one offers them when it has a token.

## 🤝 Fair play

- 🚫 **No help during a game.** Positions from your ongoing games are refused. Outside help is against the [fair play rules](https://lichess.org/page/fair-play). This is a safety net and not a guarantee: staying within the rules is up to you.
- 🚫 **No playing or chatting for you.** There are no tools for moves, challenges or messages.

## 🔒 Privacy

The hosted server keeps your Lichess token encrypted with a key that only your MCP client holds. It stores no games and no conversations. To disconnect, remove the server from your client and revoke its token in your [Lichess security settings](https://lichess.org/account/security). The [privacy policy](PRIVACY.md) has the details.

Found a security problem? Please [report it privately](SECURITY.md).

## 🔧 Development

```bash
pnpm install
pnpm test        # unit tests and the hosted server in workerd
pnpm test:e2e    # builds the npm package and the desktop extension and uses both like a client does
pnpm test:live   # the same tools against the real Lichess API
pnpm check       # lint and formatting
pnpm typecheck
pnpm dev         # the hosted server on http://localhost:8787
```

```
src/
  lichess/   HTTP client for the Lichess API
  chess/     positions, evaluations and game reviews, without any I/O
  engine/    Stockfish over UCI
  mcp/       the server and its tools
  worker/    hosted version: login with Lichess on Cloudflare Workers
  cli.ts     local version: stdio
packaging/   desktop extension and MCP Registry entry
```

Work happens on `main` in small [conventional commits](https://www.conventionalcommits.org). To release, run `npm version minor -m "chore(release): v%s"` and `git push --follow-tags`. CI tests the packed package on Linux and Windows. Then it publishes that same file to npm, attaches the desktop extension to the GitHub release and updates the MCP Registry. The hosted server is deployed too. To deploy it without a release, run the Deploy workflow.

To host your own copy, change the address in `wrangler.jsonc` and run `pnpm run deploy`. To let CI do it, add the variable `CLOUDFLARE_ACCOUNT_ID` and the secret `CLOUDFLARE_API_TOKEN` to your repository.

## 🙏 Credits

Chess rules come from [chessops](https://github.com/niklasf/chessops) and the engine is [Stockfish.js](https://github.com/nmrugg/stockfish.js).

This project is not affiliated with Lichess.

## 📄 License

[GPL-3.0-or-later](LICENSE), like the chess libraries it builds on.
