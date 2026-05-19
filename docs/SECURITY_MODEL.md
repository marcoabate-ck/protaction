# Protaction Security Model

## Threat Model

Protaction focuses on reducing risk from package manager operations and local codebases that can execute untrusted or unexpected code in local and CI environments.

Relevant threats:

- malicious lifecycle scripts in newly installed dependencies
- compromised package updates
- transitive dependencies introducing install-time behavior
- AI agents running package manager commands without enough scrutiny
- AI agents introducing dependencies without explicit human approval
- developer environments executing package scripts before review
- malicious code hidden in project configuration files
- obfuscated payloads embedded in JavaScript/TypeScript source
- scam interview projects or unfamiliar repositories that execute code during `dev`, `build`, or package scripts
- package manager shim recursion or incorrect binary resolution
- unsafe executable Protaction configuration loaded from an untrusted project
- unsafe initialization that silently enables broad permissions or shims
- incorrect package manager resolution caused by PATH, Corepack, nvm, mise, asdf, or Volta

## Protected Boundary

The first protected boundary is the moment before a package manager command executes for real. Protaction should analyze the requested operation and require policy or user approval before crossing that boundary.

The second protected boundary is the moment before a developer or AI agent trusts and runs an unfamiliar codebase. `detect` should inspect project files for suspicious execution paths without running the project.

The third protected boundary is transparent package manager interception. Shims must route commands through Protaction without hiding what is happening, mutating shell profiles silently, or recursively invoking themselves.

The fourth protected boundary is actor-aware dependency introduction. AI coding agents must be subject to explicit agent policy before they can add dependencies, allow lifecycle scripts, or bypass review.

The fifth protected boundary is configuration initialization. `protaction init` must create safe configuration without executing project code, installing dependencies, mutating shell profiles, or silently enabling shims.

The sixth protected boundary is environment diagnosis. `protaction doctor` must reveal package manager and shim resolution problems without mutating the environment.

## Security Guarantees

Protaction should aim to guarantee:

- preview mode does not execute the wrapped package manager command
- preview mode does not run dependency lifecycle scripts
- detect mode does not execute project code
- detect mode reports suspicious code with severity, confidence, and evidence summary
- shim installation is explicit and reversible
- shim execution resolves the real package manager without recursion
- risky lifecycle impact is visible before approval
- newly introduced, removed, changed, and unconfigured lifecycle scripts are distinguishable in output
- unsupported or uncertain preview states are reported clearly
- risk scoring is deterministic for a given ruleset, configuration, and package metadata state
- CI decisions are deterministic, policy-driven, and never interactive
- AI-agent dependency additions require policy allow or explicit human review
- initialization writes conservative configuration and requires explicit confirmation unless `--yes` was provided
- diagnostics report real binary paths, shim activation, config sources, and policy state without changing them

## Non-Guarantees

Protaction does not guarantee:

- that every malicious package can be detected
- that registry metadata is always complete or trustworthy
- that package manager behavior is identical across all versions
- that approved commands are safe after the user allows them
- that every obfuscated or malicious code path can be detected
- that AI-assisted analysis, if enabled later, is authoritative
- that executable TS/JS project configuration is safe to load in untrusted repositories

## Fail-Closed Cases

Protaction should block or require explicit approval when:

- lifecycle impact cannot be determined with sufficient confidence
- a trusted registry or tarball URL is insecure or resolves to a private/internal network without explicit opt-in
- the package manager command is unsupported
- the adapter cannot safely preview the command
- policy requires non-interactive approval but no matching rule exists
- CI mode reaches a warning threshold that would require local confirmation
- operating mode is `strict` and score or hard policy thresholds are met
- analysis detects changed or newly introduced install-time scripts
- unconfigured lifecycle scripts are present and policy requires explicit approval
- detect finds issues at or above a configured blocking severity
- scanner scope cannot be determined for a requested path
- an AI-assisted result conflicts with deterministic high-severity findings
- the shim cannot safely resolve the real package manager binary
- executable TS/JS configuration would need to be loaded in a high-security or untrusted mode
- an AI agent attempts to introduce a dependency without matching agent policy or human review
- agent identity is unknown and the default agent policy requires review
- init would overwrite an existing configuration without explicit confirmation
- package manager resolution is ambiguous or points back to a Protaction shim unexpectedly

## Auditability

For enterprise and CI workflows, Protaction should eventually record:

- wrapped command
- package manager and version
- project context
- detected lifecycle impact
- summary-only local analysis history, when audit is enabled
- selected script allow/block decisions
- detection findings
- scanner rule versions
- shim status and resolved package manager path
- configuration file path and format
- actor or agent id
- agent policy decision
- init profile and generated config path
- doctor findings and environment diagnostics
- policy decision
- user or automation decision source
- execution outcome
