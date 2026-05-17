# Implementation Plan

## Goal

Build Protaction as a production-ready Node.js/TypeScript CLI that protects local and CI package manager workflows.

The implementation should start from a clean repo containing design docs only. The final result should include a tested, typed, buildable, publishable CLI.

## Non-Negotiable Constraints

- TypeScript strict mode.
- Vitest tests.
- Named exports.
- No frontend or dashboard.
- No execution of package manager commands during preview.
- No execution of project code during detect.
- CI must never prompt.
- Shim installation must be explicit and reversible.
- Doctor must not mutate the environment.
- AI agents must not introduce dependencies outside policy without explicit human review.
- Avoid dependencies unless they materially reduce risk or complexity.

## Recommended Stack

- Node.js
- TypeScript
- Vitest
- A small CLI parser such as `commander` or `cac`
- A terminal color library only if needed and color can be disabled
- A YAML parser only if needed for `protaction.config.yaml`

Prefer the smallest dependency set that keeps parsing, CLI ergonomics, and config handling reliable.

## Target Project Shape

```text
src/
  cli/
  commands/
    init/
    preview/
    detect/
    shim/
    doctor/
  package-managers/
    npm/
    pnpm/
    yarn/
  analysis/
  detection/
  rules/
  policy/
  scoring/
  config/
  output/
  shim/
  doctor/
  execution/
  audit/
  shared/
tests/
```

Keep command modules thin. Put domain behavior in shared modules with focused tests.

## Phase 1: Scaffold

Create the Node/TypeScript package:

- `package.json`
- `tsconfig.json`
- Vitest config
- lint/typecheck/build scripts
- CLI binary entrypoint
- minimal command router
- test harness

Required commands:

```sh
npm test
npm run build
npm run lint
npm run typecheck
```

Initial CLI should support:

```sh
protaction --help
protaction init --help
protaction doctor --help
protaction preview --help
protaction detect --help
protaction shim --help
```

## Phase 2: Config

Implement configuration loading and validation.

Supported project files:

- `protaction.config.ts`
- `protaction.config.js`
- `protaction.config.json`
- `protaction.config.yaml`
- `protaction.config.yml`

Supported user files:

- `~/.config/protaction/config.ts`
- `~/.config/protaction/config.js`
- `~/.config/protaction/config.json`
- `~/.config/protaction/config.yaml`
- `~/.config/protaction/config.yml`

Implement precedence:

1. CLI flags
2. Project config
3. User config
4. Defaults

Important:

- JSON/YAML are data-only.
- TS/JS config is executable and must be loaded deliberately.
- Detect must not execute project TS/JS config unless explicitly allowed.

## Phase 3: Init

Implement:

```sh
protaction init
protaction init --yes
protaction init --format yaml
protaction init --format json
protaction init --format ts
protaction init --agent codex
```

`init` must:

- generate a safe default config
- ask a short wizard locally
- show a summary before writing
- avoid broad allow policies
- never install shims
- never mutate shell profiles
- never install dependencies
- never execute project code

## Phase 4: Doctor

Implement:

```sh
protaction doctor
protaction doctor --json
protaction doctor --verbose
```

Doctor must report:

- detected npm, pnpm, yarn
- real binary paths
- active/inactive shims
- project and user config
- active policy
- PATH ordering problems
- Corepack status
- nvm, mise, asdf, Volta signals
- recursion risks
- recommendations

Doctor must never mutate the environment.

## Phase 5: Policy And Scoring

Implement operating modes:

- `monitor`
- `warn`
- `strict`

Implement deterministic risk scoring:

- stable reason ids
- numeric score
- risk label
- capped display score
- raw score in structured output

Implement AI-agent-aware policy:

- `agents.default`
- `agents.codex`
- `agents.claudeCode`
- unknown AI agent fallback
- human review requirement
- CI pass/fail behavior

## Phase 6: Package Manager Adapters

Implement adapter interfaces for:

- npm
- pnpm
- yarn

Start with npm as the first functional adapter. Add pnpm/yarn once interfaces are stable.

Adapters should classify commands:

- install/update
- add/remove
- script execution
- passthrough
- unsupported

Preview must not execute the real package manager command.

## Phase 7: Preview

Implement:

```sh
protaction preview npm install
```

The preview plan must model:

- new direct dependencies
- new transitive dependencies
- updated packages
- removed packages
- registry changes
- graph growth
- scripts added
- scripts removed
- scripts updated
- risk score
- risk reasons
- actor/agent policy

Output must follow `docs/OUTPUT.md`.

## Phase 8: Detect

Implement deterministic local scanning:

- package scripts
- JS/TS source
- config files
- shell scripts
- files referenced by package scripts

Initial rule families:

- obfuscation
- encoded payloads
- dynamic execution
- process/shell execution
- network/exfiltration signals
- filesystem/environment access

Detect must not execute project code.

## Phase 9: Shim

Implement:

```sh
protaction shim --npm
protaction shim --pnpm
protaction shim --yarn
protaction shim --all
protaction shim status
protaction shim remove --npm
protaction shim remove --all
```

Shim requirements:

- explicit install
- reversible remove
- no silent shell profile mutation
- anti-recursion resolver
- use guard runtime before real package manager execution

## Phase 10: Execution Gate

Implement approved execution only after:

- preview completed
- policy evaluated
- local confirmation or CI deterministic pass
- agent policy satisfied

CI must never prompt.

## Phase 11: Structured Output

Support machine-readable output for at least:

- preview
- detect
- doctor

Use stable fields and reason ids so AI agents can consume the output.

## Phase 12: Hardening

Add tests for:

- config precedence
- TS/JS config loading controls
- init default generation
- doctor PATH and shim diagnostics
- scoring
- policy modes
- CI pass/fail
- agent policy
- package manager command classification
- preview output
- detect rules
- shim anti-recursion

Finish with docs update, examples, and production checklist.

