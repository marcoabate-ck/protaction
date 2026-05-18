import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createDefaultConfig } from "../../config/defaults.js";
import { configFileName, serializeConfig } from "../../config/serialize.js";
import type { AgentPolicyConfig, ConfigFormat, OperatingMode, ProtactionConfig } from "../../config/types.js";
import { ExitCodes } from "../../shared/exit-codes.js";
import type { CliContext } from "../../cli/context.js";
import type { CliResult } from "../../cli/router.js";

interface InitOptions {
  readonly yes: boolean;
  readonly format: ConfigFormat;
  readonly agent?: string;
  readonly mode?: OperatingMode;
}

export async function runInitCommand(args: readonly string[], context: CliContext): Promise<CliResult> {
  const parsed = parseInitOptions(args);
  if ("error" in parsed) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: parsed.error
    };
  }

  if (parsed.options.yes) {
    return writeDefaultConfig(parsed.options, context, false);
  }

  if (!context.isInteractive || context.prompt === undefined) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: "protaction init requires --yes in non-interactive mode."
    };
  }

  const options = await promptForInitOptions(parsed.options, context);
  const summary = renderInitSummary(options);
  const answer = await context.prompt(`${summary}\n\nWrite configuration? [Y/n] `);
  if (answer.trim().toLowerCase() === "n") {
    return {
      exitCode: ExitCodes.success,
      stdout: "Protaction init cancelled. No files were written.",
      stderr: ""
    };
  }

  return writeDefaultConfig(options, context, true);
}

function writeDefaultConfig(options: InitOptions, context: CliContext, includeSummary: boolean): CliResult {
  const filePath = join(context.cwd, configFileName(options.format));
  if (existsSync(filePath)) {
    return {
      exitCode: ExitCodes.failure,
      stdout: "",
      stderr: `Configuration already exists: ${filePath}`
    };
  }

  const config = createInitConfig(options);
  writeFileSync(filePath, serializeConfig(config, options.format), { encoding: "utf8", mode: 0o644 });

  const lines = [
    includeSummary ? renderInitSummary(options) : "Protaction init",
    "",
    `Created ${configFileName(options.format)}`,
    "Mode: " + config.mode,
    "Accuracy: " + config.preview.accuracy,
    "Package managers: " + enabledPackageManagers(config).join(", "),
    "Detect: enabled",
    "AI agent policies: enabled",
    "CI behavior: pass/fail, no prompts"
  ];

  return {
    exitCode: ExitCodes.success,
    stdout: lines.join("\n"),
    stderr: ""
  };
}

function createInitConfig(options: InitOptions): ProtactionConfig {
  const config = createDefaultConfig();
  const agent = options.agent;

  const customAgentPolicy: AgentPolicyConfig = {
    enabled: true,
    mode: "strict",
    requireHumanReviewForNewDependencies: true,
    requireHumanReviewForNewDirectDependencies: true,
    requireHumanReviewForLifecycleScripts: true,
    allowDependencyAdditions: "policy-only",
    maxRiskScoreWithoutReview: 0
  };

  const agents =
    agent === undefined || agent in config.agents
      ? config.agents
      : {
          ...config.agents,
          [agent]: customAgentPolicy
        };

  return {
    ...config,
    mode: options.mode ?? config.mode,
    agents
  };
}

function renderInitSummary(options: InitOptions): string {
  return [
    "Protaction init",
    "",
    `Config file: ${configFileName(options.format)}`,
    `Mode: ${options.mode ?? "warn"}`,
    "Accuracy: basic",
    "Package managers: npm, pnpm",
    "Detect: enabled",
    "AI agent policies: enabled",
    "CI behavior: pass/fail, no prompts"
  ].join("\n");
}

async function promptForInitOptions(options: InitOptions, context: CliContext): Promise<InitOptions> {
  const prompt = context.prompt;
  if (prompt === undefined) {
    return options;
  }

  const formatAnswer = await prompt(`Config format [yaml/json/ts/js] (${options.format}): `);
  const modeAnswer = await prompt(`Operating mode [monitor/warn/strict] (${options.mode ?? "warn"}): `);
  const agentAnswer = await prompt(`Named AI agent policy [codex/claudeCode/custom/none] (${options.agent ?? "codex"}): `);

  return {
    ...options,
    format: parseFormat(formatAnswer.trim()) ?? options.format,
    mode: parseMode(modeAnswer.trim()) ?? options.mode,
    agent: normalizeAgent(agentAnswer.trim(), options.agent)
  };
}

function enabledPackageManagers(config: ProtactionConfig): readonly string[] {
  return Object.entries(config.packageManagers)
    .filter(([, value]) => value.enabled)
    .map(([name]) => name);
}

function normalizeAgent(answer: string, fallback: string | undefined): string | undefined {
  if (answer.length === 0) {
    return fallback ?? "codex";
  }

  if (answer === "none") {
    return undefined;
  }

  return answer;
}

function parseInitOptions(args: readonly string[]): { readonly options: InitOptions } | { readonly error: string } {
  let yes = false;
  let format: ConfigFormat = "yaml";
  let agent: string | undefined = "codex";
  let mode: OperatingMode | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--yes" || arg === "-y") {
      yes = true;
    } else if (arg === "--format") {
      const value = args[index + 1];
      const parsedFormat = parseFormat(value);
      if (parsedFormat === undefined) {
        return { error: "--format must be one of json, yaml, ts, or js." };
      }
      format = parsedFormat;
      index += 1;
    } else if (arg === "--agent") {
      const value = args[index + 1];
      if (value === undefined || value.startsWith("-")) {
        return { error: "--agent requires an id." };
      }
      agent = value;
      index += 1;
    } else if (arg === "--mode") {
      const value = args[index + 1];
      const parsedMode = parseMode(value);
      if (parsedMode === undefined) {
        return { error: "--mode must be one of monitor, warn, or strict." };
      }
      mode = parsedMode;
      index += 1;
    } else {
      return { error: `Unknown init option: ${arg}` };
    }
  }

  return {
    options: {
      yes,
      format,
      agent,
      mode
    }
  };
}

function parseFormat(value: string | undefined): ConfigFormat | undefined {
  if (value === "json" || value === "yaml" || value === "ts" || value === "js") {
    return value;
  }

  return undefined;
}

function parseMode(value: string | undefined): OperatingMode | undefined {
  if (value === "monitor" || value === "warn" || value === "strict") {
    return value;
  }

  return undefined;
}
