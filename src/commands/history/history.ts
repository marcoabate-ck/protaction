import { loadConfig } from "../../config/loader.js";
import { clearHistory, readHistory } from "../../audit/history.js";
import { ExitCodes } from "../../shared/exit-codes.js";
import type { CliContext } from "../../cli/context.js";
import type { CliResult } from "../../cli/router.js";

interface HistoryCliOptions {
  readonly json: boolean;
  readonly clear: boolean;
  readonly limit: number | undefined;
}

export async function runHistoryCommand(args: readonly string[], context: CliContext): Promise<CliResult> {
  const parsed = parseHistoryOptions(args);
  if ("error" in parsed) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: parsed.error
    };
  }

  const loadedConfig = await loadConfig({ cwd: context.cwd, homeDir: context.homeDir });
  if (parsed.options.clear) {
    clearHistory(loadedConfig.config, context.homeDir);
    return {
      exitCode: ExitCodes.success,
      stdout: "Protaction history cleared.",
      stderr: ""
    };
  }

  const events = readHistory(loadedConfig.config, {
    homeDir: context.homeDir,
    limit: parsed.options.limit
  });

  return {
    exitCode: ExitCodes.success,
    stdout: parsed.options.json ? `${JSON.stringify(events, null, 2)}\n` : renderHistoryHuman(events),
    stderr: ""
  };
}

function parseHistoryOptions(args: readonly string[]): { readonly options: HistoryCliOptions } | { readonly error: string } {
  let json = false;
  let clear = false;
  let limit: number | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--json") {
      json = true;
    } else if (arg === "clear") {
      clear = true;
    } else if (arg === "--limit") {
      const value = args[index + 1];
      if (value === undefined || value.startsWith("-")) {
        return { error: "--limit requires a positive integer." };
      }

      limit = Number.parseInt(value, 10);
      if (!Number.isInteger(limit) || limit < 1) {
        return { error: "--limit requires a positive integer." };
      }

      index += 1;
    } else {
      return { error: `Unknown history option: ${arg}` };
    }
  }

  return { options: { json, clear, limit } };
}

function renderHistoryHuman(events: readonly { readonly timestamp: string; readonly kind: string; readonly policyDecision?: string; readonly risk?: { readonly label: string; readonly score: number } }[]): string {
  const rows = events.length === 0
    ? ["  none"]
    : events.map((event) => {
        const risk = event.risk === undefined ? "" : ` risk=${event.risk.label}(${event.risk.score})`;
        const policy = event.policyDecision === undefined ? "" : ` policy=${event.policyDecision}`;
        return `- ${event.timestamp} ${event.kind}${risk}${policy}`;
      });

  return ["Protaction history", "", ...rows].join("\n");
}
