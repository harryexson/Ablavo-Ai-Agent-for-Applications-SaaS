// Builds the Chrome extension into a folder you can load with "Load unpacked".
// The extension reuses the same TypeScript that the tests cover (redaction + recorder). Chrome cannot
// load TypeScript, so those two files are transpiled and their imports rewritten to local .js files.
//
//   node scripts/build-extension.mjs [outDir]      default: apps/extension/dist
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function transpile(file) {
  const source = await readFile(file, "utf8");
  return ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022, removeComments: false } }).outputText;
}

export async function buildExtension(outDir = join(root, "apps/extension/dist")) {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(join(outDir, "vendor"), { recursive: true });
  await cp(join(root, "apps/extension/manifest.json"), join(outDir, "manifest.json"));
  for (const f of ["background.js", "content.js", "offscreen.js", "offscreen.html", "popup.html", "popup.js"]) await cp(join(root, "apps/extension/src", f), join(outDir, f));
  await writeFile(join(outDir, "vendor/redaction.js"), await transpile(join(root, "packages/redaction/src/index.ts")));
  const recorder = (await transpile(join(root, "packages/recorder/src/index.ts"))).replace(/from\s+["']\.\.\/\.\.\/redaction\/src\/index["']/g, 'from "./redaction.js"');
  await writeFile(join(outDir, "vendor/recorder.js"), recorder);
  return outDir;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const out = await buildExtension(process.argv[2] ? resolve(process.argv[2]) : undefined);
  console.log(`Built extension in ${out}`);
}
