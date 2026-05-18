import { collectPackageSpecs, type PackageManagerCommandClassification } from "../common/classify.js";

const installCommands = new Set(["install", "add"]);
const updateCommands = new Set(["upgrade", "up"]);
const removeCommands = new Set(["remove"]);

export function classifyYarnCommand(args: readonly string[]): PackageManagerCommandClassification {
  const command = args[0] ?? "install";
  const rest = args.slice(1);

  if (installCommands.has(command)) {
    return {
      kind: "install",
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
