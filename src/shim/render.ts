import type { ShimOperationResult, ShimStatus } from "./types.js";

export function renderShimStatus(statuses: readonly ShimStatus[]): string {
  return [
    "Protaction shim status",
    "",
    "Shims:",
    ...statuses.map((status) =>
      `  ${status.packageManager.padEnd(5)} ${status.state.padEnd(13)} ${status.detail}`
    ),
    "",
    "Shim directory:",
    `  ${statuses[0]?.shimDir ?? "unknown"}`,
    "",
    "Recommendations:",
    ...renderRecommendations(statuses)
  ].join("\n");
}

export function renderShimOperation(result: ShimOperationResult): string {
  return [
    "Protaction shim",
    "",
    result.message,
    `Status: ${result.status.state}`,
    `Shim: ${result.status.shimPath}`,
    `Real ${result.packageManager}: ${result.status.realBinaryPath ?? "missing"}`,
    "",
    "PATH setup:",
    `  Put ${result.status.shimDir} before the real package manager directories in PATH.`
  ].join("\n");
}

function renderRecommendations(statuses: readonly ShimStatus[]): readonly string[] {
  const recommendations = statuses
    .filter((status) => status.state === "inactive")
    .map((status) => `> Move ${status.shimDir} before the real ${status.packageManager} binary in PATH.`);

  return recommendations.length === 0 ? ["  none"] : recommendations;
}
