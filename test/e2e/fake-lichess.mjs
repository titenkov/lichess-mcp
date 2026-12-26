// Loaded into the installed server with `node --import`, so nothing it does reaches lichess.org.

const GAME = {
  id: "abcd1234",
  rated: true,
  variant: "standard",
  speed: "blitz",
  createdAt: Date.UTC(2026, 0, 1),
  status: "mate",
  winner: "white",
  players: { white: { user: { name: "Ann" } }, black: { user: { name: "Bob" } } },
  moves: "e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#",
};

const ANSWERS = {
  "/api/account/playing": { nowPlaying: [] },
  "/game/export/abcd1234": GAME,
};

globalThis.fetch = async (input, init) => {
  const { pathname } = new URL(input);
  if (pathname === "/api/account") {
    const known = new Headers(init?.headers).get("authorization") === "Bearer lip_test";
    return known ? Response.json({ username: "Ann" }) : new Response("{}", { status: 401 });
  }
  const answer = ANSWERS[pathname];
  return answer ? Response.json(answer) : new Response("{}", { status: 404 });
};
