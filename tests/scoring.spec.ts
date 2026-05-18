import { describe, expect, it } from "vitest";
import { createDefaultConfig } from "../src/config/defaults.js";
import { ScoringReasonIds, reason } from "../src/scoring/reasons.js";
import { scoreRisk } from "../src/scoring/scoring.js";

describe("risk scoring", () => {
  it("deduplicates reasons and keeps deterministic ordering", () => {
    const config = createDefaultConfig();
    const score = scoreRisk({
      thresholds: config.risk.thresholds,
      reasons: [
        reason(ScoringReasonIds.lifecycleScriptNew, 25, "pkg-a postinstall"),
        reason(ScoringReasonIds.lifecycleScriptNew, 25, "pkg-a postinstall"),
        reason(ScoringReasonIds.repositoryMissing, 15, "pkg-a")
      ]
    });

    expect(score.rawScore).toBe(40);
    expect(score.displayScore).toBe(40);
    expect(score.label).toBe("medium");
    expect(score.reasons.map((item) => item.id)).toEqual([
      ScoringReasonIds.repositoryMissing,
      ScoringReasonIds.lifecycleScriptNew
    ]);
  });

  it("caps display score but retains raw score", () => {
    const config = createDefaultConfig();
    const score = scoreRisk({
      thresholds: config.risk.thresholds,
      reasons: [
        reason(ScoringReasonIds.scriptRemoteShell, 35, "pkg-a postinstall"),
        reason(ScoringReasonIds.packagePublishedLessThanOneHour, 40, "pkg-a"),
        reason(ScoringReasonIds.registryChanged, 30, "pkg-a")
      ]
    });

    expect(score.rawScore).toBe(105);
    expect(score.displayScore).toBe(100);
    expect(score.label).toBe("critical");
  });
});
