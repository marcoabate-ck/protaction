import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const releaseDir = resolve("release");
const files = readdirSync(releaseDir)
  .filter((file) => file !== "SHA256SUMS" && !file.endsWith(".sha256"))
  .sort();

const lines = files.map((file) => {
  const buffer = readFileSync(join(releaseDir, file));
  const digest = createHash("sha256").update(buffer).digest("hex");
  writeFileSync(join(releaseDir, `${file}.sha256`), `${digest}  ${file}\n`);
  return `${digest}  ${file}`;
});

writeFileSync(join(releaseDir, "SHA256SUMS"), `${lines.join("\n")}\n`);
