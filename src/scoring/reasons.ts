import type { RiskReason } from "./types.js";

export const ScoringReasonIds = {
  packagePublishedLessThanOneHour: "pkg.freshness.published_less_than_1h",
  packagePublishedLessThanTwentyFourHours: "pkg.freshness.published_less_than_24h",
  packagePublishedLessThanSevenDays: "pkg.freshness.published_less_than_7d",
  lifecycleScriptNew: "script.lifecycle.new",
  lifecycleScriptChanged: "script.lifecycle.changed",
  lifecycleScriptUnconfigured: "script.lifecycle.unconfigured",
  lifecycleScriptRemoved: "script.lifecycle.removed",
  directExecutableNew: "bin.executable.direct.new",
  transitiveExecutableNew: "bin.executable.transitive.new",
  executableNameConflict: "bin.executable.name_conflict",
  registryChanged: "registry.changed",
  nonDefaultRegistry: "registry.non_default.unconfigured",
  repositoryMissing: "metadata.repository.missing",
  repositoryHostChanged: "metadata.repository.host_changed",
  graphGrowthHigh: "graph.growth.high",
  graphGrowthWarn: "graph.growth.warn",
  transitiveCountHigh: "graph.transitive.count_high",
  firstTimePackageSeen: "local.first_time_seen",
  firstTimePublisherSeen: "local.publisher.first_time_seen",
  localTrustMissingWithLifecycleScripts: "local.trust_missing.lifecycle_scripts",
  licenseMissing: "metadata.license.missing",
  homepageAndRepositoryMissing: "metadata.homepage_repository.missing",
  metadataUnavailable: "metadata.unavailable",
  previewLockfileUnsupported: "preview.lockfile.unsupported",
  previewDeltaUnreliable: "preview.delta.unreliable",
  previewAccuracyDegraded: "preview.accuracy.degraded",
  previewRegistryMetadataUnavailable: "preview.registry.metadata_unavailable",
  previewRegistryUntrusted: "preview.registry.untrusted",
  previewTarballUnavailable: "preview.tarball.unavailable",
  previewTarballUntrusted: "preview.tarball.untrusted",
  previewTarballIntegrityMismatch: "preview.tarball.integrity_mismatch",
  previewTarballIntegrityMissing: "preview.tarball.integrity_missing",
  previewLifecycleLockfile: "script.lifecycle.lockfile",
  previewLifecycleRegistry: "script.lifecycle.registry",
  previewLifecycleTarball: "script.lifecycle.tarball",
  lockfileRegistryDrift: "lockfile.registry_drift",
  lockfileUnexpectedSource: "lockfile.source.unexpected",
  manifestLockfileDisagree: "manifest.lockfile.disagree",
  scriptRemoteShell: "script.command.remote_shell",
  scriptEncodedPayload: "script.command.encoded_payload",
  scriptDynamicExecution: "script.command.dynamic_execution",
  scriptWritesOutsideProject: "script.command.writes_outside_project",
  scriptReadsCredentialPaths: "script.command.reads_credential_paths",
  detectionCritical: "detect.finding.critical.execution_path",
  detectionHigh: "detect.finding.high.execution_path",
  detectionMedium: "detect.finding.medium.execution_path"
} as const;

export function reason(id: string, points: number, evidence: string): RiskReason {
  return {
    id,
    points,
    evidence
  };
}
