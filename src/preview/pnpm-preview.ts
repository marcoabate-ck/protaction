import { classifyPnpmCommand } from "../package-managers/pnpm/classify.js";
import type { PolicyActor } from "../policy/types.js";
import type { PreviewPlan } from "./types.js";
import { buildStaticPackageManagerPreviewPlan } from "./static-preview.js";

export interface BuildPnpmPreviewOptions {
  readonly cwd: string;
  readonly commandArgs: readonly string[];
  readonly actor: PolicyActor;
  readonly ci?: boolean;
  readonly interactive?: boolean;
  readonly homeDir?: string;
  readonly allowExecutableConfig?: boolean;
}

export async function buildPnpmPreviewPlan(options: BuildPnpmPreviewOptions): Promise<PreviewPlan> {
  return buildStaticPackageManagerPreviewPlan({
    ...options,
    packageManager: "pnpm",
    classification: classifyPnpmCommand(options.commandArgs)
  });
}
