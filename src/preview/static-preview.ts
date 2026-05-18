import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "../config/loader.js";
import type { PackageManagerName } from "../config/types.js";
import type { PackageManagerCommandClassification } from "../package-managers/common/classify.js";
import {
  readNpmProjectSnapshot,
  readPackageJsonManifest,
  type NpmLockPackage,
  type PackageJsonManifest
} from "../package-managers/npm/manifest.js";
import { evaluatePolicy } from "../policy/evaluate.js";
import type { PolicyActor } from "../policy/types.js";
import { requiredActionForPolicyDecision } from "../decision/required-action.js";
import { ScoringReasonIds, reason } from "../scoring/reasons.js";
import { scoreRisk } from "../scoring/scoring.js";
import type { RiskReason } from "../scoring/types.js";
import type {
  DependencyAddition,
  LifecycleScriptChange,
  PreviewObservation,
  PreviewPlan,
  RegistryChange
} from "./types.js";

const defaultRegistry = "https://registry.npmjs.org";
const lifecycleScriptNames = new Set(["preinstall", "install", "postinstall", "prepare"]);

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
    ? dependenciesMissingFromLock(snapshot.lockfilePackages, currentDirectDependencyNames)
    : [];
  const newDirectDependencies = uniqueDependencies([...requestedDependencies, ...manifestMissingFromLock]);
  const currentPackageCount = snapshot.lockfileReliability === "authoritative"
    ? countLockPackages(snapshot.lockfilePackages)
    : 0;
  const plannedPackageCount = snapshot.lockfileReliability === "authoritative"
    ? currentPackageCount + newDirectDependencies.length
    : currentPackageCount;
  const baselineObservations = snapshot.lockfileReliability === "authoritative"
    ? detectBaselineObservations(snapshot.lockfilePackages)
    : [];
  const registryChanges: readonly RegistryChange[] = [];
  const scriptsAdded: readonly LifecycleScriptChange[] = [];
  const limitations = buildLimitations(
    options.packageManager,
    options.classification.packageSpecs.length,
    hasPrimaryLockfile(options.cwd, options.packageManager),
    snapshot.lockfileReliability
  );
  const scoringReasons = buildScoringReasons(
    newDirectDependencies,
    registryChanges,
    scriptsAdded,
    limitations,
    snapshot.lockfileReliability
  );
  const risk = scoreRisk({
    thresholds: loadedConfig.config.risk.thresholds,
    reasons: scoringReasons
  });
  const hardBlocks = buildHardBlocks({
    packageManager: options.packageManager,
    classification: options.classification,
    lockfileReliability: snapshot.lockfileReliability,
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

type LockfileReliability = "authoritative" | "unsupported";

interface ProjectPreviewSnapshot {
  readonly manifest: PackageJsonManifest;
  readonly lockfilePackages?: Readonly<Record<string, NpmLockPackage>>;
  readonly lockfileReliability: LockfileReliability;
}

interface BuildHardBlocksOptions {
  readonly packageManager: PackageManagerName;
  readonly classification: PackageManagerCommandClassification;
  readonly lockfileReliability: LockfileReliability;
  readonly failClosed: boolean;
  readonly ci?: boolean;
  readonly interactive?: boolean;
}

function readProjectSnapshot(cwd: string, packageManager: PackageManagerName): ProjectPreviewSnapshot {
  if (packageManager === "npm") {
    const snapshot = readNpmProjectSnapshot(cwd);
    return {
      manifest: snapshot.manifest,
      lockfilePackages: snapshot.lockfile?.packages,
      lockfileReliability: "authoritative"
    };
  }

  return {
    manifest: readPackageJsonManifest(cwd),
    lockfileReliability: "unsupported"
  };
}

function buildHardBlocks(options: BuildHardBlocksOptions): readonly string[] {
  const hardBlocks: string[] = [];

  if (options.classification.kind === "unsupported") {
    hardBlocks.push(`${options.packageManager} ${options.classification.command} cannot be safely previewed yet.`);
  }

  if (
    options.lockfileReliability === "unsupported" &&
    options.failClosed &&
    (options.ci === true || options.interactive !== true)
  ) {
    hardBlocks.push(`${options.packageManager} lockfile preview is unsupported, so fail-closed preview policy blocks this non-interactive run.`);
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
  packages: Readonly<Record<string, NpmLockPackage>> | undefined,
  directDependencyNames: ReadonlySet<string>
): readonly DependencyAddition[] {
  if (packages === undefined) {
    return [...directDependencyNames].map((name) => ({ name, version: "unknown" }));
  }

  return [...directDependencyNames]
    .filter((name) => packages[`node_modules/${name}`] === undefined)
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

function countLockPackages(packages: Readonly<Record<string, NpmLockPackage>> | undefined): number {
  if (packages === undefined) {
    return 0;
  }

  return Object.keys(packages).filter((path) => path.startsWith("node_modules/")).length;
}

function detectBaselineObservations(
  packages: Readonly<Record<string, NpmLockPackage>> | undefined
): readonly PreviewObservation[] {
  return [
    ...detectCurrentNonDefaultRegistries(packages),
    ...detectCurrentLifecycleScripts(packages)
  ].sort((left, right) => `${left.kind}:${left.packageName}:${left.evidence}`.localeCompare(`${right.kind}:${right.packageName}:${right.evidence}`));
}

function detectCurrentNonDefaultRegistries(
  packages: Readonly<Record<string, NpmLockPackage>> | undefined
): readonly PreviewObservation[] {
  if (packages === undefined) {
    return [];
  }

  return Object.entries(packages)
    .filter(([path, item]) => path.startsWith("node_modules/") && item.resolved !== undefined)
    .map(([path, item]) => ({
      packageName: path.replace(/^node_modules\//, ""),
      version: item.version,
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
  packages: Readonly<Record<string, NpmLockPackage>> | undefined
): readonly PreviewObservation[] {
  if (packages === undefined) {
    return [];
  }

  const observations: PreviewObservation[] = [];
  for (const [path, item] of Object.entries(packages)) {
    if (!path.startsWith("node_modules/")) {
      continue;
    }

    const packageName = path.replace(/^node_modules\//, "");
    const version = item.version ?? "unknown";
    for (const [script, command] of Object.entries(item.scripts ?? {})) {
      if (!lifecycleScriptNames.has(script)) {
        continue;
      }

      observations.push({
        kind: "current-lifecycle-script",
        packageName,
        version,
        evidence: `${script}: ${command}`,
        severity: "warning",
        attributableToCurrentOperation: false
      });
    }

    if (item.hasInstallScript === true && item.scripts === undefined) {
      observations.push({
        kind: "current-lifecycle-script",
        packageName,
        version,
        evidence: "install: unknown install script from lockfile metadata",
        severity: "warning",
        attributableToCurrentOperation: false
      });
    }
  }

  return observations.sort((left, right) => `${left.packageName}:${left.evidence}`.localeCompare(`${right.packageName}:${right.evidence}`));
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
  lockfileReliability: LockfileReliability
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
    ...registryChanges.map((change) =>
      reason(ScoringReasonIds.registryChanged, 30, `${change.packageName} ${change.from} -> ${change.to}`)
    ),
    ...scriptsAdded.map((script) =>
      reason(ScoringReasonIds.lifecycleScriptNew, 25, `${script.packageName}@${script.version} ${script.script}`)
    ),
    ...scriptsAdded.map((script) =>
      reason(ScoringReasonIds.lifecycleScriptUnconfigured, 15, `${script.packageName}@${script.version} ${script.script}`)
    ),
    ...limitations.map((limitation) =>
      reason(ScoringReasonIds.metadataUnavailable, 20, limitation)
    )
  ];
}

function hasPrimaryLockfile(cwd: string, packageManager: PackageManagerName): boolean {
  return existsSync(join(cwd, lockfileName(packageManager)));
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
