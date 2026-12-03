/**
 * Builds installable packages for the browser SDKs: compiled ESM plus type declarations in dist/.
 * Inside the monorepo the packages keep resolving to src/; `publishConfig` switches to dist/ when packed.
 *
 *   pnpm sdk:build            build
 *   pnpm sdk:verify           build, pack, install into an empty project outside the repo and use it
 *
 * Nothing here publishes to a registry.
 */
import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const PACKAGES = ["javascript-sdk", "widget", "react-sdk"]; // dependency order
const run = (command, cwd = root) => execSync(command, { cwd, stdio: ["ignore", "pipe", "inherit"] }).toString();

/** Node's ESM loader (and TypeScript's NodeNext mode) require file extensions on relative imports. */
function addExtensions(dir) {
  for (const entry of readdirSync(dir, { recursive: true })) {
    const file = path.join(dir, String(entry));
    if (!/(\.js|\.d\.ts)$/.test(file) || file.endsWith("widget.js")) continue;
    const source = readFileSync(file, "utf8");
    writeFileSync(file, source.replace(/(from\s+|import\s*\(\s*|import\s+)(["'])(\.\.?\/[^"']+?)(?<!\.js)\2/g, "$1$2$3.js$2"));
  }
}

for (const name of PACKAGES) {
  const dir = path.join(root, "packages", name);
  rmSync(path.join(dir, "dist", "esm"), { recursive: true, force: true });
  rmSync(path.join(dir, "dist", "types"), { recursive: true, force: true });
  run(`pnpm exec tsc -p tsconfig.build.json`, dir);
  addExtensions(path.join(dir, "dist"));
  console.log(`built ${name}`);
}
run("pnpm widget:build"); // the drop-in <script> bundle

if (process.argv.includes("--verify")) {
  const out = mkdtempSync(path.join(tmpdir(), "sdk-verify-"));
  const packs = path.join(out, "packs");
  const consumer = path.join(out, "consumer");
  mkdirSync(packs);
  mkdirSync(consumer);
  for (const name of PACKAGES) run(`pnpm pack --pack-destination "${packs}"`, path.join(root, "packages", name));
  const tarballs = readdirSync(packs).map((f) => `"${path.join(packs, f)}"`);

  writeFileSync(path.join(consumer, "package.json"), JSON.stringify({ name: "independent-consumer", private: true, type: "module" }));
  run(`npm install --no-audit --no-fund ${tarballs.join(" ")} react@19 react-dom@19 @types/react@19 typescript@5`, consumer);
  writeFileSync(
    path.join(consumer, "app.tsx"),
    `import { AgentClient, createAgentClient, fromEndpoint, type Bootstrap } from "@ablavo/sdk";
import { mountWidget, type WidgetOptions } from "@ablavo/widget";
import { AgentProvider, AgentWidget, useAgent, useOnboarding } from "@ablavo/react";
const client: AgentClient = createAgentClient({ apiUrl: "https://api.example", getSessionToken: fromEndpoint("/session") });
export const boot = (): Promise<Bootstrap> => client.bootstrap();
function Inner() { const { ask } = useAgent(); const { plans } = useOnboarding(); void ask; return <span>{plans.length}</span>; }
export const App = () => <AgentProvider apiUrl="https://api.example" sessionEndpoint="/session"><Inner /><AgentWidget /></AgentProvider>;
export type { WidgetOptions };
export { mountWidget };
`,
  );
  writeFileSync(
    path.join(consumer, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext", strict: true, jsx: "react-jsx", outDir: "out", lib: ["ES2022", "DOM"] }, files: ["app.tsx"] }),
  );
  run("npx tsc", consumer);
  // Plain Node (no bundler, no TypeScript loader): server rendering must not touch the DOM.
  writeFileSync(
    path.join(consumer, "smoke.mjs"),
    `import assert from "node:assert";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { createAgentClient } from "@ablavo/sdk";
import { App } from "./out/app.js";
let seen;
const client = createAgentClient({ apiUrl: "https://api.example/", getSessionToken: async () => "ast_x", fetch: async (url, init) => { seen = { url, auth: init.headers.authorization }; return new Response('{"agent":{}}', { status: 200 }); } });
await client.bootstrap();
assert.deepEqual(seen, { url: "https://api.example/v1/agent/bootstrap", auth: "Bearer ast_x" });
assert.match(renderToString(createElement(App)), /0/);
console.log("independent install: types compile, ESM imports, request signing and server rendering work");
`,
  );
  console.log(run("node smoke.mjs", consumer).trim());
  rmSync(out, { recursive: true, force: true });
}
