# Privacy policy

lichess-mcp connects an AI agent of your choice to your Lichess account. It comes in two versions, which treat your data differently. There are no ads, no analytics and no tracking in either.

## Local version

The npm package and the desktop extension run on your computer. They talk to Lichess directly and send nothing to the author of this project. Your Lichess token stays in the configuration of your MCP client.

## Hosted version

The server at `mcp.titenkov.com` is run by Pavel Titenkov on Cloudflare Workers.

| What it keeps                                                               | Why                      | For how long                                                                         |
| --------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------ |
| Your Lichess token, encrypted with a key that only your MCP client holds    | To call Lichess for you  | Until the connection has been unused for 60 days, or 30 days if it was never renewed |
| Your Lichess user ID, the permissions you gave and the app you gave them to | To manage the connection | As long as the connection                                                            |
| The name and addresses an app registers with                                | To let the app log in    | 90 days                                                                              |
| Technical logs: address, time and result of requests, and error messages    | To find faults and abuse | A few days, as set by Cloudflare                                                     |

It does not store your games, studies, notes or conversations. They pass through while a request is being answered.

## Who else gets data

- **Lichess** answers the requests. See its [privacy policy](https://lichess.org/privacy).
- **Your MCP client and its AI provider** receive the results of the tools you use. Their own privacy policies apply.
- **Cloudflare** runs the hosted server and processes its traffic. See its [privacy policy](https://www.cloudflare.com/privacypolicy/).

Data is not sold or given to anyone else.

## Disconnecting

Remove the server from your client and revoke its token in your [Lichess security settings](https://lichess.org/account/security). The token stops working at once, and what is left of the connection expires as described above. To have it deleted earlier, get in touch.

## Contact

Open an [issue](https://github.com/titenkov/lichess-mcp/issues). For anything that should not be public, use a [private report](https://github.com/titenkov/lichess-mcp/security/advisories/new).
