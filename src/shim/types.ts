import type { PackageManagerName } from "../config/types.js";

export type ShimState = "active" | "inactive" | "not installed";

export interface ShimPaths {
  readonly homeDir: string;
  readonly shimDir: string;
}

export interface RealBinaryResolution {
  readonly packageManager: PackageManagerName;
  readonly resolvedPath: string | null;
  readonly recursionRisk: boolean;
  readonly error: string | null;
}

export interface ShimStatus {
  readonly packageManager: PackageManagerName;
  readonly state: ShimState;
  readonly shimPath: string;
  readonly shimDir: string;
  readonly realBinaryPath: string | null;
  readonly recursionRisk: boolean;
  readonly detail: string;
}

export interface ShimOperationResult {
  readonly packageManager: PackageManagerName;
  readonly status: ShimStatus;
  readonly message: string;
}
