import type { DetectionFinding, DetectionScanResult } from "./types.js";
import type { DetectionSeverity } from "../config/types.js";

export interface DetectRenderOptions {
  readonly color?: boolean;
}

const separator = "────────────────────────────────────────────────────────────";

export function renderDetectHuman(result: DetectionScanResult, options: DetectRenderOptions = {}): string {
  const color = createColorizer(options.color === true);
  const highestRisk = highestSeverity(result.findings);

  return [
    color.bold("Protaction detect"),
    "",
    color.bold("Scan summary"),
    renderField("Path", result.rootPath),
    renderField("Files scanned", String(result.filesScanned.length)),
    renderField("Files skipped", String(result.filesSkipped.length)),
    renderField("Findings", String(result.findings.length)),
    renderField("Highest risk", highestRisk),
    "",
    color.bold(`Findings (${result.findings.length})`),
    ...renderFindings(result.findings, color)
  ].join("\n");
}

export function renderDetectJson(result: DetectionScanResult): string {
  return `${JSON.stringify(result, null, 2)}\n`;
}

function renderFindings(findings: readonly DetectionFinding[], color: Colorizer): readonly string[] {
  if (findings.length === 0) {
    return ["  none"];
  }

  return findings.flatMap((finding, index) => renderFinding(finding, index, findings.length, color));
}

function renderFinding(
  finding: DetectionFinding,
  index: number,
  total: number,
  color: Colorizer
): readonly string[] {
  const lines = [
    renderFindingHeader(finding, index, color),
    renderField("Rule", finding.ruleId),
    renderField("File", renderLocation(finding)),
    "",
    "  Summary",
    `    ${finding.summary}`,
    "",
    "  Evidence",
    `    ${finding.evidence}`,
    "",
    "  Recommendation",
    `    ${finding.recommendation}`
  ];

  if (index === total - 1) {
    return lines;
  }

  return [...lines, "", color.muted(separator)];
}

function renderFindingHeader(finding: DetectionFinding, index: number, color: Colorizer): string {
  const severity = finding.severity.toUpperCase().padEnd(9);
  const confidence = `${finding.confidence} confidence`;
  return color.severity(finding.severity, `! [${index + 1}] ${severity} ${confidence}`);
}

function renderLocation(finding: DetectionFinding): string {
  if (finding.location === undefined) {
    return finding.file;
  }

  return `${finding.file}:${finding.location.line}:${finding.location.column}`;
}

function renderField(label: string, value: string): string {
  return `  ${label.padEnd(15)} ${value}`;
}

function highestSeverity(findings: readonly DetectionFinding[]): DetectionSeverity | "none" {
  let highest: DetectionSeverity | "none" = "none";

  for (const finding of findings) {
    if (highest === "none" || severityRank(finding.severity) > severityRank(highest)) {
      highest = finding.severity;
    }
  }

  return highest;
}

function severityRank(severity: DetectionSeverity): number {
  return {
    low: 0,
    medium: 1,
    high: 2,
    critical: 3
  }[severity];
}

interface Colorizer {
  readonly bold: (value: string) => string;
  readonly muted: (value: string) => string;
  readonly severity: (severity: DetectionSeverity, value: string) => string;
}

function createColorizer(enabled: boolean): Colorizer {
  if (!enabled) {
    return {
      bold: identity,
      muted: identity,
      severity: (_severity, value) => value
    };
  }

  return {
    bold: (value) => applyAnsi("1", value),
    muted: (value) => applyAnsi("2", value),
    severity: (severity, value) => applyAnsi(severityColor(severity), value)
  };
}

function severityColor(severity: DetectionSeverity): string {
  return {
    low: "36",
    medium: "33",
    high: "31",
    critical: "1;31"
  }[severity];
}

function applyAnsi(code: string, value: string): string {
  return `\u001B[${code}m${value}\u001B[0m`;
}

function identity(value: string): string {
  return value;
}
