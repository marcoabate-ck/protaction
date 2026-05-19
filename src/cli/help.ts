export interface CommandHelp {
  readonly name: string;
  readonly summary: string;
  readonly usage: string;
  readonly options: readonly string[];
}

export const commandHelps: readonly CommandHelp[] = [
  {
    name: "init",
    summary: "Create a conservative Protaction configuration.",
    usage: "protaction init [--yes] [--format json|yaml|ts|js] [--mode monitor|warn|strict] [--agent <id>]",
    options: [
      "--yes                  Generate safe defaults without prompts.",
      "--format <format>      Choose json, yaml, ts, or js output.",
      "--mode <mode>          Set top-level mode: monitor, warn, or strict.",
      "--agent <id>           Include a named AI-agent policy."
    ]
  },
  {
    name: "doctor",
    summary: "Diagnose package managers, shims, config, PATH, and policy.",
    usage: "protaction doctor [--json] [--verbose]",
    options: [
      "--json                 Emit a stable JSON diagnostic report.",
      "--verbose              Include additional environment details.",
      "--allow-executable-config  Opt in to loading TS/JS Protaction config."
    ]
  },
  {
    name: "preview",
    summary: "Analyze a package manager command before it executes.",
    usage: "protaction preview <package-manager> <command> [...args]",
    options: [
      "--json                 Emit a stable JSON preview report.",
      "--actor <id>           Apply actor or AI-agent policy.",
      "--ci                   Force deterministic non-interactive behavior.",
      "--allow-executable-config  Opt in to loading TS/JS Protaction config."
    ]
  },
  {
    name: "detect",
    summary: "Scan a local codebase without executing project code.",
    usage: "protaction detect [path] [--json] [--include <glob>] [--exclude <glob>]",
    options: [
      "--json                 Emit stable JSON findings.",
      "--include <glob>       Add a scanner include pattern.",
      "--exclude <glob>       Add a scanner exclude pattern."
    ]
  },
  {
    name: "history",
    summary: "Inspect or clear local analysis history.",
    usage: "protaction history [--json] [--limit <n>] [clear]",
    options: [
      "--json                 Emit local history as JSON.",
      "--limit <n>            Limit returned events.",
      "clear                  Clear local analysis history."
    ]
  },
  {
    name: "shim",
    summary: "Install, inspect, or remove explicit package manager shims.",
    usage: "protaction shim [status|remove] [--npm] [--pnpm] [--yarn] [--all]",
    options: [
      "--npm                  Select the npm shim.",
      "--pnpm                 Select the pnpm shim.",
      "--yarn                 Select the yarn shim.",
      "--all                  Select all supported shims."
    ]
  }
];

export function renderRootHelp(): string {
  const commandList = commandHelps
    .map((command) => `  ${command.name.padEnd(8)} ${command.summary}`)
    .join("\n");

  return [
    "Protaction",
    "",
    "Usage:",
    "  protaction <command> [options]",
    "",
    "Commands:",
    commandList,
    "",
    "Run `protaction <command> --help` for command-specific help."
  ].join("\n");
}

export function renderCommandHelp(command: CommandHelp): string {
  const options = command.options.map((option) => `  ${option}`).join("\n");

  return [
    `Protaction ${command.name}`,
    "",
    command.summary,
    "",
    "Usage:",
    `  ${command.usage}`,
    "",
    "Options:",
    options
  ].join("\n");
}

export function findCommandHelp(name: string): CommandHelp | undefined {
  return commandHelps.find((command) => command.name === name);
}
