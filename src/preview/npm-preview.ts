import { classifyNpmCommand } from "../package-managers/npm/classify.js";
import type { PolicyActor } from "../policy/types.js";
import type { PreviewPlan } from "./types.js";
import { buildStaticPackageManagerPreviewPlan } from "./static-preview.js";

export interface BuildNpmPreviewOptions {
  readonly cwd: string;
  readonly commandArgs: readonly string[];
  readonly actor: PolicyActor;
  readonly ci?: boolean;
  readonly interactive?: boolean;
  readonly homeDir?: string;
  readonly allowExecutableConfig?: boolean;
}

export async function buildNpmPreviewPlan(options: BuildNpmPreviewOptions): Promise<PreviewPlan> {
  return buildStaticPackageManagerPreviewPlan({
    ...options,
    packageManager: "npm",
    classification: classifyNpmCommand(options.commandArgs)
  });
}
