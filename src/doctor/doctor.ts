import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { loadConfig } from "../config/loader.js";
import type { ConfigSource, PackageManagerName } from "../config/types.js";
import { findExecutable, hasAnyPath, splitPath } from "./path.js";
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
  const shimDir = join(home, ".protaction", "shims");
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
    createShimReport(name, pathEntries, shimDir)
  );
  const environment = createEnvironmentReport(env, pathEntries, shimReports);
  const configuration = createConfigReport(
    loadedConfig.sources,
    loadedConfig.config.mode,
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
  shimDir: string
): DoctorShimReport {
  const shimPath = join(shimDir, name);
  const installed = existsSync(shimPath);
  const resolvedPath = findExecutable(name, pathEntries);
  const realPath = findExecutable(name, pathEntries, { skipDirectories: [shimDir] });
  const active = installed && resolvedPath !== undefined && resolve(resolvedPath) === resolve(shimPath);
  const recursionRisk = active && realPath !== undefined && resolve(realPath) === resolve(shimPath);

  if (!installed) {
    return {
      name,
      status: "not installed",
      path: shimPath,
      realPath,
      recursionRisk: false,
      detail: "not installed"
    };
  }

  return {
    name,
    status: active ? "active" : "inactive",
    path: shimPath,
    realPath,
    recursionRisk,
    detail: active ? `${shimDir} before real ${name} in PATH` : "shim installed but not first in PATH"
  };
}

function createConfigReport(
  sources: readonly ConfigSource[],
  mode: string,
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
