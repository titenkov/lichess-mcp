import { defineConfig } from "tsdown";

const engine = "node_modules/stockfish/bin/stockfish-19-lite-single";

export default defineConfig({
  entry: "src/cli.ts",
  platform: "node",
  target: "node22",
  dts: false,
  // The stockfish package holds 400 MB of builds, this one is under 2 MB. It is CommonJS, hence .cjs.
  copy: [
    { from: `${engine}.js`, to: "dist/stockfish", rename: "stockfish.cjs" },
    { from: `${engine}.wasm`, to: "dist/stockfish", rename: "stockfish.wasm" },
    { from: "node_modules/stockfish/Copying.txt", to: "dist/stockfish" },
  ],
});
