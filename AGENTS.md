# Frontend Agent Guide

Guidance for AI agents.
This file contains operational rules for Codex.
It applies to the entire repository unless overridden in the AGENTS.md subdirectories.
Always follow these instructions when editing code.

## Scope

Protaction is a terminal-first Node.js/TypeScript CLI. It is not a web app and has no dashboard or general graphical UI.

The CLI acts as a supply chain guard around package manager commands and local codebases. Its first-class workflows are:

- `preview`: analyze what a package manager command would do before the package manager is allowed to execute for real.
- `detect`: scan the current codebase for suspicious scripts, obfuscated code, and hidden execution paths before the developer or an AI agent runs project commands.
- `shim`: install explicit package manager shims so commands like `npm install` can be routed through Protaction automatically.
- `init`: generate project configuration through a guided wizard or safe default profile.
- `doctor`: diagnose package managers, real binary paths, shims, active policy, config sources, PATH, Corepack, and version managers.

Primary users:

- Developers working in local environments.
- Enterprise developers and platform teams running package manager commands in CI.
- AI coding agents that need a safer way to execute package manager operations.

Core product intent:

- Wrap package managers without surprising the user.
- Reconstruct dependency, lifecycle, and script impact before execution.
- Warn about newly introduced or changed lifecycle scripts.
- Detect suspicious code inside project files, package scripts, and tooling configuration.
- Support opt-in shim workflows that let users keep familiar package manager commands while Protaction applies configured guardrails.
- Allow human-controlled decisions: continue, block all, or selectively allow actions.
- Make local development safer against supply chain attacks.
- Let users bootstrap configuration without manually editing files.
- Let users and AI agents verify that Protaction is actually guarding the expected package manager binaries.

## Tech stack

- Node.js
- TypeScript
- Vitest
- CLI-first architecture

Do not introduce a frontend framework, dashboard, or visual application layer unless explicitly requested.

## Build And Dev Commands

This repository is currently in the design/configuration phase. Once implementation begins, define the canonical commands here before relying on them in agents or documentation:

- install dependencies
- run tests
- run focused tests
- run lint
- run typecheck
- build the CLI

## Project Shape

Expected project shape once implementation begins:

- `src/cli`: CLI entrypoint, command parsing, terminal interaction
- `src/package-managers`: package manager adapters
- `src/analysis`: dependency graph, lifecycle, script, and lockfile analysis
- `src/detection`: local codebase scanning, suspicious pattern detection, and finding normalization
- `src/rules`: deterministic detection rules and rule metadata
- `src/ai-analysis`: optional future AI-assisted analysis providers
- `src/shim`: shim installation, status, removal, and package manager binary resolution
- `src/policy`: allow/block policy evaluation
- `src/execution`: controlled command execution after approval
- `src/output`: terminal rendering and machine-readable output
- `src/config`: user/project configuration loading
- `src/init`: initialization wizard, default profile generation, and config writing if separated from `src/config`
- `src/doctor`: environment diagnostics, package manager discovery, shim status, config/policy summary
- `src/audit`: audit events and decision logs
- `docs`: product and architecture documentation

Keep modules small and boundary-oriented. Avoid speculative layers, but preserve clear separations between parsing, analysis, policy, output, and execution.

## TypeScript And Imports

- Always use TypeScript strict typing (no implicit any allowed)
- Avoid `any` unless absolutely unavoidable and justified in comment
- Use explicit return types for exported functions

## Code style

- Comment code to explain complex logic or decisions
- Prefer named exports over default exports

## Runtime Conventions

- Treat package manager execution as a privileged boundary.
- Never execute the wrapped package manager command during preview analysis.
- Prefer dry-run, lockfile, manifest, registry metadata, and package manager-native inspection mechanisms when available.
- If a package manager cannot provide a safe preview, surface the limitation clearly and fail closed for risky operations.
- Keep package manager-specific behavior inside adapters.
- Preserve the original package manager command semantics as much as possible when execution is approved.
- Do not hide security-relevant warnings behind verbose/debug modes.
- Support both human-readable terminal output and future machine-readable output for automation.
- Shim installation must be explicit and reversible.
- Shim execution must resolve the real package manager without recursively invoking Protaction's shim.
- `detect` must inspect files without executing project code.
- Treat JavaScript/TypeScript config files, package scripts, shell snippets, and build tool hooks as security-relevant surfaces.
- Design detection findings so they can be produced by deterministic rules first and enriched by AI analysis later.
- AI-assisted analysis must be optional, explicit, and separated from local deterministic scanning.
- Configuration should support `protaction.config.ts`, `protaction.config.js`, `protaction.config.json`, `protaction.config.yaml`, and `protaction.config.yml`.
- Treat TS/JS Protaction config as executable code. Do not load it during security-sensitive scans unless the behavior is explicit and documented.
- Treat JSON/YAML config as data-only formats.
- Support policy operating modes: `monitor` records and reports, `warn` asks for confirmation only in local interactive mode, and `strict` blocks automatically.
- CI must never prompt. CI runs pass or fail deterministically; in CI, `warn` thresholds fail instead of asking for confirmation.
- Every preview must produce a deterministic numeric risk score, a risk label, and stable reason ids with point contributions.
- Configuration must support an `agents` section with `default` and named AI-agent policies such as `codex` and `claudeCode`.
- AI agents must not introduce dependencies outside configured policy without explicit human review.
- Unknown AI-agent identity must fall back to the default agent policy.
- `protaction init` must offer a guided wizard and a skippable default path such as `--yes`.
- `init` must not install shims, mutate shell profiles, install dependencies, or execute project code.
- `protaction doctor` must report environment state without mutating PATH, shell profiles, shims, package manager config, or project files.
- `doctor` must inspect package manager binaries, active/inactive shims, project/global config, active policy, PATH ordering, Corepack, nvm, mise, asdf, and Volta.

## UI And Styling

This is a CLI product. UI guidance applies to terminal output only.

- Prefer concise, scannable output.
- Make risk, proposed action, and available choices obvious.
- Use diff-like output for dependency and lifecycle script changes: `+` for additions, `-` for removals, `~` for changes, `!` for items requiring a decision.
- Use green for additions, red for removals, yellow for changes/warnings, and muted gray for context, but never rely on color alone.
- Preview output must make these categories easy to identify: new direct dependencies, new transitive dependencies, updated packages, removed packages, registry changes, anomalous dependency graph growth, added scripts, removed scripts, and updated scripts.
- Preview output must show `Risk: <label> (<score>)` and a `Risk reasons` section.
- Preview output should show the actor or agent policy applied when known.
- Show lifecycle scripts in added, removed, and updated sections, with clear status labels for `allowed by policy`, `blocked by policy`, `unconfigured`, `needs review`, and `removed`.
- Use tables only when they improve comparison.
- Keep colors optional and never rely on color alone.
- Make CI output deterministic and non-interactive by default.
- Interactive prompts are acceptable for local workflows, but every decision path must have a non-interactive flag or policy equivalent before CI support is considered complete.
- Avoid decorative output that obscures package names, scripts, commands, or risk reasons.

## Testing

- Use Vitest to implement unit tests, with many tests colocated as `*.spec.tsx` / `*.spec.ts`.
- Add or update tests after applying changes.

Expected test coverage areas once implementation begins:

- CLI command parsing
- init wizard/default generation/config serialization
- doctor diagnostics and package manager resolution
- package manager adapter behavior
- dependency graph reconstruction
- lifecycle script detection
- suspicious code and obfuscation detection
- scanner ignore/include behavior
- detection rule severity and confidence scoring
- shim install/status/remove behavior
- package manager resolver anti-recursion behavior
- configuration precedence and format loading
- policy evaluation
- execution gating
- terminal and machine-readable output formatting
- CI/non-interactive behavior

## Hard Constraints

## Default decision rules

- If unsure between two implementations, choose the one with fewer dependencies
- Prefer readability over cleverness
- Always follow existing patterns found in the codebase, unless explicitly asked to improve them
- Avoid speculative abstractions and unnecessary layers
- When behavior is unclear, inspect nearby code and align with existing patterns
- Keep analysis scoped to code only; do not analyze prefab or external files unless explicitly requested
- Always think of solutions that consider scalability over immediate result
- Do not consider the project an MVP, always consider using the best option

## Mandatory rules

- Before finishing any task:

  - Run tests
  - Ensure tests related to changed files succeed
  - Ensure build succeeds
  - Ensure no lint errors related to changed files

- Task is NOT complete if any command fails, even partially
- Do not introduce dependencies unless strictly required for the task

- If modifying public APIs:
  - Update tests accordingly
  - Maintain backward compatibility unless explicitly told otherwise
