import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { renderDetectHuman } from "../detection/render.js";
import { scanProject } from "../detection/scanner.js";
import { buildNpmPreviewPlan } from "../preview/npm-preview.js";
import { buildPnpmPreviewPlan } from "../preview/pnpm-preview.js";
import { renderPreviewHuman } from "../preview/render.js";
import { buildYarnPreviewPlan } from "../preview/yarn-preview.js";
import { resolveRuntimeDecision } from "../decision/resolve.js";
import { loadConfig } from "../config/loader.js";
import { recordDecisionHistory, recordDetectHistory, recordPreviewHistory } from "../audit/history.js";
import { splitPath } from "../doctor/path.js";
import { resolveRealPackageManagerBinary } from "../shim/resolver.js";
import { ExitCodes } from "../shared/exit-codes.js";
import { classifyNpmCommand } from "../package-managers/npm/classify.js";
import { classifyPnpmCommand } from "../package-managers/pnpm/classify.js";
import { classifyYarnCommand } from "../package-managers/yarn/classify.js";
import type { RuntimeDecisionAction } from "../decision/types.js";
import type { CliContext } from "../cli/context.js";
import type { CliResult } from "../cli/router.js";
import type { DetectionSeverity, PackageManagerName, ProtactionConfig } from "../config/types.js";
import type { DetectionFinding } from "../detection/types.js";
import type { PackageManagerCommandClassification } from "../package-managers/common/classify.js";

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
  const loadedConfig = await loadConfig({ cwd: context.cwd, homeDir });
  const resolution = resolveRealPackageManagerBinary(packageManager, pathEntries, homeDir);
  if (resolution.resolvedPath === null || resolution.recursionRisk) {
    return {
      exitCode: ExitCodes.failure,
      stdout: "",
      stderr: resolution.error ?? `Refusing recursive ${packageManager} shim execution.`
    };
  }

  const classification = classifyGuardCommand(packageManager, packageManagerArgs.length === 0 ? ["install"] : packageManagerArgs);
  if (classification.kind === "script" && shouldDetectBeforeScript(packageManager, packageManagerArgs, loadedConfig.config)) {
    const result = scanProject({
      rootPath: context.cwd,
      include: loadedConfig.config.detect.include,
      exclude: loadedConfig.config.detect.exclude
    });
    const blocked = hasBlockingFinding(result.findings, loadedConfig.config.detect.blockSeverity);
    recordDetectHistory(loadedConfig.config, homeDir, result, blocked);
    if (blocked) {
      return {
        exitCode: ExitCodes.failure,
        stdout: renderDetectHuman(result),
        stderr: `Blocked by Protaction policy before running ${packageManager}.`
      };
    }
  }

  if (classification.kind !== "script") {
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
    recordPreviewHistory(loadedConfig.config, homeDir, preview);
    recordDecisionHistory(loadedConfig.config, homeDir, runtimeDecision);

    if (!isAllowingRuntimeDecision(runtimeDecision.action)) {
      return {
        exitCode: ExitCodes.failure,
        stdout: renderPreviewHuman(preview),
        stderr: renderGuardBlockMessage(packageManager, runtimeDecision.action)
      };
    }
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

function classifyGuardCommand(packageManager: PackageManagerName, args: readonly string[]): PackageManagerCommandClassification {
  if (packageManager === "pnpm") {
    return classifyPnpmCommand(args);
  }

  if (packageManager === "yarn") {
    return classifyYarnCommand(args);
  }

  return classifyNpmCommand(args);
}

function shouldDetectBeforeScript(
  packageManager: PackageManagerName,
  args: readonly string[],
  config: ProtactionConfig
): boolean {
  if (!config.detect.enabled) {
    return false;
  }

  const scriptName = scriptNameFromArgs(args);
  if (scriptName === null) {
    return false;
  }

  return (config.packageManagers[packageManager].detectBeforeScripts ?? []).includes(scriptName);
}

function scriptNameFromArgs(args: readonly string[]): string | null {
  const command = args[0] ?? "install";
  if (command === "run") {
    return args.find((arg, index) => index > 0 && !arg.startsWith("-")) ?? null;
  }

  return command === "start" || command === "test" || command === "dev" || command === "build" ? command : null;
}

function hasBlockingFinding(findings: readonly DetectionFinding[], threshold: DetectionSeverity): boolean {
  return findings.some((finding) => severityRank(finding.severity) >= severityRank(threshold));
}

function severityRank(severity: DetectionSeverity): number {
  return {
    low: 0,
    medium: 1,
    high: 2,
    critical: 3
  }[severity];
}

function isAllowingRuntimeDecision(action: RuntimeDecisionAction): boolean {
  return action === "policy-allow" || action === "allow-once" || action === "allow-selected-scripts-once";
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

function renderGuardBlockMessage(packageManager: PackageManagerName, action: RuntimeDecisionAction): string {
  if (action === "cancel") {
    return `Cancelled by user before running ${packageManager}.`;
  }

  return `Blocked by Protaction policy before running ${packageManager}.`;
}
