import { buildNpmPreviewPlan } from "../../preview/npm-preview.js";
import { buildPnpmPreviewPlan } from "../../preview/pnpm-preview.js";
import { renderPreviewHuman, renderPreviewJson } from "../../preview/render.js";
import { buildYarnPreviewPlan } from "../../preview/yarn-preview.js";
import { loadConfig } from "../../config/loader.js";
import { recordPreviewHistory } from "../../audit/history.js";
import { ExitCodes } from "../../shared/exit-codes.js";
import type { CliContext } from "../../cli/context.js";
import type { CliResult } from "../../cli/router.js";
import type { PackageManagerName } from "../../config/types.js";
import type { PolicyActor } from "../../policy/types.js";

interface PreviewCliOptions {
  readonly json: boolean;
  readonly ci: boolean;
  readonly allowExecutableConfig: boolean;
  readonly actor: PolicyActor;
  readonly wrappedCommand: readonly string[];
}

export async function runPreviewCommand(args: readonly string[], context: CliContext): Promise<CliResult> {
  const parsed = parsePreviewOptions(args);
  if ("error" in parsed) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: parsed.error
    };
  }

  const [packageManager, ...commandArgs] = parsed.options.wrappedCommand;
  if (!isSupportedPreviewPackageManager(packageManager)) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: "Preview supports npm, pnpm, and yarn."
    };
  }

  const plan = await buildPreviewPlan(packageManager, {
    cwd: context.cwd,
    homeDir: context.homeDir,
    commandArgs: commandArgs.length === 0 ? ["install"] : commandArgs,
    actor: parsed.options.actor,
    ci: parsed.options.ci,
    interactive: context.isInteractive,
    allowExecutableConfig: parsed.options.allowExecutableConfig
  });
  const loadedConfig = await loadConfig({ cwd: context.cwd, homeDir: context.homeDir, allowExecutableConfig: parsed.options.allowExecutableConfig });
  recordPreviewHistory(loadedConfig.config, context.homeDir, plan);

  return {
    exitCode: plan.policy.decision === "block" ? ExitCodes.failure : ExitCodes.success,
    stdout: parsed.options.json ? renderPreviewJson(plan).trimEnd() : renderPreviewHuman(plan),
    stderr: ""
  };
}

interface BuildPreviewInput {
  readonly cwd: string;
  readonly homeDir?: string;
  readonly commandArgs: readonly string[];
  readonly actor: PolicyActor;
  readonly ci: boolean;
  readonly interactive: boolean;
  readonly allowExecutableConfig: boolean;
}

function buildPreviewPlan(packageManager: PackageManagerName, input: BuildPreviewInput) {
  if (packageManager === "pnpm") {
    return buildPnpmPreviewPlan(input);
  }

  if (packageManager === "yarn") {
    return buildYarnPreviewPlan(input);
  }

  return buildNpmPreviewPlan(input);
}

function isSupportedPreviewPackageManager(value: string | undefined): value is PackageManagerName {
  return value === "npm" || value === "pnpm" || value === "yarn";
}

function parsePreviewOptions(args: readonly string[]): { readonly options: PreviewCliOptions } | { readonly error: string } {
  let json = false;
  let ci = false;
  let allowExecutableConfig = false;
  let actor: PolicyActor = { kind: "human" };
  const wrappedCommand: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--json") {
      json = true;
    } else if (arg === "--ci") {
      ci = true;
    } else if (arg === "--allow-executable-config") {
      allowExecutableConfig = true;
    } else if (arg === "--actor") {
      const value = args[index + 1];
      if (value === undefined || value.startsWith("-")) {
        return { error: "--actor requires an id." };
      }
      actor = value === "ci" ? { kind: "ci", id: value } : { kind: "agent", id: value };
      index += 1;
    } else {
      wrappedCommand.push(arg);
    }
  }

  if (wrappedCommand.length === 0) {
    return { error: "Usage: protaction preview <package-manager> <command> [...args]" };
  }

  return {
    options: {
      json,
      ci,
      allowExecutableConfig,
      actor,
      wrappedCommand
    }
  };
}
