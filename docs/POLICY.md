# Protaction Policy And Risk Scoring

## Purpose

Protaction should work as a policy manager, not only as a preview tool. Policy decides whether a package manager operation is recorded, warned about, or blocked.

Policy behavior must be deterministic. Given the same project state, package metadata, configuration, and command, Protaction should produce the same decision and risk score.

## Operating Modes

Protaction supports three operating modes:

### `monitor`

Records and reports risk, but does not block execution.

Use for adoption, baseline creation, and low-friction local experimentation.

### `warn`

Reports risk and asks for confirmation when policy thresholds are met in local interactive mode.

Use for local development where a human is present.

In CI, `warn` must not ask for confirmation. If a `warn` threshold is met in CI, the command fails with a deterministic policy result.

### `strict`

Blocks automatically when policy thresholds are met.

Use for CI, enterprise guardrails, and high-security local workflows.

## Policy Examples

Policies should support:

- blocking versions published too recently
- blocking package versions from untrusted registries
- applying stricter dependency rules when the actor is an AI coding agent
- requiring human review before an AI agent introduces unapproved dependencies
- requiring local confirmation or CI failure for newly introduced lifecycle scripts
- blocking suspicious script commands
- blocking anomalous dependency graph growth
- blocking packages that introduce new executables
- allowing known lifecycle scripts with narrow, reasoned entries

Some policy examples are target behavior. Current preview policy evaluates risk, agent review requirements, lifecycle `scripts.allow` / `scripts.block`, and trusted-registry fetch boundaries.

## Version Freshness Policy

Version freshness policy limits packages that were published too recently.

Example intent:

```yaml
freshness:
  blockIfPublishedWithin: 1h
  warnIfPublishedWithin: 24h
```

This helps reduce exposure to newly published compromised packages before the ecosystem has time to react.

## Risk Score

Each preview should produce:

- a numeric score
- a risk label
- a deterministic list of scoring reasons

Example:

```text
Risk: high (100)

Reasons:
+40 package published less than 1 hour ago
+25 lifecycle script detected
+15 package has no repository
+10 new executable bin introduced
+10 first time seen on this machine
```

Risk labels should be derived from score thresholds:

- `low`: 0-24
- `medium`: 25-59
- `high`: 60-89
- `critical`: 90+

Thresholds should be configurable, but defaults must be stable.

## Deterministic Scoring Reasons

Initial deterministic reason candidates:

### Package Freshness

- `+40`: package version published less than 1 hour ago
- `+30`: package version published less than 24 hours ago
- `+15`: package version published less than 7 days ago

### Lifecycle Scripts

- `+25`: new lifecycle script detected
- `+20`: lifecycle script command changed
- `+15`: lifecycle script not covered by policy
- `+10`: lifecycle script removed, informational unless paired with other suspicious changes

### Executables

- `+20`: new executable `bin` introduced by direct dependency
- `+10`: new executable `bin` introduced by transitive dependency
- `+15`: executable name conflicts with existing common tooling

### Registry And Source

- `+30`: package registry changed from previous known registry
- `+25`: package resolved from non-default registry without policy allow
- `+15`: package has no repository metadata
- `+10`: repository host changed compared with previous known version

### Dependency Graph

- `+25`: dependency graph size increased by more than configured high threshold
- `+15`: dependency graph size increased by more than configured warning threshold
- `+10`: new transitive dependency count exceeds configured threshold

### Local Trust

- `+10`: first time package seen on this machine
- `+10`: first time publisher or scope seen on this machine
- `+15`: package has no previous local trust record and includes lifecycle scripts

### Package Metadata

- `+15`: missing license metadata
- `+15`: package has no repository metadata
- `+10`: package has no homepage and no repository metadata
- `+20`: package metadata cannot be retrieved with sufficient confidence

### Manifest And Lockfile Drift

- `+20`: lockfile registry differs from configured registry
- `+20`: package manager lockfile contains unexpected source URL
- `+15`: manifest and lockfile disagree on resolved dependency

Current preview reports already-present non-default registries as baseline observations rather than operation-level registry changes. `registryChanges` is reserved for operation-level source drift on an existing requested package. Trusted-registry and private-network fetch boundaries are enforced for registry metadata and tarball inspection.

### Script Command Signals

- `+35`: lifecycle script invokes shell with remote download pattern
- `+30`: lifecycle script contains encoded command payload
- `+25`: lifecycle script invokes `node -e`, `bash -c`, `sh -c`, or equivalent dynamic execution
- `+20`: lifecycle script writes outside project directory
- `+20`: lifecycle script reads common credential paths

### Detection Findings

- `+40`: critical detection finding related to command execution path
- `+25`: high detection finding related to command execution path
- `+10`: medium detection finding related to command execution path

## Score Aggregation

Scoring should be additive with guardrails:

- reasons must have stable ids
- duplicate reasons for the same package and same evidence should not be counted twice
- score should be capped at 100 by default for display
- raw score may be retained for machine-readable output
- policy decisions should use configured thresholds, not hard-coded labels

## Decision Mapping

Default behavior:

- `monitor`: never blocks; records risk and prints reasons
- `warn`: asks confirmation in local interactive mode when score is at or above the configured warning threshold
- `strict`: blocks when score is at or above the configured blocking threshold

Policy may also define hard blocks independent of score, such as forbidden registries or blocked command patterns.

## Agent-Aware Policy

Protaction should treat the command actor as policy input. The same package manager command may have different outcomes when run by a human, CI, Codex, Claude Code, or another AI coding agent.

The policy model should support:

- `default` agent policy
- named agent policies, such as `codex` and `claudeCode`
- agent-specific operating modes
- agent-specific allowlists
- agent-specific risk thresholds
- required human review for dependency additions
- required human review for lifecycle scripts

Default posture for AI agents should be conservative:

- new direct dependencies require human review unless explicitly allowed
- new transitive dependency expansion should be scored and reported
- lifecycle scripts require human review unless explicitly allowed
- unknown agent identity should fall back to the `default` agent policy
- missing agent policy should not create a more permissive path

Example:

```yaml
agents:
  default:
    mode: strict
    requireHumanReviewForNewDependencies: true
    allowDependencyAdditions: policy-only
  codex:
    mode: strict
    allowedPackages:
      - typescript
      - vitest
    maxRiskScoreWithoutReview: 24
```

Human review should be represented as an explicit policy decision. In CI or non-interactive mode, missing human review must fail rather than prompt.

## CI Decision Mapping

CI must never prompt. It must only pass or fail.

Default CI behavior:

- `monitor`: passes unless a hard block policy is violated; records and reports risk
- `warn`: fails when the warning threshold or a hard block policy is met
- `strict`: fails when the blocking threshold or a hard block policy is met

If a decision would require user input locally, CI must treat that as a policy failure unless configuration explicitly allows the action.
