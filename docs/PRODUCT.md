# Protaction Product Brief

## Purpose

Protaction is a CLI supply chain guard for developers, enterprise teams, and AI coding agents. It protects package manager workflows by analyzing the intended dependency and lifecycle impact before the package manager command is executed for real. It also scans local codebases for suspicious scripts, obfuscated code, and hidden execution paths before the developer or an AI agent runs project commands.

The core product promise is simple: before `npm install`, `pnpm install`, `yarn install`, `npm run dev`, or similar commands can create risk, Protaction can show what may happen, what looks suspicious, and what needs an explicit decision.

## Primary Users

- Local developers who want a safer default when installing or updating packages.
- Enterprise developers and platform teams who need guardrails in CI.
- AI coding agents that may otherwise run package manager commands too readily.

## Core Workflows

### Package Manager Preview

```sh
protaction preview npm install
```

`protaction preview` is an analysis command. It must not execute the wrapped package manager command. The command should:

1. Parse the wrapped package manager command.
2. Identify the package manager and project context.
3. Reconstruct the dependency and lifecycle impact without executing install scripts.
4. Detect new, changed, or suspicious package lifecycle scripts.
5. Present a concise risk summary.
6. Show whether policy would allow, require review, or block the operation.
7. Leave execution to an explicit package manager command or to the shim workflow.

### Codebase Detection

```sh
protaction detect
```

The command should:

1. Discover relevant project files.
2. Inspect package scripts, JavaScript/TypeScript files, shell scripts, and common tool configuration files.
3. Detect suspicious patterns such as obfuscation, dynamic execution, unexpected network calls, encoded payloads, filesystem or process access in config files, and install/dev-time command chains.
4. Report findings with severity, confidence, file location, evidence summary, and recommended next step.
5. Avoid executing project code during detection.
6. Leave room for optional AI-assisted analysis after deterministic findings are produced.

Example scenario: a developer receives an interview project from a company that later appears fraudulent. A malicious payload is hidden in `tailwind.config.js`, and starting the development server would execute it. `protaction detect` should help surface that risk before the dev server starts.

### Package Manager Shim

```sh
protaction shim --npm
```

The command should install an explicit, reversible shim for the selected package manager. After the shim is active, a familiar command such as `npm install` can be routed through Protaction automatically.

The shim workflow should:

1. Intercept configured package manager commands.
2. Load user and project configuration.
3. Classify the command as install/update, script execution, or passthrough.
4. Run `preview`, `detect`, or both according to policy.
5. Execute the real package manager only after approval or policy allow.
6. Avoid recursive shim execution.

The shim delegates to Protaction's internal `guard` runtime. `guard` is not a primary user workflow; it is the entrypoint generated shims use to resolve the real package manager, run preview or detect, collect runtime decisions, and execute only after policy allows it.

## Product Principles

- Preview before execution.
- Scan before trusting an unfamiliar codebase.
- Make always-on protection opt-in, explicit, and reversible.
- Fail closed when a safe preview is not possible.
- Preserve package manager semantics after approval.
- Make security-relevant information visible by default.
- Keep local developer ergonomics fast and clear.
- Make CI behavior deterministic and policy-driven.
- Prefer deterministic local analysis as the baseline.
- Keep AI-assisted analysis optional and explicit.
- Avoid pretending to provide perfect security; report confidence and limitations honestly.

## Non-Goals

- No dashboard.
- No general graphical interface.
- No package manager replacement.
- No vulnerability database as the first dependency unless explicitly justified later.
- No automatic remediation that changes project files without clear approval.
- No execution of project code during detection.
- No required cloud or AI service for the baseline `detect` workflow.
- No silent shell profile mutation when enabling shims.

## Initial Package Manager Targets

The architecture should support adapters for:

- npm
- pnpm
- yarn

Implementation can start with one adapter, but shared abstractions must leave room for the others without leaking one package manager's model into the whole system.
