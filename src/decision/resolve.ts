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

  const answer = await context.prompt([
    "Protaction requires human review before running this package manager command.",
    "1) Block",
    "2) Allow once",
    "3) Allow selected lifecycle scripts once",
    "Choose [1/2/3]: "
  ].join("\n"));
  const normalized = answer.trim().toLowerCase();
  if (normalized === "2" || normalized === "y" || normalized === "yes" || normalized === "allow" || normalized === "allow once") {
    return buildDecision(plan, "allow-once", "human-prompt", reasonIds);
  }

  if (normalized === "3" || normalized === "allow selected" || normalized === "allow selected lifecycle scripts once") {
    const selected = await resolveSelectedLifecycleScripts(plan, context);
    if (selected.length === 0 || selected.length < plan.decisionRequired.length) {
      return buildDecision(plan, "block", "human-prompt", addReason(reasonIds, "policy.selected_lifecycle_scripts.incomplete"));
    }

    return buildDecision(plan, "allow-selected-scripts-once", "human-prompt", reasonIds, selected);
  }

  return buildDecision(plan, normalized === "" ? "cancel" : "block", "human-prompt", reasonIds);
}

function buildDecision(
  plan: PreviewPlan,
  action: RuntimeDecisionAction,
  source: RuntimeDecisionSource,
  reasonIds: readonly string[],
  allowedLifecycleScripts: readonly string[] = []
): RuntimeDecision {
  return {
    action,
    source,
    requiredAction: requiredActionForPolicyDecision(plan.policy.decision),
    reasonIds,
    ...(allowedLifecycleScripts.length === 0 ? {} : { allowedLifecycleScripts }),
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

async function resolveSelectedLifecycleScripts(
  plan: PreviewPlan,
  context: Pick<CliContext, "prompt">
): Promise<readonly string[]> {
  const scripts = plan.decisionRequired;
  if (scripts.length === 0 || context.prompt === undefined) {
    return [];
  }

  const answer = await context.prompt([
    "Select lifecycle scripts to allow once:",
    ...scripts.map((script, index) => `${index + 1}) ${script.packageName}@${script.version} ${script.script} ${script.command}`),
    "Input comma-separated numbers; empty blocks: "
  ].join("\n"));
  const selectedIndexes = new Set(answer.split(",")
    .map((item) => Number.parseInt(item.trim(), 10))
    .filter((item) => Number.isInteger(item) && item >= 1 && item <= scripts.length));

  return scripts
    .filter((_, index) => selectedIndexes.has(index + 1))
    .map((script) => `${script.packageName}@${script.version} ${script.script}`);
}

function addReason(reasonIds: readonly string[], reasonId: string): readonly string[] {
  return reasonIds.includes(reasonId) ? reasonIds : [...reasonIds, reasonId];
}
