import type { DetectionSeverity } from "../config/types.js";
import type { DetectionConfidence, DetectionFinding } from "../detection/types.js";

export interface DetectionRule {
  readonly id: string;
  readonly severity: DetectionSeverity;
  readonly confidence: DetectionConfidence;
  readonly pattern: RegExp;
  readonly filePattern?: RegExp;
  readonly summary: string;
  readonly recommendation: string;
}

export const detectionRules: readonly DetectionRule[] = [
  {
    id: "js.dynamic-execution.eval",
    severity: "high",
    confidence: "high",
    pattern: /\beval\s*\(/,
    summary: "JavaScript code uses eval for dynamic execution.",
    recommendation: "Inspect the evaluated string before running project scripts."
  },
  {
    id: "js.dynamic-execution.function-constructor",
    severity: "high",
    confidence: "medium",
    pattern: /\bnew\s+Function\s*\(|\bFunction\s*\(/,
    summary: "JavaScript code constructs executable code from strings.",
    recommendation: "Review the generated code path before running dev or build commands."
  },
  {
    id: "js.process.child-process",
    severity: "high",
    confidence: "high",
    pattern: /child_process|execSync\s*\(|exec\s*\(|spawnSync\s*\(|spawn\s*\(/,
    summary: "Code can execute child processes or shell commands.",
    recommendation: "Verify why shell execution is needed and whether inputs are trusted."
  },
  {
    id: "js.obfuscation.encoded-payload",
    severity: "high",
    confidence: "medium",
    pattern: /(?:Buffer\.from\s*\([^)]*base64|atob\s*\(|[A-Za-z0-9+/]{120,}={0,2})/,
    summary: "File contains signs of an encoded payload.",
    recommendation: "Decode and inspect the payload before running any project command."
  },
  {
    id: "js.network.exfiltration-signal",
    severity: "medium",
    confidence: "medium",
    pattern: /fetch\s*\(|https?\.request\s*\(|axios\s*\(|curl\s+/,
    summary: "Code contains outbound network call signals.",
    recommendation: "Confirm the destination and data being sent before execution."
  },
  {
    id: "js.filesystem.credential-access",
    severity: "critical",
    confidence: "high",
    pattern: /\.ssh|\.npmrc|AWS_SECRET_ACCESS_KEY|GOOGLE_APPLICATION_CREDENTIALS|process\.env\.(?:NPM_TOKEN|GITHUB_TOKEN|AWS_)/,
    summary: "Code references credential files or sensitive environment variables.",
    recommendation: "Inspect the access path and avoid running scripts until reviewed."
  },
  {
    id: "shell.remote-pipe",
    severity: "critical",
    confidence: "high",
    pattern: /curl\s+[^|]+[|]\s*(?:sh|bash)|wget\s+[^|]+[|]\s*(?:sh|bash)/,
    summary: "Shell command downloads remote content and pipes it to a shell.",
    recommendation: "Do not run this command without manually reviewing the downloaded content."
  },
  {
    id: "package-script.command-chain",
    severity: "medium",
    confidence: "medium",
    filePattern: /(^|\/)package\.json$/,
    pattern: /"[^"]+"\s*:\s*"[^"]*(?:&&|;|\|\|)[^"]*"/,
    summary: "Package script chains multiple shell commands.",
    recommendation: "Inspect the full script chain before running package scripts."
  }
];

export function findingFromRule(rule: DetectionRule, file: string, content: string, match: RegExpMatchArray): DetectionFinding {
  const index = match.index ?? 0;
  const location = locationForIndex(content, index);

  return {
    ruleId: rule.id,
    severity: rule.severity,
    confidence: rule.confidence,
    file,
    location,
    summary: rule.summary,
    evidence: excerpt(content, index),
    recommendation: rule.recommendation
  };
}

function locationForIndex(content: string, index: number): { readonly line: number; readonly column: number } {
  const before = content.slice(0, index);
  const lines = before.split("\n");

  return {
    line: lines.length,
    column: (lines.at(-1)?.length ?? 0) + 1
  };
}

function excerpt(content: string, index: number): string {
  return content.slice(Math.max(0, index - 40), Math.min(content.length, index + 120)).replace(/\s+/g, " ").trim();
}
