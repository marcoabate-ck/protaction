import { describe, expect, it } from "vitest";
import { createDefaultConfig } from "../src/config/defaults.js";
import type { ProtactionConfig } from "../src/config/types.js";
import { evaluatePolicy } from "../src/policy/evaluate.js";
import { scoreRisk } from "../src/scoring/scoring.js";

describe("policy evaluation", () => {
  it("allows monitor mode unless there is a hard block", () => {
    const config = withMode("monitor");
    const evaluation = evaluatePolicy({
      config,
      actor: { kind: "human" },
      interactive: false,
      subject: { risk: score(config, 90) }
    });

    expect(evaluation.decision).toBe("allow");
    expect(evaluation.reasons.map((reason) => reason.id)).toContain("policy.mode.monitor");
  });

  it("requires local review in warn mode when risk crosses the warning threshold", () => {
    const config = withMode("warn");
    const evaluation = evaluatePolicy({
      config,
      actor: { kind: "human" },
      interactive: true,
      subject: { risk: score(config, 25) }
    });

    expect(evaluation.decision).toBe("review");
    expect(evaluation.reasons.map((reason) => reason.id)).toContain("policy.mode.warn.threshold");
  });

  it("blocks in CI when warn mode would need a prompt", () => {
    const config = withMode("warn");
    const evaluation = evaluatePolicy({
      config,
      actor: { kind: "ci" },
      ci: true,
      subject: { risk: score(config, 25) }
    });

    expect(evaluation.decision).toBe("block");
    expect(evaluation.reasons.map((reason) => reason.id)).toContain("policy.mode.warn.ci_threshold");
  });

  it("blocks high risk in strict mode", () => {
    const config = withMode("strict");
    const evaluation = evaluatePolicy({
      config,
      actor: { kind: "human" },
      interactive: true,
      subject: { risk: score(config, 60) }
    });

    expect(evaluation.decision).toBe("block");
    expect(evaluation.reasons.map((reason) => reason.id)).toContain("policy.mode.strict.threshold");
  });

  it("blocks hard block policy regardless of score", () => {
    const config = withMode("monitor");
    const evaluation = evaluatePolicy({
      config,
      actor: { kind: "human" },
      interactive: true,
      subject: {
        risk: score(config, 0),
        hardBlocks: ["Forbidden registry"]
      }
    });

    expect(evaluation.decision).toBe("block");
    expect(evaluation.reasons.map((reason) => reason.id)).toContain("policy.hard_block");
  });

  it("applies named agent policy for new dependencies", () => {
    const config = createDefaultConfig();
    const evaluation = evaluatePolicy({
      config,
      actor: { kind: "agent", id: "codex" },
      interactive: true,
      subject: {
        risk: score(config, 10),
        newDependencies: ["left-pad"]
      }
    });

    expect(evaluation.agentPolicyName).toBe("codex");
    expect(evaluation.decision).toBe("review");
    expect(evaluation.reasons.map((reason) => reason.id)).toContain("policy.agent.new_dependencies.review_required");
  });

  it("uses agents.default for unknown AI agents", () => {
    const config = createDefaultConfig();
    const evaluation = evaluatePolicy({
      config,
      actor: { kind: "agent", id: "unknownAgent" },
      interactive: true,
      subject: {
        risk: score(config, 0),
        lifecycleScriptsNeedingReview: ["pkg-a postinstall"]
      }
    });

    expect(evaluation.agentPolicyName).toBe("default");
    expect(evaluation.decision).toBe("review");
    expect(evaluation.reasons.map((reason) => reason.id)).toContain("policy.agent.lifecycle_scripts.review_required");
  });
});

function withMode(mode: ProtactionConfig["mode"]): ProtactionConfig {
  const config = createDefaultConfig();
  return {
    ...config,
    mode
  };
}

function score(config: ProtactionConfig, points: number) {
  return scoreRisk({
    thresholds: config.risk.thresholds,
    reasons: points === 0 ? [] : [{ id: "test.reason", points, evidence: "fixture" }]
  });
}
