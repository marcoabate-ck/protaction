import type { DetectionSeverity } from "../config/types.js";

export type DetectionConfidence = "low" | "medium" | "high";

export interface DetectionLocation {
  readonly line: number;
  readonly column: number;
}

export interface DetectionFinding {
  readonly ruleId: string;
  readonly severity: DetectionSeverity;
  readonly confidence: DetectionConfidence;
  readonly file: string;
  readonly location?: DetectionLocation;
  readonly summary: string;
  readonly evidence: string;
  readonly trigger?: string;
  readonly recommendation: string;
}

export interface DetectionScanOptions {
  readonly rootPath: string;
  readonly include: readonly string[];
  readonly exclude: readonly string[];
}

export interface DetectionScanResult {
  readonly rootPath: string;
  readonly filesScanned: readonly string[];
  readonly filesSkipped: readonly string[];
  readonly findings: readonly DetectionFinding[];
}
