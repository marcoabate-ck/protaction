import type { AgentPolicyConfig, OperatingMode, ProtactionConfig } from "../config/types.js";
import type {
  PolicyActor,
  PolicyDecision,
  PolicyEvaluation,
  PolicyEvaluationOptions,
  PolicyReason,
  PolicySubject
} from "./types.js";

const decisionRank: Record<PolicyDecision, number> = {
  allow: 0,
  review: 1,
  block: 2
};

export function evaluatePolicy(options: PolicyEvaluationOptions): PolicyEvaluation {
  const ci = options.ci === true || options.actor.kind === "ci";
  const agentResolution = resolveAgentPolicy(options.config, options.actor);
  const mode = stricterMode(options.config.mode, agentResolution.policy?.mode);
  const reasons: PolicyReason[] = [];
  let decision: PolicyDecision = "allow";

  const globalDecision = evaluateMode(mode, options.subject, ci, options.interactive === true, reasons);
  decision = stricterDecision(decision, globalDecision);

  const agentDecision = evaluateAgentPolicy(agentResolution.policy, options.subject, ci, reasons);
  decision = stricterDecision(decision, agentDecision);

  if ((decision === "review" && ci) || (decision === "review" && options.interactive !== true)) {
    reasons.push({
      id: "policy.non_interactive.review_required",
      severity: "block",
      message: "A review decision is required, but this run cannot prompt."
    });
    decision = "block";
  }

  return {
    decision,
    mode,
    ci,
    actor: options.actor,
    agentPolicyName: agentResolution.name,
    agentPolicy: agentResolution.policy,
    reasons: dedupePolicyReasons(reasons)
  };
}

function evaluateMode(
  mode: OperatingMode,
  subject: PolicySubject,
  ci: boolean,
  interactive: boolean,
  reasons: PolicyReason[]
): PolicyDecision {
  if ((subject.hardBlocks ?? []).length > 0) {
    for (const block of subject.hardBlocks ?? []) {
      reasons.push({
        id: "policy.hard_block",
        severity: "block",
        message: block
      });
    }
    return "block";
  }

  if (mode === "monitor") {
    reasons.push({
      id: "policy.mode.monitor",
      severity: "info",
      message: "Monitor mode records risk without blocking."
    });
    return "allow";
  }

  if (mode === "warn") {
    if (subject.risk.displayScore >= 25) {
      reasons.push({
        id: ci ? "policy.mode.warn.ci_threshold" : "policy.mode.warn.threshold",
        severity: ci ? "block" : "review",
        message: ci
          ? "Warn threshold was met in CI, so the run must fail deterministically."
          : "Warn threshold was met and needs local confirmation."
      });
      return ci || !interactive ? "block" : "review";
    }

    return "allow";
  }

  if (subject.risk.displayScore >= 60) {
    reasons.push({
      id: "policy.mode.strict.threshold",
      severity: "block",
      message: "Strict mode blocks high risk operations."
    });
    return "block";
  }

  return "allow";
}

function evaluateAgentPolicy(
  policy: AgentPolicyConfig | null,
  subject: PolicySubject,
  ci: boolean,
  reasons: PolicyReason[]
): PolicyDecision {
  if (policy === null || !policy.enabled) {
    return "allow";
  }

  let decision: PolicyDecision = "allow";
  const newDependencies = subject.newDependencies ?? [];
  const newDirectDependencies = subject.newDirectDependencies ?? [];
  const lifecycleScripts = subject.lifecycleScriptsNeedingReview ?? [];

  if (policy.requireHumanReviewForNewDependencies && hasUnallowedPackages(newDependencies, policy)) {
    reasons.push({
      id: "policy.agent.new_dependencies.review_required",
      severity: ci ? "block" : "review",
      message: "Agent policy requires human review for new dependencies."
    });
    decision = stricterDecision(decision, ci ? "block" : "review");
  }

  if (policy.requireHumanReviewForNewDirectDependencies === true && hasUnallowedPackages(newDirectDependencies, policy)) {
    reasons.push({
      id: "policy.agent.new_direct_dependencies.review_required",
      severity: ci ? "block" : "review",
      message: "Agent policy requires human review for new direct dependencies."
    });
    decision = stricterDecision(decision, ci ? "block" : "review");
  }

  if (policy.requireHumanReviewForLifecycleScripts === true && lifecycleScripts.length > 0) {
    reasons.push({
      id: "policy.agent.lifecycle_scripts.review_required",
      severity: ci ? "block" : "review",
      message: "Agent policy requires human review for lifecycle scripts."
    });
    decision = stricterDecision(decision, ci ? "block" : "review");
  }

  if (
    policy.maxRiskScoreWithoutReview !== undefined &&
    subject.risk.displayScore > policy.maxRiskScoreWithoutReview
  ) {
    reasons.push({
      id: "policy.agent.max_risk_without_review",
      severity: ci ? "block" : "review",
      message: `Agent policy allows risk up to ${policy.maxRiskScoreWithoutReview} without review.`
    });
    decision = stricterDecision(decision, ci ? "block" : "review");
  }

  return decision;
}

function resolveAgentPolicy(
  config: ProtactionConfig,
  actor: PolicyActor
): { readonly name: string | null; readonly policy: AgentPolicyConfig | null } {
  if (actor.kind !== "agent") {
    return {
      name: null,
      policy: null
    };
  }

  const actorId = actor.id ?? "default";
  const policy = config.agents[actorId] ?? config.agents.default;

  return {
    name: config.agents[actorId] === undefined ? "default" : actorId,
    policy: policy ?? null
  };
}

function hasUnallowedPackages(packages: readonly string[], policy: AgentPolicyConfig): boolean {
  const allowed = new Set(policy.allowedPackages ?? []);
  return packages.some((packageName) => !allowed.has(packageName));
}

function stricterMode(left: OperatingMode, right: OperatingMode | undefined): OperatingMode {
  if (right === undefined) {
    return left;
  }

  const ranks: Record<OperatingMode, number> = {
    monitor: 0,
    warn: 1,
    strict: 2
  };

  return ranks[right] > ranks[left] ? right : left;
}

function stricterDecision(left: PolicyDecision, right: PolicyDecision): PolicyDecision {
  return decisionRank[right] > decisionRank[left] ? right : left;
}

function dedupePolicyReasons(reasons: readonly PolicyReason[]): readonly PolicyReason[] {
  const seen = new Set<string>();
  const unique: PolicyReason[] = [];

  for (const reason of reasons) {
    const key = `${reason.id}\u0000${reason.message}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(reason);
  }

  return unique;
}
