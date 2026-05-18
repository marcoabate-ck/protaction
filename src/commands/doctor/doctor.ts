import { createDoctorReport } from "../../doctor/doctor.js";
import { renderDoctorHuman, renderDoctorJson } from "../../doctor/render.js";
import { ExitCodes } from "../../shared/exit-codes.js";
import type { CliContext } from "../../cli/context.js";
import type { CliResult } from "../../cli/router.js";

interface DoctorCliOptions {
  readonly json: boolean;
  readonly verbose: boolean;
  readonly allowExecutableConfig: boolean;
}

export async function runDoctorCommand(args: readonly string[], context: CliContext): Promise<CliResult> {
  const parsed = parseDoctorOptions(args);
  if ("error" in parsed) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: parsed.error
    };
  }

  const report = await createDoctorReport({
    cwd: context.cwd,
    homeDir: context.homeDir,
    env: context.env,
    allowExecutableConfig: parsed.options.allowExecutableConfig
  });

  return {
    exitCode: ExitCodes.success,
    stdout: parsed.options.json ? renderDoctorJson(report).trimEnd() : renderDoctorHuman(report),
    stderr: ""
  };
}

function parseDoctorOptions(args: readonly string[]): { readonly options: DoctorCliOptions } | { readonly error: string } {
  let json = false;
  let verbose = false;
  let allowExecutableConfig = false;

  for (const arg of args) {
    if (arg === "--json") {
      json = true;
    } else if (arg === "--verbose") {
      verbose = true;
    } else if (arg === "--allow-executable-config") {
      allowExecutableConfig = true;
    } else {
      return { error: `Unknown doctor option: ${arg}` };
    }
  }

  return {
    options: {
      json,
      verbose,
      allowExecutableConfig
    }
  };
}
