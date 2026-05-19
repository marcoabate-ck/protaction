import type { PolicyDecision } from "../policy/types.js";
import type { PreviewPlan } from "../preview/types.js";

export type RequiredAction = "none" | "human-review" | "blocked";
export type RuntimeDecisionAction = "policy-allow" | "allow-once" | "allow-selected-scripts-once" | "block" | "cancel";
export type RuntimeDecisionSource = "policy" | "human-prompt" | "ci" | "non-interactive";

export interface RuntimeDecision {
  readonly action: RuntimeDecisionAction;
  readonly source: RuntimeDecisionSource;
  readonly requiredAction: RequiredAction;
  readonly reasonIds: readonly string[];
  readonly allowedLifecycleScripts?: readonly string[];
  readonly auditEvent: DecisionAuditEvent;
}

export interface DecisionAuditEvent {
  readonly eventType: "decision.recorded";
  readonly command: readonly string[];
  readonly actor: PreviewPlan["actor"];
  readonly risk: {
    readonly label: string;
    readonly score: number;
  };
  readonly policyDecision: PolicyDecision;
  readonly runtimeAction: RuntimeDecisionAction;
  readonly source: RuntimeDecisionSource;
  readonly reasonIds: readonly string[];
}
