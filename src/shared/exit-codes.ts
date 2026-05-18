export const ExitCodes = {
  success: 0,
  failure: 1,
  usage: 2,
  internalError: 70
} as const;

export type ExitCode = (typeof ExitCodes)[keyof typeof ExitCodes];
