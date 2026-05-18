import type { AgentPolicyConfig, OperatingMode, ProtactionConfig } from "../config/types.js";
import type { RiskScore } from "../scoring/types.js";

export type ActorKind = "human" | "ci" | "agent";
export type PolicyDecision = "allow" | "review" | "block";
export type PolicyReasonSeverity = "info" | "review" | "block";

export interface PolicyActor {
  readonly kind: ActorKind;
  readonly id?: string;
}

export interface PolicySubject {
  readonly risk: RiskScore;
  readonly newDependencies?: readonly string[];
  readonly newDirectDependencies?: readonly string[];
  readonly lifecycleScriptsNeedingReview?: readonly string[];
  readonly hardBlocks?: readonly string[];
}

export interface PolicyEvaluationOptions {
  readonly config: ProtactionConfig;
  readonly subject: PolicySubject;
  readonly actor: PolicyActor;
  readonly ci?: boolean;
  readonly interactive?: boolean;
}

export interface PolicyReason {
  readonly id: string;
  readonly severity: PolicyReasonSeverity;
  readonly message: string;
}

export interface PolicyEvaluation {
  readonly decision: PolicyDecision;
  readonly mode: OperatingMode;
  readonly ci: boolean;
  readonly actor: PolicyActor;
  readonly agentPolicyName: string | null;
  readonly agentPolicy: AgentPolicyConfig | null;
  readonly reasons: readonly PolicyReason[];
}
