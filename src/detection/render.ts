import type { DetectionFinding, DetectionScanResult } from "./types.js";

export function renderDetectHuman(result: DetectionScanResult): string {
  return [
    "Protaction detect",
    "",
    `Path: ${result.rootPath}`,
    `Files scanned: ${result.filesScanned.length}`,
    `Files skipped: ${result.filesSkipped.length}`,
    "",
    "Findings:",
    ...renderFindings(result.findings)
  ].join("\n");
}

export function renderDetectJson(result: DetectionScanResult): string {
  return `${JSON.stringify(result, null, 2)}\n`;
}

function renderFindings(findings: readonly DetectionFinding[]): readonly string[] {
  if (findings.length === 0) {
    return ["  none"];
  }

  return findings.map((finding) => {
    const location = finding.location === undefined ? "" : `:${finding.location.line}:${finding.location.column}`;
    return `! ${finding.severity} ${finding.confidence} ${finding.ruleId} ${finding.file}${location}\n  ${finding.summary}\n  Evidence: ${finding.evidence}\n  Recommendation: ${finding.recommendation}`;
  });
}
