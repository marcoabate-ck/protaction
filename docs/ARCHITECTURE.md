# Protaction Architecture

## Overview

Protaction is a Node.js/TypeScript CLI that protects package manager commands and local codebases. Its architecture should separate command parsing, package manager inspection, dependency/lifecycle analysis, codebase detection, shim management, configuration loading, policy decisions, terminal output, and controlled execution.

The central boundary is execution. `preview` must never run lifecycle scripts or execute the wrapped package manager command. `detect` must never execute project code while scanning.

## High-Level Flow

```text
CLI command
  -> command parser
  -> package manager adapter selection
  -> project context discovery
  -> preview plan construction
  -> dependency and lifecycle analysis
  -> policy evaluation
  -> output rendering
  -> user or CI decision
  -> optional controlled execution by the shim guard runtime
```

## Init Flow

```text
CLI command
  -> command parser
  -> project context discovery
  -> existing config detection
  -> wizard or default selection
  -> config model construction
  -> validation
  -> summary output
  -> explicit write confirmation
  -> config file write
```

## Doctor Flow

```text
CLI command
  -> command parser
  -> environment inventory
  -> package manager discovery
  -> real binary resolution
  -> shim status detection
  -> config discovery
  -> policy summary
  -> version manager and Corepack checks
  -> problem classification
  -> output rendering
```

## Detect Flow

```text
CLI command
  -> command parser
  -> project context discovery
  -> file inventory
  -> deterministic rule scanning
  -> finding normalization
  -> optional AI-assisted enrichment
  -> policy evaluation
  -> output rendering
  -> exit code
```

## Shim Flow

```text
package manager command
  -> Protaction shim
  -> guard runtime
  -> real package manager resolver
  -> config loading
  -> command classification
  -> preview and/or detect policy
  -> user or CI decision
  -> real package manager execution
```

## Suggested Modules

### `src/cli`

Owns argument parsing, command routing, process exit codes, and terminal interaction boundaries.

`init` lives at the CLI boundary and should orchestrate prompts, default generation, validation, and config file writing.

`doctor` lives at the CLI boundary and should orchestrate environment inspection without mutating the user's machine.

### `src/package-managers`

Contains adapters for npm, pnpm, and yarn. Adapters should expose a common interface for command classification, safe preview support, metadata discovery, and approved execution.

Package manager-specific details must stay here.

### `src/shim`

Owns shim installation, status, removal, and real package manager binary resolution.

Key responsibilities:

- create Protaction-managed shim executables
- report shim status and PATH activation
- remove only Protaction-managed shim files
- resolve the real package manager while skipping Protaction shim paths
- prevent recursive shim execution
- delegate intercepted commands to the guard runtime

Shim status and real binary resolution should be reusable by `doctor`.

### `src/doctor`

Owns diagnostics for package manager resolution, active shims, configuration, policy, and local tooling conflicts.

Key responsibilities:

- detect npm, pnpm, and yarn
- report real package manager binary paths
- report active and inactive Protaction shims
- detect PATH ordering issues
- summarize project and user/global configuration
- summarize active policy and operating mode
- detect Corepack routing
- detect nvm, mise, asdf, and Volta signals
- classify environment problems
- provide safe recommendations without mutating the environment

### `src/analysis`

Builds the dependency and lifecycle model from manifests, lockfiles, dry-run data, package metadata, and adapter-provided information.

Key responsibilities:

- dependency graph reconstruction
- package delta detection
- lifecycle script detection
- script command comparison
- confidence and limitation reporting

### `src/detection`

Scans the local codebase for suspicious scripts, obfuscated code, and hidden execution paths without executing project code.

Key responsibilities:

- file inventory and scanner scope selection
- package script inspection
- JavaScript/TypeScript source inspection
- common config file inspection, including build and styling tools
- suspicious pattern detection
- finding normalization
- severity and confidence assignment

### `src/rules`

Contains deterministic detection rules and rule metadata. Rules should be typed, testable, explainable, and individually disableable by policy when that feature exists.

Initial rule families should cover:

- obfuscation indicators
- encoded payloads
- dynamic code execution
- process and shell execution
- suspicious network access
- filesystem mutation in config files
- unexpected behavior in package scripts

### `src/ai-analysis`

Reserved for optional future AI-assisted finding explanation or triage. AI analysis must consume normalized local findings or bounded source snippets and must not be required for the baseline scanner.

This module should be designed as a provider boundary so local deterministic detection can remain fast, private, and available offline.

### `src/policy`

Evaluates whether the previewed operation or detection findings should be allowed, blocked, or require user confirmation.

Policy should support:

- local interactive decisions
- project configuration
- CI non-interactive mode
- package/script allowlists and blocklists
- detection rule severity thresholds
- operating mode: monitor, warn, strict
- package freshness policy
- deterministic risk scoring thresholds and reason weights
- actor and AI-agent-specific policy resolution
- ignored files or rules with explicit justification

### `src/execution`

Runs the approved package manager command. This module must be reachable only after policy and decision gates have completed.

### `src/output`

Renders human-readable terminal output and future machine-readable formats. Output should be deterministic in CI.

Key responsibilities:

- render dependency diffs grouped by direct and transitive dependencies
- render lifecycle script diffs with status labels
- apply color as an optional secondary signal
- preserve meaning when color is disabled
- render interactive decision prompts for local workflows
- render deterministic summaries for CI

### `src/config`

Loads project and user configuration. Configuration precedence should be explicit before implementation.

Also owns default config generation and config serialization for `protaction init`.

Supported project formats:

- `protaction.config.ts`
- `protaction.config.js`
- `protaction.config.json`
- `protaction.config.yaml`
- `protaction.config.yml`

JSON and YAML are data-only. TS/JS config is executable and must be loaded intentionally, with special care during security-sensitive flows.

Init should prefer data-only YAML or JSON for default generation unless the user explicitly chooses TS/JS.

### `src/audit`

Records decisions and analysis summaries when enabled. This is useful for enterprise and CI workflows.

Audit history is local, append-only NDJSON by default, and summary-only. It records analysis trend data such as risk scores, reason ids, counts, decisions, accuracy, and degradation state without persisting script bodies, full environments, tokens, or credential-bearing URLs.

## Core Domain Concepts

### Wrapped Command

The package manager command requested by the user, such as `npm install`, `pnpm add left-pad`, or `yarn install`.

### Preview Plan

A safe representation of what Protaction believes the wrapped command may do. It must include confidence and known limitations.

The preview plan should explicitly model:

- new direct dependencies
- new transitive dependencies
- updated packages
- removed packages
- registry changes when a true operation-level before/after comparison is available for an existing requested package
- dependency graph size changes and anomalous growth indicators
- added lifecycle scripts
- removed lifecycle scripts
- updated lifecycle scripts
- numeric risk score
- deterministic risk reasons

### Risk Score

A deterministic numeric score with stable reason ids and point contributions. The display score should be capped at 100 by default, while machine-readable output may retain the raw score.

### Operating Mode

Controls how policy reacts to risk:

- `monitor`: record and report, but do not block
- `warn`: ask for confirmation when thresholds are met in local interactive mode
- `strict`: block automatically when thresholds are met

CI is never interactive. In CI, `warn` thresholds produce failure instead of a confirmation prompt.

### Actor

The identity running the package manager operation. Examples include:

- human local user
- CI
- `codex`
- `claudeCode`
- another AI coding agent

Actor identity should influence policy. Unknown AI agents should use the configured `agents.default` policy.

### Agent Policy

An agent-specific policy profile that can require human review before an AI coding agent adds dependencies, permits lifecycle scripts, or exceeds configured risk thresholds.

Agent policy should compose with global policy. The stricter result should win when rules conflict.

### Lifecycle Impact

The set of package scripts that may run as a result of the wrapped command, especially `preinstall`, `install`, `postinstall`, `prepare`, and package manager-specific hooks.

Lifecycle impact should distinguish newly introduced scripts, removed scripts, changed script commands, and scripts already covered by policy.

### Detection Finding

A normalized suspicious-code result with rule id, severity, confidence, file path, location when available, evidence summary, and recommended next step.

### Rule

A deterministic scanner unit that inspects one or more file types and emits detection findings without executing project code.

### Decision

The outcome chosen by the user, AI agent, or CI policy: allow, deny, allow selected scripts, or require manual review.

Decisions for scripts should be narrow whenever persisted: package, version or version range, lifecycle event, command or command hash, and reason.

Human-review decisions for AI agent actions should be explicit, auditable, and scoped to the dependency or script being approved.

### Init Profile

A generated configuration profile produced by `protaction init`. It should be validated before writing and should avoid broad allow policies.

### Doctor Report

A diagnostic report describing package manager discovery, real binary paths, shim activation, active policy, configuration sources, and environment issues.

### Shim

A Protaction-managed executable that stands in front of a package manager binary and routes the command through Protaction guard logic.

### Guard Runtime

The runtime path used by shims to classify intercepted commands, apply configuration and policy, run preview or detect, and execute the real package manager when allowed.

This is an internal command surface for generated shims. `protaction preview` remains non-executing; only the guard runtime crosses the execution boundary after policy and runtime decisions allow it.

## Design Rules

- Never execute lifecycle scripts during preview.
- Never execute project code during detection.
- Never silently install or activate shims.
- Never let a shim recursively invoke itself.
- Never prompt in CI. CI runs must pass or fail deterministically.
- Never allow an AI agent to introduce dependencies outside its configured policy without explicit human review.
- Unknown AI agent identity must fall back to the default agent policy, not to unrestricted human-local behavior.
- `init` must not install shims, mutate shell profiles, install dependencies, or execute project code.
- `init --yes` must generate a conservative default config without prompts.
- `doctor` must inspect and report environment state without mutating PATH, shell profiles, shims, or package manager configuration.
- `doctor` should make package manager resolution and shim status explicit enough for AI agents to reason about.
- Do not parse terminal output if a structured package manager mechanism exists.
- Keep adapter outputs typed and explicit.
- Model unknowns as first-class values instead of silently ignoring them.
- Prefer deterministic behavior over clever heuristics.
- Prefer AST or structured parsing for source and manifests when practical.
- Treat plain-text heuristics as explainable signals, not proof of compromise.
- Treat network access, registry metadata, lockfile mutation, and command execution as separate concerns.
- Keep AI-assisted analysis behind an explicit provider interface and outside the baseline detection path.
- Prefer JSON config for high-security paths; support TS/JS config for ergonomics while documenting executable-config risk.
- Support YAML config as a data-only policy format.
- Use deterministic risk scoring with stable reason ids.
- Render preview output as a dependency and lifecycle diff instead of a prose-only report.
- Do not persist broad script allows by default.
- Preserve backward compatibility for public adapter and policy interfaces once implementation begins.
