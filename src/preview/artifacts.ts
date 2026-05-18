import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { parse as parseYaml } from "yaml";
import type { PackageManagerName, PreviewAccuracy } from "../config/types.js";
import { readNpmProjectSnapshot, readPackageJsonManifest, type NpmLockPackage, type PackageJsonManifest } from "../package-managers/npm/manifest.js";
import { isLifecycleScriptName } from "./lifecycle-hooks.js";

export interface NormalizedPackage {
  readonly name: string;
  readonly version: string;
  readonly resolved?: string;
  readonly integrity?: string;
  readonly scripts?: Readonly<Record<string, string>>;
  readonly hasInstallScript?: boolean;
  readonly source: "lockfile" | "registry" | "tarball";
  readonly workspace?: string;
}

export type LockfileReliability = "authoritative" | "unsupported";

export interface ProjectPreviewSnapshot {
  readonly manifest: PackageJsonManifest;
  readonly packages: readonly NormalizedPackage[];
  readonly lockfileReliability: LockfileReliability;
  readonly lockfilePath?: string;
  readonly limitations: readonly string[];
}

export interface RegistryMetadataResult {
  readonly packageInfo?: NormalizedPackage;
  readonly error?: string;
  readonly cacheHit: boolean;
}

export interface TarballInspectionResult {
  readonly packageInfo?: NormalizedPackage;
  readonly error?: string;
  readonly integrityVerified?: boolean;
  readonly cacheHit: boolean;
}

const registryMetadataCache = new Map<string, RegistryMetadataResult>();
const tarballInspectionCache = new Map<string, TarballInspectionResult>();
const requestTimeoutMs = 10_000;
const maxTarballBytes = 50 * 1024 * 1024;
const maxTarEntries = 20_000;

export function clearPreviewArtifactCaches(): void {
  registryMetadataCache.clear();
  tarballInspectionCache.clear();
}

export function readProjectSnapshot(cwd: string, packageManager: PackageManagerName): ProjectPreviewSnapshot {
  if (packageManager === "npm") {
    return readNpmSnapshot(cwd);
  }

  if (packageManager === "pnpm") {
    return readPnpmSnapshot(cwd);
  }

  return readYarnSnapshot(cwd);
}

export async function enrichPackagesForAccuracy(
  packages: readonly NormalizedPackage[],
  accuracy: PreviewAccuracy,
  limitations: string[]
): Promise<readonly NormalizedPackage[]> {
  if (accuracy === "basic" || packages.length === 0) {
    return packages;
  }

  const registryPackages = await mapWithConcurrency(packages, 8, async (item) => {
    const result = await fetchRegistryMetadata(item);
    if (result.error !== undefined) {
      limitations.push(result.error);
      return item;
    }

    return mergePackageInfo(item, result.packageInfo);
  });

  if (accuracy === "intermediate") {
    return registryPackages;
  }

  return mapWithConcurrency(registryPackages, 4, async (item) => {
    if (item.integrity === undefined) {
      limitations.push(`Tarball integrity missing for ${item.name}@${item.version}.`);
    }

    const result = await inspectTarball(item);
    if (result.error !== undefined) {
      limitations.push(result.error);
      return item;
    }

    return mergePackageInfo(item, result.packageInfo);
  });
}

function readNpmSnapshot(cwd: string): ProjectPreviewSnapshot {
  const snapshot = readNpmProjectSnapshot(cwd);
  const packageLockPath = join(cwd, "package-lock.json");
  const shrinkwrapPath = join(cwd, "npm-shrinkwrap.json");
  const packages = Object.entries(snapshot.lockfile?.packages ?? {})
    .filter(([path]) => path.startsWith("node_modules/"))
    .map(([path, item]) => normalizeNpmLockPackage(packageNameFromNodeModulesPath(path), item));

  return {
    manifest: snapshot.manifest,
    packages,
    lockfilePath: existsSync(packageLockPath) ? packageLockPath : existsSync(shrinkwrapPath) ? shrinkwrapPath : undefined,
    lockfileReliability: "authoritative",
    limitations: existsSync(packageLockPath) || existsSync(shrinkwrapPath)
      ? []
      : ["No package-lock.json or npm-shrinkwrap.json was found, so current transitive dependency state is incomplete."]
  };
}

function readPnpmSnapshot(cwd: string): ProjectPreviewSnapshot {
  const lockfilePath = join(cwd, "pnpm-lock.yaml");
  if (!existsSync(lockfilePath)) {
    return {
      manifest: readPackageJsonManifest(cwd),
      packages: [],
      lockfileReliability: "unsupported",
      limitations: ["No pnpm-lock.yaml was found, so current transitive dependency state is incomplete."]
    };
  }

  try {
    const parsed = parseYaml(readFileSync(lockfilePath, "utf8")) as unknown;
    if (!isRecord(parsed) || !isRecord(parsed.packages)) {
      return {
        manifest: readPackageJsonManifest(cwd),
        packages: [],
        lockfilePath,
        lockfileReliability: "unsupported",
        limitations: ["pnpm-lock.yaml does not include a supported packages section."]
      };
    }

    return {
      manifest: readPackageJsonManifest(cwd),
      packages: parsePnpmPackages(parsed),
      lockfilePath,
      lockfileReliability: "authoritative",
      limitations: []
    };
  } catch (error) {
    return {
      manifest: readPackageJsonManifest(cwd),
      packages: [],
      lockfilePath,
      lockfileReliability: "unsupported",
      limitations: [`pnpm-lock.yaml could not be parsed: ${error instanceof Error ? error.message : String(error)}`]
    };
  }
}

function readYarnSnapshot(cwd: string): ProjectPreviewSnapshot {
  const lockfilePath = join(cwd, "yarn.lock");
  if (!existsSync(lockfilePath)) {
    return {
      manifest: readPackageJsonManifest(cwd),
      packages: [],
      lockfileReliability: "unsupported",
      limitations: ["No yarn.lock was found, so current transitive dependency state is incomplete."]
    };
  }

  const content = readFileSync(lockfilePath, "utf8");
  const isBerry = content.includes("__metadata:");
  if (content.trim().length === 0) {
    return {
      manifest: readPackageJsonManifest(cwd),
      packages: [],
      lockfilePath,
      lockfileReliability: "unsupported",
      limitations: ["yarn.lock is empty and cannot be reconstructed."]
    };
  }

  if (isBerry) {
    return {
      manifest: readPackageJsonManifest(cwd),
      packages: [],
      lockfilePath,
      lockfileReliability: "unsupported",
      limitations: ["Yarn Berry lockfile parsing is not fully supported yet."]
    };
  }

  return {
    manifest: readPackageJsonManifest(cwd),
    packages: parseYarnClassicPackages(content),
    lockfilePath,
    lockfileReliability: "authoritative",
    limitations: []
  };
}

function normalizeNpmLockPackage(name: string, item: NpmLockPackage): NormalizedPackage {
  return {
    name,
    version: item.version ?? "unknown",
    resolved: item.resolved,
    integrity: item.integrity,
    scripts: filterLifecycleScripts(item.scripts),
    hasInstallScript: item.hasInstallScript,
    source: "lockfile"
  };
}

function parsePnpmPackages(value: unknown): readonly NormalizedPackage[] {
  if (!isRecord(value) || !isRecord(value.packages)) {
    return [];
  }

  return Object.entries(value.packages).map(([key, raw]) => {
    const item = isRecord(raw) ? raw : {};
    const identity = parsePnpmPackageKey(key);
    return {
      name: identity.name,
      version: String(item.version ?? identity.version ?? "unknown"),
      resolved: readStringPath(item, ["resolution", "tarball"]),
      integrity: readStringPath(item, ["resolution", "integrity"]),
      scripts: filterLifecycleScripts(isRecord(item.scripts) ? stringifyRecord(item.scripts) : undefined),
      hasInstallScript: item.requiresBuild === true,
      source: "lockfile",
      workspace: workspaceForPackage(value, identity.name)
    };
  });
}

function parseYarnClassicPackages(content: string): readonly NormalizedPackage[] {
  const packages: NormalizedPackage[] = [];
  const blocks = content.split(/\n(?=\S)/u);
  for (const block of blocks) {
    const lines = block.split("\n");
    const header = lines[0]?.trim().replace(/:$/u, "");
    if (header === undefined || header.length === 0) {
      continue;
    }

    const identity = parseYarnDescriptor(header);
    if (identity === null) {
      continue;
    }

    const version = matchYarnField(block, "version") ?? identity.version ?? "unknown";
    packages.push({
      name: identity.name,
      version,
      resolved: matchYarnField(block, "resolved"),
      integrity: matchYarnField(block, "integrity"),
      source: "lockfile"
    });
  }

  return packages;
}

async function fetchRegistryMetadata(item: NormalizedPackage): Promise<RegistryMetadataResult> {
  if (item.version === "unknown") {
    return { error: `Registry metadata unavailable for ${item.name}: version is unknown.`, cacheHit: false };
  }

  const metadataUrl = registryMetadataUrl(item);
  const key = sanitizeCacheKey(metadataUrl);
  const cached = registryMetadataCache.get(key);
  if (cached !== undefined) {
    return { ...cached, cacheHit: true };
  }

  try {
    const response = await fetch(metadataUrl, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(requestTimeoutMs)
    });
    if (!response.ok) {
      return cacheRegistryResult(key, { error: `Registry metadata unavailable for ${item.name}@${item.version}: HTTP ${response.status}.`, cacheHit: false });
    }

    const body = await response.json() as unknown;
    if (!isRecord(body)) {
      return cacheRegistryResult(key, { error: `Registry metadata unavailable for ${item.name}@${item.version}: invalid response.`, cacheHit: false });
    }

    const dist = isRecord(body.dist) ? body.dist : {};
    return cacheRegistryResult(key, {
      packageInfo: {
        name: String(body.name ?? item.name),
        version: String(body.version ?? item.version),
        resolved: typeof dist.tarball === "string" ? dist.tarball : item.resolved,
        integrity: typeof dist.integrity === "string" ? dist.integrity : item.integrity,
        scripts: filterLifecycleScripts(isRecord(body.scripts) ? stringifyRecord(body.scripts) : undefined),
        source: "registry"
      },
      cacheHit: false
    });
  } catch (error) {
    return cacheRegistryResult(key, { error: redactSecrets(`Registry metadata unavailable for ${item.name}@${item.version}: ${error instanceof Error ? error.message : String(error)}.`), cacheHit: false });
  }
}

async function inspectTarball(item: NormalizedPackage): Promise<TarballInspectionResult> {
  if (item.resolved === undefined) {
    return { error: `Tarball unavailable for ${item.name}@${item.version}: no resolved URL.`, cacheHit: false };
  }

  const key = `${sanitizeCacheKey(item.resolved)}\u0000${item.integrity ?? ""}`;
  const cached = tarballInspectionCache.get(key);
  if (cached !== undefined) {
    return { ...cached, cacheHit: true };
  }

  try {
    const response = await fetch(item.resolved, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(requestTimeoutMs)
    });
    if (!response.ok) {
      return cacheTarballResult(key, { error: `Tarball unavailable for ${item.name}@${item.version}: HTTP ${response.status}.`, cacheHit: false });
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > maxTarballBytes) {
      return cacheTarballResult(key, { error: `Tarball unavailable for ${item.name}@${item.version}: tarball exceeds ${maxTarballBytes} bytes.`, cacheHit: false });
    }

    const integrityVerified = verifyIntegrity(buffer, item.integrity);
    if (integrityVerified === false) {
      return cacheTarballResult(key, { error: `Tarball integrity mismatch for ${item.name}@${item.version}.`, integrityVerified: false, cacheHit: false });
    }

    const packageJson = readPackageJsonFromTarball(buffer);
    if (packageJson === null) {
      return cacheTarballResult(key, { error: `Tarball unavailable for ${item.name}@${item.version}: package/package.json not found.`, integrityVerified, cacheHit: false });
    }

    return cacheTarballResult(key, {
      packageInfo: {
        name: packageJson.name ?? item.name,
        version: packageJson.version ?? item.version,
        resolved: item.resolved,
        integrity: item.integrity,
        scripts: filterLifecycleScripts(packageJson.scripts),
        source: "tarball"
      },
      integrityVerified,
      cacheHit: false
    });
  } catch (error) {
    return cacheTarballResult(key, { error: redactSecrets(`Tarball unavailable for ${item.name}@${item.version}: ${error instanceof Error ? error.message : String(error)}.`), cacheHit: false });
  }
}

function mergePackageInfo(base: NormalizedPackage, update: NormalizedPackage | undefined): NormalizedPackage {
  if (update === undefined) {
    return base;
  }

  return {
    ...base,
    ...update,
    scripts: update.scripts ?? base.scripts,
    resolved: update.resolved ?? base.resolved,
    integrity: update.integrity ?? base.integrity
  };
}

function filterLifecycleScripts(scripts: Readonly<Record<string, string>> | undefined): Readonly<Record<string, string>> | undefined {
  if (scripts === undefined) {
    return undefined;
  }

  const filtered: Record<string, string> = {};
  for (const [name, command] of Object.entries(scripts)) {
    if (isLifecycleScriptName(name)) {
      filtered[name] = command;
    }
  }

  return Object.keys(filtered).length === 0 ? undefined : filtered;
}

function parsePnpmPackageKey(key: string): { readonly name: string; readonly version?: string } {
  const normalized = key.replace(/^\//u, "").split("(")[0] ?? key;
  const atIndex = normalized.startsWith("@") ? normalized.lastIndexOf("@") : normalized.indexOf("@");
  if (atIndex <= 0) {
    return { name: normalized };
  }

  return {
    name: normalized.slice(0, atIndex),
    version: normalized.slice(atIndex + 1)
  };
}

function parseYarnDescriptor(header: string): { readonly name: string; readonly version?: string } | null {
  const first = header.split(/,\s*/u)[0]?.replace(/^"|"$/gu, "");
  if (first === undefined || first.length === 0) {
    return null;
  }

  const atIndex = first.startsWith("@") ? first.indexOf("@", 1) : first.indexOf("@");
  if (atIndex <= 0) {
    return { name: first };
  }

  return { name: first.slice(0, atIndex) };
}

function registryMetadataUrl(item: NormalizedPackage): string {
  const encodedName = item.name.startsWith("@") ? item.name.replace("/", "%2F") : item.name;
  const defaultUrl = `https://registry.npmjs.org/${encodedName}/${item.version}`;
  if (item.resolved === undefined) {
    return defaultUrl;
  }

  try {
    const resolved = new URL(item.resolved);
    return `${resolved.origin}/${encodedName}/${item.version}`;
  } catch {
    return defaultUrl;
  }
}

function authHeaders(): HeadersInit {
  const token = process.env.NPM_TOKEN ?? process.env.NODE_AUTH_TOKEN;
  return token === undefined || token.length === 0 ? {} : { authorization: `Bearer ${token}` };
}

function sanitizeCacheKey(value: string): string {
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    return url.toString();
  } catch {
    return redactSecrets(value);
  }
}

function redactSecrets(value: string): string {
  let redacted = value.replace(/\/\/([^:@/\s]+):([^@/\s]+)@/gu, "//<redacted>@");
  for (const secret of [process.env.NPM_TOKEN, process.env.NODE_AUTH_TOKEN]) {
    if (secret !== undefined && secret.length > 0) {
      redacted = redacted.split(secret).join("<redacted>");
    }
  }

  return redacted;
}

function matchYarnField(block: string, field: string): string | undefined {
  const match = new RegExp(`^\\s*${field}\\s+"?([^"\\n]+)"?`, "mu").exec(block);
  return match?.[1];
}

function packageNameFromNodeModulesPath(path: string): string {
  const marker = "node_modules/";
  const index = path.lastIndexOf(marker);
  return index === -1 ? path : path.slice(index + marker.length);
}

function verifyIntegrity(buffer: Buffer, integrity: string | undefined): boolean | undefined {
  if (integrity === undefined) {
    return undefined;
  }

  const [algorithm, expected] = integrity.split("-");
  if (algorithm !== "sha512" && algorithm !== "sha384" && algorithm !== "sha256") {
    return undefined;
  }

  return createHash(algorithm).update(buffer).digest("base64") === expected;
}

function readPackageJsonFromTarball(buffer: Buffer): { readonly name?: string; readonly version?: string; readonly scripts?: Readonly<Record<string, string>> } | null {
  const tar = gunzipSync(buffer);
  let offset = 0;
  let entries = 0;
  while (offset + 512 <= tar.length) {
    entries += 1;
    if (entries > maxTarEntries) {
      throw new Error(`tarball exceeds ${maxTarEntries} archive entries`);
    }

    const header = tar.subarray(offset, offset + 512);
    if (header.every((value) => value === 0)) {
      return null;
    }

    const name = header.subarray(0, 100).toString("utf8").replace(/\0.*$/u, "");
    const sizeText = header.subarray(124, 136).toString("utf8").replace(/\0.*$/u, "").trim();
    const size = Number.parseInt(sizeText, 8) || 0;
    const bodyStart = offset + 512;
    const bodyEnd = bodyStart + size;
    if (name === "package/package.json") {
      return JSON.parse(tar.subarray(bodyStart, bodyEnd).toString("utf8")) as { readonly name?: string; readonly version?: string; readonly scripts?: Readonly<Record<string, string>> };
    }

    offset = bodyStart + Math.ceil(size / 512) * 512;
  }

  return null;
}

async function mapWithConcurrency<T, U>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T) => Promise<U>
): Promise<readonly U[]> {
  const results: U[] = new Array<U>(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await mapper(items[current] as T);
    }
  });

  await Promise.all(workers);
  return results;
}

function cacheRegistryResult(key: string, result: RegistryMetadataResult): RegistryMetadataResult {
  registryMetadataCache.set(key, result);
  return result;
}

function cacheTarballResult(key: string, result: TarballInspectionResult): TarballInspectionResult {
  tarballInspectionCache.set(key, result);
  return result;
}

function workspaceForPackage(value: unknown, packageName: string): string | undefined {
  if (!isRecord(value) || !isRecord(value.importers)) {
    return undefined;
  }

  for (const [workspace, rawImporter] of Object.entries(value.importers)) {
    if (!isRecord(rawImporter)) {
      continue;
    }

    const dependencies = [
      rawImporter.dependencies,
      rawImporter.devDependencies,
      rawImporter.optionalDependencies
    ].filter(isRecord);
    if (dependencies.some((items) => packageName in items)) {
      return workspace;
    }
  }

  return undefined;
}

function stringifyRecord(value: Readonly<Record<string, unknown>>): Readonly<Record<string, string>> {
  const record: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string") {
      record[key] = item;
    }
  }

  return record;
}

function readStringPath(value: Readonly<Record<string, unknown>>, path: readonly string[]): string | undefined {
  let current: unknown = value;
  for (const key of path) {
    if (!isRecord(current)) {
      return undefined;
    }

    current = current[key];
  }

  return typeof current === "string" ? current : undefined;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
