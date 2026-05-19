import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createDefaultConfig } from "../src/config/defaults.js";
import { loadConfig } from "../src/config/loader.js";
import { serializeConfig } from "../src/config/serialize.js";

describe("configuration", () => {
  it("creates conservative defaults", () => {
    const config = createDefaultConfig();

    expect(config.mode).toBe("warn");
    expect(config.packageManagers.pnpm.enabled).toBe(true);
    expect(config.preview.failClosed).toBe(true);
    expect(config.preview.blockOnNewLifecycleScripts).toBe(true);
    expect(config.preview.trustedRegistries).toEqual(["https://registry.npmjs.org"]);
    expect(config.preview.allowPrivateRegistryNetworks).toBe(false);
    expect(config.preview.allowedRegistryHosts).toEqual([]);
    expect(config.audit).toMatchObject({
      enabled: true,
      retentionDays: 90,
      detail: "summary"
    });
    expect(config.agents.default.mode).toBe("strict");
    expect(config.agents.default.requireHumanReviewForLifecycleScripts).toBe(true);
  });

  it("loads JSON and YAML with project precedence over user config", async () => {
    const root = createTempDir();
    const home = join(root, "home");
    const project = join(root, "project");
    mkdirSync(join(home, ".config", "protaction"), { recursive: true });
    mkdirSync(project, { recursive: true });

    writeFileSync(
      join(home, ".config", "protaction", "config.json"),
      JSON.stringify({ mode: "monitor", detect: { blockSeverity: "critical" } })
    );
    writeFileSync(join(project, "protaction.config.yaml"), "mode: strict\ndetect:\n  enabled: false\n");

    const loaded = await loadConfig({ cwd: project, homeDir: home });

    expect(loaded.config.mode).toBe("strict");
    expect(loaded.config.detect.enabled).toBe(false);
    expect(loaded.config.detect.blockSeverity).toBe("critical");
    expect(loaded.sources.map((source) => source.level)).toEqual(["user", "project"]);
  });

  it("skips executable project config unless explicitly allowed", async () => {
    const root = createTempDir();
    writeFileSync(join(root, "protaction.config.js"), "export default { mode: 'strict' };\n");

    const skipped = await loadConfig({ cwd: root, homeDir: join(root, "home") });
    expect(skipped.config.mode).toBe("warn");
    expect(skipped.skippedExecutableSources).toHaveLength(1);

    const loaded = await loadConfig({
      cwd: root,
      homeDir: join(root, "home"),
      allowExecutableConfig: true
    });
    expect(loaded.config.mode).toBe("strict");
    expect(loaded.skippedExecutableSources).toHaveLength(0);
  });

  it("fails clearly when TypeScript config loading is explicitly requested", async () => {
    const root = createTempDir();
    writeFileSync(join(root, "protaction.config.ts"), "export default { mode: 'strict' };\n");

    await expect(loadConfig({
      cwd: root,
      homeDir: join(root, "home"),
      allowExecutableConfig: true
    })).rejects.toThrow(/TypeScript config loading is not supported/);
  });

  it("serializes config as data-only YAML", () => {
    const output = serializeConfig(createDefaultConfig(), "yaml");

    expect(output).toContain("schemaVersion: 1");
    expect(output).toContain("mode: warn");
    expect(output).not.toContain("export default");
  });
});

function createTempDir(): string {
  return mkdtempSync(join(tmpdir(), "protaction-config-"));
}
