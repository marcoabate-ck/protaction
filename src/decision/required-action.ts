import type { RequiredAction } from "./types.js";
import type { PolicyDecision } from "../policy/types.js";

export function requiredActionForPolicyDecision(decision: PolicyDecision): RequiredAction {
  if (decision === "allow") {
    return "none";
  }

  if (decision === "review") {
    return "human-review";
  }

  return "blocked";
}
