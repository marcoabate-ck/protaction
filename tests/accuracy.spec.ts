import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDefaultConfig } from "../src/config/defaults.js";
import { validatePartialConfig } from "../src/config/validate.js";
import { buildNpmPreviewPlan } from "../src/preview/npm-preview.js";

describe("preview accuracy levels", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults to basic accuracy", () => {
    expect(createDefaultConfig().preview.accuracy).toBe("basic");
    expect(() => validatePartialConfig({ preview: { accuracy: "advanced" } }, "fixture")).not.toThrow();
    expect(() => validatePartialConfig({ preview: { accuracy: "extreme" } }, "fixture")).toThrow(/preview\.accuracy/);
  });

  it("keeps basic accuracy offline", async () => {
    const cwd = createNpmFixture();
    const fetch = vi.spyOn(globalThis, "fetch");

    const plan = await buildNpmPreviewPlan({
      cwd,
      commandArgs: ["install"],
      actor: { kind: "human" },
      interactive: true
    });

    expect(plan.accuracy).toBe("basic");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses registry metadata in intermediate accuracy", async () => {
    const cwd = createNpmFixture({ accuracy: "intermediate" });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({
      name: "scripted",
      version: "1.0.0",
      scripts: {
        prepublishOnly: "node publish.js"
      },
      dist: {
        tarball: "https://registry.npmjs.org/scripted/-/scripted-1.0.0.tgz",
        integrity: "sha512-registry"
      }
    }));

    const plan = await buildNpmPreviewPlan({
      cwd,
      commandArgs: ["install", "scripted@1.0.0"],
      actor: { kind: "human" },
      interactive: true
    });

    expect(plan.accuracy).toBe("intermediate");
    expect(plan.scriptsAdded).toContainEqual(expect.objectContaining({
      packageName: "scripted",
      script: "prepublishOnly",
      source: "registry"
    }));
    expect(plan.risk.reasons.map((reason) => reason.id)).toContain("script.lifecycle.registry");
  });

  it("inspects tarballs in advanced accuracy", async () => {
    const tarball = createPackageTarball({
      name: "scripted",
      version: "1.0.1",
      scripts: {
        postpublish: "node after-publish.js"
      }
    });
    const integrity = `sha512-${createHash("sha512").update(tarball).digest("base64")}`;
    const cwd = createNpmFixture({
      accuracy: "advanced",
      integrity,
      tarballUrl: "https://registry.npmjs.org/scripted/-/scripted-1.0.1.tgz",
      version: "1.0.1"
    });
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({
        name: "scripted",
        version: "1.0.1",
        dist: {
          tarball: "https://registry.npmjs.org/scripted/-/scripted-1.0.1.tgz",
          integrity
        }
      }))
      .mockResolvedValueOnce(binaryResponse(tarball));

    const plan = await buildNpmPreviewPlan({
      cwd,
      commandArgs: ["install", "scripted@1.0.1"],
      actor: { kind: "human" },
      interactive: true
    });

    expect(plan.accuracy).toBe("advanced");
    expect(plan.scriptsAdded).toContainEqual(expect.objectContaining({
      packageName: "scripted",
      script: "postpublish",
      source: "tarball"
    }));
    expect(plan.risk.reasons.map((reason) => reason.id)).toContain("script.lifecycle.tarball");
  });
});

function createNpmFixture(options: {
  readonly accuracy?: "basic" | "intermediate" | "advanced";
  readonly integrity?: string;
  readonly tarballUrl?: string;
  readonly version?: string;
} = {}): string {
  const cwd = mkdtempSync(join(tmpdir(), "protaction-accuracy-"));
  const version = options.version ?? "1.0.0";
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ dependencies: { scripted: "^1.0.0" } }));
  writeFileSync(
    join(cwd, "package-lock.json"),
    JSON.stringify({
      lockfileVersion: 3,
      packages: {
        "": {
          dependencies: {
            scripted: "^1.0.0"
          }
        },
        "node_modules/scripted": {
          version,
          resolved: options.tarballUrl ?? `https://registry.npmjs.org/scripted/-/scripted-${version}.tgz`,
          integrity: options.integrity
        }
      }
    })
  );

  if (options.accuracy !== undefined) {
    writeFileSync(join(cwd, "protaction.config.json"), JSON.stringify({ preview: { accuracy: options.accuracy } }));
  }

  return cwd;
}

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body
  } as Response;
}

function binaryResponse(body: Buffer): Response {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)
  } as Response;
}

function createPackageTarball(packageJson: unknown): Buffer {
  const body = Buffer.from(`${JSON.stringify(packageJson)}\n`);
  const header = Buffer.alloc(512, 0);
  header.write("package/package.json", 0, "utf8");
  header.write("0000644\0", 100, "ascii");
  header.write("0000000\0", 108, "ascii");
  header.write("0000000\0", 116, "ascii");
  header.write(body.length.toString(8).padStart(11, "0") + "\0", 124, "ascii");
  header.write("00000000000\0", 136, "ascii");
  header.fill(" ", 148, 156);
  header.write("0", 156, "ascii");
  header.write("ustar\0", 257, "ascii");
  header.write("00", 263, "ascii");
  const checksum = [...header].reduce((sum, value) => sum + value, 0);
  header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
  const padding = Buffer.alloc(Math.ceil(body.length / 512) * 512 - body.length, 0);
  return gzipSync(Buffer.concat([header, body, padding, Buffer.alloc(1024, 0)]));
}
