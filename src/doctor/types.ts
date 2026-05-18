import type { PackageManagerName } from "../config/types.js";

export type ToolStatus = "detected" | "missing";
export type ShimStatus = "active" | "inactive" | "not installed";

export interface DoctorPackageManagerReport {
  readonly name: PackageManagerName;
  readonly status: ToolStatus;
  readonly resolvedPath?: string;
  readonly realPath?: string;
}

export interface DoctorShimReport {
  readonly name: PackageManagerName;
  readonly status: ShimStatus;
  readonly path: string;
  readonly realPath?: string;
  readonly recursionRisk: boolean;
  readonly detail: string;
}

export interface DoctorConfigReport {
  readonly project: string | null;
  readonly user: string | null;
  readonly mode: string;
  readonly accuracy: string;
  readonly policy: string;
  readonly skippedExecutableConfigs: readonly string[];
}

export interface DoctorEnvironmentReport {
  readonly path: {
    readonly status: "ok" | "warning";
    readonly entries: readonly string[];
    readonly problems: readonly string[];
  };
  readonly corepack: "detected" | "not detected";
  readonly nvm: "detected" | "not detected";
  readonly mise: "detected" | "not detected";
  readonly asdf: "detected" | "not detected";
  readonly volta: "detected" | "not detected";
}

export interface DoctorReport {
  readonly packageManagers: readonly DoctorPackageManagerReport[];
  readonly shims: readonly DoctorShimReport[];
  readonly configuration: DoctorConfigReport;
  readonly environment: DoctorEnvironmentReport;
  readonly problems: readonly string[];
  readonly recommendations: readonly string[];
}
