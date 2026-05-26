import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/router.js";
import { createDoctorReport } from "../src/doctor/doctor.js";
import { ExitCodes } from "../src/shared/exit-codes.js";

describe("doctor", () => {
  it("renders human diagnostics without mutating state", async () => {
    const fixture = createDoctorFixture();

    const result = await runCli(["doctor"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path, NVM_DIR: join(fixture.home, ".nvm") },
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.success);
    expect(result.stdout).toContain("Protaction doctor");
    expect(result.stdout).toContain("Package managers:");
    expect(result.stdout).toContain("npm");
    expect(result.stdout).toContain("Configuration:");
    expect(result.stdout).toContain("nvm       detected");
  });

  it("renders not installed shim status once", async () => {
    const fixture = createDoctorFixture();

    const result = await runCli(["doctor"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    expect(result.exitCode).toBe(ExitCodes.success);
    expect(result.stdout).not.toContain("not installed not installed");
  });

  it("renders stable JSON diagnostics", async () => {
    const fixture = createDoctorFixture();

    const result = await runCli(["doctor", "--json"], {
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path },
      isInteractive: false
    });

    const report = JSON.parse(result.stdout) as { readonly packageManagers: readonly unknown[] };
    expect(result.exitCode).toBe(ExitCodes.success);
    expect(report.packageManagers).toHaveLength(3);
  });

  it("reports inactive shims and real package manager paths", async () => {
    const fixture = createDoctorFixture();
    const shimDir = join(fixture.home, ".protaction", "shims");
    mkdirSync(shimDir, { recursive: true });
    writeFileSync(join(shimDir, "pnpm"), "#!/bin/sh\n");

    const report = await createDoctorReport({
      cwd: fixture.cwd,
      homeDir: fixture.home,
      env: { PATH: fixture.path }
    });

    const pnpmShim = report.shims.find((shim) => shim.name === "pnpm");
    const pnpmManager = report.packageManagers.find((manager) => manager.name === "pnpm");
    expect(pnpmShim?.status).toBe("inactive");
    expect(pnpmManager?.realPath).toBe(join(fixture.bin, "pnpm"));
    expect(report.problems).toContain("pnpm shim is installed but inactive");
  });
});

interface DoctorFixture {
  readonly cwd: string;
  readonly home: string;
  readonly bin: string;
  readonly path: string;
}

function createDoctorFixture(): DoctorFixture {
  const root = mkdtempSync(join(tmpdir(), "protaction-doctor-"));
  const cwd = join(root, "project");
  const home = join(root, "home");
  const bin = join(root, "bin");
  mkdirSync(cwd, { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(cwd, "protaction.config.yaml"), "mode: strict\n");

  for (const command of ["npm", "pnpm", "corepack"]) {
    writeFileSync(join(bin, command), "#!/bin/sh\n", { mode: 0o755 });
  }

  return {
    cwd,
    home,
    bin,
    path: bin + delimiter + join(home, ".nvm", "versions", "node", "v24.14.0", "bin")
  };
}
