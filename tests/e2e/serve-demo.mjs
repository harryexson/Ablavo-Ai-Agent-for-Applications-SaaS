/**
 * Starts the platform API and the sample host app against a throwaway database, for the browser tests.
 * Seeds first; writes nothing inside the repository and never touches your local development data.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const dir = mkdtempSync(path.join(tmpdir(), "e2e-demo-"));
const url = (p) => p.replaceAll("\\", "/");
const env = {
  ...process.env,
  NODE_ENV: "development",
  DATABASE_URL: `file://${url(path.join(dir, "db"))}`,
  LOCAL_STORAGE_DIR: path.join(dir, "objects"),
  SEED_CREDENTIALS_FILE: path.join(dir, "credentials"),
  SEED_ENV_DIR: dir,
  LOG_LEVEL: "warn",
};

const seed = spawnSync(process.execPath, ["--import", "tsx", "scripts/seed-demo.ts"], { cwd: root, env, stdio: "inherit" });
if (seed.status !== 0) process.exit(seed.status ?? 1);

const readEnv = (file) =>
  Object.fromEntries(
    readFileSync(path.join(dir, file), "utf8")
      .split(/\r?\n/)
      .filter((line) => /^[A-Z_]+=/.test(line))
      .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
  );

const children = [];
const start = (cwd, port, extra) => children.push(spawn(process.execPath, ["--import", "tsx", "src/server.ts"], { cwd: path.join(root, cwd), env: { ...env, PORT: String(port), ...extra }, stdio: "inherit" }));

const stop = () => {
  for (const child of children) child.kill();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* the database may still be closing */
  }
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

start("apps/api", 4000, readEnv("demo-api.env"));
for (let i = 0; i < 120; i++) {
  if (await fetch("http://localhost:4000/ready").then((r) => r.ok, () => false)) break;
  await new Promise((resolve) => setTimeout(resolve, 500));
}
// The demo app is started last: Playwright waits for it, so by then the API is ready too.
start("apps/demo-app", 5173, readEnv("demo-app.env"));
