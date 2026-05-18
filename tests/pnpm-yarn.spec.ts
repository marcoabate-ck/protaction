import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/router.js";
import { classifyPnpmCommand } from "../src/package-managers/pnpm/classify.js";
import { classifyYarnCommand } from "../src/package-managers/yarn/classify.js";
import { buildPnpmPreviewPlan } from "../src/preview/pnpm-preview.js";
import { buildYarnPreviewPlan } from "../src/preview/yarn-preview.js";
import { getShimPath, getShimPaths } from "../src/shim/paths.js";
import { installShim, removeShim } from "../src/shim/manager.js";
import { ExitCodes } from "../src/shared/exit-codes.js";

describe("pnpm and yarn support", () => {
  it("classifies pnpm and yarn package commands", () => {
    expect(classifyPnpmCommand(["add", "react@19.0.0"]).packageSpecs).toEqual(["react@19.0.0"]);
    expect(classifyPnpmCommand(["install"]).packageSpecs).toEqual([]);
    expect(classifyYarnCommand(["add", "left-pad"]).kind).toBe("install");
    expect(classifyYarnCommand(["up", "react"]).kind).toBe("update");
  });

  it("builds static pnpm preview basics", async () => {
    const cwd = createPreviewFixture("pnpm-lock.yaml");

    const plan = await buildPnpmPreviewPlan({
      cwd,
      commandArgs: ["add", "react@19.0.0"],
      actor: { kind: "human" },
      interactive: true
    });

    expect(plan.packageManager).toBe("pnpm");
    expect(plan.command).toEqual(["pnpm", "add", "react@19.0.0"]);
    expect(plan.newDirectDependencies.map((dependency) => dependency.name)).toEqual(["react"]);
    expect(plan.limitations.some((limitation) => limitation.includes("pnpm lockfile reconstruction is unsupported"))).toBe(true);
    expect(plan.risk.reasons.map((riskReason) => riskReason.id)).toContain("preview.lockfile.unsupported");
    expect(plan.risk.reasons.map((riskReason) => riskReason.id)).toContain("preview.delta.unreliable");
  });

  it("builds static yarn preview basics", async () => {
    const cwd = createPreviewFixture("yarn.lock");

    const plan = await buildYarnPreviewPlan({
      cwd,
      commandArgs: ["add", "react"],
      actor: { kind: "human" },
      interactive: true
    });

    expect(plan.packageManager).toBe("yarn");
    expect(plan.command).toEqual(["yarn", "add", "react"]);
    expect(plan.newDirectDependencies.map((dependency) => dependency.name)).toEqual(["react"]);
    expect(plan.limitations.some((limitation) => limitation.includes("yarn lockfile reconstruction is unsupported"))).toBe(true);
  });

  it("does not classify pnpm manifest dependencies as new without package-lock", async () => {
    const cwd = createPreviewFixture("pnpm-lock.yaml");

    const plan = await buildPnpmPreviewPlan({
      cwd,
      commandArgs: ["install"],
      actor: { kind: "human" },
      interactive: true
    });

    expect(plan.newDirectDependencies).toEqual([]);
    expect(plan.baselineObservations).toEqual([]);
    expect(plan.dependencyGraph).toEqual({
      before: 0,
      after: 0,
      added: 0,
      percent: 0,
      anomalous: false
    });
  });

  it("ignores stale package-lock metadata during pnpm preview", async () => {
    const cwd = createPreviewFixture("pnpm-lock.yaml");
    writeSpuriousPackageLock(cwd);

    const plan = await buildPnpmPreviewPlan({
      cwd,
      commandArgs: ["install"],
      actor: { kind: "human" },
      interactive: true
    });

    expect(plan.newDirectDependencies).toEqual([]);
    expect(plan.baselineObservations).toEqual([]);
    expect(plan.risk.reasons.map((riskReason) => riskReason.evidence)).not.toContain("manifest-only@unknown");
    expect(plan.risk.reasons.map((riskReason) => riskReason.evidence)).not.toContain("postinstall: node stale.js");
  });

  it("does not classify yarn manifest dependencies as new without package-lock", async () => {
    const cwd = createPreviewFixture("yarn.lock");

    const plan = await buildYarnPreviewPlan({
      cwd,
      commandArgs: ["install"],
      actor: { kind: "human" },
      interactive: true
    });

    expect(plan.newDirectDependencies).toEqual([]);
    expect(plan.baselineObservations).toEqual([]);
  });

  it("reports only explicit pnpm and yarn package specs as new direct dependencies", async () => {
    const cwd = createPreviewFixture("pnpm-lock.yaml");

    const pnpm = await buildPnpmPreviewPlan({
      cwd,
      commandArgs: ["add", "react@19.0.0", "@scope/pkg"],
      actor: { kind: "human" },
      interactive: true
    });
    const yarn = await buildYarnPreviewPlan({
      cwd,
      commandArgs: ["add", "left-pad"],
      actor: { kind: "human" },
      interactive: true
    });

    expect(pnpm.newDirectDependencies).toEqual([
      { name: "@scope/pkg", version: "unknown" },
      { name: "react", version: "19.0.0" }
    ]);
    expect(yarn.newDirectDependencies).toEqual([{ name: "left-pad", version: "unknown" }]);
  });

  it("fails closed for pnpm preview in CI when lockfile parsing is unsupported", async () => {
    const cwd = createPreviewFixture("pnpm-lock.yaml");

    const result = await runCli(["preview", "--json", "--ci", "pnpm", "install"], {
      cwd,
      isInteractive: false
    });

    const plan = JSON.parse(result.stdout) as {
      readonly policy: {
        readonly decision: string;
        readonly reasons: readonly { readonly id: string; readonly message: string }[];
      };
      readonly risk: { readonly reasons: readonly { readonly id: string }[] };
      readonly newDirectDependencies: readonly unknown[];
    };
    expect(result.exitCode).toBe(ExitCodes.failure);
    expect(plan.newDirectDependencies).toEqual([]);
    expect(plan.policy.decision).toBe("block");
    expect(plan.policy.reasons.map((policyReason) => policyReason.id)).toContain("policy.hard_block");
    expect(plan.risk.reasons.map((riskReason) => riskReason.id)).toContain("preview.lockfile.unsupported");
  });

  it("guard fails closed for pnpm before executing the real package manager", async () => {
    const fixture = createShimFixture();
    const marker = join(fixture.cwd, "ran");
    writeFileSync(
      join(fixture.cwd, "package.json"),
      JSON.stringify({
        dependencies: {
          existing: "^1.0.0"
        }
      })
    );
    writeFileSync(join(fixture.cwd, "pnpm-lock.yaml"), "\n");
    writeFileSync(join(fixture.bin, "pnpm"), `#!/bin/sh\necho ran > "${marker}"\nexit 0\n`, { mode: 0o755 });

    const result = await runCli(["guard", "pnpm", "install"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.failure);
    expect(existsSync(marker)).toBe(false);
    expect(result.stdout).toContain("pnpm lockfile reconstruction is unsupported");
    expect(result.stderr).toContain("Blocked by Protaction policy");
  });

  it("routes preview CLI for pnpm and yarn", async () => {
    const cwd = createPreviewFixture("pnpm-lock.yaml");

    const pnpm = await runCli(["preview", "pnpm", "add", "react"], {
      cwd,
      isInteractive: true
    });
    const yarn = await runCli(["preview", "yarn", "add", "react"], {
      cwd,
      isInteractive: true
    });

    expect(pnpm.stdout).toContain("Command: pnpm add react");
    expect(yarn.stdout).toContain("Command: yarn add react");
  });

  it("installs and removes pnpm and yarn shims", () => {
    const fixture = createShimFixture();

    installShim("pnpm", [fixture.bin], fixture.home, fixture.entry);
    installShim("yarn", [fixture.bin], fixture.home, fixture.entry);

    expect(getShimPath(fixture.home, "pnpm")).toContain("pnpm");
    expect(getShimPath(fixture.home, "yarn")).toContain("yarn");

    const pnpmRemoved = removeShim("pnpm", [fixture.bin], fixture.home);
    const yarnRemoved = removeShim("yarn", [fixture.bin], fixture.home);
    expect(pnpmRemoved.status.state).toBe("not installed");
    expect(yarnRemoved.status.state).toBe("not installed");
  });

  it("supports --all shim status through CLI", async () => {
    const fixture = createShimFixture();

    const result = await runCli(["shim", "status", "--all"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.success);
    expect(result.stdout).toContain("npm");
    expect(result.stdout).toContain("pnpm");
    expect(result.stdout).toContain("yarn");
  });
});

function createPreviewFixture(lockfileName: string): string {
  const cwd = mkdtempSync(join(tmpdir(), "protaction-pm-preview-"));
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({
      dependencies: {
        existing: "^1.0.0"
      }
    })
  );
  writeFileSync(join(cwd, lockfileName), "\n");
  return cwd;
}

function writeSpuriousPackageLock(cwd: string): void {
  writeFileSync(
    join(cwd, "package-lock.json"),
    JSON.stringify(
      {
        lockfileVersion: 3,
        packages: {
          "node_modules/stale-script": {
            version: "9.9.9",
            resolved: "https://npm.example.invalid/stale-script/-/stale-script-9.9.9.tgz",
            scripts: {
              postinstall: "node stale.js"
            }
          }
        }
      },
      null,
      2
    )
  );
}

interface ShimFixture {
  readonly cwd: string;
  readonly home: string;
  readonly bin: string;
  readonly entry: string;
  readonly path: string;
}

function createShimFixture(): ShimFixture {
  const root = mkdtempSync(join(tmpdir(), "protaction-pm-shim-"));
  const cwd = join(root, "project");
  const home = join(root, "home");
  const bin = join(root, "bin");
  const entry = join(root, "dist", "cli", "index.js");
  mkdirSync(cwd, { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(root, "dist", "cli"), { recursive: true });
  mkdirSync(getShimPaths(home).shimDir, { recursive: true });
  for (const packageManager of ["npm", "pnpm", "yarn"]) {
    writeFileSync(join(bin, packageManager), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  }
  writeFileSync(entry, "console.log('entry')\n");

  return {
    cwd,
    home,
    bin,
    entry,
    path: bin + delimiter + "/usr/bin"
  };
}
