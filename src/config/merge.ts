import type { PartialProtactionConfig, ProtactionConfig } from "./types.js";

type JsonObject = { readonly [key: string]: JsonValue };
type JsonValue = JsonObject | readonly JsonValue[] | string | number | boolean | null | undefined;

export function mergeConfig(
  base: ProtactionConfig,
  override: PartialProtactionConfig | undefined
): ProtactionConfig {
  if (override === undefined) {
    return base;
  }

  return mergeObjects(base as unknown as JsonObject, override as unknown as JsonObject) as unknown as ProtactionConfig;
}

function mergeObjects(base: JsonObject, override: JsonObject): JsonObject {
  const merged: Record<string, JsonValue> = { ...base };

  for (const [key, overrideValue] of Object.entries(override)) {
    if (overrideValue === undefined) {
      continue;
    }

    const baseValue = merged[key];
    if (isPlainObject(baseValue) && isPlainObject(overrideValue)) {
      merged[key] = mergeObjects(baseValue, overrideValue);
    } else {
      merged[key] = overrideValue;
    }
  }

  return merged;
}

function isPlainObject(value: JsonValue): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
