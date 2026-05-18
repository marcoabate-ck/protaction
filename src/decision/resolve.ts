import type { CliContext } from "../cli/context.js";
import type { PreviewPlan } from "../preview/types.js";
import { requiredActionForPolicyDecision } from "./required-action.js";
import type { RuntimeDecision, RuntimeDecisionAction, RuntimeDecisionSource } from "./types.js";

export interface ResolveRuntimeDecisionOptions {
  readonly ci?: boolean;
  readonly interactive?: boolean;
}

export async function resolveRuntimeDecision(
  plan: PreviewPlan,
  context: Pick<CliContext, "prompt">,
  options: ResolveRuntimeDecisionOptions = {}
): Promise<RuntimeDecision> {
  const reasonIds = plan.policy.reasons.map((reason) => reason.id);

  if (plan.policy.decision === "allow") {
    return buildDecision(plan, "policy-allow", "policy", reasonIds);
  }

  if (plan.policy.decision === "block") {
    return buildDecision(plan, "block", options.ci === true ? "ci" : "policy", reasonIds);
  }

  if (options.ci === true) {
    return buildDecision(plan, "block", "ci", addReason(reasonIds, "policy.non_interactive.review_required"));
  }

  if (options.interactive !== true || context.prompt === undefined) {
    return buildDecision(
      plan,
      "block",
      "non-interactive",
      addReason(reasonIds, "policy.non_interactive.review_required")
    );
  }

  const answer = await context.prompt(
    "Protaction requires human review before running this package manager command. Allow once? [y/N] "
  );
  const normalized = answer.trim().toLowerCase();
  if (normalized === "y" || normalized === "yes" || normalized === "allow" || normalized === "allow once") {
    return buildDecision(plan, "allow-once", "human-prompt", reasonIds);
  }

  return buildDecision(plan, normalized === "" ? "cancel" : "block", "human-prompt", reasonIds);
}

function buildDecision(
  plan: PreviewPlan,
  action: RuntimeDecisionAction,
  source: RuntimeDecisionSource,
  reasonIds: readonly string[]
): RuntimeDecision {
  return {
    action,
    source,
    requiredAction: requiredActionForPolicyDecision(plan.policy.decision),
    reasonIds,
    auditEvent: {
      eventType: "decision.recorded",
      command: plan.command,
      actor: plan.actor,
      risk: {
        label: plan.risk.label,
        score: plan.risk.displayScore
      },
      policyDecision: plan.policy.decision,
      runtimeAction: action,
      source,
      reasonIds
    }
  };
}

function addReason(reasonIds: readonly string[], reasonId: string): readonly string[] {
  return reasonIds.includes(reasonId) ? reasonIds : [...reasonIds, reasonId];
}
