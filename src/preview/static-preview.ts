import { createHash } from "node:crypto";
import { loadConfig } from "../config/loader.js";
import type { PackageManagerName, ProtactionConfig, ScriptAllowPolicy, ScriptBlockPolicy } from "../config/types.js";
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
  readonly allowExecutableConfig?: boolean;
}

export async function buildStaticPackageManagerPreviewPlan(options: BuildStaticPreviewOptions): Promise<PreviewPlan> {
  const loadedConfig = await loadConfig({ cwd: options.cwd, homeDir: options.homeDir, allowExecutableConfig: options.allowExecutableConfig });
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
  const accuracyOptions = {
    trustedRegistries: loadedConfig.config.preview.trustedRegistries,
    allowPrivateRegistryNetworks: loadedConfig.config.preview.allowPrivateRegistryNetworks,
    allowedRegistryHosts: loadedConfig.config.preview.allowedRegistryHosts
  };
  const inspectedSnapshotPackages = await enrichPackagesForAccuracy(
    snapshot.packages,
    loadedConfig.config.preview.accuracy,
    limitations,
    accuracyOptions
  );
  const explicitInspectionCandidates = requestedDependencies
    .filter((dependency) => !snapshot.packages.some((item) => item.name === dependency.name))
    .map(packageFromDependencyAddition);
  const inspectedExplicitPackages = await enrichPackagesForAccuracy(
    explicitInspectionCandidates,
    loadedConfig.config.preview.accuracy,
    limitations,
    accuracyOptions
  );
  const accuracyDegraded = loadedConfig.config.preview.accuracy !== "basic" && limitations.length > snapshot.limitations.length;
  const baselineObservations = snapshot.lockfileReliability === "authoritative"
    ? detectBaselineObservations(inspectedSnapshotPackages)
    : [];
  const registryChanges = detectRegistryChanges(snapshot.packages, inspectedSnapshotPackages, requestedDependencies);
  const newNonDefaultRegistryPackages = detectNewNonDefaultRegistryPackages(inspectedExplicitPackages);
  const scriptsAdded = detectLifecycleScriptChanges(
    [
      ...inspectedSnapshotPackages.filter((item) => requestedDependencies.some((dependency) => dependency.name === item.name)),
      ...inspectedExplicitPackages
    ],
    loadedConfig.config.preview.accuracy,
    loadedConfig.config
  );
  const executableLifecycleScripts = options.classification.kind === "install" || options.classification.kind === "update"
    ? detectExecutableLifecycleScripts(inspectedSnapshotPackages, loadedConfig.config.preview.accuracy, loadedConfig.config)
      .filter((script) => script.status !== "allowed by policy")
    : [];
  const freshnessBlocks = detectFreshnessBlocks(
    [...inspectedSnapshotPackages.filter((item) => requestedDependencies.some((dependency) => dependency.name === item.name)), ...inspectedExplicitPackages],
    loadedConfig.config
  );
  limitations.push(...buildLimitations(
    options.packageManager,
    options.classification.packageSpecs.length,
    snapshot.lockfilePath !== undefined,
    snapshot.lockfileReliability,
    loadedConfig.config.preview.accuracy
  ));
  const finalLimitations = uniqueStrings(limitations);
  const scoringReasons = buildScoringReasons(
    newDirectDependencies,
    registryChanges,
    scriptsAdded,
    finalLimitations,
    snapshot.lockfileReliability,
    accuracyDegraded,
    newNonDefaultRegistryPackages,
    executableLifecycleScripts,
    [...inspectedSnapshotPackages, ...inspectedExplicitPackages],
    loadedConfig.config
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
    blockedLifecycleScripts: scriptsAdded.filter((script) => script.status === "blocked by policy"),
    executableLifecycleScripts,
    freshnessBlocks,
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
      lifecycleScriptsNeedingReview: scriptsAdded
        .concat(executableLifecycleScripts)
        .filter((script) => script.status !== "allowed by policy")
        .map((script) => `${script.packageName} ${script.script}`),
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
    executableLifecycleScripts,
    scriptsRemoved: [],
    scriptsUpdated: [],
    decisionRequired: scriptsAdded
      .concat(executableLifecycleScripts)
      .filter((script) => script.status === "unconfigured" || script.status === "needs review" || script.status === "blocked by policy"),
    risk,
    policy,
    requiredAction: requiredActionForPolicyDecision(policy.decision),
    baselineObservations,
    limitations: finalLimitations,
    inspection: buildInspectionSummary({
      accuracy: loadedConfig.config.preview.accuracy,
      accuracyDegraded,
      trustedRegistries: loadedConfig.config.preview.trustedRegistries,
      limitations: finalLimitations
    })
  };
}

function buildInspectionSummary(options: {
  readonly accuracy: "basic" | "intermediate" | "advanced";
  readonly accuracyDegraded: boolean;
  readonly trustedRegistries: readonly string[];
  readonly limitations: readonly string[];
}): PreviewPlan["inspection"] {
  return {
    accuracy: options.accuracy,
    degraded: options.accuracyDegraded,
    trustedRegistries: options.trustedRegistries,
    degradationReasons: options.limitations.filter(isActionableLimitation),
    fetch: {
      registryMetadata: options.accuracy === "basic" ? "not-used" : "used",
      tarballs: options.accuracy === "advanced" ? "used" : "not-used",
      cache: "in-memory"
    },
    integrity: {
      missing: options.limitations.filter((limitation) => limitation.includes("Tarball integrity missing")),
      mismatched: options.limitations.filter((limitation) => limitation.includes("Tarball integrity mismatch"))
    },
    untrusted: {
      registries: options.limitations.filter((limitation) => limitation.includes("Registry untrusted")),
      tarballs: options.limitations.filter((limitation) => limitation.includes("Tarball untrusted"))
    }
  };
}

function packageFromDependencyAddition(dependency: DependencyAddition): NormalizedPackage {
  return {
    name: dependency.name,
    version: dependency.version,
    source: "lockfile"
  };
}

interface BuildHardBlocksOptions {
  readonly packageManager: PackageManagerName;
  readonly classification: PackageManagerCommandClassification;
  readonly lockfileReliability: LockfileReliability;
  readonly accuracy: string;
  readonly accuracyDegraded: boolean;
  readonly blockedLifecycleScripts: readonly LifecycleScriptChange[];
  readonly executableLifecycleScripts: readonly LifecycleScriptChange[];
  readonly freshnessBlocks: readonly string[];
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

  for (const script of options.blockedLifecycleScripts) {
    hardBlocks.push(`${script.packageName}@${script.version} ${script.script} is blocked by lifecycle script policy.`);
  }

  for (const script of options.executableLifecycleScripts.filter((item) => item.status === "blocked by policy")) {
    hardBlocks.push(`${script.packageName}@${script.version} ${script.script} may execute from the current lockfile and requires review.`);
  }

  hardBlocks.push(...options.freshnessBlocks);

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

function uniqueStrings(items: readonly string[]): readonly string[] {
  return [...new Set(items)];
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

function detectRegistryChanges(
  baselinePackages: readonly NormalizedPackage[],
  inspectedPackages: readonly NormalizedPackage[],
  requestedDependencies: readonly DependencyAddition[]
): readonly RegistryChange[] {
  const requestedNames = new Set(requestedDependencies.map((dependency) => dependency.name));
  return inspectedPackages
    .filter((item) => requestedNames.has(item.name))
    .flatMap((item) => {
      const before = baselinePackages.find((baseline) => baseline.name === item.name && baseline.version === item.version);
      if (before?.resolved === undefined || item.resolved === undefined) {
        return [];
      }

      const from = registryOrigin(before.resolved);
      const to = registryOrigin(item.resolved);
      return from === to ? [] : [{ packageName: item.name, from, to }];
    })
    .sort((left, right) => left.packageName.localeCompare(right.packageName));
}

function detectNewNonDefaultRegistryPackages(packages: readonly NormalizedPackage[]): readonly DependencyAddition[] {
  return packages
    .filter((item) => item.resolved !== undefined && registryOrigin(item.resolved) !== defaultRegistry)
    .map((item) => ({ name: item.name, version: item.version }))
    .sort((left, right) => left.name.localeCompare(right.name));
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
  accuracy: "basic" | "intermediate" | "advanced",
  config: ProtactionConfig
): readonly LifecycleScriptChange[] {
  return packages.flatMap((item) =>
    Object.entries(item.scripts ?? {}).map(([script, command]) => ({
      packageName: item.name,
      version: item.version,
      script,
      command,
      status: lifecycleScriptStatus(item, script, command, config),
      source: item.source,
      accuracy
    }))
  );
}

function detectExecutableLifecycleScripts(
  packages: readonly NormalizedPackage[],
  accuracy: "basic" | "intermediate" | "advanced",
  config: ProtactionConfig
): readonly LifecycleScriptChange[] {
  return packages.flatMap((item) =>
    Object.entries(item.scripts ?? {}).map(([script, command]) => ({
      packageName: item.name,
      version: item.version,
      script,
      command,
      status: config.scripts.block.some((policy) => blockPolicyMatches(policy, command))
        ? "blocked by policy" as const
        : config.scripts.allow.some((policy) => allowPolicyMatches(policy, item, script, command))
          ? "allowed by policy" as const
          : "needs review" as const,
      source: item.source,
      accuracy
    }))
  );
}

function lifecycleScriptStatus(
  item: NormalizedPackage,
  script: string,
  command: string,
  config: ProtactionConfig
): LifecycleScriptChange["status"] {
  if (config.scripts.block.some((policy) => blockPolicyMatches(policy, command))) {
    return "blocked by policy";
  }

  if (config.scripts.allow.some((policy) => allowPolicyMatches(policy, item, script, command))) {
    return "allowed by policy";
  }

  return config.preview.blockOnNewLifecycleScripts ? "blocked by policy" : "needs review";
}

function blockPolicyMatches(policy: ScriptBlockPolicy, command: string): boolean {
  return wildcardPattern(policy.commandPattern).test(command);
}

function allowPolicyMatches(
  policy: ScriptAllowPolicy,
  item: NormalizedPackage,
  script: string,
  command: string
): boolean {
  return (policy.package === undefined || policy.package === item.name) &&
    (policy.version === undefined || versionPolicyMatches(policy.version, item.version)) &&
    (policy.script === undefined || policy.script === script) &&
    (policy.commandHash === undefined || policy.commandHash === commandHash(command));
}

function versionPolicyMatches(policyVersion: string, version: string): boolean {
  if (policyVersion === version || policyVersion === "*") {
    return true;
  }

  if (policyVersion.startsWith("^")) {
    return policyVersion.slice(1).split(".")[0] === version.split(".")[0];
  }

  return false;
}

function commandHash(command: string): string {
  return `sha256:${createHash("sha256").update(command).digest("hex")}`;
}

function wildcardPattern(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/gu, "\\$&").replace(/\*/gu, ".*");
  return new RegExp(`^${escaped}$`, "u");
}

function buildLimitations(
  packageManager: PackageManagerName,
  requestedDependencyCount: number,
  hasLockfile: boolean,
  lockfileReliability: LockfileReliability,
  accuracy: "basic" | "intermediate" | "advanced"
): readonly string[] {
  const limitations = [`Preview does not execute ${packageManager}.`];

  if (accuracy === "basic") {
    limitations.push("Basic preview is offline; registry metadata, tarballs, and future transitive dependency resolution are not fetched.");
  }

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
  accuracyDegraded: boolean,
  newNonDefaultRegistryPackages: readonly DependencyAddition[],
  executableLifecycleScripts: readonly LifecycleScriptChange[],
  inspectedPackages: readonly NormalizedPackage[],
  config: ProtactionConfig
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
    ...newNonDefaultRegistryPackages.map((dependency) =>
      reason(ScoringReasonIds.nonDefaultRegistryNew, 25, `${dependency.name}@${dependency.version}`)
    ),
    ...freshnessReasons(inspectedPackages, config),
    ...scriptsAdded.concat(executableLifecycleScripts).map((script) =>
      reason(lifecycleReasonId(script.source), 25, `${script.packageName}@${script.version} ${script.script}`)
    ),
    ...scriptsAdded.concat(executableLifecycleScripts)
      .filter((script) => script.status === "unconfigured" || script.status === "needs review" || script.status === "blocked by policy")
      .map((script) => reason(ScoringReasonIds.lifecycleScriptUnconfigured, 15, `${script.packageName}@${script.version} ${script.script}`)),
    ...limitations
      .filter(isActionableLimitation)
      .map((limitation) => reason(ScoringReasonIds.metadataUnavailable, 20, limitation))
  ];
}

function freshnessReasons(packages: readonly NormalizedPackage[], config: ProtactionConfig): readonly RiskReason[] {
  const now = Date.now();
  const blockMs = parseDurationMs(config.preview.blockIfPublishedWithin);
  const warnMs = parseDurationMs(config.preview.warnIfPublishedWithin);
  const reasons: RiskReason[] = [];

  for (const item of packages) {
    if (item.publishedAt === undefined) {
      continue;
    }

    const publishedAt = Date.parse(item.publishedAt);
    if (Number.isNaN(publishedAt)) {
      continue;
    }

    const ageMs = now - publishedAt;
    if (blockMs > 0 && ageMs >= 0 && ageMs < blockMs) {
      reasons.push(reason(ScoringReasonIds.packagePublishedLessThanOneHour, 40, `${item.name}@${item.version} published ${item.publishedAt}`));
    } else if (warnMs > 0 && ageMs >= 0 && ageMs < warnMs) {
      reasons.push(reason(ScoringReasonIds.packagePublishedLessThanTwentyFourHours, 30, `${item.name}@${item.version} published ${item.publishedAt}`));
    }
  }

  return reasons;
}

function detectFreshnessBlocks(packages: readonly NormalizedPackage[], config: ProtactionConfig): readonly string[] {
  const blockMs = parseDurationMs(config.preview.blockIfPublishedWithin);
  if (blockMs <= 0) {
    return [];
  }

  const now = Date.now();
  return packages.flatMap((item) => {
    if (item.publishedAt === undefined) {
      return [];
    }

    const publishedAt = Date.parse(item.publishedAt);
    if (Number.isNaN(publishedAt)) {
      return [];
    }

    const ageMs = now - publishedAt;
    return ageMs >= 0 && ageMs < blockMs
      ? [`${item.name}@${item.version} was published within preview.blockIfPublishedWithin (${config.preview.blockIfPublishedWithin}).`]
      : [];
  });
}

function parseDurationMs(value: string): number {
  const match = /^(\d+)(ms|s|m|h|d)$/u.exec(value.trim());
  if (match === null) {
    return 0;
  }

  const amount = Number.parseInt(match[1] ?? "0", 10);
  const unit = match[2];
  if (unit === "ms") return amount;
  if (unit === "s") return amount * 1000;
  if (unit === "m") return amount * 60 * 1000;
  if (unit === "h") return amount * 60 * 60 * 1000;
  return amount * 24 * 60 * 60 * 1000;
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
  if (limitation.includes("Registry private_blocked") || limitation.includes("Tarball private_blocked")) {
    return [reason(ScoringReasonIds.previewNetworkPrivateBlocked, 50, limitation)];
  }

  if (limitation.includes("Registry insecure") || limitation.includes("Tarball insecure")) {
    return [reason(ScoringReasonIds.previewNetworkInsecureRegistryBlocked, 50, limitation)];
  }

  if (limitation.includes("dns_resolution_failed")) {
    return [reason(ScoringReasonIds.previewNetworkDnsResolutionFailed, 30, limitation)];
  }

  if (limitation.includes("Registry untrusted")) {
    return [reason(ScoringReasonIds.previewRegistryUntrusted, 40, limitation)];
  }

  if (limitation.includes("Registry metadata unavailable")) {
    return [reason(ScoringReasonIds.previewRegistryMetadataUnavailable, 20, limitation)];
  }

  if (limitation.includes("Tarball integrity mismatch")) {
    return [reason(ScoringReasonIds.previewTarballIntegrityMismatch, 60, limitation)];
  }

  if (limitation.includes("Tarball integrity missing")) {
    return [reason(ScoringReasonIds.previewTarballIntegrityMissing, 20, limitation)];
  }

  if (limitation.includes("Tarball untrusted")) {
    return [reason(ScoringReasonIds.previewTarballUntrusted, 40, limitation)];
  }

  if (limitation.includes("Tarball unavailable")) {
    return [reason(ScoringReasonIds.previewTarballUnavailable, 30, limitation)];
  }

  return [];
}

function isActionableLimitation(limitation: string): boolean {
  return limitation.includes("could not be parsed") ||
    limitation.includes("untrusted") ||
    limitation.includes("unavailable") ||
    limitation.includes("unsupported") ||
    limitation.includes("unreliable") ||
    limitation.includes("incomplete") ||
    limitation.includes("mismatch");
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
