import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import type { Engine, EngineAnalysis, SearchLimits } from "./engine.ts";
import { SearchOutput } from "./uci.ts";

/** How long past its time limit a search may run before the engine counts as stuck. */
const GRACE_MS = 15_000;

/**
 * Runs Stockfish (WebAssembly) in a child process and talks UCI to it. The process starts with the
 * first search, handles one search at a time and is replaced if it dies.
 */
export class Stockfish implements Engine {
  readonly name = "Stockfish 19 lite";
  readonly #script: string;
  #process: ChildProcessWithoutNullStreams | undefined;
  #queue: Promise<unknown> = Promise.resolve();

  /** `script` is the path of the engine's .js file, with its .wasm file next to it. */
  constructor(script: string) {
    this.#script = script;
  }

  analyse(fen: string, limits: SearchLimits): Promise<EngineAnalysis> {
    const result = this.#queue.then(() => this.#search(fen, limits));
    this.#queue = result.catch(() => {});
    return result;
  }

  close(): void {
    this.#process?.kill();
    this.#process = undefined;
  }

  #search(fen: string, { timeMs, lines = 1 }: SearchLimits): Promise<EngineAnalysis> {
    const engine = this.#start();
    const output = new SearchOutput(fen.split(" ")[1] === "b" ? "black" : "white");
    const { promise, resolve, reject } = Promise.withResolvers<EngineAnalysis>();

    const reader = createInterface({ input: engine.stdout });
    reader.on("line", (line) => {
      output.read(line);
      if (line.startsWith("bestmove")) resolve(output.result());
    });
    const fail = () => reject(new Error("Stockfish stopped unexpectedly."));
    engine.once("error", fail);
    engine.once("exit", fail);
    const timer = setTimeout(() => {
      reject(new Error("Stockfish did not answer in time."));
      this.close();
    }, timeMs + GRACE_MS);

    engine.stdin.write(
      `setoption name MultiPV value ${lines}\nposition fen ${fen}\ngo movetime ${timeMs}\n`,
    );

    return promise.finally(() => {
      clearTimeout(timer);
      reader.close();
      engine.off("error", fail);
      engine.off("exit", fail);
    });
  }

  #start(): ChildProcessWithoutNullStreams {
    if (this.#process && this.#process.exitCode === null && !this.#process.killed) {
      return this.#process;
    }
    const engine = spawn(process.execPath, [this.#script], {
      // Inside a desktop app the "Node.js" running this can be Electron, which needs to be told.
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    });
    // Failures reach the caller through the search; these only prevent an unhandled event.
    engine.on("error", () => {});
    engine.stdin.on("error", () => {});
    engine.stderr.resume();
    engine.stdin.write("uci\n");
    this.#process = engine;
    return engine;
  }
}
