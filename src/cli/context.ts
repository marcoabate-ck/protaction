import readline from "node:readline/promises";

export interface CliContext {
  readonly cwd: string;
  readonly homeDir?: string;
  readonly prompt?: (question: string) => Promise<string>;
  readonly isInteractive: boolean;
}

export function createProcessCliContext(): CliContext {
  return {
    cwd: process.cwd(),
    isInteractive: process.stdin.isTTY === true && process.stdout.isTTY === true,
    prompt: async (question: string): Promise<string> => {
      const interfaceHandle = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });

      try {
        return await interfaceHandle.question(question);
      } finally {
        interfaceHandle.close();
      }
    }
  };
}
