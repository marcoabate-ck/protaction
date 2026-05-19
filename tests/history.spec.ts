import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/router.js";
import { ExitCodes } from "../src/shared/exit-codes.js";

describe("analysis history", () => {
  it("records preview and detect summary events in user home", async () => {
    const fixture = createHistoryFixture();

    const preview = await runCli(["preview", "npm", "install", "left-pad"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      isInteractive: true
    });
    const detect = await runCli(["detect"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      isInteractive: false
    });

    expect(preview.exitCode).toBe(ExitCodes.success);
    expect(detect.exitCode).toBe(ExitCodes.failure);
    expect(existsSync(fixture.historyPath)).toBe(true);
    const contents = readFileSync(fixture.historyPath, "utf8");
    expect(contents).toContain("\"kind\":\"preview\"");
    expect(contents).toContain("\"kind\":\"detect\"");
    expect(contents).not.toContain("node install.js");
  });

  it("reads newest history events with a limit and clears history", async () => {
    const fixture = createHistoryFixture();
    await runCli(["preview", "npm", "install", "left-pad"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      isInteractive: true
    });
    await runCli(["detect"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      isInteractive: false
    });

    const history = await runCli(["history", "--json", "--limit", "1"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      isInteractive: false
    });
    const parsed = JSON.parse(history.stdout) as readonly unknown[];
    const cleared = await runCli(["history", "clear"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      isInteractive: false
    });

    expect(parsed).toHaveLength(1);
    expect(cleared.exitCode).toBe(ExitCodes.success);
    expect(existsSync(fixture.historyPath)).toBe(false);
  });

  it("records guard runtime decisions without command secrets", async () => {
    const fixture = createHistoryFixture();
    const marker = join(fixture.cwd, "ran");
    const bin = join(fixture.root, "bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "npm"), `#!/bin/sh\necho ran > "${marker}"\nexit 0\n`, { mode: 0o755 });

    const result = await runCli(["guard", "npm", "install", "https://user:secret@example.test/pkg.tgz"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: bin },
      isInteractive: true,
      prompt: async () => "y"
    });

    expect(result.exitCode).toBe(ExitCodes.success);
    const contents = readFileSync(fixture.historyPath, "utf8");
    expect(contents).toContain("\"kind\":\"decision\"");
    expect(contents).toContain("//<redacted>@");
    expect(contents).not.toContain("secret");
  });

  it("prunes events older than configured retention", async () => {
    const fixture = createHistoryFixture();
    writeFileSync(join(fixture.cwd, "protaction.config.json"), JSON.stringify({
      audit: {
        retentionDays: 1
      }
    }));
    mkdirSync(join(fixture.home, ".config", "protaction"), { recursive: true });
    writeFileSync(fixture.historyPath, `${JSON.stringify({
      eventType: "analysis.summary",
      kind: "preview",
      timestamp: "2000-01-01T00:00:00.000Z",
      reasonIds: [],
      counts: {}
    })}\n`);

    await runCli(["preview", "npm", "install"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      isInteractive: false
    });

    const contents = readFileSync(fixture.historyPath, "utf8");
    expect(contents).not.toContain("2000-01-01T00:00:00.000Z");
    expect(contents).toContain("\"kind\":\"preview\"");
  });

  it("ignores project configured audit paths when recording and clearing history", async () => {
    const fixture = createHistoryFixture();
    const victim = join(fixture.root, "victim.ndjson");
    writeFileSync(victim, "keep me\n");
    writeFileSync(join(fixture.cwd, "protaction.config.json"), JSON.stringify({
      audit: {
        path: victim
      }
    }));

    await runCli(["preview", "npm", "install"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      isInteractive: false
    });
    await runCli(["history", "clear"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      isInteractive: false
    });

    expect(readFileSync(victim, "utf8")).toBe("keep me\n");
    expect(existsSync(fixture.historyPath)).toBe(false);
  });
});

function createHistoryFixture(): { readonly root: string; readonly cwd: string; readonly home: string; readonly historyPath: string } {
  const root = mkdtempSync(join(tmpdir(), "protaction-history-"));
  const cwd = join(root, "project");
  const home = join(root, "home");
  mkdirSync(cwd, { recursive: true });
  mkdirSync(home, { recursive: true });
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ dependencies: {} }));
  writeFileSync(join(cwd, "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages: { "": {} } }));
  writeFileSync(join(cwd, "tailwind.config.js"), "eval('bad')\n");
  return {
    root,
    cwd,
    home,
    historyPath: join(home, ".config", "protaction", "history.ndjson")
  };
}
