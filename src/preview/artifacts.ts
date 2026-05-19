import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { existsSync, readFileSync } from "node:fs";
import { isIP } from "node:net";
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
  readonly publishedAt?: string;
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
const maxDecompressedTarballBytes = 200 * 1024 * 1024;
const maxTarEntries = 20_000;
const maxPackageJsonBytes = 2 * 1024 * 1024;

export interface AccuracyInspectionOptions {
  readonly trustedRegistries: readonly string[];
  readonly allowPrivateRegistryNetworks: boolean;
  readonly allowedRegistryHosts: readonly string[];
}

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
  limitations: string[],
  options: AccuracyInspectionOptions
): Promise<readonly NormalizedPackage[]> {
  if (accuracy === "basic" || packages.length === 0) {
    return packages;
  }

  const registryPackages = await mapWithConcurrency(packages, 8, async (item) => {
    const result = await fetchRegistryMetadata(item, options);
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

    const result = await inspectTarball(item, options);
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
    .filter(([path]) => path.includes("node_modules/"))
    .map(([path, item]) => normalizeNpmLockPackage(packageNameFromNodeModulesPath(path), item, workspaceFromNpmLockPath(path)));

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

function normalizeNpmLockPackage(name: string, item: NpmLockPackage, workspace: string | undefined): NormalizedPackage {
  return {
    name,
    version: item.version ?? "unknown",
    resolved: item.resolved,
    integrity: item.integrity,
    scripts: filterLifecycleScripts(item.scripts),
    hasInstallScript: item.hasInstallScript,
    source: "lockfile",
    workspace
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
      workspace: workspacesForPackage(value, identity.name)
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
      source: "lockfile",
      workspace: "unattributed"
    });
  }

  return packages;
}

async function fetchRegistryMetadata(item: NormalizedPackage, options: AccuracyInspectionOptions): Promise<RegistryMetadataResult> {
  const metadataUrl = await registryMetadataUrl(item, options);
  if ("error" in metadataUrl) {
    return { error: metadataUrl.error, cacheHit: false };
  }

  const key = sanitizeCacheKey(metadataUrl.url);
  const cached = registryMetadataCache.get(key);
  if (cached !== undefined) {
    return { ...cached, cacheHit: true };
  }

  try {
    const response = await fetch(metadataUrl.url, {
      headers: authHeaders(metadataUrl.url, options),
      signal: AbortSignal.timeout(requestTimeoutMs)
    });
    if (!response.ok) {
      return cacheRegistryResult(key, { error: `Registry metadata unavailable for ${item.name}@${item.version}: HTTP ${response.status}.`, cacheHit: false });
    }

    const body = await response.json() as unknown;
    if (!isRecord(body)) {
      return cacheRegistryResult(key, { error: `Registry metadata unavailable for ${item.name}@${item.version}: invalid response.`, cacheHit: false });
    }

    const metadataPackage = packageFromRegistryBody(body, item);
    if (metadataPackage === undefined) {
      return cacheRegistryResult(key, { error: `Registry metadata unavailable for ${item.name}@${item.version}: version could not be resolved.`, cacheHit: false });
    }

    return cacheRegistryResult(key, {
      packageInfo: metadataPackage,
      cacheHit: false
    });
  } catch (error) {
    return cacheRegistryResult(key, { error: redactSecrets(`Registry metadata unavailable for ${item.name}@${item.version}: ${error instanceof Error ? error.message : String(error)}.`), cacheHit: false });
  }
}

function packageFromRegistryBody(body: Readonly<Record<string, unknown>>, item: NormalizedPackage): NormalizedPackage | undefined {
  const versionBody = registryVersionBody(body, item.version);
  if (versionBody === undefined) {
    return undefined;
  }

  const dist = isRecord(versionBody.dist) ? versionBody.dist : {};
  return {
    name: String(versionBody.name ?? body.name ?? item.name),
    version: String(versionBody.version ?? item.version),
    resolved: typeof dist.tarball === "string" ? dist.tarball : item.resolved,
    integrity: typeof dist.integrity === "string" ? dist.integrity : item.integrity,
    scripts: filterLifecycleScripts(isRecord(versionBody.scripts) ? stringifyRecord(versionBody.scripts) : undefined),
    publishedAt: publishedAtFromRegistryBody(body, String(versionBody.version ?? item.version)),
    source: "registry",
    workspace: item.workspace
  };
}

function registryVersionBody(body: Readonly<Record<string, unknown>>, requestedVersion: string): Readonly<Record<string, unknown>> | undefined {
  if (typeof body.version === "string") {
    return body;
  }

  const versions = isRecord(body.versions) ? body.versions : undefined;
  if (versions === undefined) {
    return undefined;
  }

  const exact = typeof versions[requestedVersion] === "object" && versions[requestedVersion] !== null && !Array.isArray(versions[requestedVersion])
    ? versions[requestedVersion] as Readonly<Record<string, unknown>>
    : undefined;
  if (exact !== undefined) {
    return exact;
  }

  const distTags = isRecord(body["dist-tags"]) ? body["dist-tags"] : {};
  const tag = requestedVersion === "unknown" ? "latest" : requestedVersion;
  const taggedVersion = typeof distTags[tag] === "string" ? distTags[tag] : undefined;
  if (taggedVersion !== undefined) {
    const tagged = versions[taggedVersion];
    if (isRecord(tagged)) {
      return tagged;
    }
  }

  return undefined;
}

async function inspectTarball(item: NormalizedPackage, options: AccuracyInspectionOptions): Promise<TarballInspectionResult> {
  if (item.resolved === undefined) {
    return { error: `Tarball unavailable for ${item.name}@${item.version}: no resolved URL.`, cacheHit: false };
  }

  const trustedResolved = await trustedUrl(item.resolved, options);
  if (isTrustedUrlError(trustedResolved)) {
    return { error: `Tarball ${trustedResolved.errorKind} for ${item.name}@${item.version}: ${trustedResolved.message}`, cacheHit: false };
  }

  const key = `${sanitizeCacheKey(trustedResolved.url)}\u0000${item.integrity ?? ""}`;
  const cached = tarballInspectionCache.get(key);
  if (cached !== undefined) {
    return { ...cached, cacheHit: true };
  }

  try {
    const response = await fetch(trustedResolved.url, {
      headers: authHeaders(trustedResolved.url, options),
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
        resolved: trustedResolved.url,
        integrity: item.integrity,
        scripts: filterLifecycleScripts(packageJson.scripts),
        source: "tarball",
        workspace: item.workspace
      },
      integrityVerified,
      cacheHit: false
    });
  } catch (error) {
    return cacheTarballResult(key, { error: redactSecrets(`Tarball unavailable for ${item.name}@${item.version}: ${error instanceof Error ? error.message : String(error)}.`), cacheHit: false });
  }
}

async function registryMetadataUrl(item: NormalizedPackage, options: AccuracyInspectionOptions): Promise<{ readonly url: string } | { readonly error: string }> {
  const encodedName = item.name.startsWith("@") ? item.name.replace("/", "%2F") : item.name;
  const versionPath = item.version === "unknown" ? "" : `/${encodeURIComponent(item.version)}`;
  const baseRegistry = await registryForPackage(item, options);
  if ("error" in baseRegistry) {
    return baseRegistry;
  }

  return { url: `${baseRegistry.url}/${encodedName}${versionPath}` };
}

async function registryForPackage(item: NormalizedPackage, options: AccuracyInspectionOptions): Promise<{ readonly url: string } | { readonly error: string }> {
  if (item.resolved !== undefined) {
    const trustedResolved = await trustedUrl(item.resolved, options);
  if (isTrustedUrlError(trustedResolved)) {
      return { error: `Registry ${trustedResolved.errorKind} for ${item.name}@${item.version}: ${trustedResolved.message}` };
    }

    return { url: originWithoutCredentials(trustedResolved.url) ?? "https://registry.npmjs.org" };
  }

  const firstTrusted = trustedRegistryOrigins(options.trustedRegistries)[0];
  if (firstTrusted === undefined) {
    return { error: `Registry untrusted for ${item.name}@${item.version}: no trusted registry is configured.` };
  }

  const trusted = await trustedUrl(firstTrusted, options);
  if (isTrustedUrlError(trusted)) {
    return { error: `Registry ${trusted.errorKind} for ${item.name}@${item.version}: ${trusted.message}` };
  }

  return { url: firstTrusted };
}

type TrustedUrlResult =
  | { readonly url: string }
  | { readonly errorKind: "untrusted" | "insecure" | "private_blocked" | "dns_resolution_failed"; readonly message: string };

function isTrustedUrlError(value: TrustedUrlResult): value is Extract<TrustedUrlResult, { readonly errorKind: string }> {
  return "errorKind" in value;
}

async function trustedUrl(value: string, options: AccuracyInspectionOptions): Promise<TrustedUrlResult> {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") {
      return { errorKind: "insecure", message: `${redactSecrets(value)} does not use https.` };
    }

    if (!trustedRegistryOrigins(options.trustedRegistries).includes(url.origin)) {
      return { errorKind: "untrusted", message: `${redactSecrets(value)} is not in preview.trustedRegistries.` };
    }

    const hostPolicy = await validateRegistryHost(url.hostname, options);
    if (hostPolicy !== null) {
      return hostPolicy;
    }

    url.username = "";
    url.password = "";
    return { url: url.toString() };
  } catch {
    return { errorKind: "untrusted", message: `${redactSecrets(value)} is not a valid registry URL.` };
  }
}

async function validateRegistryHost(hostname: string, options: AccuracyInspectionOptions): Promise<TrustedUrlResult | null> {
  const normalized = hostname.toLowerCase();
  if (options.allowPrivateRegistryNetworks || options.allowedRegistryHosts.includes(normalized)) {
    return null;
  }

  if (normalized === "registry.npmjs.org") {
    return null;
  }

  const literalKind = privateAddressKind(normalized);
  if (literalKind !== null) {
    return { errorKind: "private_blocked", message: `${hostname} resolves to a blocked ${literalKind} address.` };
  }

  if (normalized === "localhost" || normalized.endsWith(".localhost")) {
    return { errorKind: "private_blocked", message: `${hostname} resolves to a blocked local address.` };
  }

  try {
    const addresses = await lookup(hostname, { all: true });
    const blocked = addresses.find((address) => privateAddressKind(address.address) !== null);
    if (blocked !== undefined) {
      return { errorKind: "private_blocked", message: `${hostname} resolves to blocked ${blocked.address}.` };
    }
  } catch (error) {
    return { errorKind: "dns_resolution_failed", message: `${hostname} could not be resolved: ${error instanceof Error ? error.message : String(error)}.` };
  }

  return null;
}

function privateAddressKind(value: string): string | null {
  const ipVersion = isIP(value);
  if (ipVersion === 4) {
    const [a = 0, b = 0] = value.split(".").map((part) => Number.parseInt(part, 10));
    if (a === 10 || a === 127 || a === 0 || a >= 224) return "private";
    if (a === 172 && b >= 16 && b <= 31) return "private";
    if (a === 192 && b === 168) return "private";
    if (a === 169 && b === 254) return "link-local";
  }

  if (ipVersion === 6) {
    const normalized = value.toLowerCase();
    if (normalized === "::1" || normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe80:") || normalized.startsWith("ff")) {
      return "private";
    }
  }

  return null;
}

function trustedRegistryOrigins(trustedRegistries: readonly string[]): readonly string[] {
  return trustedRegistries
    .map((item) => originWithoutCredentials(item))
    .filter((item): item is string => item !== undefined);
}

function originWithoutCredentials(value: string): string | undefined {
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    return url.origin;
  } catch {
    return undefined;
  }
}

function authHeaders(_url: string, _options: AccuracyInspectionOptions): HeadersInit {
  const token = process.env.NPM_TOKEN ?? process.env.NODE_AUTH_TOKEN;
  return token === undefined || token.length === 0 ? {} : { authorization: `Bearer ${token}` };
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
    integrity: update.integrity ?? base.integrity,
    publishedAt: update.publishedAt ?? base.publishedAt
  };
}

function publishedAtFromRegistryBody(body: Readonly<Record<string, unknown>>, version: string): string | undefined {
  const time = isRecord(body.time) ? body.time : undefined;
  const value = time?.[version];
  return typeof value === "string" ? value : undefined;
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

function workspaceFromNpmLockPath(path: string): string | undefined {
  const marker = "/node_modules/";
  const index = path.lastIndexOf(marker);
  if (index <= 0) {
    return undefined;
  }

  return path.slice(0, index);
}

function verifyIntegrity(buffer: Buffer, integrity: string | undefined): boolean | undefined {
  if (integrity === undefined) {
    return undefined;
  }

  let sawSupportedDigest = false;
  for (const digest of integrity.split(/\s+/u)) {
    const separator = digest.indexOf("-");
    if (separator <= 0) {
      continue;
    }

    const algorithm = digest.slice(0, separator);
    const expected = digest.slice(separator + 1);
    if (algorithm !== "sha512" && algorithm !== "sha384" && algorithm !== "sha256") {
      continue;
    }

    sawSupportedDigest = true;
    if (createHash(algorithm).update(buffer).digest("base64") === expected) {
      return true;
    }
  }

  return sawSupportedDigest ? false : undefined;
}

function readPackageJsonFromTarball(buffer: Buffer): { readonly name?: string; readonly version?: string; readonly scripts?: Readonly<Record<string, string>> } | null {
  const tar = gunzipSync(buffer, { maxOutputLength: maxDecompressedTarballBytes });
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
    if (bodyEnd > tar.length) {
      throw new Error("tarball entry exceeds archive bounds");
    }

    if (name === "package/package.json") {
      if (size > maxPackageJsonBytes) {
        throw new Error(`package/package.json exceeds ${maxPackageJsonBytes} bytes`);
      }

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

function workspacesForPackage(value: unknown, packageName: string): string | undefined {
  if (!isRecord(value) || !isRecord(value.importers)) {
    return undefined;
  }

  const workspaces: string[] = [];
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
      workspaces.push(workspace);
    }
  }

  return workspaces.length === 0 ? undefined : workspaces.sort().join(",");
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
