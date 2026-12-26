/**
 * Builds everything a release consists of into build/:
 * - the npm package
 * - lichess-mcp.mcpb, that same package with its dependencies as a one-click desktop extension
 * - server.json, the entry for the MCP Registry
 * The files in packaging/ get their version from package.json.
 */
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pkg from "../package.json" with { type: "json" };

const root = resolve(import.meta.dirname, "..");
const build = join(root, "build");
const tarball = join(build, `titenkov-lichess-mcp-${pkg.version}.tgz`);
const run = (command: string, cwd = root) =>
  execSync(command, { cwd, stdio: ["ignore", "ignore", "inherit"] });

rmSync(build, { recursive: true, force: true });
mkdirSync(build);
run(`npm pack --loglevel error --pack-destination "${build}"`);

const server = readTemplate("server.json");
for (const item of [server, ...server.packages]) item.version = pkg.version;
writeJson(join(build, "server.json"), server);

const bundle = mkdtempSync(join(tmpdir(), "lichess-mcpb-"));
try {
  writeJson(join(bundle, "package.json"), { private: true });
  run(`npm install --omit=dev --no-audit --no-fund --loglevel error "${tarball}"`, bundle);
  writeJson(join(bundle, "manifest.json"), {
    ...readTemplate("manifest.json"),
    version: pkg.version,
  });
  copyFileSync(join(root, "packaging/icon.png"), join(bundle, "icon.png"));
  run(`npx --no-install mcpb pack "${bundle}" "${join(build, "lichess-mcp.mcpb")}"`);
} finally {
  rmSync(bundle, { recursive: true, force: true });
}

function readTemplate(name: string) {
  return JSON.parse(readFileSync(join(root, "packaging", name), "utf8"));
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}
