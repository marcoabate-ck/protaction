export type NpmCommandKind = "install" | "update" | "remove" | "script" | "passthrough" | "unsupported";

export interface NpmCommandClassification {
  readonly kind: NpmCommandKind;
  readonly command: string;
  readonly packageSpecs: readonly string[];
}

const installCommands = new Set(["install", "i", "add"]);
const updateCommands = new Set(["update", "up", "upgrade"]);
const removeCommands = new Set(["uninstall", "remove", "rm", "r"]);

export function classifyNpmCommand(args: readonly string[]): NpmCommandClassification {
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

function collectPackageSpecs(args: readonly string[]): readonly string[] {
  const specs: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === undefined) {
      continue;
    }

    if (arg === "--") {
      break;
    }

    if (arg.startsWith("-")) {
      if (flagConsumesValue(arg)) {
        index += 1;
      }
      continue;
    }

    specs.push(arg);
  }

  return specs;
}

function flagConsumesValue(flag: string): boolean {
  return ["--save-prefix", "--tag", "--omit", "--include", "--workspace", "-w"].includes(flag);
}
