import { build } from "esbuild";
import { chmodSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const outdir = resolve("release");
const outfile = resolve(outdir, "protaction.mjs");

mkdirSync(outdir, { recursive: true });

await build({
  banner: {
    js: "import { createRequire as __protactionCreateRequire } from 'node:module'; const require = __protactionCreateRequire(import.meta.url);"
  },
  bundle: true,
  entryPoints: [resolve("src/cli/index.ts")],
  external: [],
  format: "esm",
  logLevel: "info",
  outfile,
  platform: "node",
  sourcemap: false,
  target: "node22"
});

chmodSync(outfile, 0o755);
