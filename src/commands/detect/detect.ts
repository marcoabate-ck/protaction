import { resolve } from "node:path";
import { loadConfig } from "../../config/loader.js";
import type { DetectionSeverity } from "../../config/types.js";
import { renderDetectHuman, renderDetectJson } from "../../detection/render.js";
import { scanProject } from "../../detection/scanner.js";
import { recordDetectHistory } from "../../audit/history.js";
import type { DetectionFinding } from "../../detection/types.js";
import { ExitCodes } from "../../shared/exit-codes.js";
import type { CliContext } from "../../cli/context.js";
import type { CliResult } from "../../cli/router.js";

interface DetectCliOptions {
  readonly json: boolean;
  readonly path: string | null;
  readonly include: readonly string[];
  readonly exclude: readonly string[];
}

export async function runDetectCommand(args: readonly string[], context: CliContext): Promise<CliResult> {
  const parsed = parseDetectOptions(args);
  if ("error" in parsed) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: parsed.error
    };
  }

  const loadedConfig = await loadConfig({ cwd: context.cwd, homeDir: context.homeDir });
  const rootPath = resolve(context.cwd, parsed.options.path ?? ".");
  const include = parsed.options.include.length > 0 ? parsed.options.include : loadedConfig.config.detect.include;
  const exclude = [...new Set([...loadedConfig.config.detect.exclude, ...parsed.options.exclude])];
  const result = scanProject({
    rootPath,
    include,
    exclude
  });
  const blocked = hasBlockingFinding(result.findings, loadedConfig.config.detect.blockSeverity);
  recordDetectHistory(loadedConfig.config, context.homeDir, result, blocked);
  const disabledWarning = loadedConfig.config.detect.enabled
    ? ""
    : "detect is disabled by config; running because the command was requested explicitly.";

  return {
    exitCode: blocked ? ExitCodes.failure : ExitCodes.success,
    stdout: parsed.options.json ? renderDetectJson(result).trimEnd() : renderDetectHuman(result, {
      color: shouldUseColor(context)
    }),
    stderr: disabledWarning
  };
}

function parseDetectOptions(args: readonly string[]): { readonly options: DetectCliOptions } | { readonly error: string } {
  let json = false;
  let path: string | null = null;
  const include: string[] = [];
  const exclude: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--json") {
      json = true;
    } else if (arg === "--include") {
      const value = args[index + 1];
      if (value === undefined || value.startsWith("-")) {
        return { error: "--include requires a path pattern." };
      }
      include.push(value);
      index += 1;
    } else if (arg === "--exclude") {
      const value = args[index + 1];
      if (value === undefined || value.startsWith("-")) {
        return { error: "--exclude requires a path pattern." };
      }
      exclude.push(value);
      index += 1;
    } else if (arg.startsWith("-")) {
      return { error: `Unknown detect option: ${arg}` };
    } else if (path === null) {
      path = arg;
    } else {
      return { error: `Unexpected detect argument: ${arg}` };
    }
  }

  return {
    options: {
      json,
      path,
      include,
      exclude
    }
  };
}

function hasBlockingFinding(findings: readonly DetectionFinding[], threshold: DetectionSeverity): boolean {
  return findings.some((finding) => severityRank(finding.severity) >= severityRank(threshold));
}

function shouldUseColor(context: CliContext): boolean {
  if (!context.isInteractive) {
    return false;
  }

  const env = context.env ?? process.env;
  return env.NO_COLOR === undefined && env.TERM !== "dumb";
}

function severityRank(severity: DetectionSeverity): number {
  return {
    low: 0,
    medium: 1,
    high: 2,
    critical: 3
  }[severity];
}
