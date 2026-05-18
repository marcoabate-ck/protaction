export { runCli, type CliResult } from "./cli/router.js";
export { createDefaultConfig } from "./config/defaults.js";
export { defineConfig } from "./config/define-config.js";
export { loadConfig } from "./config/loader.js";
export { serializeConfig } from "./config/serialize.js";
export type { ConfigFormat, ProtactionConfig } from "./config/types.js";
export { createDoctorReport } from "./doctor/doctor.js";
export type { DoctorReport } from "./doctor/types.js";
export { ExitCodes, type ExitCode } from "./shared/exit-codes.js";
