import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface PackageJsonManifest {
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
  readonly optionalDependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
  readonly scripts?: Readonly<Record<string, string>>;
}

export interface NpmLockPackage {
  readonly version?: string;
  readonly resolved?: string;
  readonly integrity?: string;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
  readonly optionalDependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
  readonly scripts?: Readonly<Record<string, string>>;
  readonly hasInstallScript?: boolean;
}

export interface NpmPackageLock {
  readonly packages?: Readonly<Record<string, NpmLockPackage>>;
}

export interface NpmProjectSnapshot {
  readonly manifest: PackageJsonManifest;
  readonly lockfile: NpmPackageLock | null;
}

export function readNpmProjectSnapshot(cwd: string): NpmProjectSnapshot {
  const lockfilePath = join(cwd, "package-lock.json");
  const shrinkwrapPath = join(cwd, "npm-shrinkwrap.json");

  return {
    manifest: readPackageJsonManifest(cwd),
    lockfile: existsSync(lockfilePath)
      ? readJsonFile<NpmPackageLock>(lockfilePath)
      : existsSync(shrinkwrapPath)
        ? readJsonFile<NpmPackageLock>(shrinkwrapPath)
        : null
  };
}

export function readPackageJsonManifest(cwd: string): PackageJsonManifest {
  const manifestPath = join(cwd, "package.json");
  return existsSync(manifestPath) ? readJsonFile<PackageJsonManifest>(manifestPath) : {};
}

function readJsonFile<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}
