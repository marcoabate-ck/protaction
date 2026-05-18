import { stringify } from "yaml";
import type { ConfigFormat, ProtactionConfig } from "./types.js";

export function serializeConfig(config: ProtactionConfig, format: ConfigFormat): string {
  if (format === "json") {
    return `${JSON.stringify(config, null, 2)}\n`;
  }

  if (format === "yaml") {
    return stringify(config);
  }

  const rendered = JSON.stringify(config, null, 2);
  if (format === "ts") {
    return [
      'import { defineConfig } from "protaction";',
      "",
      `export default defineConfig(${rendered});`,
      ""
    ].join("\n");
  }

  return [`export default ${rendered};`, ""].join("\n");
}

export function configFileName(format: ConfigFormat): string {
  if (format === "yaml") {
    return "protaction.config.yaml";
  }

  return `protaction.config.${format}`;
}
