import type {
  DependencyAddition,
  DependencyUpdate,
  LifecycleScriptChange,
  PreviewObservation,
  PreviewPlan,
  RegistryChange
} from "./types.js";

export function renderPreviewHuman(plan: PreviewPlan): string {
  return [
    "Protaction preview",
    `Command: ${plan.command.join(" ")}`,
    `Actor: ${renderActor(plan)}`,
    `Mode: ${plan.mode}`,
    `Accuracy: ${plan.accuracy}`,
    `Risk: ${plan.risk.label} (${plan.risk.displayScore})`,
    "",
    "New direct dependencies:",
    ...renderDependencyAdditions(plan.newDirectDependencies, "+"),
    "",
    "New transitive dependencies:",
    ...renderDependencyAdditions(plan.newTransitiveDependencies, "+"),
    "",
    "Updated packages:",
    ...renderDependencyUpdates(plan.updatedPackages),
    "",
    "Removed packages:",
    ...renderDependencyAdditions(plan.removedPackages, "-"),
    "",
    "Registry changes:",
    ...renderRegistryChanges(plan.registryChanges),
    "",
    "Dependency graph:",
    renderGraph(plan),
    "",
    "Scripts added:",
    ...renderScripts(plan.scriptsAdded, "+"),
    "",
    "Executable lifecycle scripts:",
    ...renderScripts(plan.executableLifecycleScripts, "!"),
    "",
    "Scripts removed:",
    ...renderScripts(plan.scriptsRemoved, "-"),
    "",
    "Scripts updated:",
    ...renderScripts(plan.scriptsUpdated, "~"),
    "",
    "Decision required:",
    ...renderScripts(plan.decisionRequired, "!"),
    "",
    "Baseline observations:",
    ...renderBaselineObservations(plan.baselineObservations),
    "",
    "Risk reasons:",
    ...renderRiskReasons(plan),
    "",
    "Agent policy:",
    ...renderAgentPolicy(plan),
    "",
    "Policy decision:",
    `! ${plan.policy.decision}`,
    `! required action: ${plan.requiredAction}`,
    "",
    "Suggested policy snippets:",
    ...renderSuggestedPolicySnippets(plan),
    "",
    "Limitations:",
    ...renderList(plan.limitations, "! "),
    "",
    `Risk: ${plan.risk.label} (${plan.risk.displayScore})`
  ].join("\n");
}

export function renderPreviewJson(plan: PreviewPlan): string {
  return `${JSON.stringify(plan, null, 2)}\n`;
}

function renderActor(plan: PreviewPlan): string {
  if (plan.actor.kind === "agent") {
    return plan.actor.id ?? "agent";
  }

  return plan.actor.kind;
}

function renderDependencyAdditions(items: readonly DependencyAddition[], marker: "+" | "-"): readonly string[] {
  if (items.length === 0) {
    return ["  none"];
  }

  return items.map((item) => `${marker} ${item.name}@${item.version}`);
}

function renderDependencyUpdates(items: readonly DependencyUpdate[]): readonly string[] {
  if (items.length === 0) {
    return ["  none"];
  }

  return items.map((item) => `~ ${item.name} ${item.from} -> ${item.to}`);
}

function renderRegistryChanges(items: readonly RegistryChange[]): readonly string[] {
  if (items.length === 0) {
    return ["  none"];
  }

  return items.map((item) => `! ${item.packageName} registry ${item.from} -> ${item.to}`);
}

function renderGraph(plan: PreviewPlan): string {
  const graph = plan.dependencyGraph;
  const label = graph.anomalous ? "anomalous growth" : "normal";
  const marker = graph.anomalous ? "!" : " ";
  return `${marker} total packages ${graph.before} -> ${graph.after} (+${graph.added}, +${graph.percent}%) ${label}`;
}

function renderScripts(items: readonly LifecycleScriptChange[], marker: "+" | "-" | "~" | "!"): readonly string[] {
  if (items.length === 0) {
    return ["  none"];
  }

  return items.map((item) =>
    `${marker} ${item.packageName}@${item.version} ${item.script}  ${item.command}       ${item.status}${renderScriptSource(item)}`
  );
}

function renderScriptSource(item: LifecycleScriptChange): string {
  return item.source === undefined ? "" : ` (${item.source})`;
}

function renderBaselineObservations(items: readonly PreviewObservation[]): readonly string[] {
  if (items.length === 0) {
    return ["  none"];
  }

  return items.map((item) => `! ${item.kind} ${item.packageName}${renderVersion(item)}${renderWorkspace(item)}  ${item.evidence}`);
}

function renderVersion(item: PreviewObservation): string {
  return item.version === undefined ? "" : `@${item.version}`;
}

function renderWorkspace(item: PreviewObservation): string {
  return item.workspace === undefined ? "" : ` [${item.workspace}]`;
}

function renderRiskReasons(plan: PreviewPlan): readonly string[] {
  if (plan.risk.reasons.length === 0) {
    return ["  none"];
  }

  return plan.risk.reasons.map((item) => `+${item.points} ${item.id}  ${item.evidence}`);
}

function renderAgentPolicy(plan: PreviewPlan): readonly string[] {
  if (plan.policy.agentPolicyName === null) {
    return ["  none"];
  }

  const reasons = plan.policy.reasons
    .filter((reason) => reason.id.startsWith("policy.agent."))
    .map((reason) => `! ${plan.policy.agentPolicyName} ${reason.message}`);

  return reasons.length === 0 ? ["  none"] : reasons;
}

function renderSuggestedPolicySnippets(plan: PreviewPlan): readonly string[] {
  const scripts = plan.decisionRequired.filter((item) => item.status !== "allowed by policy");
  if (scripts.length === 0) {
    return ["  none"];
  }

  return scripts.map((item) =>
    `  scripts.allow: { package: "${item.packageName}", version: "${item.version}", script: "${item.script}", reason: "reviewed" }`
  );
}

function renderList(items: readonly string[], prefix: string): readonly string[] {
  if (items.length === 0) {
    return ["  none"];
  }

  return items.map((item) => `${prefix}${item}`);
}
