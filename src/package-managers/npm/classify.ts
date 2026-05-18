import { collectPackageSpecs, type PackageManagerCommandClassification } from "../common/classify.js";

const installCommands = new Set(["install", "i", "add"]);
const updateCommands = new Set(["update", "up", "upgrade"]);
const removeCommands = new Set(["uninstall", "remove", "rm", "r"]);

export function classifyNpmCommand(args: readonly string[]): PackageManagerCommandClassification {
  const command = args[0] ?? "install";
  const rest = args.slice(1);

  if (installCommands.has(command)) {
    return {
      kind: "install",
      command,
      packageSpecs: collectPackageSpecs(rest)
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

  if (command === "run" || command === "start" || command === "test") {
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
