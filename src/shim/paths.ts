import { join } from "node:path";
import type { ShimPaths } from "./types.js";

export function getShimPaths(homeDir: string): ShimPaths {
  return {
    homeDir,
    shimDir: join(homeDir, ".protaction", "shims")
  };
}

export function getShimPath(homeDir: string, packageManager: string): string {
  return join(getShimPaths(homeDir).shimDir, packageManager);
}
