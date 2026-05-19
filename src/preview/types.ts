import type { PackageManagerName, PreviewAccuracy } from "../config/types.js";
import type { RequiredAction } from "../decision/types.js";
import type { PolicyActor, PolicyEvaluation } from "../policy/types.js";
import type { RiskScore } from "../scoring/types.js";

export interface DependencyAddition {
  readonly name: string;
  readonly version: string;
}

export interface DependencyUpdate {
  readonly name: string;
  readonly from: string;
  readonly to: string;
}

export interface RegistryChange {
  readonly packageName: string;
  readonly from: string;
  readonly to: string;
}

export interface DependencyGraphChange {
  readonly before: number;
  readonly after: number;
  readonly added: number;
  readonly percent: number;
  readonly anomalous: boolean;
}

export interface LifecycleScriptChange {
  readonly packageName: string;
  readonly version: string;
  readonly script: string;
  readonly command: string;
  readonly status: "allowed by policy" | "blocked by policy" | "unconfigured" | "needs review" | "removed";
  readonly source?: "lockfile" | "registry" | "tarball" | "unknown";
  readonly accuracy?: PreviewAccuracy;
}

export interface PackageFreshnessObservation {
  readonly packageName: string;
  readonly version: string;
  readonly publishedAt: string;
  readonly ageMs: number;
}

export type PreviewObservationKind = "current-lifecycle-script" | "current-non-default-registry";
export type PreviewObservationSeverity = "info" | "warning";

export interface PreviewObservation {
  readonly kind: PreviewObservationKind;
  readonly packageName: string;
  readonly version?: string;
  readonly workspace?: string;
  readonly evidence: string;
  readonly severity: PreviewObservationSeverity;
  readonly attributableToCurrentOperation: false;
}

export interface PreviewPlan {
  readonly command: readonly string[];
  readonly actor: PolicyActor;
  readonly mode: string;
  readonly packageManager: PackageManagerName;
  readonly accuracy: PreviewAccuracy;
  readonly newDirectDependencies: readonly DependencyAddition[];
  readonly newTransitiveDependencies: readonly DependencyAddition[];
  readonly updatedPackages: readonly DependencyUpdate[];
  readonly removedPackages: readonly DependencyAddition[];
  readonly registryChanges: readonly RegistryChange[];
  readonly dependencyGraph: DependencyGraphChange;
  readonly scriptsAdded: readonly LifecycleScriptChange[];
  readonly executableLifecycleScripts: readonly LifecycleScriptChange[];
  readonly scriptsRemoved: readonly LifecycleScriptChange[];
  readonly scriptsUpdated: readonly LifecycleScriptChange[];
  readonly decisionRequired: readonly LifecycleScriptChange[];
  readonly risk: RiskScore;
  readonly policy: PolicyEvaluation;
  readonly requiredAction: RequiredAction;
  readonly baselineObservations: readonly PreviewObservation[];
  readonly limitations: readonly string[];
  readonly inspection: PreviewInspectionSummary;
}

export interface PreviewInspectionSummary {
  readonly accuracy: PreviewAccuracy;
  readonly degraded: boolean;
  readonly trustedRegistries: readonly string[];
  readonly degradationReasons: readonly string[];
  readonly fetch: {
    readonly registryMetadata: "not-used" | "used";
    readonly tarballs: "not-used" | "used";
    readonly cache: "in-memory";
  };
  readonly integrity: {
    readonly missing: readonly string[];
    readonly mismatched: readonly string[];
  };
  readonly untrusted: {
    readonly registries: readonly string[];
    readonly tarballs: readonly string[];
  };
}
