import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { chmodSync } from "node:fs";
import { basename, resolve } from "node:path";
import type { PackageManagerName } from "../config/types.js";
import { findExecutable } from "../doctor/path.js";
import { getShimPath, getShimPaths } from "./paths.js";
import { resolveRealPackageManagerBinary } from "./resolver.js";
import type { ShimOperationResult, ShimStatus } from "./types.js";

export const managedShimMarker = "PROTACTION_MANAGED_SHIM";
const supportedShimManagers: readonly PackageManagerName[] = ["npm", "pnpm", "yarn"];

export function supportedShimPackageManagers(): readonly PackageManagerName[] {
  return supportedShimManagers;
}

export function getShimStatus(
  packageManager: PackageManagerName,
  pathEntries: readonly string[],
  homeDir: string
): ShimStatus {
  const shimDir = getShimPaths(homeDir).shimDir;
  const shimPath = getShimPath(homeDir, packageManager);
  const installed = existsSync(shimPath);
  const activePath = findExecutable(packageManager, pathEntries) ?? null;
  const realBinary = resolveRealPackageManagerBinary(packageManager, pathEntries, homeDir);
  const active = installed && activePath !== null && resolve(activePath) === resolve(shimPath);

  if (!installed) {
    return {
      packageManager,
      state: "not installed",
      shimPath,
      shimDir,
      realBinaryPath: realBinary.resolvedPath,
      recursionRisk: realBinary.recursionRisk,
      detail: "not installed"
    };
  }

  return {
    packageManager,
    state: active ? "active" : "inactive",
    shimPath,
    shimDir,
    realBinaryPath: realBinary.resolvedPath,
    recursionRisk: realBinary.recursionRisk,
    detail: active ? `${shimDir} before real ${packageManager} in PATH` : "shim installed but not first in PATH"
  };
}

export function installShim(
  packageManager: PackageManagerName,
  pathEntries: readonly string[],
  homeDir: string,
  protactionEntryPath: string
): ShimOperationResult {
  ensureSupported(packageManager);

  const shimDir = getShimPaths(homeDir).shimDir;
  mkdirSync(shimDir, { recursive: true });
  const shimPath = getShimPath(homeDir, packageManager);
  const existingManaged = existsSync(shimPath) && isManagedShim(shimPath);
  if (existsSync(shimPath) && !existingManaged) {
    throw new Error(`Refusing to overwrite unmanaged shim file: ${shimPath}`);
  }

  writeFileSync(shimPath, renderShimScript(packageManager, protactionEntryPath), { encoding: "utf8", mode: 0o755 });
  chmodSync(shimPath, 0o755);

  const status = getShimStatus(packageManager, pathEntries, homeDir);
  return {
    packageManager,
    status,
    message: `${packageManager} shim installed at ${shimPath}`
  };
}

export function removeShim(
  packageManager: PackageManagerName,
  pathEntries: readonly string[],
  homeDir: string
): ShimOperationResult {
  ensureSupported(packageManager);

  const shimPath = getShimPath(homeDir, packageManager);
  if (existsSync(shimPath)) {
    if (!isManagedShim(shimPath)) {
      throw new Error(`Refusing to remove unmanaged shim file: ${shimPath}`);
    }
    rmSync(shimPath);
  }

  const status = getShimStatus(packageManager, pathEntries, homeDir);
  return {
    packageManager,
    status,
    message: `${packageManager} shim removed from ${shimPath}`
  };
}

export function isManagedShim(filePath: string): boolean {
  if (!existsSync(filePath)) {
    return false;
  }

  return readFileSync(filePath, "utf8").includes(managedShimMarker);
}

function ensureSupported(packageManager: PackageManagerName): void {
  if (!supportedShimManagers.includes(packageManager)) {
    throw new Error(`Unsupported package manager shim: ${packageManager}`);
  }
}

function renderShimScript(packageManager: PackageManagerName, protactionEntryPath: string): string {
  const entry = JSON.stringify(protactionEntryPath);
  const manager = JSON.stringify(packageManager);
  return [
    "#!/usr/bin/env node",
    `// ${managedShimMarker}`,
    "import { spawnSync } from 'node:child_process';",
    "import process from 'node:process';",
    `const result = spawnSync(process.execPath, [${entry}, 'guard', ${manager}, ...process.argv.slice(2)], { stdio: 'inherit' });`,
    "if (result.error) {",
    "  console.error(result.error.message);",
    "  process.exitCode = 1;",
    "} else {",
    "  process.exitCode = result.status ?? 1;",
    "}",
    ""
  ].join("\n");
}

export function describeShimPath(path: string): string {
  return basename(path);
}
