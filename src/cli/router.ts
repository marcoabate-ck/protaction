import { ExitCodes, type ExitCode } from "../shared/exit-codes.js";
import { runDetectCommand } from "../commands/detect/detect.js";
import { runDoctorCommand } from "../commands/doctor/doctor.js";
import { runHistoryCommand } from "../commands/history/history.js";
import { runInitCommand } from "../commands/init/init.js";
import { runPreviewCommand } from "../commands/preview/preview.js";
import { runShimCommand } from "../commands/shim/shim.js";
import { runGuardCommand } from "../guard/guard.js";
import { createProcessCliContext, type CliContext } from "./context.js";
import { findCommandHelp, renderCommandHelp, renderRootHelp } from "./help.js";

export interface CliResult {
  readonly exitCode: ExitCode;
  readonly stdout: string;
  readonly stderr: string;
}

export async function runCli(
  argv: readonly string[],
  context: CliContext = createProcessCliContext()
): Promise<CliResult> {
  const [commandName, ...commandArgs] = argv;

  if (commandName === undefined || isHelpFlag(commandName)) {
    return ok(renderRootHelp());
  }

  if (commandName === "guard") {
    return runGuardCommand(commandArgs, context);
  }

  const commandHelp = findCommandHelp(commandName);
  if (commandHelp === undefined) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: `Unknown command: ${commandName}\n\n${renderRootHelp()}`
    };
  }

  if (commandArgs.some(isHelpFlag)) {
    return ok(renderCommandHelp(commandHelp));
  }

  if (commandName === "init") {
    return runInitCommand(commandArgs, context);
  }

  if (commandName === "doctor") {
    return runDoctorCommand(commandArgs, context);
  }

  if (commandName === "preview") {
    return runPreviewCommand(commandArgs, context);
  }

  if (commandName === "history") {
    return runHistoryCommand(commandArgs, context);
  }

  if (commandName === "detect") {
    return runDetectCommand(commandArgs, context);
  }

  if (commandName === "shim") {
    return runShimCommand(commandArgs, context);
  }

  return ok(renderMilestonePlaceholder(commandHelp.name));
}

function ok(stdout: string): CliResult {
  return {
    exitCode: ExitCodes.success,
    stdout,
    stderr: ""
  };
}

function isHelpFlag(value: string): boolean {
  return value === "--help" || value === "-h";
}

function renderMilestonePlaceholder(commandName: string): string {
  return [
    `Protaction ${commandName}`,
    "",
    "This command surface is scaffolded. Behavior will be implemented in the next milestones."
  ].join("\n");
}
