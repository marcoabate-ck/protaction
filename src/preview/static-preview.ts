import { loadConfig } from "../config/loader.js";
import type { PackageManagerName } from "../config/types.js";
import type { PackageManagerCommandClassification } from "../package-managers/common/classify.js";
import type { PackageJsonManifest } from "../package-managers/npm/manifest.js";
import { evaluatePolicy } from "../policy/evaluate.js";
import type { PolicyActor } from "../policy/types.js";
import { requiredActionForPolicyDecision } from "../decision/required-action.js";
import { ScoringReasonIds, reason } from "../scoring/reasons.js";
import { scoreRisk } from "../scoring/scoring.js";
import type { RiskReason } from "../scoring/types.js";
import {
  enrichPackagesForAccuracy,
  readProjectSnapshot,
  type LockfileReliability,
  type NormalizedPackage
} from "./artifacts.js";
import type {
  DependencyAddition,
  LifecycleScriptChange,
  PreviewObservation,
  PreviewPlan,
  RegistryChange
} from "./types.js";

const defaultRegistry = "https://registry.npmjs.org";

export interface BuildStaticPreviewOptions {
  readonly cwd: string;
  readonly packageManager: PackageManagerName;
  readonly commandArgs: readonly string[];
  readonly classification: PackageManagerCommandClassification;
  readonly actor: PolicyActor;
  readonly ci?: boolean;
  readonly interactive?: boolean;
  readonly homeDir?: string;
}

export async function buildStaticPackageManagerPreviewPlan(options: BuildStaticPreviewOptions): Promise<PreviewPlan> {
  const loadedConfig = await loadConfig({ cwd: options.cwd, homeDir: options.homeDir });
  const snapshot = readProjectSnapshot(options.cwd, options.packageManager);
  const currentDirectDependencyNames = new Set(Object.keys(collectDirectDependencies(snapshot.manifest)));
  const requestedDependencies = options.classification.packageSpecs.map(parsePackageSpec);
  const manifestMissingFromLock = snapshot.lockfileReliability === "authoritative"
    ? dependenciesMissingFromLock(snapshot.packages, currentDirectDependencyNames)
    : [];
  const newDirectDependencies = uniqueDependencies([...requestedDependencies, ...manifestMissingFromLock]);
  const currentPackageCount = snapshot.lockfileReliability === "authoritative"
    ? snapshot.packages.length
    : 0;
  const plannedPackageCount = snapshot.lockfileReliability === "authoritative"
    ? currentPackageCount + newDirectDependencies.length
    : currentPackageCount;
  const limitations = [...snapshot.limitations];
  const inspectedPackages = await enrichPackagesForAccuracy(
    snapshot.packages,
    loadedConfig.config.preview.accuracy,
    limitations
  );
  const accuracyDegraded = loadedConfig.config.preview.accuracy !== "basic" && limitations.length > snapshot.limitations.length;
  const baselineObservations = snapshot.lockfileReliability === "authoritative"
    ? detectBaselineObservations(inspectedPackages)
    : [];
  const registryChanges: readonly RegistryChange[] = [];
  const scriptsAdded = detectLifecycleScriptChanges(
    inspectedPackages.filter((item) => requestedDependencies.some((dependency) => dependency.name === item.name)),
    loadedConfig.config.preview.accuracy
  );
  limitations.push(...buildLimitations(
    options.packageManager,
    options.classification.packageSpecs.length,
    snapshot.lockfilePath !== undefined,
    snapshot.lockfileReliability
  ));
  const scoringReasons = buildScoringReasons(
    newDirectDependencies,
    registryChanges,
    scriptsAdded,
    limitations,
    snapshot.lockfileReliability,
    accuracyDegraded
  );
  const risk = scoreRisk({
    thresholds: loadedConfig.config.risk.thresholds,
    reasons: scoringReasons
  });
  const hardBlocks = buildHardBlocks({
    packageManager: options.packageManager,
    classification: options.classification,
    lockfileReliability: snapshot.lockfileReliability,
    accuracy: loadedConfig.config.preview.accuracy,
    accuracyDegraded,
    failClosed: loadedConfig.config.preview.failClosed,
    ci: options.ci,
    interactive: options.interactive
  });
  const policy = evaluatePolicy({
    config: loadedConfig.config,
    actor: options.actor,
    ci: options.ci,
    interactive: options.interactive,
    subject: {
      risk,
      newDependencies: newDirectDependencies.map((dependency) => dependency.name),
      newDirectDependencies: newDirectDependencies.map((dependency) => dependency.name),
      lifecycleScriptsNeedingReview: scriptsAdded.map((script) => `${script.packageName} ${script.script}`),
      hardBlocks
    }
  });

  return {
    command: [options.packageManager, ...options.commandArgs],
    actor: options.actor,
    mode: policy.mode,
    packageManager: options.packageManager,
    accuracy: loadedConfig.config.preview.accuracy,
    newDirectDependencies,
    newTransitiveDependencies: [],
    updatedPackages: [],
    removedPackages: [],
    registryChanges,
    dependencyGraph: {
      before: currentPackageCount,
      after: plannedPackageCount,
      added: plannedPackageCount - currentPackageCount,
      percent: currentPackageCount === 0 ? 0 : Math.round(((plannedPackageCount - currentPackageCount) / currentPackageCount) * 100),
      anomalous: currentPackageCount > 0 && plannedPackageCount - currentPackageCount > 0
        ? ((plannedPackageCount - currentPackageCount) / currentPackageCount) * 100 >= loadedConfig.config.risk.graphGrowth.warnAtPercent
        : false
    },
    scriptsAdded,
    scriptsRemoved: [],
    scriptsUpdated: [],
    decisionRequired: scriptsAdded.filter((script) => script.status === "unconfigured" || script.status === "needs review"),
    risk,
    policy,
    requiredAction: requiredActionForPolicyDecision(policy.decision),
    baselineObservations,
    limitations
  };
}

interface BuildHardBlocksOptions {
  readonly packageManager: PackageManagerName;
  readonly classification: PackageManagerCommandClassification;
  readonly lockfileReliability: LockfileReliability;
  readonly accuracy: string;
  readonly accuracyDegraded: boolean;
  readonly failClosed: boolean;
  readonly ci?: boolean;
  readonly interactive?: boolean;
}

function buildHardBlocks(options: BuildHardBlocksOptions): readonly string[] {
  const hardBlocks: string[] = [];

  if (options.classification.kind === "unsupported") {
    hardBlocks.push(`${options.packageManager} ${options.classification.command} cannot be safely previewed yet.`);
  }

  if (
    (options.lockfileReliability === "unsupported" || options.accuracyDegraded) &&
    options.failClosed &&
    (options.ci === true || options.interactive !== true)
  ) {
    hardBlocks.push(`${options.packageManager} preview cannot satisfy ${options.accuracy} accuracy, so fail-closed preview policy blocks this non-interactive run.`);
  }

  return hardBlocks;
}

function collectDirectDependencies(manifest: {
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
  readonly optionalDependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}): Readonly<Record<string, string>> {
  return {
    ...(manifest.dependencies ?? {}),
    ...(manifest.devDependencies ?? {}),
    ...(manifest.optionalDependencies ?? {}),
    ...(manifest.peerDependencies ?? {})
  };
}

function parsePackageSpec(spec: string): DependencyAddition {
  const atIndex = spec.startsWith("@") ? spec.indexOf("@", 1) : spec.indexOf("@");
  if (atIndex <= 0) {
    return {
      name: spec,
      version: "unknown"
    };
  }

  return {
    name: spec.slice(0, atIndex),
    version: spec.slice(atIndex + 1) || "unknown"
  };
}

function dependenciesMissingFromLock(
  packages: readonly NormalizedPackage[],
  directDependencyNames: ReadonlySet<string>
): readonly DependencyAddition[] {
  const packageNames = new Set(packages.map((item) => item.name));
  return [...directDependencyNames]
    .filter((name) => !packageNames.has(name))
    .map((name) => ({ name, version: "unknown" }));
}

function uniqueDependencies(dependencies: readonly DependencyAddition[]): readonly DependencyAddition[] {
  const seen = new Set<string>();
  const unique: DependencyAddition[] = [];

  for (const dependency of dependencies) {
    if (seen.has(dependency.name)) {
      continue;
    }

    seen.add(dependency.name);
    unique.push(dependency);
  }

  return unique.sort((left, right) => left.name.localeCompare(right.name));
}

function detectBaselineObservations(
  packages: readonly NormalizedPackage[]
): readonly PreviewObservation[] {
  return [
    ...detectCurrentNonDefaultRegistries(packages),
    ...detectCurrentLifecycleScripts(packages)
  ].sort((left, right) => `${left.kind}:${left.packageName}:${left.evidence}`.localeCompare(`${right.kind}:${right.packageName}:${right.evidence}`));
}

function detectCurrentNonDefaultRegistries(
  packages: readonly NormalizedPackage[]
): readonly PreviewObservation[] {
  return packages
    .filter((item) => item.resolved !== undefined)
    .map((item) => ({
      packageName: item.name,
      version: item.version,
      workspace: item.workspace,
      evidence: `resolved from ${registryOrigin(item.resolved ?? defaultRegistry)}`,
      severity: "warning" as const,
      kind: "current-non-default-registry" as const,
      attributableToCurrentOperation: false as const
    }))
    .filter((observation) => observation.evidence !== `resolved from ${defaultRegistry}`)
    .sort((left, right) => left.packageName.localeCompare(right.packageName));
}

function registryOrigin(resolved: string): string {
  try {
    const url = new URL(resolved);
    return url.origin;
  } catch {
    return resolved;
  }
}

function detectCurrentLifecycleScripts(
  packages: readonly NormalizedPackage[]
): readonly PreviewObservation[] {
  const observations: PreviewObservation[] = [];
  for (const item of packages) {
    for (const [script, command] of Object.entries(item.scripts ?? {})) {
      observations.push({
        kind: "current-lifecycle-script",
        packageName: item.name,
        version: item.version,
        workspace: item.workspace,
        evidence: `${script}: ${command}`,
        severity: "warning",
        attributableToCurrentOperation: false
      });
    }

    if (item.hasInstallScript === true && item.scripts === undefined) {
      observations.push({
        kind: "current-lifecycle-script",
        packageName: item.name,
        version: item.version,
        workspace: item.workspace,
        evidence: "install: unknown install script from lockfile metadata",
        severity: "warning",
        attributableToCurrentOperation: false
      });
    }
  }

  return observations.sort((left, right) => `${left.packageName}:${left.evidence}`.localeCompare(`${right.packageName}:${right.evidence}`));
}

function detectLifecycleScriptChanges(
  packages: readonly NormalizedPackage[],
  accuracy: "basic" | "intermediate" | "advanced"
): readonly LifecycleScriptChange[] {
  return packages.flatMap((item) =>
    Object.entries(item.scripts ?? {}).map(([script, command]) => ({
      packageName: item.name,
      version: item.version,
      script,
      command,
      status: "needs review" as const,
      source: item.source,
      accuracy
    }))
  );
}

function buildLimitations(
  packageManager: PackageManagerName,
  requestedDependencyCount: number,
  hasLockfile: boolean,
  lockfileReliability: LockfileReliability
): readonly string[] {
  const limitations = [
    `Preview is offline and does not execute ${packageManager}.`,
    "Registry metadata and future transitive dependency resolution are not fetched."
  ];

  if (lockfileReliability === "unsupported") {
    limitations.push(`${packageManager} lockfile reconstruction is unsupported; preview uses only manifest data and explicit package specs.`);
    limitations.push(`${packageManager} dependency delta is unreliable until native ${lockfileName(packageManager)} parsing is implemented.`);
  }

  if (requestedDependencyCount > 0) {
    limitations.push("Requested package versions are unknown unless specified in the command.");
  }

  if (!hasLockfile) {
    limitations.push(`No ${lockfileName(packageManager)} was found, so current transitive dependency state is incomplete.`);
  }

  return limitations;
}

function buildScoringReasons(
  newDirectDependencies: readonly DependencyAddition[],
  registryChanges: readonly RegistryChange[],
  scriptsAdded: readonly LifecycleScriptChange[],
  limitations: readonly string[],
  lockfileReliability: LockfileReliability,
  accuracyDegraded: boolean
): readonly RiskReason[] {
  return [
    ...newDirectDependencies.map((dependency) =>
      reason(ScoringReasonIds.firstTimePackageSeen, 10, `${dependency.name}@${dependency.version}`)
    ),
    ...(lockfileReliability === "unsupported"
      ? [
          reason(ScoringReasonIds.previewLockfileUnsupported, 30, "Native lockfile parsing is unavailable for this package manager."),
          reason(ScoringReasonIds.previewDeltaUnreliable, 20, "Dependency deltas are limited to explicit package specs.")
        ]
      : []),
    ...(accuracyDegraded
      ? [reason(ScoringReasonIds.previewAccuracyDegraded, 30, "Requested preview accuracy could not be fully satisfied.")]
      : []),
    ...limitations.flatMap((limitation) => specificReasonForLimitation(limitation)),
    ...registryChanges.map((change) =>
      reason(ScoringReasonIds.registryChanged, 30, `${change.packageName} ${change.from} -> ${change.to}`)
    ),
    ...scriptsAdded.map((script) =>
      reason(lifecycleReasonId(script.source), 25, `${script.packageName}@${script.version} ${script.script}`)
    ),
    ...scriptsAdded.map((script) =>
      reason(ScoringReasonIds.lifecycleScriptUnconfigured, 15, `${script.packageName}@${script.version} ${script.script}`)
    ),
    ...limitations.map((limitation) =>
      reason(ScoringReasonIds.metadataUnavailable, 20, limitation)
    )
  ];
}

function lifecycleReasonId(source: LifecycleScriptChange["source"]): string {
  if (source === "registry") {
    return ScoringReasonIds.previewLifecycleRegistry;
  }

  if (source === "tarball") {
    return ScoringReasonIds.previewLifecycleTarball;
  }

  return ScoringReasonIds.previewLifecycleLockfile;
}

function specificReasonForLimitation(limitation: string): readonly RiskReason[] {
  if (limitation.includes("Registry metadata unavailable")) {
    return [reason(ScoringReasonIds.previewRegistryMetadataUnavailable, 20, limitation)];
  }

  if (limitation.includes("Tarball integrity mismatch")) {
    return [reason(ScoringReasonIds.previewTarballIntegrityMismatch, 60, limitation)];
  }

  if (limitation.includes("Tarball integrity missing")) {
    return [reason(ScoringReasonIds.previewTarballIntegrityMissing, 20, limitation)];
  }

  if (limitation.includes("Tarball unavailable")) {
    return [reason(ScoringReasonIds.previewTarballUnavailable, 30, limitation)];
  }

  return [];
}

function lockfileName(packageManager: PackageManagerName): string {
  if (packageManager === "pnpm") {
    return "pnpm-lock.yaml";
  }

  if (packageManager === "yarn") {
    return "yarn.lock";
  }

  return "package-lock.json";
}
