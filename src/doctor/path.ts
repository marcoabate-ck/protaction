import { accessSync, constants, existsSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

export function splitPath(pathValue: string | undefined): readonly string[] {
  if (pathValue === undefined || pathValue.length === 0) {
    return [];
  }

  return pathValue.split(delimiter).filter((entry) => entry.length > 0);
}

export function findExecutable(
  command: string,
  pathEntries: readonly string[],
  options: { readonly skipDirectories?: readonly string[] } = {}
): string | undefined {
  const skipped = new Set((options.skipDirectories ?? []).map((entry) => resolve(entry)));
  for (const entry of pathEntries) {
    if (skipped.has(resolve(entry))) {
      continue;
    }

    const candidate = join(entry, command);
    if (isExecutable(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

export function isExecutable(filePath: string): boolean {
  try {
    accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function hasAnyPath(paths: readonly string[]): boolean {
  return paths.some((path) => existsSync(path));
}
