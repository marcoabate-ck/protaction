import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";
import { createDefaultConfig } from "./defaults.js";
import { mergeConfig } from "./merge.js";
import type {
  ConfigFormat,
  ConfigSource,
  LoadedConfig,
  LoadConfigOptions,
  PartialProtactionConfig
} from "./types.js";
import { validateConfig, validatePartialConfig } from "./validate.js";

const projectCandidates: readonly { readonly name: string; readonly format: ConfigFormat; readonly executable: boolean }[] = [
  { name: "protaction.config.ts", format: "ts", executable: true },
  { name: "protaction.config.js", format: "js", executable: true },
  { name: "protaction.config.json", format: "json", executable: false },
  { name: "protaction.config.yaml", format: "yaml", executable: false },
  { name: "protaction.config.yml", format: "yaml", executable: false }
];

const userCandidates: readonly { readonly name: string; readonly format: ConfigFormat; readonly executable: boolean }[] = [
  { name: "config.ts", format: "ts", executable: true },
  { name: "config.js", format: "js", executable: true },
  { name: "config.json", format: "json", executable: false },
  { name: "config.yaml", format: "yaml", executable: false },
  { name: "config.yml", format: "yaml", executable: false }
];

export async function loadConfig(options: LoadConfigOptions): Promise<LoadedConfig> {
  const sources: ConfigSource[] = [];
  const skippedExecutableSources: ConfigSource[] = [];
  let config = createDefaultConfig();

  const userSource = findUserConfig(options.homeDir ?? homedir());
  if (userSource !== undefined) {
    const loaded = await loadSourceIfAllowed(userSource, options.allowExecutableConfig === true);
    sources.push(loaded.source);
    if (loaded.config === undefined) {
      skippedExecutableSources.push(loaded.source);
    } else {
      config = mergeConfig(config, loaded.config);
    }
  }

  const projectSource = findProjectConfig(options.cwd);
  if (projectSource !== undefined) {
    const loaded = await loadSourceIfAllowed(projectSource, options.allowExecutableConfig === true);
    sources.push(loaded.source);
    if (loaded.config === undefined) {
      skippedExecutableSources.push(loaded.source);
    } else {
      config = mergeConfig(config, stripProjectOnlyUnsafeConfig(loaded.config));
    }
  }

  config = mergeConfig(config, options.cliOverrides);

  return {
    config: validateConfig(config),
    sources,
    skippedExecutableSources
  };
}

export function findProjectConfig(cwd: string): ConfigSource | undefined {
  for (const candidate of projectCandidates) {
    const filePath = join(cwd, candidate.name);
    if (existsSync(filePath)) {
      return {
        path: filePath,
        format: candidate.format,
        level: "project",
        executable: candidate.executable,
        loaded: false
      };
    }
  }

  return undefined;
}

export function findUserConfig(homeDir: string): ConfigSource | undefined {
  const configDir = join(homeDir, ".config", "protaction");
  for (const candidate of userCandidates) {
    const filePath = join(configDir, candidate.name);
    if (existsSync(filePath)) {
      return {
        path: filePath,
        format: candidate.format,
        level: "user",
        executable: candidate.executable,
        loaded: false
      };
    }
  }

  return undefined;
}

interface SourceLoadResult {
  readonly source: ConfigSource;
  readonly config?: PartialProtactionConfig;
}

async function loadSourceIfAllowed(source: ConfigSource, allowExecutableConfig: boolean): Promise<SourceLoadResult> {
  if (source.executable && !allowExecutableConfig) {
    return {
      source: { ...source, loaded: false }
    };
  }

  const config = await readConfigSource(source);
  return {
    source: { ...source, loaded: true },
    config
  };
}

async function readConfigSource(source: ConfigSource): Promise<PartialProtactionConfig> {
  if (source.format === "json") {
    return validatePartialConfig(JSON.parse(readFileSync(source.path, "utf8")), source.path);
  }

  if (source.format === "yaml") {
    return validatePartialConfig(parse(readFileSync(source.path, "utf8")), source.path);
  }

  if (source.format === "ts") {
    throw new Error("TypeScript config loading is not supported by this runtime. Use JSON, YAML, or JavaScript config, or add a future explicit TypeScript loader.");
  }

  const module = await import(pathToFileURL(source.path).href);
  const config = getExecutableConfigDefault(module);
  return validatePartialConfig(config, source.path);
}

function stripProjectOnlyUnsafeConfig(config: PartialProtactionConfig): PartialProtactionConfig {
  if (config.audit?.path === undefined) {
    return config;
  }

  return {
    ...config,
    audit: {
      ...config.audit,
      path: undefined
    }
  };
}

function getExecutableConfigDefault(module: unknown): unknown {
  if (typeof module !== "object" || module === null || !("default" in module)) {
    throw new Error("Executable config must export a default object.");
  }

  return module.default;
}
