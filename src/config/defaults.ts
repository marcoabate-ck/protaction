import type { ProtactionConfig } from "./types.js";

export function createDefaultConfig(): ProtactionConfig {
  return {
    schemaVersion: 1,
    mode: "warn",
    packageManagers: {
      npm: {
        enabled: true,
        preview: "auto",
        detectBeforeScripts: ["dev", "start", "build"]
      },
      pnpm: {
        enabled: true,
        preview: "auto",
        detectBeforeScripts: ["dev", "start", "build"]
      },
      yarn: {
        enabled: false,
        preview: "auto",
        detectBeforeScripts: ["dev", "start", "build"]
      }
    },
    preview: {
      mode: "interactive",
      accuracy: "basic",
      trustedRegistries: ["https://registry.npmjs.org"],
      allowPrivateRegistryNetworks: false,
      allowedRegistryHosts: [],
      failClosed: true,
      blockOnNewLifecycleScripts: true,
      blockIfPublishedWithin: "1h",
      warnIfPublishedWithin: "24h"
    },
    risk: {
      thresholds: {
        low: 0,
        medium: 25,
        high: 60,
        critical: 90
      },
      graphGrowth: {
        warnAtPercent: 25,
        blockAtPercent: 50
      }
    },
    agents: {
      default: {
        enabled: true,
        mode: "strict",
        requireHumanReviewForNewDependencies: true,
        requireHumanReviewForNewDirectDependencies: true,
        requireHumanReviewForLifecycleScripts: true,
        allowDependencyAdditions: "policy-only"
      },
      codex: {
        enabled: true,
        mode: "strict",
        requireHumanReviewForNewDependencies: true,
        allowedPackages: ["typescript", "vitest"],
        allowedDevDependencyGroups: ["test", "types"],
        maxRiskScoreWithoutReview: 24
      },
      claudeCode: {
        enabled: true,
        mode: "warn",
        requireHumanReviewForNewDependencies: true,
        maxRiskScoreWithoutReview: 0
      }
    },
    detect: {
      enabled: true,
      blockSeverity: "high",
      include: ["."],
      exclude: ["node_modules", "dist", "build", ".git"]
    },
    scripts: {
      allow: [],
      block: [
        {
          commandPattern: "curl * | sh",
          reason: "Remote shell execution"
        },
        {
          commandPattern: "curl *| sh",
          reason: "Remote shell execution"
        }
      ]
    },
    audit: {
      enabled: true,
      retentionDays: 90,
      detail: "summary"
    }
  };
}
