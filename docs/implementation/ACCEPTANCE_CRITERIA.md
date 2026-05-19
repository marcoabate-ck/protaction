# Acceptance Criteria

## General

- CLI is production-ready and installable.
- All public commands have help text.
- All commands return meaningful exit codes.
- Human output is concise and scannable.
- JSON output is stable where supported.
- Tests cover core policy and security boundaries.

## `init`

- Generates config without manual editing.
- `--yes` skips prompts.
- Default config is conservative.
- Existing config is not overwritten without explicit confirmation.
- Does not install shims or execute project code.

## `doctor`

- Reports package managers and real binaries.
- Reports active/inactive shims.
- Reports project and user config.
- Reports active policy.
- Reports PATH/Corepack/version-manager concerns.
- Does not mutate environment.

## `preview`

- Does not execute package manager command.
- Shows required sections:
  - new direct dependencies
  - new transitive dependencies
  - updated packages
  - removed packages
  - registry changes when a true operation-level delta is available
  - dependency graph
  - scripts added
  - scripts removed
  - scripts updated
  - risk reasons
- Produces numeric score and label.
- Applies policy and agent policy.
- CI never prompts.

## `detect`

- Does not execute project code.
- Emits normalized findings.
- Detects initial high-value suspicious patterns.
- Supports include/exclude.
- Supports JSON output.

## `shim`

- Installs only when explicitly requested.
- Removes only Protaction-managed files.
- Detects active/inactive PATH state.
- Avoids recursive execution.
- Uses guard runtime before real execution.

## Policy

- Supports `monitor`, `warn`, `strict`.
- CI is pass/fail only.
- Risk reasons have stable ids.
- AI-agent policies are enforced.
- Unknown AI agents use default agent policy.
- Human review is explicit and auditable.
