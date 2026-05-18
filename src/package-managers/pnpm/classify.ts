import { collectPackageSpecs, type PackageManagerCommandClassification } from "../common/classify.js";

const installCommands = new Set(["install", "i", "add"]);
const updateCommands = new Set(["update", "up", "upgrade"]);
const removeCommands = new Set(["remove", "rm", "uninstall"]);

export function classifyPnpmCommand(args: readonly string[]): PackageManagerCommandClassification {
  const command = args[0] ?? "install";
  const rest = args.slice(1);

  if (installCommands.has(command)) {
    return {
      kind: command === "add" ? "install" : "install",
      command,
      packageSpecs: command === "add" ? collectPackageSpecs(rest) : []
    };
  }

  if (updateCommands.has(command)) {
    return {
      kind: "update",
      command,
      packageSpecs: collectPackageSpecs(rest)
    };
  }

  if (removeCommands.has(command)) {
    return {
      kind: "remove",
      command,
      packageSpecs: collectPackageSpecs(rest)
    };
  }

  if (command === "run" || command === "start" || command === "test" || command === "dev" || command === "build") {
    return {
      kind: "script",
      command,
      packageSpecs: []
    };
  }

  return {
    kind: "unsupported",
    command,
    packageSpecs: []
  };
}
