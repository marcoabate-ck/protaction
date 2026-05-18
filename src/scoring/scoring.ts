import type { RiskLabel, RiskReason, RiskScore, ScoreRiskOptions } from "./types.js";

export function scoreRisk(options: ScoreRiskOptions): RiskScore {
  const reasons = dedupeReasons(options.reasons);
  const rawScore = reasons.reduce((total, item) => total + item.points, 0);
  const displayScore = Math.min(rawScore, options.displayCap ?? 100);

  return {
    rawScore,
    displayScore,
    label: labelForScore(displayScore, options.thresholds),
    reasons
  };
}

export function labelForScore(score: number, thresholds: ScoreRiskOptions["thresholds"]): RiskLabel {
  if (score >= thresholds.critical) {
    return "critical";
  }

  if (score >= thresholds.high) {
    return "high";
  }

  if (score >= thresholds.medium) {
    return "medium";
  }

  return "low";
}

function dedupeReasons(reasons: readonly RiskReason[]): readonly RiskReason[] {
  const seen = new Set<string>();
  const unique: RiskReason[] = [];

  for (const reason of reasons) {
    const key = `${reason.id}\u0000${reason.evidence}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(reason);
  }

  return unique.sort((left, right) => {
    const idOrder = left.id.localeCompare(right.id);
    if (idOrder !== 0) {
      return idOrder;
    }

    return left.evidence.localeCompare(right.evidence);
  });
}
