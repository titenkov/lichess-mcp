# lichess-mcp

Talk to your [Lichess](https://lichess.org) account from Claude or any other [MCP](https://modelcontextprotocol.io) client. Browse your games, find out where they went wrong and explore positions.

- "How did I do in rapid this month?"
- "Review my last loss. What was the first real mistake?"
- "Which openings do I lose with as Black?"
- "What do masters play after 1. e4 c5 2. Nf3 d6 3. d4?"

## Connect

### Hosted

Add this address to your client and log in with Lichess when it asks:

```
https://mcp.titenkov.com/lichess
```

In Claude Code:

```bash
claude mcp add --transport http lichess https://mcp.titenkov.com/lichess
```

### Local

The local version comes with Stockfish, so it can also analyse games and positions that Lichess has no evaluation for. It needs Node.js 22 or newer.

```bash
claude mcp add lichess --env LICHESS_TOKEN=lip_... -- npx -y @titenkov/lichess-mcp
```

Other clients take the same thing as JSON:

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

[Create a token](https://lichess.org/account/oauth/token/create?scopes[]=study:read&scopes[]=follow:read&scopes[]=follow:write&scopes[]=note:write&description=lichess-mcp) with the scopes `study:read`, `follow:read`, `follow:write` and `note:write`. Leave out the two `write` scopes if you only want to read. Without a token you can still look up public data.

## Tools

| Tool                 | What it does                                                       |
| -------------------- | ------------------------------------------------------------------ |
| `get_profile`        | Ratings, game counts and playing time                              |
| `get_performance`    | Statistics for one time control                                    |
| `get_rating_history` | Rating over time                                                   |
| `list_games`         | Finished games, filtered by date, time control, colour or opponent |
| `get_game`           | One game as PGN with clocks and evaluations                        |
| `list_ongoing_games` | Your games in progress                                             |
| `import_game` ✏️     | Import a PGN                                                       |
| `analyze_game`       | Accuracy, mistakes and better lines for a finished game            |
| `evaluate_position`  | Best lines from the tablebase, the Lichess cloud or Stockfish      |
| `explore_openings`   | How moves scored in master games or on Lichess                     |
| `list_studies`       | A player's studies                                                 |
| `get_study`          | A study or chapter as PGN                                          |
| `list_following`     | Players you follow                                                 |
| `set_following` ✏️   | Follow or unfollow a player                                        |
| `get_player_notes`   | Your private notes about a player                                  |
| `add_player_note` ✏️ | Write a private note about a player                                |

✏️ changes something on Lichess. The hosted server only offers these tools if you allow it when you connect.

### What it won't do

- **Help during a game.** Positions from your ongoing games are refused. Outside help is against the [fair play rules](https://lichess.org/page/fair-play). This is a safety net and not a guarantee: staying within the rules is up to you.
- **Play or chat for you.** There are no tools for moves, challenges or messages.

## Privacy

The hosted server keeps your Lichess token encrypted with a key that only your MCP client holds. It stores no games and no conversations. To disconnect, remove the server from your client and revoke its token in your [Lichess security settings](https://lichess.org/account/security).

## Development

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

## Credits

[karayaman/lichess-mcp](https://github.com/karayaman/lichess-mcp) covers the whole Lichess API and showed what to look out for. Chess rules come from [chessops](https://github.com/niklasf/chessops) and the engine is [Stockfish.js](https://github.com/nmrugg/stockfish.js).

This project is not affiliated with Lichess.

## License

[GPL-3.0-or-later](LICENSE), like the chess libraries it builds on.
