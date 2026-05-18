export const lifecycleScriptNames = new Set([
  "preinstall",
  "install",
  "postinstall",
  "prepublish",
  "prepublishOnly",
  "preprepare",
  "prepare",
  "postprepare",
  "prepack",
  "postpack",
  "publish",
  "postpublish",
  "prebuild",
  "build",
  "postbuild",
  "pretest",
  "test",
  "posttest",
  "prestart",
  "start",
  "poststart",
  "predev",
  "dev",
  "postdev",
  "preversion",
  "version",
  "postversion"
] as const);

export function isLifecycleScriptName(value: string): boolean {
  return lifecycleScriptNames.has(value as never);
}
