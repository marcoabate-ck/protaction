export type ConfigFormat = "json" | "yaml" | "ts" | "js";
export type OperatingMode = "monitor" | "warn" | "strict";
export type PackageManagerName = "npm" | "pnpm" | "yarn";
export type DetectionSeverity = "low" | "medium" | "high" | "critical";
export type PreviewMode = "auto" | "interactive" | "off";
export type DependencyAdditionPolicy = "policy-only" | "review" | "allow";
export type PreviewAccuracy = "basic" | "intermediate" | "advanced";

export interface PackageManagerConfig {
  readonly enabled: boolean;
  readonly preview?: PreviewMode;
  readonly detectBeforeScripts?: readonly string[];
}

export interface PreviewConfig {
  readonly mode: "interactive" | "non-interactive";
  readonly accuracy: PreviewAccuracy;
  readonly trustedRegistries: readonly string[];
  readonly allowPrivateRegistryNetworks: boolean;
  readonly allowedRegistryHosts: readonly string[];
  readonly failClosed: boolean;
  readonly blockOnNewLifecycleScripts: boolean;
  readonly blockIfPublishedWithin: string;
  readonly warnIfPublishedWithin: string;
}

export interface RiskThresholds {
  readonly low: number;
  readonly medium: number;
  readonly high: number;
  readonly critical: number;
}

export interface GraphGrowthConfig {
  readonly warnAtPercent: number;
  readonly blockAtPercent: number;
}

export interface RiskConfig {
  readonly thresholds: RiskThresholds;
  readonly graphGrowth: GraphGrowthConfig;
}

export interface AgentPolicyConfig {
  readonly enabled: boolean;
  readonly mode: OperatingMode;
  readonly requireHumanReviewForNewDependencies: boolean;
  readonly requireHumanReviewForNewDirectDependencies?: boolean;
  readonly requireHumanReviewForLifecycleScripts?: boolean;
  readonly allowDependencyAdditions?: DependencyAdditionPolicy;
  readonly allowedPackages?: readonly string[];
  readonly allowedDevDependencyGroups?: readonly string[];
  readonly maxRiskScoreWithoutReview?: number;
}

export interface DetectConfig {
  readonly enabled: boolean;
  readonly blockSeverity: DetectionSeverity;
  readonly include: readonly string[];
  readonly exclude: readonly string[];
}

export interface ScriptAllowPolicy {
  readonly package?: string;
  readonly version?: string;
  readonly script?: string;
  readonly commandHash?: string;
  readonly reason: string;
}

export interface ScriptBlockPolicy {
  readonly commandPattern: string;
  readonly reason: string;
}

export interface ScriptsConfig {
  readonly allow: readonly ScriptAllowPolicy[];
  readonly block: readonly ScriptBlockPolicy[];
}

export interface AuditConfig {
  readonly enabled: boolean;
  readonly path?: string;
  readonly retentionDays: number;
  readonly detail: "summary";
}

export interface ProtactionConfig {
  readonly schemaVersion: 1;
  readonly mode: OperatingMode;
  readonly packageManagers: Readonly<Record<PackageManagerName, PackageManagerConfig>>;
  readonly preview: PreviewConfig;
  readonly risk: RiskConfig;
  readonly agents: Readonly<Record<string, AgentPolicyConfig>>;
  readonly detect: DetectConfig;
  readonly scripts: ScriptsConfig;
  readonly audit: AuditConfig;
}

export type PartialProtactionConfig = DeepPartial<ProtactionConfig>;

export type DeepPartial<T> = {
  readonly [K in keyof T]?: T[K] extends readonly (infer U)[]
    ? readonly U[]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

export interface ConfigSource {
  readonly path: string;
  readonly format: ConfigFormat;
  readonly level: "project" | "user";
  readonly executable: boolean;
  readonly loaded: boolean;
}

export interface LoadConfigOptions {
  readonly cwd: string;
  readonly homeDir?: string;
  readonly allowExecutableConfig?: boolean;
  readonly cliOverrides?: PartialProtactionConfig;
}

export interface LoadedConfig {
  readonly config: ProtactionConfig;
  readonly sources: readonly ConfigSource[];
  readonly skippedExecutableSources: readonly ConfigSource[];
}
