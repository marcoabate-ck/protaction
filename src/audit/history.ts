import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { ProtactionConfig } from "../config/types.js";
import type { DetectionScanResult } from "../detection/types.js";
import type { RuntimeDecision } from "../decision/types.js";
import type { PreviewPlan } from "../preview/types.js";

export type AuditEventKind = "preview" | "detect" | "decision";

export interface AuditSummaryEvent {
  readonly eventType: "analysis.summary";
  readonly kind: AuditEventKind;
  readonly timestamp: string;
  readonly command?: readonly string[];
  readonly packageManager?: string;
  readonly actor?: {
    readonly kind: string;
    readonly id?: string;
  };
  readonly risk?: {
    readonly label: string;
    readonly score: number;
  };
  readonly policyDecision?: string;
  readonly requiredAction?: string;
  readonly runtimeAction?: string;
  readonly reasonIds: readonly string[];
  readonly counts: Readonly<Record<string, number>>;
  readonly accuracy?: string;
  readonly degraded?: boolean;
}

export interface HistoryReadOptions {
  readonly homeDir?: string;
  readonly limit?: number;
}

export function recordPreviewHistory(config: ProtactionConfig, homeDir: string | undefined, plan: PreviewPlan): void {
  recordHistoryEvent(config, homeDir, previewEvent(plan));
}

export function recordDetectHistory(config: ProtactionConfig, homeDir: string | undefined, result: DetectionScanResult, blocked: boolean): void {
  recordHistoryEvent(config, homeDir, detectEvent(result, blocked));
}

export function recordDecisionHistory(config: ProtactionConfig, homeDir: string | undefined, decision: RuntimeDecision): void {
  recordHistoryEvent(config, homeDir, decisionEvent(decision));
}

export function readHistory(config: ProtactionConfig, options: HistoryReadOptions = {}): readonly AuditSummaryEvent[] {
  const path = historyPath(config, options.homeDir);
  if (!existsSync(path)) {
    return [];
  }

  const events = readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as AuditSummaryEvent];
      } catch {
        return [];
      }
    })
    .sort((left, right) => right.timestamp.localeCompare(left.timestamp));

  return options.limit === undefined ? events : events.slice(0, options.limit);
}

export function clearHistory(config: ProtactionConfig, homeDir: string | undefined): void {
  const path = historyPath(config, homeDir);
  if (existsSync(path)) {
    rmSync(path);
  }
}

export function historyPath(config: ProtactionConfig, homeDir: string | undefined): string {
  if (config.audit.path !== undefined) {
    return resolve(config.audit.path);
  }

  return join(homeDir ?? process.env.HOME ?? ".", ".config", "protaction", "history.ndjson");
}

function recordHistoryEvent(config: ProtactionConfig, homeDir: string | undefined, event: AuditSummaryEvent): void {
  if (!config.audit.enabled) {
    return;
  }

  if (config.audit.path === undefined && homeDir === undefined) {
    return;
  }

  const path = historyPath(config, homeDir);
  mkdirSync(dirname(path), { recursive: true });
  const retained = pruneEvents(readHistory(config, { homeDir }), config.audit.retentionDays);
  writeFileSync(path, [...retained, event].map((item) => `${JSON.stringify(item)}\n`).join(""));
}

function pruneEvents(events: readonly AuditSummaryEvent[], retentionDays: number): readonly AuditSummaryEvent[] {
  if (retentionDays === 0) {
    return [];
  }

  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  return events
    .filter((event) => Date.parse(event.timestamp) >= cutoff)
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp));
}

function previewEvent(plan: PreviewPlan): AuditSummaryEvent {
  return {
    eventType: "analysis.summary",
    kind: "preview",
    timestamp: new Date().toISOString(),
    command: redactCommand(plan.command),
    packageManager: plan.packageManager,
    actor: actorSummary(plan.actor),
    risk: {
      label: plan.risk.label,
      score: plan.risk.displayScore
    },
    policyDecision: plan.policy.decision,
    requiredAction: plan.requiredAction,
    reasonIds: plan.risk.reasons.map((reason) => reason.id),
    counts: {
      newDirectDependencies: plan.newDirectDependencies.length,
      newTransitiveDependencies: plan.newTransitiveDependencies.length,
      registryChanges: plan.registryChanges.length,
      scriptsAdded: plan.scriptsAdded.length,
      executableLifecycleScripts: plan.executableLifecycleScripts.length,
      baselineObservations: plan.baselineObservations.length,
      limitations: plan.limitations.length
    },
    accuracy: plan.accuracy,
    degraded: plan.inspection.degraded
  };
}

function detectEvent(result: DetectionScanResult, blocked: boolean): AuditSummaryEvent {
  return {
    eventType: "analysis.summary",
    kind: "detect",
    timestamp: new Date().toISOString(),
    reasonIds: [...new Set(result.findings.map((finding) => finding.ruleId))],
    policyDecision: blocked ? "block" : "allow",
    requiredAction: blocked ? "blocked" : "none",
    counts: {
      filesScanned: result.filesScanned.length,
      filesSkipped: result.filesSkipped.length,
      findings: result.findings.length,
      critical: result.findings.filter((finding) => finding.severity === "critical").length,
      high: result.findings.filter((finding) => finding.severity === "high").length,
      medium: result.findings.filter((finding) => finding.severity === "medium").length,
      low: result.findings.filter((finding) => finding.severity === "low").length
    }
  };
}

function decisionEvent(decision: RuntimeDecision): AuditSummaryEvent {
  return {
    eventType: "analysis.summary",
    kind: "decision",
    timestamp: new Date().toISOString(),
    command: redactCommand(decision.auditEvent.command),
    actor: actorSummary(decision.auditEvent.actor),
    risk: decision.auditEvent.risk,
    policyDecision: decision.auditEvent.policyDecision,
    runtimeAction: decision.auditEvent.runtimeAction,
    requiredAction: decision.requiredAction,
    reasonIds: decision.reasonIds,
    counts: {
      reasons: decision.reasonIds.length
    }
  };
}

function actorSummary(actor: PreviewPlan["actor"]): AuditSummaryEvent["actor"] {
  return "id" in actor && actor.id !== undefined ? { kind: actor.kind, id: actor.id } : { kind: actor.kind };
}

function redactCommand(command: readonly string[]): readonly string[] {
  return command.map((part) => part.replace(/\/\/([^:@/\s]+):([^@/\s]+)@/gu, "//<redacted>@"));
}
