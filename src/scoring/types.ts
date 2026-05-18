import type { RiskThresholds } from "../config/types.js";

export type RiskLabel = "low" | "medium" | "high" | "critical";

export interface RiskReason {
  readonly id: string;
  readonly points: number;
  readonly evidence: string;
}

export interface RiskScore {
  readonly rawScore: number;
  readonly displayScore: number;
  readonly label: RiskLabel;
  readonly reasons: readonly RiskReason[];
}

export interface ScoreRiskOptions {
  readonly reasons: readonly RiskReason[];
  readonly thresholds: RiskThresholds;
  readonly displayCap?: number;
}
