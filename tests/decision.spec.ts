import { describe, expect, it } from "vitest";
import { resolveRuntimeDecision } from "../src/decision/resolve.js";
import type { PreviewPlan } from "../src/preview/types.js";

describe("runtime decision resolution", () => {
  it("records a policy allow decision without prompting", async () => {
    let prompted = false;
    const decision = await resolveRuntimeDecision(allowPlan(), {
      prompt: async () => {
        prompted = true;
        return "n";
      }
    }, {
      interactive: true
    });

    expect(prompted).toBe(false);
    expect(decision.action).toBe("policy-allow");
    expect(decision.source).toBe("policy");
    expect(decision.requiredAction).toBe("none");
    expect(decision.auditEvent.eventType).toBe("decision.recorded");
    expect(decision.auditEvent.policyDecision).toBe("allow");
  });

  it("lets an interactive human approve a review once", async () => {
    const decision = await resolveRuntimeDecision(reviewPlan(), {
      prompt: async () => "2"
    }, {
      interactive: true
    });

    expect(decision.action).toBe("allow-once");
    expect(decision.source).toBe("human-prompt");
    expect(decision.requiredAction).toBe("human-review");
    expect(decision.auditEvent.runtimeAction).toBe("allow-once");
    expect(decision.auditEvent.reasonIds).toContain("policy.mode.warn.threshold");
  });

  it("lets an interactive human approve selected lifecycle scripts once", async () => {
    const answers = ["3", "1"];
    const decision = await resolveRuntimeDecision(reviewPlan(), {
      prompt: async () => answers.shift() ?? ""
    }, {
      interactive: true
    });

    expect(decision.action).toBe("allow-selected-scripts-once");
    expect(decision.allowedLifecycleScripts).toEqual(["scripted@1.0.0 postinstall"]);
    expect(decision.source).toBe("human-prompt");
    expect(decision.requiredAction).toBe("human-review");
  });

  it("blocks review decisions in non-interactive mode", async () => {
    const decision = await resolveRuntimeDecision(reviewPlan(), {}, {
      interactive: false
    });

    expect(decision.action).toBe("block");
    expect(decision.source).toBe("non-interactive");
    expect(decision.reasonIds).toContain("policy.non_interactive.review_required");
  });

  it("blocks review decisions in CI", async () => {
    const decision = await resolveRuntimeDecision(reviewPlan(), {}, {
      ci: true,
      interactive: false
    });

    expect(decision.action).toBe("block");
    expect(decision.source).toBe("ci");
    expect(decision.reasonIds).toContain("policy.non_interactive.review_required");
  });

  it("does not prompt for policy blocks", async () => {
    let prompted = false;
    const decision = await resolveRuntimeDecision(blockPlan(), {
      prompt: async () => {
        prompted = true;
        return "yes";
      }
    }, {
      interactive: true
    });

    expect(prompted).toBe(false);
    expect(decision.action).toBe("block");
    expect(decision.requiredAction).toBe("blocked");
  });
});

function allowPlan(): PreviewPlan {
  return createPlan("allow");
}

function reviewPlan(): PreviewPlan {
  return createPlan("review");
}

function blockPlan(): PreviewPlan {
  return createPlan("block");
}

function createPlan(decision: "allow" | "review" | "block"): PreviewPlan {
  return {
    command: ["npm", "install"],
    actor: { kind: "human" },
    mode: "warn",
    packageManager: "npm",
    accuracy: "basic",
    newDirectDependencies: [],
    newTransitiveDependencies: [],
    updatedPackages: [],
    removedPackages: [],
    registryChanges: [],
    dependencyGraph: {
      before: 0,
      after: 0,
      added: 0,
      percent: 0,
      anomalous: false
    },
    scriptsAdded: [],
    scriptsRemoved: [],
    scriptsUpdated: [],
    decisionRequired: [{
      packageName: "scripted",
      version: "1.0.0",
      script: "postinstall",
      command: "node install.js",
      status: "needs review",
      source: "lockfile",
      accuracy: "basic"
    }],
    executableLifecycleScripts: [],
    risk: {
      rawScore: decision === "allow" ? 0 : 25,
      displayScore: decision === "allow" ? 0 : 25,
      label: decision === "allow" ? "low" : "medium",
      reasons: decision === "allow" ? [] : [{ id: "test.reason", points: 25, evidence: "fixture" }]
    },
    policy: {
      decision,
      mode: "warn",
      ci: false,
      actor: { kind: "human" },
      agentPolicyName: null,
      agentPolicy: null,
      reasons: decision === "allow"
        ? []
        : [{
            id: "policy.mode.warn.threshold",
            severity: decision === "block" ? "block" : "review",
            message: "Warn threshold was met and needs local confirmation."
          }]
    },
    requiredAction: decision === "allow" ? "none" : decision === "review" ? "human-review" : "blocked",
    baselineObservations: [],
    limitations: [],
    inspection: {
      accuracy: "basic",
      degraded: false,
      trustedRegistries: ["https://registry.npmjs.org"],
      degradationReasons: [],
      fetch: {
        registryMetadata: "not-used",
        tarballs: "not-used",
        cache: "in-memory"
      },
      integrity: {
        missing: [],
        mismatched: []
      },
      untrusted: {
        registries: [],
        tarballs: []
      }
    }
  };
}
