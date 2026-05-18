import { resolve } from "node:path";
import type { PackageManagerName } from "../config/types.js";
import { findExecutable } from "../doctor/path.js";
import { getShimPath, getShimPaths } from "./paths.js";
import type { RealBinaryResolution } from "./types.js";

export function resolveRealPackageManagerBinary(
  packageManager: PackageManagerName,
  pathEntries: readonly string[],
  homeDir: string
): RealBinaryResolution {
  const shimDir = getShimPaths(homeDir).shimDir;
  const shimPath = getShimPath(homeDir, packageManager);
  const resolvedPath = findExecutable(packageManager, pathEntries, { skipDirectories: [shimDir] }) ?? null;
  const recursionRisk = resolvedPath !== null && resolve(resolvedPath) === resolve(shimPath);

  return {
    packageManager,
    resolvedPath,
    recursionRisk,
    error: resolvedPath === null ? `Could not resolve real ${packageManager} binary outside ${shimDir}.` : null
  };
}
