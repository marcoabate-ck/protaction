import { readdirSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

const textExtensions = new Set([
  ".cjs",
  ".cts",
  ".js",
  ".json",
  ".mjs",
  ".mts",
  ".sh",
  ".ts",
  ".tsx",
  ".yaml",
  ".yml"
]);

const relevantBasenames = new Set([
  "package.json",
  "tailwind.config.js",
  "tailwind.config.cjs",
  "vite.config.js",
  "vite.config.ts",
  "next.config.js",
  "webpack.config.js",
  "rollup.config.js",
  "postcss.config.js"
]);

export interface FileInventory {
  readonly files: readonly string[];
  readonly skipped: readonly string[];
}

export function inventoryFiles(rootPath: string, include: readonly string[], exclude: readonly string[]): FileInventory {
  const files: string[] = [];
  const skipped: string[] = [];
  const excludeSet = new Set(exclude);

  walk(rootPath, rootPath, include, excludeSet, files, skipped);

  return {
    files: files.sort(),
    skipped: skipped.sort()
  };
}

function walk(
  rootPath: string,
  currentPath: string,
  include: readonly string[],
  exclude: ReadonlySet<string>,
  files: string[],
  skipped: string[]
): void {
  const entries = readdirSync(currentPath, { withFileTypes: true });

  for (const entry of entries) {
    const absolutePath = join(currentPath, entry.name);
    const relativePath = relative(rootPath, absolutePath) || ".";

    if (isExcluded(relativePath, entry.name, exclude)) {
      skipped.push(relativePath);
      continue;
    }

    if (entry.isDirectory()) {
      walk(rootPath, absolutePath, include, exclude, files, skipped);
      continue;
    }

    if (!entry.isFile()) {
      skipped.push(relativePath);
      continue;
    }

    if (!isIncluded(relativePath, entry.name, include) || !isRelevantTextFile(entry.name)) {
      skipped.push(relativePath);
      continue;
    }

    const stats = statSync(absolutePath);
    if (stats.size > 1_000_000) {
      skipped.push(relativePath);
      continue;
    }

    files.push(absolutePath);
  }
}

function isExcluded(relativePath: string, basename: string, exclude: ReadonlySet<string>): boolean {
  return [...exclude].some((pattern) =>
    relativePath === pattern ||
    relativePath.startsWith(`${pattern}/`) ||
    basename === pattern
  );
}

function isIncluded(relativePath: string, basename: string, include: readonly string[]): boolean {
  if (include.length === 0 || include.includes(".")) {
    return true;
  }

  return include.some((pattern) =>
    relativePath === pattern ||
    relativePath.startsWith(`${pattern}/`) ||
    basename === pattern
  );
}

function isRelevantTextFile(basename: string): boolean {
  return relevantBasenames.has(basename) || textExtensions.has(extname(basename));
}
