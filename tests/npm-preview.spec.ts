import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/router.js";
import { classifyNpmCommand } from "../src/package-managers/npm/classify.js";
import { buildNpmPreviewPlan } from "../src/preview/npm-preview.js";
import { ExitCodes } from "../src/shared/exit-codes.js";

describe("npm preview", () => {
  it("classifies npm install commands without executing npm", () => {
    const classification = classifyNpmCommand(["install", "--save-dev", "vitest", "@scope/pkg@1.2.3"]);

    expect(classification.kind).toBe("install");
    expect(classification.packageSpecs).toEqual(["vitest", "@scope/pkg@1.2.3"]);
  });

  it("builds a static preview plan from manifest and lockfile", async () => {
    const cwd = createPreviewFixture();

    const plan = await buildNpmPreviewPlan({
      cwd,
      commandArgs: ["install", "left-pad@1.3.0"],
      actor: { kind: "agent", id: "codex" },
      interactive: true
    });

    expect(plan.command).toEqual(["npm", "install", "left-pad@1.3.0"]);
    expect(plan.newDirectDependencies.map((dependency) => dependency.name)).toContain("left-pad");
    expect(plan.newDirectDependencies.map((dependency) => dependency.name)).toContain("manifest-only");
    expect(plan.registryChanges).toEqual([]);
    expect(plan.scriptsAdded).toEqual([]);
    expect(plan.executableLifecycleScripts).toEqual([
      {
        accuracy: "basic",
        command: "node install.js",
        packageName: "scripted",
        script: "postinstall",
        source: "lockfile",
        status: "needs review",
        version: "2.0.0"
      }
    ]);
    expect(plan.decisionRequired).toEqual(plan.executableLifecycleScripts);
    expect(plan.baselineObservations).toEqual([
      {
        attributableToCurrentOperation: false,
        evidence: "postinstall: node install.js",
        kind: "current-lifecycle-script",
        packageName: "scripted",
        severity: "warning",
        version: "2.0.0"
      },
      {
        attributableToCurrentOperation: false,
        evidence: "resolved from https://npm.example.invalid",
        kind: "current-non-default-registry",
        packageName: "odd-registry",
        severity: "warning",
        version: "1.0.0"
      }
    ]);
    expect(plan.risk.reasons.map((riskReason) => riskReason.id)).not.toContain("script.lifecycle.new");
    expect(plan.risk.reasons.map((riskReason) => riskReason.id)).toContain("script.lifecycle.lockfile");
    expect(plan.risk.reasons.map((riskReason) => riskReason.id)).not.toContain("registry.changed");
    expect(plan.policy.agentPolicyName).toBe("codex");
    expect(plan.policy.decision).toBe("block");
  });

  it("renders required human output sections", async () => {
    const cwd = createPreviewFixture();
    let prompted = false;

    const result = await runCli(["preview", "npm", "install", "left-pad"], {
      cwd,
      isInteractive: true,
      prompt: async () => {
        prompted = true;
        return "y";
      }
    });

    expect(result.exitCode).toBe(ExitCodes.success);
    expect(prompted).toBe(false);
    expect(result.stdout).toContain("Protaction preview");
    expect(result.stdout).toContain("New direct dependencies:");
    expect(result.stdout).toContain("New transitive dependencies:");
    expect(result.stdout).toContain("Updated packages:");
    expect(result.stdout).toContain("Removed packages:");
    expect(result.stdout).toContain("Registry changes:");
    expect(result.stdout).toContain("Dependency graph:");
    expect(result.stdout).toContain("Scripts added:");
    expect(result.stdout).toContain("Executable lifecycle scripts:");
    expect(result.stdout).toContain("Baseline observations:");
    expect(result.stdout).toContain("current-lifecycle-script scripted@2.0.0");
    expect(result.stdout).toContain("current-non-default-registry odd-registry@1.0.0");
    expect(result.stdout).toContain("Risk reasons:");
    expect(result.stdout).toContain("! required action: human-review");
  });

  it("renders JSON output and blocks CI when policy cannot prompt", async () => {
    const cwd = createPreviewFixture();

    const result = await runCli(["preview", "--json", "--ci", "--actor", "codex", "npm", "install", "left-pad"], {
      cwd,
      isInteractive: false
    });

    const plan = JSON.parse(result.stdout) as {
      readonly policy: { readonly decision: string };
      readonly requiredAction: string;
      readonly baselineObservations: readonly unknown[];
      readonly executableLifecycleScripts: readonly unknown[];
    };
    expect(result.exitCode).toBe(ExitCodes.failure);
    expect(plan.policy.decision).toBe("block");
    expect(plan.requiredAction).toBe("blocked");
    expect(plan.baselineObservations).toHaveLength(2);
    expect(plan.executableLifecycleScripts).toHaveLength(1);
  });
});

function createPreviewFixture(): string {
  const cwd = mkdtempSync(join(tmpdir(), "protaction-preview-"));
  mkdirSync(cwd, { recursive: true });
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify(
      {
        dependencies: {
          existing: "^1.0.0",
          "manifest-only": "^2.0.0"
        }
      },
      null,
      2
    )
  );
  writeFileSync(
    join(cwd, "package-lock.json"),
    JSON.stringify(
      {
        lockfileVersion: 3,
        packages: {
          "": {
            dependencies: {
              existing: "^1.0.0"
            }
          },
          "node_modules/existing": {
            version: "1.0.0",
            resolved: "https://registry.npmjs.org/existing/-/existing-1.0.0.tgz"
          },
          "node_modules/odd-registry": {
            version: "1.0.0",
            resolved: "https://npm.example.invalid/odd-registry/-/odd-registry-1.0.0.tgz"
          },
          "node_modules/scripted": {
            version: "2.0.0",
            resolved: "https://registry.npmjs.org/scripted/-/scripted-2.0.0.tgz",
            scripts: {
              postinstall: "node install.js"
            }
          }
        }
      },
      null,
      2
    )
  );

  return cwd;
}
