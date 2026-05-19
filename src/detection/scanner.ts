import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { detectionRules, findingFromRule } from "../rules/detection-rules.js";
import { inventoryFiles } from "./inventory.js";
import type { DetectionFinding, DetectionScanOptions, DetectionScanResult } from "./types.js";

export function scanProject(options: DetectionScanOptions): DetectionScanResult {
  const inventory = inventoryFiles(options.rootPath, options.include, options.exclude);
  const findings: DetectionFinding[] = [];

  for (const filePath of inventory.files) {
    const relativePath = relative(options.rootPath, filePath);
    const content = readFileSync(filePath, "utf8");

    for (const rule of detectionRules) {
      if (rule.filePattern !== undefined && !rule.filePattern.test(relativePath)) {
        continue;
      }

      for (const match of collectMatches(content, rule.pattern)) {
        findings.push(findingFromRule(rule, relativePath, content, match));
      }
    }
  }

  return {
    rootPath: options.rootPath,
    filesScanned: inventory.files.map((filePath) => relative(options.rootPath, filePath)),
    filesSkipped: inventory.skipped,
    findings: findings.sort((left, right) => {
      const severityOrder = severityRank(right.severity) - severityRank(left.severity);
      if (severityOrder !== 0) {
        return severityOrder;
      }

      return `${left.file}:${left.ruleId}`.localeCompare(`${right.file}:${right.ruleId}`);
    })
  };
}

function collectMatches(content: string, pattern: RegExp): readonly RegExpMatchArray[] {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const globalPattern = new RegExp(pattern.source, flags);
  const matches: RegExpMatchArray[] = [];
  const maxMatchesPerRulePerFile = 50;

  for (const match of content.matchAll(globalPattern)) {
    matches.push(match);
    if (matches.length >= maxMatchesPerRulePerFile) {
      break;
    }
  }

  return matches;
}

function severityRank(severity: DetectionFinding["severity"]): number {
  return {
    low: 0,
    medium: 1,
    high: 2,
    critical: 3
  }[severity];
}
