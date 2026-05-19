import readline from "node:readline/promises";
import { homedir } from "node:os";

export interface CliContext {
  readonly cwd: string;
  readonly homeDir?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly prompt?: (question: string) => Promise<string>;
  readonly isInteractive: boolean;
}

export function createProcessCliContext(): CliContext {
  return {
    cwd: process.cwd(),
    homeDir: homedir(),
    env: process.env,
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
