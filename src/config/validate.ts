import type { PartialProtactionConfig, ProtactionConfig } from "./types.js";

const operatingModes = new Set(["monitor", "warn", "strict"]);
const severities = new Set(["low", "medium", "high", "critical"]);
const accuracies = new Set(["basic", "intermediate", "advanced"]);

export function validatePartialConfig(value: unknown, source: string): PartialProtactionConfig {
  if (!isRecord(value)) {
    throw new Error(`Config ${source} must be an object.`);
  }

  if ("schemaVersion" in value && value.schemaVersion !== 1) {
    throw new Error(`Config ${source} has unsupported schemaVersion.`);
  }

  if ("mode" in value && !operatingModes.has(String(value.mode))) {
    throw new Error(`Config ${source} has invalid mode.`);
  }

  const detect = value.detect;
  if (isRecord(detect) && "blockSeverity" in detect && !severities.has(String(detect.blockSeverity))) {
    throw new Error(`Config ${source} has invalid detect.blockSeverity.`);
  }

  const preview = value.preview;
  if (isRecord(preview) && "accuracy" in preview && !accuracies.has(String(preview.accuracy))) {
    throw new Error(`Config ${source} has invalid preview.accuracy.`);
  }

  if (isRecord(preview) && "trustedRegistries" in preview) {
    if (!Array.isArray(preview.trustedRegistries) || !preview.trustedRegistries.every((item) => typeof item === "string")) {
      throw new Error(`Config ${source} has invalid preview.trustedRegistries.`);
    }
  }

  return value as PartialProtactionConfig;
}

export function validateConfig(config: ProtactionConfig): ProtactionConfig {
  validatePartialConfig(config, "merged configuration");

  if (config.schemaVersion !== 1) {
    throw new Error("Merged configuration must use schemaVersion 1.");
  }

  if (config.risk.thresholds.low > config.risk.thresholds.medium) {
    throw new Error("Risk thresholds must be ordered.");
  }

  if (config.risk.thresholds.medium > config.risk.thresholds.high) {
    throw new Error("Risk thresholds must be ordered.");
  }

  if (config.risk.thresholds.high > config.risk.thresholds.critical) {
    throw new Error("Risk thresholds must be ordered.");
  }

  return config;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
