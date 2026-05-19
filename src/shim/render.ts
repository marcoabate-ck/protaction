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

export function renderShimOperations(results: readonly ShimOperationResult[]): string {
  if (results.length === 1 && results[0] !== undefined) {
    return renderShimOperation(results[0]);
  }

  return [
    "Protaction shim",
    "",
    ...results.map((result) =>
      `${result.message}\nStatus: ${result.status.state}\nShim: ${result.status.shimPath}\nReal ${result.packageManager}: ${result.status.realBinaryPath ?? "missing"}`
    ),
    "",
    "PATH setup:",
    `  Put ${results[0]?.status.shimDir ?? "~/.protaction/shims"} before the real package manager directories in PATH.`
  ].join("\n");
}

function renderRecommendations(statuses: readonly ShimStatus[]): readonly string[] {
  const recommendations = statuses
    .filter((status) => status.state === "inactive")
    .map((status) => `> Move ${status.shimDir} before the real ${status.packageManager} binary in PATH.`);

  return recommendations.length === 0 ? ["  none"] : recommendations;
}
