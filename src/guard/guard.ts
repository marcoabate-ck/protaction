import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { buildNpmPreviewPlan } from "../preview/npm-preview.js";
import { buildPnpmPreviewPlan } from "../preview/pnpm-preview.js";
import { renderPreviewHuman } from "../preview/render.js";
import { buildYarnPreviewPlan } from "../preview/yarn-preview.js";
import { resolveRuntimeDecision } from "../decision/resolve.js";
import { loadConfig } from "../config/loader.js";
import { recordDecisionHistory, recordPreviewHistory } from "../audit/history.js";
import { splitPath } from "../doctor/path.js";
import { resolveRealPackageManagerBinary } from "../shim/resolver.js";
import { ExitCodes } from "../shared/exit-codes.js";
import type { CliContext } from "../cli/context.js";
import type { CliResult } from "../cli/router.js";
import type { PackageManagerName } from "../config/types.js";

export async function runGuardCommand(args: readonly string[], context: CliContext): Promise<CliResult> {
  const [packageManager, ...packageManagerArgs] = args;
  if (!isSupportedGuardPackageManager(packageManager)) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: "Guard runtime supports npm, pnpm, and yarn."
    };
  }

  const pathEntries = splitPath(context.env?.PATH);
  const homeDir = context.homeDir ?? homedir();
  const resolution = resolveRealPackageManagerBinary(packageManager, pathEntries, homeDir);
  if (resolution.resolvedPath === null || resolution.recursionRisk) {
    return {
      exitCode: ExitCodes.failure,
      stdout: "",
      stderr: resolution.error ?? `Refusing recursive ${packageManager} shim execution.`
    };
  }

  const preview = await buildGuardPreviewPlan(packageManager, {
    cwd: context.cwd,
    homeDir,
    commandArgs: packageManagerArgs.length === 0 ? ["install"] : packageManagerArgs,
    actor: context.env?.CI === "true" ? { kind: "ci" } : { kind: "human" },
    ci: context.env?.CI === "true",
    interactive: context.isInteractive
  });

  const runtimeDecision = await resolveRuntimeDecision(preview, context, {
    ci: context.env?.CI === "true",
    interactive: context.isInteractive
  });
  const loadedConfig = await loadConfig({ cwd: context.cwd, homeDir });
  recordPreviewHistory(loadedConfig.config, homeDir, preview);
  recordDecisionHistory(loadedConfig.config, homeDir, runtimeDecision);

  if (runtimeDecision.action !== "policy-allow" && runtimeDecision.action !== "allow-once") {
    return {
      exitCode: ExitCodes.failure,
      stdout: renderPreviewHuman(preview),
      stderr: renderGuardBlockMessage(packageManager, runtimeDecision.action)
    };
  }

  const result = spawnSync(resolution.resolvedPath, packageManagerArgs, {
    cwd: context.cwd,
    env: context.env,
    stdio: "inherit"
  });

  if (result.error !== undefined) {
    return {
      exitCode: ExitCodes.failure,
      stdout: "",
      stderr: result.error.message
    };
  }

  return {
    exitCode: (result.status ?? ExitCodes.failure) as CliResult["exitCode"],
    stdout: "",
    stderr: ""
  };
}

export function isSupportedGuardPackageManager(value: string): value is PackageManagerName {
  return value === "npm" || value === "pnpm" || value === "yarn";
}

interface BuildGuardPreviewInput {
  readonly cwd: string;
  readonly homeDir: string;
  readonly commandArgs: readonly string[];
  readonly actor: { readonly kind: "ci" } | { readonly kind: "human" };
  readonly ci: boolean;
  readonly interactive: boolean;
}

function buildGuardPreviewPlan(packageManager: PackageManagerName, input: BuildGuardPreviewInput) {
  if (packageManager === "pnpm") {
    return buildPnpmPreviewPlan(input);
  }

  if (packageManager === "yarn") {
    return buildYarnPreviewPlan(input);
  }

  return buildNpmPreviewPlan(input);
}

function renderGuardBlockMessage(packageManager: PackageManagerName, action: "block" | "cancel"): string {
  if (action === "cancel") {
    return `Cancelled by user before running ${packageManager}.`;
  }

  return `Blocked by Protaction policy before running ${packageManager}.`;
}
