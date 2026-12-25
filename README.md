<div align="center">

<img src=".github/assets/banner.svg" alt="lichess-mcp: your Lichess account, in conversation" width="100%">

# lichess-mcp

**Talk to your [Lichess](https://lichess.org) account from Claude or any other [MCP](https://modelcontextprotocol.io) client.**<br>
Browse your games, find out where they went wrong and explore positions.

[![CI](https://github.com/titenkov/lichess-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/titenkov/lichess-mcp/actions/workflows/ci.yml)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-d39a62)](LICENSE)
[![Node.js 22+](https://img.shields.io/badge/node-22%2B-5fa04e?logo=nodedotjs&logoColor=white)](https://nodejs.org)

[![Add to Cursor](https://img.shields.io/badge/Add_to-Cursor-1c1917?style=for-the-badge&logo=cursor&logoColor=white)](https://cursor.com/en/install-mcp?name=lichess&config=eyJ1cmwiOiJodHRwczovL21jcC50aXRlbmtvdi5jb20vbGljaGVzcyJ9)
[![Add to VS Code](https://img.shields.io/badge/Add_to-VS_Code-0098ff?style=for-the-badge)](https://insiders.vscode.dev/redirect/mcp/install?name=lichess&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmcp.titenkov.com%2Flichess%22%7D)

[Quick start](#-quick-start) · [Example](#-example) · [Tools](#-tools) · [Fair play](#-fair-play) · [Privacy](#-privacy) · [Development](#-development)

</div>

## ✨ What you can ask

- 📈 "How did I do in rapid this month?"
- 🔍 "Review my last loss. What was the first real mistake?"
- 📖 "Which openings do I lose with as Black?"
- 🏆 "What do masters play after 1. e4 c5 2. Nf3 d6 3. d4?"
- 📝 "Save a note that this player always goes for the Scholar's Mate."

## 🚀 Quick start

|              | ☁️ Hosted                                         | 💻 Local                                         |
| ------------ | ------------------------------------------------- | ------------------------------------------------ |
| **Setup**    | Add a URL and log in with Lichess                 | Run with Node.js 22 or newer and a Lichess token |
| **Analysis** | Lichess analysis, cloud evaluations and tablebase | The same plus the bundled Stockfish 19           |
| **Best for** | Getting started                                   | Games and positions Lichess has not evaluated    |

### Hosted

Use the buttons above or add this address to your client. It asks you to log in with Lichess.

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
<summary><b>Other clients</b></summary>

Most clients take a JSON entry like this one:

```json
{
  "mcpServers": {
    "lichess": { "url": "https://mcp.titenkov.com/lichess" }
  }
}
```

</details>

### Local

The local version comes with Stockfish, so it can also analyse games and positions that Lichess has no evaluation for. It needs Node.js 22 or newer.

```bash
claude mcp add lichess --env LICHESS_TOKEN=lip_... -- npx -y @titenkov/lichess-mcp
```

<details>
<summary><b>Other clients</b></summary>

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

[Create a token](https://lichess.org/account/oauth/token/create?scopes[]=study:read&scopes[]=follow:read&scopes[]=follow:write&scopes[]=note:write&description=lichess-mcp) with the scopes `study:read`, `follow:read`, `follow:write` and `note:write`. Leave out the two `write` scopes if you only want to read. Without a token you can still look up public data.

## 💬 Example

> **Review this game: lichess.org/L07dBpjM**

`analyze_game` returns the accuracy of both players and the moments that decided the game. This is its real output for that game, laid out as a table:

|          | Accuracy | Inaccuracies | Mistakes | Blunders |
| -------- | -------- | ------------ | -------- | -------- |
| ⚪ White | 90%      | 2            | 0        | 1        |
| ⚫ Black | 98%      | 0            | 0        | 0        |

| Move    | Judgment   | Evaluation    | Better was |
| ------- | ---------- | ------------- | ---------- |
| 34. Bd3 | Blunder    | -1.08 → -3.79 | 34. Nxc6+  |
| 35. Nc2 | Inaccuracy | -3.26 → -4.44 | 35. Kg3    |
| 37. Kg3 | Inaccuracy | -4.15 → -5.23 | 37. c5     |

Your assistant turns this into an explanation and you can keep asking about any position.

## 🧰 Tools

### 👤 Account

| Tool                 | What it does                          |
| -------------------- | ------------------------------------- |
| `get_profile`        | Ratings, game counts and playing time |
| `get_performance`    | Statistics for one time control       |
| `get_rating_history` | Rating over time                      |

### ♟️ Games

| Tool                 | What it does                                                       |
| -------------------- | ------------------------------------------------------------------ |
| `list_games`         | Finished games, filtered by date, time control, colour or opponent |
| `get_game`           | One game as PGN with clocks and evaluations                        |
| `list_ongoing_games` | Your games in progress                                             |
| `import_game` ✏️     | Import a PGN                                                       |

### 🔬 Analysis

| Tool                | What it does                                                  |
| ------------------- | ------------------------------------------------------------- |
| `analyze_game`      | Accuracy, mistakes and better lines for a finished game       |
| `evaluate_position` | Best lines from the tablebase, the Lichess cloud or Stockfish |
| `explore_openings`  | How moves scored in master games or on Lichess                |

### 📚 Studies

| Tool           | What it does              |
| -------------- | ------------------------- |
| `list_studies` | A player's studies        |
| `get_study`    | A study or chapter as PGN |

### 👥 Players

| Tool                 | What it does                        |
| -------------------- | ----------------------------------- |
| `list_following`     | Players you follow                  |
| `set_following` ✏️   | Follow or unfollow a player         |
| `get_player_notes`   | Your private notes about a player   |
| `add_player_note` ✏️ | Write a private note about a player |

✏️ changes something on Lichess. The hosted server only offers these tools if you allow it when you connect.

## 🤝 Fair play

- 🚫 **No help during a game.** Positions from your ongoing games are refused. Outside help is against the [fair play rules](https://lichess.org/page/fair-play). This is a safety net and not a guarantee: staying within the rules is up to you.
- 🚫 **No playing or chatting for you.** There are no tools for moves, challenges or messages.

## 🔒 Privacy

The hosted server keeps your Lichess token encrypted with a key that only your MCP client holds. It stores no games and no conversations. To disconnect, remove the server from your client and revoke its token in your [Lichess security settings](https://lichess.org/account/security).

## 🔧 Development

```bash
pnpm install
pnpm test        # unit tests, the hosted server in workerd and the built package over stdio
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
```

Work happens on `main` in small [conventional commits](https://www.conventionalcommits.org). To release, run `npm version minor -m "chore(release): v%s"` and push the tag.

To host your own copy, change the address in `wrangler.jsonc` and run `pnpm run deploy`.

## 🙏 Credits

[karayaman/lichess-mcp](https://github.com/karayaman/lichess-mcp) covers the whole Lichess API and showed what to look out for. Chess rules come from [chessops](https://github.com/niklasf/chessops) and the engine is [Stockfish.js](https://github.com/nmrugg/stockfish.js).

This project is not affiliated with Lichess.

## 📄 License

[GPL-3.0-or-later](LICENSE), like the chess libraries it builds on.
