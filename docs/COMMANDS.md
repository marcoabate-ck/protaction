# Protaction Command Design

## Command Shape

Primary initialization command:

```sh
protaction init
protaction init --yes
protaction init --format yaml
protaction init --format ts
protaction init --mode strict
protaction init --yes --mode monitor
protaction init --agent codex
```

Primary diagnostic command:

```sh
protaction doctor
protaction doctor --json
protaction doctor --verbose
```

Primary package manager preview command:

```sh
protaction preview <package-manager> <command> [...args]
```

`preview` is non-executing. It analyzes the package manager command and reports policy outcomes; actual execution after approval happens only through active package manager shims and their internal guard runtime.

Examples:

```sh
protaction preview npm install
protaction preview npm install lodash
protaction preview pnpm add react
protaction preview yarn install
protaction preview --allow-executable-config npm install
```

Primary history commands:

```sh
protaction history --json
protaction history --limit 10
protaction history clear
```

Primary codebase detection command:

```sh
protaction detect [path]
```

Examples:

```sh
protaction detect
protaction detect .
protaction detect ./candidate-project
```

Primary shim commands:

```sh
protaction shim --npm
protaction shim --pnpm
protaction shim --yarn
protaction shim --all
protaction shim status
protaction shim remove --npm
protaction shim remove --all
```

## Expected Init Output

`protaction init` guides the user through creating an initial configuration file without requiring manual editing.

The current wizard asks only the first high-value questions:

- preferred config format: TypeScript, JavaScript, JSON, YAML
- operating mode: monitor, warn, strict
- whether AI-agent policies should be enabled

Additional prompts are planned:

- package managers to guard: npm, pnpm, yarn
- whether to enable shim instructions
- whether to enable `detect`
- which known agents should get named policies, such as Codex or Claude Code
- whether CI should use strict defaults

The command should show a summary before writing:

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

`protaction init --yes` should skip the wizard and generate a safe default configuration.

`protaction init --mode monitor|warn|strict` should set the generated config's top-level `mode` field. When omitted, the generated config uses `mode: warn`.

Default generation should:

- avoid executable TS/JS config unless explicitly requested
- prefer YAML or JSON for data-only bootstrap
- enable `warn` locally
- keep CI non-interactive
- enable conservative `agents.default`
- include named examples for `codex` and `claudeCode`
- avoid installing shims automatically

The current default enables npm and pnpm, disables Yarn by default, enables detection, and keeps shim installation explicit.

## Expected Doctor Output

`protaction doctor` should show users and AI agents how Protaction resolves the local package-manager environment.

It should report:

- detected package managers
- real binary paths for npm, pnpm, and yarn
- active and inactive shims
- active policy and operating mode
- project configuration path and format
- user/global configuration path and format
- PATH ordering problems
- Corepack status and package manager routing
- Node version manager signals and conflicts for nvm, mise, asdf, and Volta
- recursion risk between shims and real package manager binaries
- recommended fixes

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

`protaction doctor --json` should expose the same information in a stable structure for AI agents and CI diagnostics.

## Expected Preview Output

Preview output should answer:

- Which package manager command is being analyzed?
- Which direct dependencies are newly added?
- Which transitive dependencies are newly added?
- Which packages are updated?
- Which packages are removed?
- Did any package registry change, when a true operation delta is available?
- Did the dependency graph grow anomalously?
- Which scripts were added?
- Which current lockfile lifecycle scripts may execute during install/update?
- Which scripts were removed?
- Which scripts were updated?
- What risks or limitations were detected?
- What numeric risk score was assigned?
- Which deterministic reasons contributed to the risk score?
- Which preview accuracy, fetch, integrity, and degradation metadata were produced in JSON mode?
- Which actor or AI agent policy was applied?
- What decisions are available?

Preview output should use a dependency diff format:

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

Removed packages:
- package-d@3.2.1

Registry changes:
! package-g registry https://registry.npmjs.org -> https://npm.example.invalid

Dependency graph:
! total packages 148 -> 231 (+83, +56%) anomalous growth

Risk reasons:
+40 pkg.freshness.published_less_than_1h  package-a@2.0.0
+25 script.lifecycle.new                 package-a@2.0.0 postinstall
+15 metadata.repository.missing          package-a@2.0.0
+10 bin.executable.new                   package-a@2.0.0 bin: package-a
+10 local.first_time_seen                package-a@2.0.0

Agent policy:
! codex requires human review for new direct dependencies
```

Current preview reports non-default registries already present in the lockfile as baseline observations. `registryChanges` is used for true operation-level registry drift on existing requested packages.

`protaction history` reads local summary-only analysis history. `clear` removes the local history file.

Lifecycle scripts should be shown separately, especially when they are new, removed, changed, or not covered by configuration:

```text
Scripts added:
+ package-a@2.0.0 postinstall  node ./install.js       unconfigured

Executable lifecycle scripts:
! package-existing@1.0.0 postinstall  node ./install.js       needs review

Scripts removed:
- package-d@3.2.1 postinstall  removed

Scripts updated:
~ package-c@7.8.9 install      changed command         needs review

Decision required:
! package-a@2.0.0 postinstall  node ./install.js
! package-c@7.8.9 install      changed from previous lock state
```

Color should follow Git-like semantics: green additions, red removals, yellow changes or warnings, muted gray context. Symbols and labels must preserve meaning when color is disabled.

## Expected Detect Output

Detect output should answer:

- Which path was scanned?
- Which files and file classes were included or skipped?
- Which suspicious patterns were found?
- What is the severity and confidence of each finding?
- What evidence explains the finding?
- Which command or developer action could trigger the suspicious code, when inferable?
- What should the operator inspect or do next?

Findings should be grouped by severity and include stable rule ids so they can be used in CI, ignore policies, and future AI-assisted triage.

Example finding shape for future structured output:

```json
{
  "ruleId": "js.dynamic-execution.encoded-payload",
  "severity": "high",
  "confidence": "medium",
  "file": "tailwind.config.js",
  "summary": "Config file contains encoded data passed into dynamic execution.",
  "recommendation": "Inspect the decoded payload before running dev or build scripts."
}
```

## Expected Shim Output

Shim output should answer:

- Which package manager shims are enabled?
- Where are shim files installed?
- Is the shim directory active in `PATH`?
- Which real package manager binary will be executed?
- Is there any recursion or PATH ordering problem?
- How can the user remove the shim?

Enabling a shim should be explicit. Protaction should not silently mutate shell profiles.

## Local Interactive Decisions

For local usage, Protaction may prompt for decisions:

- block the command
- allow the command once
- allow selected lifecycle scripts once
- show policy snippets that can be saved explicitly later

When unconfigured lifecycle scripts are present, local interactive mode should support a compact decision menu:

```text
Protaction requires human review before running this package manager command.
1) Block
2) Allow once
3) Allow selected lifecycle scripts once
Choose [1/2/3]:
```

The selected-script flow should support numeric selection:

```text
Select scripts to allow:
  [ ] 1 package-a@2.0.0 postinstall  node ./install.js
  [ ] 2 package-c@7.8.9 install      node -e "..."

Input: 1,2 to allow; empty to block all; q to cancel
```

Interactive decisions must not be required for CI.

## CI Behavior

CI mode should be deterministic and non-interactive. It must never ask for confirmation. If the command needs a decision that policy cannot resolve, Protaction should fail with a clear exit code and summary.

CI decision mapping:

- `monitor`: pass unless a hard block policy is violated; report risk
- `warn`: fail when warning thresholds or hard block policies are met
- `strict`: fail when blocking thresholds or hard block policies are met

Future flags should include equivalents for:

- no interactive prompts
- init yes/default mode
- init config format
- operating mode: monitor, warn, strict
- strict mode
- output format
- policy file
- allow or block specific packages/scripts
- severity threshold for detection findings
- include and exclude paths
- AI-assisted analysis opt-in
- shim package manager selection
- config file path
- executable config loading mode
- risk threshold override
- actor or agent id
- human-review token or approved policy decision reference

## Exit Code Intent

Exact exit codes should be finalized during implementation, but the model should distinguish:

- success, no risky action detected
- success, approved and executed
- monitored risk reported without blocking
- blocked because AI-agent policy requires human review
- blocked by policy or user decision
- preview unsupported or incomplete
- detection findings at or above the configured threshold
- shim installation or real package manager resolution failure
- package manager command failed
- internal Protaction error

## Output Formats

Initial implementation can start with human-readable terminal output. The architecture should leave room for structured output such as JSON for CI, logs, and AI agents.

Do not make structured output depend on terminal formatting.
