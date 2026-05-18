import { mkdirSync, writeFileSync } from "node:fs";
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
    expect(plan.newDirectDependencies.map((dependency) => dependency.name)).toContain("react");
    expect(plan.limitations.some((limitation) => limitation.includes("pnpm preview uses manifest"))).toBe(true);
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
    expect(plan.limitations.some((limitation) => limitation.includes("yarn preview uses manifest"))).toBe(true);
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
