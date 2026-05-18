import { homedir } from "node:os";
import { resolve } from "node:path";
import { loadConfig } from "../config/loader.js";
import type { ConfigSource, PackageManagerName } from "../config/types.js";
import { findExecutable, hasAnyPath, splitPath } from "./path.js";
import { getShimPaths } from "../shim/paths.js";
import { getShimStatus } from "../shim/manager.js";
import type {
  DoctorConfigReport,
  DoctorEnvironmentReport,
  DoctorPackageManagerReport,
  DoctorReport,
  DoctorShimReport
} from "./types.js";

const packageManagers: readonly PackageManagerName[] = ["npm", "pnpm", "yarn"];

export interface DoctorOptions {
  readonly cwd: string;
  readonly homeDir?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly allowExecutableConfig?: boolean;
}

export async function createDoctorReport(options: DoctorOptions): Promise<DoctorReport> {
  const env = options.env ?? process.env;
  const home = options.homeDir ?? homedir();
  const shimDir = getShimPaths(home).shimDir;
  const pathEntries = splitPath(env.PATH);
  const loadedConfig = await loadConfig({
    cwd: options.cwd,
    homeDir: home,
    allowExecutableConfig: options.allowExecutableConfig
  });

  const packageManagerReports = packageManagers.map((name) =>
    createPackageManagerReport(name, pathEntries, shimDir)
  );
  const shimReports = packageManagers.map((name) =>
    createShimReport(name, pathEntries, home)
  );
  const environment = createEnvironmentReport(env, pathEntries, shimReports);
  const configuration = createConfigReport(
    loadedConfig.sources,
    loadedConfig.config.mode,
    loadedConfig.config.preview.accuracy,
    Object.keys(loadedConfig.config.agents),
    loadedConfig.skippedExecutableSources
  );
  const problems = collectProblems(shimReports, environment, configuration);
  const recommendations = collectRecommendations(shimReports, environment, configuration);

  return {
    packageManagers: packageManagerReports,
    shims: shimReports,
    configuration,
    environment,
    problems,
    recommendations
  };
}

function createPackageManagerReport(
  name: PackageManagerName,
  pathEntries: readonly string[],
  shimDir: string
): DoctorPackageManagerReport {
  const resolvedPath = findExecutable(name, pathEntries);
  const realPath = findExecutable(name, pathEntries, { skipDirectories: [shimDir] });

  return {
    name,
    status: resolvedPath === undefined ? "missing" : "detected",
    resolvedPath,
    realPath
  };
}

function createShimReport(
  name: PackageManagerName,
  pathEntries: readonly string[],
  homeDir: string
): DoctorShimReport {
  const status = getShimStatus(name, pathEntries, homeDir);

  return {
    name,
    status: status.state,
    path: status.shimPath,
    realPath: status.realBinaryPath ?? undefined,
    recursionRisk: status.recursionRisk,
    detail: status.detail
  };
}

function createConfigReport(
  sources: readonly ConfigSource[],
  mode: string,
  accuracy: string,
  agentNames: readonly string[],
  skippedExecutableSources: readonly ConfigSource[]
): DoctorConfigReport {
  const project = sources.find((source) => source.level === "project");
  const user = sources.find((source) => source.level === "user");
  const agentSummary = agentNames.length === 0 ? "no agent policies" : `agents.${agentNames.join(", agents.")}`;

  return {
    project: project?.path ?? null,
    user: user?.path ?? null,
    mode,
    accuracy,
    policy: `${agentSummary}, CI pass/fail`,
    skippedExecutableConfigs: skippedExecutableSources.map((source) => source.path)
  };
}

function createEnvironmentReport(
  env: NodeJS.ProcessEnv,
  pathEntries: readonly string[],
  shimReports: readonly DoctorShimReport[]
): DoctorEnvironmentReport {
  const pathProblems = shimReports
    .filter((shim) => shim.status === "inactive")
    .map((shim) => `${shim.name} shim is installed but inactive`);

  return {
    path: {
      status: pathProblems.length === 0 ? "ok" : "warning",
      entries: pathEntries,
      problems: pathProblems
    },
    corepack: findExecutable("corepack", pathEntries) === undefined ? "not detected" : "detected",
    nvm: env.NVM_DIR !== undefined || hasAnyPath(pathEntries.filter((entry) => entry.includes(".nvm"))) ? "detected" : "not detected",
    mise: env.MISE_SHELL !== undefined || hasAnyPath(pathEntries.filter((entry) => entry.includes("mise"))) ? "detected" : "not detected",
    asdf: env.ASDF_DIR !== undefined || hasAnyPath(pathEntries.filter((entry) => entry.includes("asdf"))) ? "detected" : "not detected",
    volta: env.VOLTA_HOME !== undefined || hasAnyPath(pathEntries.filter((entry) => entry.includes("volta"))) ? "detected" : "not detected"
  };
}

function collectProblems(
  shims: readonly DoctorShimReport[],
  environment: DoctorEnvironmentReport,
  configuration: DoctorConfigReport
): readonly string[] {
  return [
    ...shims.filter((shim) => shim.status === "inactive").map((shim) => `${shim.name} shim is installed but inactive`),
    ...shims.filter((shim) => shim.recursionRisk).map((shim) => `${shim.name} shim resolves recursively`),
    ...environment.path.problems,
    ...configuration.skippedExecutableConfigs.map((path) => `Executable config skipped: ${path}`)
  ];
}

function collectRecommendations(
  shims: readonly DoctorShimReport[],
  environment: DoctorEnvironmentReport,
  configuration: DoctorConfigReport
): readonly string[] {
  const recommendations: string[] = [];

  for (const shim of shims) {
    if (shim.status === "inactive") {
      recommendations.push(`Move ${resolve(shim.path, "..")} before the real ${shim.name} binary in PATH.`);
    }
  }

  if (environment.corepack === "detected") {
    recommendations.push("Review Corepack routing for pnpm and yarn when enabling shims.");
  }

  if (configuration.skippedExecutableConfigs.length > 0) {
    recommendations.push("Use JSON or YAML config for security-sensitive diagnostics, or opt in to executable config loading.");
  }

  return recommendations;
}
