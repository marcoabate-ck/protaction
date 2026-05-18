export type PackageManagerCommandKind = "install" | "update" | "remove" | "script" | "passthrough" | "unsupported";

export interface PackageManagerCommandClassification {
  readonly kind: PackageManagerCommandKind;
  readonly command: string;
  readonly packageSpecs: readonly string[];
}

export function collectPackageSpecs(args: readonly string[]): readonly string[] {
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
  return [
    "--filter",
    "--include",
    "--omit",
    "--save-prefix",
    "--tag",
    "--workspace",
    "-F",
    "-w"
  ].includes(flag);
}
