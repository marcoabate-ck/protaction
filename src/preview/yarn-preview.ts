import { classifyYarnCommand } from "../package-managers/yarn/classify.js";
import type { PolicyActor } from "../policy/types.js";
import type { PreviewPlan } from "./types.js";
import { buildStaticPackageManagerPreviewPlan } from "./static-preview.js";

export interface BuildYarnPreviewOptions {
  readonly cwd: string;
  readonly commandArgs: readonly string[];
  readonly actor: PolicyActor;
  readonly ci?: boolean;
  readonly interactive?: boolean;
  readonly homeDir?: string;
  readonly allowExecutableConfig?: boolean;
}

export async function buildYarnPreviewPlan(options: BuildYarnPreviewOptions): Promise<PreviewPlan> {
  return buildStaticPackageManagerPreviewPlan({
    ...options,
    packageManager: "yarn",
    classification: classifyYarnCommand(options.commandArgs)
  });
}
