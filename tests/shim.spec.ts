import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/router.js";
import { getShimStatus, installShim, removeShim } from "../src/shim/manager.js";
import { getShimPath, getShimPaths } from "../src/shim/paths.js";
import { resolveRealPackageManagerBinary } from "../src/shim/resolver.js";
import { ExitCodes } from "../src/shared/exit-codes.js";

describe("shim", () => {
  it("installs and removes a managed npm shim", () => {
    const fixture = createShimFixture();
    const result = installShim("npm", [fixture.bin], fixture.home, fixture.entry);
    const shimPath = getShimPath(fixture.home, "npm");

    expect(result.status.state).toBe("inactive");
    expect(existsSync(shimPath)).toBe(true);
    expect(readFileSync(shimPath, "utf8")).toContain("PROTACTION_MANAGED_SHIM");

    const removed = removeShim("npm", [fixture.bin], fixture.home);
    expect(removed.status.state).toBe("not installed");
    expect(existsSync(shimPath)).toBe(false);
  });

  it("refuses to overwrite unmanaged shim files", () => {
    const fixture = createShimFixture();
    const shimPath = getShimPath(fixture.home, "npm");
    mkdirSync(getShimPaths(fixture.home).shimDir, { recursive: true });
    writeFileSync(shimPath, "unmanaged\n", { mode: 0o755 });

    expect(() => installShim("npm", [fixture.bin], fixture.home, fixture.entry)).toThrow(/unmanaged/);
  });

  it("detects active shim and resolves real npm without recursion", () => {
    const fixture = createShimFixture();
    installShim("npm", [fixture.bin], fixture.home, fixture.entry);
    const shimDir = getShimPaths(fixture.home).shimDir;
    const status = getShimStatus("npm", [shimDir, fixture.bin], fixture.home);
    const resolution = resolveRealPackageManagerBinary("npm", [shimDir, fixture.bin], fixture.home);

    expect(status.state).toBe("active");
    expect(status.realBinaryPath).toBe(join(fixture.bin, "npm"));
    expect(resolution.resolvedPath).toBe(join(fixture.bin, "npm"));
    expect(resolution.recursionRisk).toBe(false);
  });

  it("supports shim status through the CLI", async () => {
    const fixture = createShimFixture();

    const result = await runCli(["shim", "status"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.success);
    expect(result.stdout).toContain("Protaction shim status");
    expect(result.stdout).toContain("npm");
    expect(result.stdout).toContain("pnpm");
    expect(result.stdout).toContain("yarn");
  });

  it("installs and removes npm shim through the CLI", async () => {
    const fixture = createShimFixture();

    const installed = await runCli(["shim", "--npm"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });
    const removed = await runCli(["shim", "remove", "--npm"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(installed.exitCode).toBe(ExitCodes.success);
    expect(installed.stdout).toContain("npm shim installed");
    expect(removed.exitCode).toBe(ExitCodes.success);
    expect(removed.stdout).toContain("npm shim removed");
  });

  it("installs and removes all selected shims through the CLI", async () => {
    const fixture = createShimFixture();
    writeFileSync(join(fixture.bin, "pnpm"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    writeFileSync(join(fixture.bin, "yarn"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });

    const installed = await runCli(["shim", "--all"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });
    const removed = await runCli(["shim", "remove", "--all"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(installed.exitCode).toBe(ExitCodes.success);
    expect(installed.stdout).toContain("npm shim installed");
    expect(installed.stdout).toContain("pnpm shim installed");
    expect(installed.stdout).toContain("yarn shim installed");
    expect(removed.exitCode).toBe(ExitCodes.success);
    expect(removed.stdout).toContain("npm shim removed");
    expect(removed.stdout).toContain("pnpm shim removed");
    expect(removed.stdout).toContain("yarn shim removed");
  });

  it("guard blocks before real npm execution when policy requires review", async () => {
    const fixture = createShimFixture();
    writeFileSync(
      join(fixture.cwd, "package.json"),
      JSON.stringify({ dependencies: { leftpad: "^1.0.0" } })
    );

    const result = await runCli(["guard", "npm", "install"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.failure);
    expect(result.stdout).toContain("Protaction preview");
    expect(result.stderr).toContain("Blocked by Protaction policy");
  });

  it("guard lets an interactive human approve review once before execution", async () => {
    const fixture = createShimFixture();
    const marker = join(fixture.cwd, "ran");
    writeFileSync(
      join(fixture.cwd, "package.json"),
      JSON.stringify({ dependencies: { leftpad: "^1.0.0" } })
    );
    writeFileSync(join(fixture.bin, "npm"), `#!/bin/sh\necho ran > "${marker}"\nexit 0\n`, { mode: 0o755 });

    const result = await runCli(["guard", "npm", "install"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: true,
      prompt: async () => "y"
    });

    expect(result.exitCode).toBe(ExitCodes.success);
    expect(existsSync(marker)).toBe(true);
  });

  it("guard blocks an interactive human denial without execution", async () => {
    const fixture = createShimFixture();
    const marker = join(fixture.cwd, "ran");
    writeFileSync(
      join(fixture.cwd, "package.json"),
      JSON.stringify({ dependencies: { leftpad: "^1.0.0" } })
    );
    writeFileSync(join(fixture.bin, "npm"), `#!/bin/sh\necho ran > "${marker}"\nexit 0\n`, { mode: 0o755 });

    const result = await runCli(["guard", "npm", "install"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: true,
      prompt: async () => "n"
    });

    expect(result.exitCode).toBe(ExitCodes.failure);
    expect(existsSync(marker)).toBe(false);
    expect(result.stderr).toContain("Blocked by Protaction policy");
  });

  it("guard blocks baseline lockfile scripts before real npm execution", async () => {
    const fixture = createShimFixture();
    const marker = join(fixture.cwd, "ran");
    writeFileSync(join(fixture.cwd, "package.json"), JSON.stringify({ dependencies: { scripted: "^2.0.0" } }));
    writeFileSync(
      join(fixture.cwd, "package-lock.json"),
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "": {
            dependencies: {
              scripted: "^2.0.0"
            }
          },
          "node_modules/scripted": {
            version: "2.0.0",
            resolved: "https://registry.npmjs.org/scripted/-/scripted-2.0.0.tgz",
            scripts: {
              postinstall: "node install.js"
            }
          }
        }
      })
    );
    writeFileSync(join(fixture.bin, "npm"), `#!/bin/sh\necho ran > "${marker}"\nexit 0\n`, { mode: 0o755 });

    const result = await runCli(["guard", "npm", "install"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.failure);
    expect(result.stdout).toContain("Executable lifecycle scripts:");
    expect(existsSync(marker)).toBe(false);
  });

  it("guard runs detect before configured package scripts", async () => {
    const fixture = createShimFixture();
    const marker = join(fixture.cwd, "ran");
    writeFileSync(join(fixture.cwd, "package.json"), JSON.stringify({
      scripts: {
        dev: "node server.js"
      }
    }));
    writeFileSync(join(fixture.cwd, "vite.config.js"), "eval('bad')\n");
    writeFileSync(join(fixture.cwd, "protaction.config.json"), JSON.stringify({
      packageManagers: {
        npm: {
          detectBeforeScripts: ["dev"]
        }
      }
    }));
    writeFileSync(join(fixture.bin, "npm"), `#!/bin/sh\necho ran > "${marker}"\nexit 0\n`, { mode: 0o755 });

    const result = await runCli(["guard", "npm", "run", "dev"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.failure);
    expect(result.stdout).toContain("Protaction detect");
    expect(result.stderr).toContain("Blocked by Protaction policy");
    expect(existsSync(marker)).toBe(false);
  });

  it("guard skips automatic detect when detect is disabled", async () => {
    const fixture = createShimFixture();
    const marker = join(fixture.cwd, "ran");
    writeFileSync(join(fixture.cwd, "package.json"), JSON.stringify({
      scripts: {
        dev: "node server.js"
      }
    }));
    writeFileSync(join(fixture.cwd, "vite.config.js"), "eval('bad')\n");
    writeFileSync(join(fixture.cwd, "protaction.config.json"), JSON.stringify({
      detect: {
        enabled: false
      },
      packageManagers: {
        npm: {
          detectBeforeScripts: ["dev"]
        }
      }
    }));
    writeFileSync(join(fixture.bin, "npm"), `#!/bin/sh\necho ran > "${marker}"\nexit 0\n`, { mode: 0o755 });

    const result = await runCli(["guard", "npm", "run", "dev"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.success);
    expect(existsSync(marker)).toBe(true);
  });
});

interface ShimFixture {
  readonly cwd: string;
  readonly home: string;
  readonly bin: string;
  readonly entry: string;
  readonly path: string;
}

function createShimFixture(): ShimFixture {
  const root = mkdtempSync(join(tmpdir(), "protaction-shim-"));
  const cwd = join(root, "project");
  const home = join(root, "home");
  const bin = join(root, "bin");
  const entry = join(root, "dist", "cli", "index.js");
  mkdirSync(cwd, { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(root, "dist", "cli"), { recursive: true });
  writeFileSync(join(bin, "npm"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  writeFileSync(entry, "console.log('entry')\n");

  return {
    cwd,
    home,
    bin,
    entry,
    path: bin + delimiter + "/usr/bin"
  };
}
