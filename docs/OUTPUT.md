# Protaction CLI Output

## Purpose

Protaction output should make risk visible quickly while preserving enough detail for developers and AI agents to make a safe decision.

Terminal output should feel familiar to developers. For dependency changes, use a diff-like model inspired by Git output:

- additions use `+`
- removals use `-`
- risky or changed scripts use explicit labels
- risk level is shown near the decision prompt
- numeric risk score is shown with deterministic reasons

Color must improve scanning but never carry meaning alone.

## Init Output

`protaction init` output should make it clear what will be written before any file is created.

Template:

```text
Protaction init

Config file: protaction.config.yaml
Mode: warn
Package managers: npm, pnpm
Detect: enabled
AI agent policies: enabled
CI behavior: pass/fail, no prompts

Write configuration? [Y/n]
```

`protaction init --yes` should print the generated file path and a concise summary without prompting.

Init output should never imply that shims were installed unless the user explicitly ran a shim command.

## Doctor Output

`protaction doctor` output should be diagnostic, explicit, and easy for both humans and AI agents to inspect.

Template:

```text
Protaction doctor

Package managers:
  npm   detected  real: /Users/me/.nvm/versions/node/v22/bin/npm
  pnpm  detected  real: /Users/me/.local/share/mise/shims/pnpm
  yarn  missing

Shims:
  npm   active    ~/.protaction/shims/npm before real npm in PATH
  pnpm  inactive  shim installed but not before real pnpm in PATH
  yarn  inactive  not installed

Configuration:
  project  protaction.config.yaml  mode: warn
  user     ~/.config/protaction/config.yaml
  policy   agents.codex strict, CI pass/fail

Environment:
  PATH      warning  pnpm resolves through mise before Protaction shim
  Corepack  enabled  may route pnpm/yarn through packageManager field
  nvm       detected
  mise      detected
  asdf      not detected
  Volta     not detected

Problems:
! pnpm shim is installed but inactive
! Corepack may bypass expected yarn binary resolution

Recommendations:
> Move ~/.protaction/shims before mise shims in PATH
> Run protaction shim --pnpm after PATH is corrected
```

Doctor output should use stable section names. `--json` should expose the same model for automation.

## Preview Template

The default preview must expose the following categories as first-level sections so humans and AI agents can identify them quickly:

- new direct dependencies
- new transitive dependencies
- updated packages
- removed packages
- registry changes
- anomalous dependency graph growth
- added scripts
- removed scripts
- updated scripts

Sections should remain stable across runs. If a category has no findings, render `none` unless compact output is explicitly requested.

Current preview separates already-present lockfile risks into baseline observations. `registryChanges` is used only for true operation-level registry drift on existing requested packages and can be empty even when baseline non-default registries are reported.

Template:

```text
Protaction preview
Command: npm install
Actor: codex
Mode: warn
Risk: high (100)

New direct dependencies:
+ some-package@1.2.3

New transitive dependencies:
+ package-a@2.0.0
+ package-b@1.4.1
+ package-c@7.8.9

Updated packages:
~ package-e 1.0.0 -> 1.2.0
~ package-f 3.4.1 -> 4.0.0

Removed packages:
- package-d@3.2.1

Registry changes:
! package-g registry https://registry.npmjs.org -> https://npm.example.invalid

Dependency graph:
! total packages 148 -> 231 (+83, +56%) anomalous growth

Scripts added:
+ package-a@2.0.0 postinstall  node ./install.js       unconfigured

Scripts removed:
- package-d@3.2.1 postinstall  removed

Scripts updated:
~ package-c@7.8.9 install      node old.js -> node new.js       needs review

Decision required:
! package-a@2.0.0 postinstall  unconfigured
! package-c@7.8.9 install      changed command

Risk reasons:
+40 pkg.freshness.published_less_than_1h  package-a@2.0.0
+25 script.lifecycle.new                 package-a@2.0.0 postinstall
+15 metadata.repository.missing          package-a@2.0.0
+10 bin.executable.new                   package-a@2.0.0 bin: package-a
+10 local.first_time_seen                package-a@2.0.0

Agent policy:
! codex requires human review for new direct dependencies

Risk: high (100)
```

Use versions whenever known. If the version is unknown or confidence is incomplete, show that explicitly:

```text
+ package-a@unknown
```

## Dependency Categories

### New Direct Dependencies

Show packages newly added to the root manifest dependency sets, including `dependencies`, `devDependencies`, `optionalDependencies`, and package manager-specific direct dependency groups.

### New Transitive Dependencies

Show newly introduced packages that are not direct dependencies but appear in the resolved graph.

### Updated Packages

Show version transitions with `old -> new`.

```text
~ package-e 1.0.0 -> 1.2.0
```

### Removed Packages

Show packages removed from the resolved graph or direct manifest dependency sets.

### Registry Changes

Show registry drift as a decision-worthy event when Protaction can compare an operation-level before and after state. Registry changes should include old and new registry URLs when known.

```text
! package-g registry https://registry.npmjs.org -> https://npm.example.invalid
```

Non-default registries already present in the lockfile are reported as baseline observations instead of `registryChanges`.

### Dependency Graph Growth

Show graph size deltas. Mark growth as anomalous when it exceeds configured thresholds or local heuristics.

```text
! total packages 148 -> 231 (+83, +56%) anomalous growth
```

The graph growth section should remain visible even when growth is normal:

```text
Dependency graph:
  total packages 148 -> 151 (+3, +2%) normal
```

## Color Semantics

Use colors as a secondary signal:

- added dependencies: green `+`
- removed dependencies: red `-`
- changed dependencies: yellow `~`
- registry changes: yellow or red `!`, depending on risk
- anomalous graph growth: yellow or red `!`, depending on risk
- informational unchanged context: muted gray
- low risk: green
- medium risk: yellow
- high risk: red
- critical risk: bold red, when supported

When color is disabled or unsupported, symbols and labels must still communicate the result.

## Risk Score

Every preview must show both a risk label and a numeric score.

Template:

```text
Risk: high (100)

Risk reasons:
+40 pkg.freshness.published_less_than_1h  package-a@2.0.0
+25 script.lifecycle.new                 package-a@2.0.0 postinstall
+15 metadata.repository.missing          package-a@2.0.0
+10 bin.executable.new                   package-a@2.0.0 bin: package-a
+10 local.first_time_seen                package-a@2.0.0
```

Reason ids must be stable for CI, policy tuning, and AI-agent consumption.

The human-readable explanation can evolve, but the id and score contribution must remain deterministic for a given ruleset version.

## Lifecycle Script Diff

Lifecycle scripts should be split into added, removed, and updated sections. Scripts not covered by policy or configuration should also appear in `Decision required`.

Template:

```text
Scripts added:
+ package-a@2.0.0 postinstall  node ./install.js       unconfigured
+ package-b@1.4.1 prepare      npm run build-native    allowed by policy

Scripts removed:
- package-d@3.2.1 postinstall  removed

Scripts updated:
~ package-c@7.8.9 install      changed command         needs review

Decision required:
! package-a@2.0.0 postinstall  node ./install.js
! package-c@7.8.9 install      changed from previous lock state
```

Script markers:

- `+`: newly introduced script
- `-`: removed script
- `~`: changed script command
- `!`: requires decision because it is not covered by policy

Script status labels:

- `allowed by policy`
- `blocked by policy`
- `unconfigured`
- `needs review`
- `removed`

## Preview Decision UX

When unconfigured scripts are present in local interactive mode, Protaction should let the user decide quickly without forcing them into a long prompt flow.

When the actor is an AI agent, the decision prompt should make the agent policy explicit and should not allow broad approval by default.

Example:

```text
Decision:
  a  allow all once
  b  block all
  s  select scripts
  p  allow selected and save policy
  q  quit without running npm
```

For AI-agent dependency additions, use narrower wording:

```text
Agent policy requires human review:
! codex wants to add 1 new direct dependency

Decision:
  r  review dependency details
  o  allow this operation once
  p  allow selected package and save policy
  b  block
  q  quit without running npm
```

If the user chooses `s`, show a compact checklist:

```text
Select scripts to allow:
  [ ] 1 package-a@2.0.0 postinstall  node ./install.js
  [ ] 2 package-c@7.8.9 install      node -e "..."

Input: 1,2 to allow; empty to block all; q to cancel
```

After selection:

```text
Selected decision:
+ allow package-a@2.0.0 postinstall once
- block package-c@7.8.9 install

Run npm install? [y/N]
```

The final execution prompt should default to no when risk is medium or higher.

## Policy Persistence UX

Saving policy should be explicit and should require a reason when practical.

Example:

```text
Save allowed script to protaction.config.ts? [y/N]
Reason: Known native binary installer
```

Protaction should prefer adding narrowly scoped policy entries:

- package name
- package version or version range when appropriate
- lifecycle script name
- command hash or exact command when available
- reason

Do not persist broad allows by default.

## CI Output

CI output should be deterministic and non-interactive.

CI output must represent a pass/fail result. It must never include prompts or instructions that require confirmation.

It should include:

- dependency diff
- lifecycle script diff
- risk label and numeric score
- deterministic risk reasons
- policy decision
- actor or agent policy decision
- blocking reason when execution is denied
- structured preview inspection metadata in JSON output, including active accuracy, fetch usage, in-memory cache mode, integrity failures, untrusted sources, and degradation reasons
- local summary history events for preview, detect, and guard decisions when audit is enabled

CI should fail when unconfigured scripts meet or exceed the configured threshold for the active mode. In `warn` mode, warning thresholds fail in CI because no confirmation can be requested.
