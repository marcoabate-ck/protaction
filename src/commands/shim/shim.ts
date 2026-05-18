import { fileURLToPath } from "node:url";
import { homedir } from "node:os";
import type { PackageManagerName } from "../../config/types.js";
import { splitPath } from "../../doctor/path.js";
import { installShim, removeShim, supportedShimPackageManagers, getShimStatus } from "../../shim/manager.js";
import { renderShimOperation, renderShimStatus } from "../../shim/render.js";
import { ExitCodes } from "../../shared/exit-codes.js";
import type { CliContext } from "../../cli/context.js";
import type { CliResult } from "../../cli/router.js";

type ShimAction = "install" | "status" | "remove";

interface ShimCliOptions {
  readonly action: ShimAction;
  readonly packageManagers: readonly PackageManagerName[];
}

export function runShimCommand(args: readonly string[], context: CliContext): CliResult {
  const parsed = parseShimOptions(args);
  if ("error" in parsed) {
    return {
      exitCode: ExitCodes.usage,
      stdout: "",
      stderr: parsed.error
    };
  }

  const homeDir = context.homeDir ?? homedir();
  const pathEntries = splitPath(context.env?.PATH);

  try {
    if (parsed.options.action === "status") {
      const statuses = parsed.options.packageManagers.map((packageManager) =>
        getShimStatus(packageManager, pathEntries, homeDir)
      );
      return {
        exitCode: ExitCodes.success,
        stdout: renderShimStatus(statuses),
        stderr: ""
      };
    }

    const packageManager = parsed.options.packageManagers[0];
    if (packageManager === undefined) {
      return {
        exitCode: ExitCodes.usage,
        stdout: "",
        stderr: "Select a package manager shim with --npm."
      };
    }

    const result =
      parsed.options.action === "install"
        ? installShim(packageManager, pathEntries, homeDir, cliEntrypointPath())
        : removeShim(packageManager, pathEntries, homeDir);

    return {
      exitCode: ExitCodes.success,
      stdout: renderShimOperation(result),
      stderr: ""
    };
  } catch (error) {
    return {
      exitCode: ExitCodes.failure,
      stdout: "",
      stderr: error instanceof Error ? error.message : String(error)
    };
  }
}

function parseShimOptions(args: readonly string[]): { readonly options: ShimCliOptions } | { readonly error: string } {
  let action: ShimAction = "install";
  const selected = new Set<PackageManagerName>();

  for (const arg of args) {
    if (arg === "status") {
      action = "status";
    } else if (arg === "remove") {
      action = "remove";
    } else if (arg === "--npm") {
      selected.add("npm");
    } else if (arg === "--pnpm") {
      return { error: "M6 supports npm shims only; pnpm is planned for M7." };
    } else if (arg === "--yarn") {
      return { error: "M6 supports npm shims only; yarn is planned for M7." };
    } else if (arg === "--all") {
      for (const packageManager of supportedShimPackageManagers()) {
        selected.add(packageManager);
      }
    } else {
      return { error: `Unknown shim argument: ${arg}` };
    }
  }

  const packageManagers = [...selected];
  if (action === "status" && packageManagers.length === 0) {
    packageManagers.push(...supportedShimPackageManagers());
  }

  return {
    options: {
      action,
      packageManagers
    }
  };
}

function cliEntrypointPath(): string {
  return fileURLToPath(new URL("../../cli/index.js", import.meta.url));
}
