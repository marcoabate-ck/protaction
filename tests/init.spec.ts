import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/router.js";
import { ExitCodes } from "../src/shared/exit-codes.js";

describe("init command", () => {
  it("creates a conservative default YAML config with --yes", async () => {
    const cwd = createTempDir();

    const result = await runCli(["init", "--yes"], {
      cwd,
      isInteractive: false
    });

    const configPath = join(cwd, "protaction.config.yaml");
    expect(result.exitCode).toBe(ExitCodes.success);
    expect(existsSync(configPath)).toBe(true);
    expect(readFileSync(configPath, "utf8")).toContain("mode: warn");
    expect(readFileSync(configPath, "utf8")).toContain("allowDependencyAdditions: policy-only");
  });

  it("does not overwrite existing config in --yes mode", async () => {
    const cwd = createTempDir();
    const configPath = join(cwd, "protaction.config.yaml");
    writeFileSync(configPath, "mode: monitor\n");

    const result = await runCli(["init", "--yes"], {
      cwd,
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.failure);
    expect(readFileSync(configPath, "utf8")).toBe("mode: monitor\n");
  });

  it("runs the wizard with supplied answers", async () => {
    const cwd = createTempDir();
    const answers = ["json", "strict", "myAgent", ""];

    const result = await runCli(["init"], {
      cwd,
      isInteractive: true,
      prompt: async () => answers.shift() ?? ""
    });

    const configPath = join(cwd, "protaction.config.json");
    const config = readFileSync(configPath, "utf8");
    expect(result.exitCode).toBe(ExitCodes.success);
    expect(config).toContain('"mode": "strict"');
    expect(config).toContain('"myAgent"');
  });
});

function createTempDir(): string {
  return mkdtempSync(join(tmpdir(), "protaction-init-"));
}
