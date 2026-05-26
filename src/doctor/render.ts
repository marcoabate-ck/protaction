import type { DoctorReport } from "./types.js";

export function renderDoctorHuman(report: DoctorReport): string {
  return [
    "Protaction doctor",
    "",
    "Package managers:",
    ...report.packageManagers.map((manager) =>
      `  ${manager.name.padEnd(5)} ${manager.status.padEnd(8)} real: ${manager.realPath ?? "missing"}`
    ),
    "",
    "Shims:",
    ...report.shims.map((shim) => {
      const detail = shim.detail === shim.status ? "" : ` ${shim.detail}`;
      return `  ${shim.name.padEnd(5)} ${shim.status.padEnd(13)}${detail}`;
    }),
    "",
    "Configuration:",
    `  project  ${report.configuration.project}`,
    `  user     ${report.configuration.user}`,
    `  accuracy ${report.configuration.accuracy}`,
    `  policy   mode: ${report.configuration.mode}, ${report.configuration.policy}`,
    "",
    "Environment:",
    `  PATH      ${report.environment.path.status}`,
    `  Corepack  ${report.environment.corepack}`,
    `  nvm       ${report.environment.nvm}`,
    `  mise      ${report.environment.mise}`,
    `  asdf      ${report.environment.asdf}`,
    `  Volta     ${report.environment.volta}`,
    "",
    "Problems:",
    ...renderList(report.problems, "! "),
    "",
    "Recommendations:",
    ...renderList(report.recommendations, "> ")
  ].join("\n");
}

export function renderDoctorJson(report: DoctorReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function renderList(items: readonly string[], prefix: string): readonly string[] {
  if (items.length === 0) {
    return ["  none"];
  }

  return items.map((item) => `${prefix}${item}`);
}
