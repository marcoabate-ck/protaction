import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/router.js";
import { ExitCodes } from "../src/shared/exit-codes.js";

describe("CLI help", () => {
  it("prints root help", async () => {
    const result = await runCli(["--help"]);

    expect(result.exitCode).toBe(ExitCodes.success);
    expect(result.stdout).toContain("Protaction");
    expect(result.stdout).toContain("preview");
    expect(result.stderr).toBe("");
  });

  it.each(["init", "doctor", "preview", "detect", "shim"])(
    "prints command help for %s",
    async (command) => {
      const result = await runCli([command, "--help"]);

      expect(result.exitCode).toBe(ExitCodes.success);
      expect(result.stdout).toContain(`Protaction ${command}`);
      expect(result.stdout).toContain("Usage:");
      expect(result.stderr).toBe("");
    }
  );

  it("returns a usage error for unknown commands", async () => {
    const result = await runCli(["unknown"]);

    expect(result.exitCode).toBe(ExitCodes.usage);
    expect(result.stderr).toContain("Unknown command: unknown");
    expect(result.stdout).toBe("");
  });
});
