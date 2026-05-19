# Protaction Configuration

## Purpose

Protaction configuration controls automatic preview, detection, shim behavior, script policy, and CI defaults.

Configuration should work at both project and user level.

Users should be able to create configuration through `protaction init` without manually editing files.

## Supported Files

Project-level configuration should support:

```text
protaction.config.ts
protaction.config.js
protaction.config.json
protaction.config.yaml
protaction.config.yml
```

User-level configuration should support equivalent files under a platform-appropriate config directory, such as:

```text
~/.config/protaction/config.ts
~/.config/protaction/config.js
~/.config/protaction/config.json
~/.config/protaction/config.yaml
~/.config/protaction/config.yml
```

TypeScript is useful as an authoring format for ergonomics and typed editor support, but the current CLI runtime does not import `.ts` config files directly. Use JSON, YAML, or JavaScript config at runtime until an explicit TypeScript loader is introduced.

## Security Posture

JSON and YAML configuration are data-only.

TypeScript and JavaScript configuration files are executable code. Protaction must treat them as a privileged surface and load them deliberately.

Rules for implementation:

- never load project TS/JS configuration while running `detect` unless the user explicitly allows executable config loading
- never load project JS configuration while running `preview` unless the user passes `--allow-executable-config`
- report a clear unsupported-runtime error for TypeScript config loading until a dedicated loader exists
- prefer data-only parsing when possible
- make executable config loading visible in output
- support a non-executable JSON fallback for high-security and CI environments
- support a non-executable YAML fallback for teams that prefer policy-as-code readability
- avoid requiring TS/JS config execution for baseline safety features

## Precedence

Configuration precedence should be:

1. CLI flags
2. Project config
3. User config
4. Protaction defaults

Higher priority settings override lower priority settings.

Not every configuration key has a CLI override today. For example, `preview.accuracy` is currently configured through config files rather than a `preview` command flag.

## Initialization

`protaction init` generates project configuration through a guided local wizard.

The current wizard is intentionally short. It collects:

- config format: TS, JS, JSON, YAML
- operating mode
- AI-agent policy enablement

The following prompts are planned but not currently implemented:

- package managers to guard
- detect enablement
- shim guidance
- named agent policies
- CI posture

`protaction init --yes` should skip prompts and generate a safe default config.

`protaction init --mode monitor|warn|strict` sets the generated config's top-level `mode` field. The flag works with the wizard and with `--yes`; for example:

```sh
protaction init --yes --mode strict
protaction init --format yaml --mode monitor
```

If `--mode` is omitted, init writes `mode: "warn"` in JSON/TS/JS config or `mode: warn` in YAML config. The flag does not rewrite generated agent policy modes such as `agents.default.mode`; those stay on their default conservative values unless changed separately.

Default config should prefer a data-only format unless the user requests otherwise. The recommended default is YAML or JSON because they do not execute code during loading.

The init command must not:

- install shims automatically
- mutate shell profiles
- install dependencies
- execute project code
- make broad allow policies

It may print next-step commands such as:

```sh
protaction shim --npm
protaction preview npm install
protaction detect
```

## Example TypeScript Config

```ts
import { defineConfig } from "protaction";

export default defineConfig({
  schemaVersion: 1,
  mode: "warn",
  packageManagers: {
    npm: {
      enabled: true,
      preview: "auto",
      detectBeforeScripts: ["dev", "start", "build"]
    },
    pnpm: {
      enabled: true,
      preview: "auto",
      detectBeforeScripts: ["dev", "build"]
    },
    yarn: {
      enabled: false
    }
  },
  preview: {
    mode: "interactive",
    accuracy: "basic",
    trustedRegistries: ["https://registry.npmjs.org"],
    allowPrivateRegistryNetworks: false,
    allowedRegistryHosts: [],
    failClosed: true,
    blockOnNewLifecycleScripts: true,
    blockIfPublishedWithin: "1h",
    warnIfPublishedWithin: "24h"
  },
  risk: {
    thresholds: {
      low: 0,
      medium: 25,
      high: 60,
      critical: 90
    },
    graphGrowth: {
      warnAtPercent: 25,
      blockAtPercent: 50
    }
  },
  agents: {
    default: {
      enabled: true,
      mode: "strict",
      requireHumanReviewForNewDependencies: true,
      requireHumanReviewForNewDirectDependencies: true,
      requireHumanReviewForLifecycleScripts: true,
      allowDependencyAdditions: "policy-only"
    },
    codex: {
      enabled: true,
      mode: "strict",
      requireHumanReviewForNewDependencies: true,
      allowedPackages: ["typescript", "vitest"],
      allowedDevDependencyGroups: ["test", "types"],
      maxRiskScoreWithoutReview: 24
    },
    claudeCode: {
      enabled: true,
      mode: "warn",
      requireHumanReviewForNewDependencies: true,
      maxRiskScoreWithoutReview: 0
    }
  },
  detect: {
    enabled: true,
    blockSeverity: "high",
    include: ["."],
    exclude: ["node_modules", "dist", "build", ".git"]
  },
  scripts: {
    allow: [
      {
        package: "esbuild",
        version: "^0.24.0",
        script: "postinstall",
        commandHash: "sha256:example",
        reason: "Known native binary installer"
      }
    ],
    block: [
      {
        commandPattern: "curl * | sh",
        reason: "Remote shell execution"
      }
    ]
  },
  audit: {
    enabled: true,
    retentionDays: 90,
    detail: "summary"
  }
});
```

## Example JSON Config

```json
{
  "schemaVersion": 1,
  "mode": "warn",
  "packageManagers": {
    "npm": {
      "enabled": true,
      "preview": "auto",
      "detectBeforeScripts": ["dev", "start", "build"]
    }
  },
  "preview": {
    "mode": "interactive",
    "accuracy": "basic",
    "trustedRegistries": ["https://registry.npmjs.org"],
    "allowPrivateRegistryNetworks": false,
    "allowedRegistryHosts": [],
    "failClosed": true,
    "blockOnNewLifecycleScripts": true,
    "blockIfPublishedWithin": "1h",
    "warnIfPublishedWithin": "24h"
  },
  "risk": {
    "thresholds": {
      "low": 0,
      "medium": 25,
      "high": 60,
      "critical": 90
    },
    "graphGrowth": {
      "warnAtPercent": 25,
      "blockAtPercent": 50
    }
  },
  "agents": {
    "default": {
      "enabled": true,
      "mode": "strict",
      "requireHumanReviewForNewDependencies": true,
      "requireHumanReviewForNewDirectDependencies": true,
      "requireHumanReviewForLifecycleScripts": true,
      "allowDependencyAdditions": "policy-only"
    },
    "codex": {
      "enabled": true,
      "mode": "strict",
      "requireHumanReviewForNewDependencies": true,
      "allowedPackages": ["typescript", "vitest"],
      "allowedDevDependencyGroups": ["test", "types"],
      "maxRiskScoreWithoutReview": 24
    },
    "claudeCode": {
      "enabled": true,
      "mode": "warn",
      "requireHumanReviewForNewDependencies": true,
      "maxRiskScoreWithoutReview": 0
    }
  },
  "detect": {
    "enabled": true,
    "blockSeverity": "high",
    "include": ["."],
    "exclude": ["node_modules", "dist", "build", ".git"]
  },
  "scripts": {
    "allow": [],
    "block": [
      {
        "commandPattern": "curl * | sh",
        "reason": "Remote shell execution"
      }
    ]
  },
  "audit": {
    "enabled": true,
    "retentionDays": 90,
    "detail": "summary"
  }
}
```

## Preview Accuracy

`preview.accuracy` controls how far Protaction goes when discovering lifecycle scripts.

- `basic` is local, offline, and fast. It parses manifests and supported lockfiles, including `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml`, and Yarn classic `yarn.lock`. It never contacts registries and never downloads tarballs.
- `intermediate` starts from packages normalized from the current lockfile and command-explicit package specs, then queries trusted registry metadata for package scripts. It uses bounded concurrency, in-memory cache keys scoped by registry URL and package version, and request timeouts.
- `advanced` starts from packages normalized from the current lockfile and command-explicit package specs, queries trusted registry metadata when useful, then downloads trusted resolved tarballs and reads `package/package.json` without executing package code. It verifies integrity when lockfile or registry metadata provides it.

`preview.trustedRegistries` controls which registry origins Protaction may contact during `intermediate` and `advanced` preview. The default trusted registry is `https://registry.npmjs.org`. Add private registries explicitly before using authenticated higher-accuracy preview against them.

Higher accuracy levels can use network access. Protaction sends `NPM_TOKEN` or `NODE_AUTH_TOKEN` as a bearer token only to trusted registry or tarball origins, and redacts tokens from output, errors, and cache keys.

Network policy remains defensive even for trusted registries:

- `preview.allowPrivateRegistryNetworks: false` blocks localhost, loopback, link-local, multicast, private IPv4, and private/ULA IPv6 by default.
- `preview.allowedRegistryHosts` bypasses private-network checks for specific hostnames.
- insecure `http://` registry and tarball URLs are blocked before fetch.

If the configured accuracy cannot be achieved and `preview.failClosed` is enabled, CI and non-interactive guard runs fail closed.

## Example YAML Config

```yaml
schemaVersion: 1
mode: warn
packageManagers:
  npm:
    enabled: true
    preview: auto
    detectBeforeScripts:
      - dev
      - start
      - build
preview:
  mode: interactive
  accuracy: basic
  trustedRegistries:
    - https://registry.npmjs.org
  allowPrivateRegistryNetworks: false
  allowedRegistryHosts: []
  failClosed: true
  blockOnNewLifecycleScripts: true
  blockIfPublishedWithin: 1h
  warnIfPublishedWithin: 24h
risk:
  thresholds:
    low: 0
    medium: 25
    high: 60
    critical: 90
  graphGrowth:
    warnAtPercent: 25
    blockAtPercent: 50
agents:
  default:
    enabled: true
    mode: strict
    requireHumanReviewForNewDependencies: true
    requireHumanReviewForNewDirectDependencies: true
    requireHumanReviewForLifecycleScripts: true
    allowDependencyAdditions: policy-only
  codex:
    enabled: true
    mode: strict
    requireHumanReviewForNewDependencies: true
    allowedPackages:
      - typescript
      - vitest
    allowedDevDependencyGroups:
      - test
      - types
    maxRiskScoreWithoutReview: 24
  claudeCode:
    enabled: true
    mode: warn
    requireHumanReviewForNewDependencies: true
    maxRiskScoreWithoutReview: 0
detect:
  enabled: true
  blockSeverity: high
  include:
    - .
  exclude:
    - node_modules
    - dist
    - build
    - .git
scripts:
  allow: []
  block:
    - commandPattern: "curl * | sh"
      reason: Remote shell execution
audit:
  enabled: true
  retentionDays: 90
  detail: summary
```

## Analysis History

`audit` controls local summary-only analysis history.

- Default path: `~/.config/protaction/history.ndjson`
- `audit.enabled: true` records preview, detect, and guard decision summaries.
- `audit.retentionDays: 90` prunes old events during writes.
- `audit.detail: "summary"` is the only supported detail level.

History events include timestamp, command kind, package manager, actor, score, policy decision, required action, reason ids, counts, accuracy, and degradation status. They do not include script command bodies, full environment variables, tokens, or credential-bearing URLs.

## Policy Concepts

### Preview Policy

Controls when intercepted install/update commands trigger preview and which findings block execution.

### Operating Mode

Controls how Protaction reacts to policy and risk:

- `monitor`: does not block; records and reports
- `warn`: asks for confirmation only in local interactive mode
- `strict`: blocks automatically

Mode can be set globally and may later be overridden per workflow.

CI never prompts. In CI, `warn` behaves as a deterministic fail when warning thresholds are met.

### Freshness Policy

Controls whether package versions published too recently should warn or block.

Examples:

- warn when a package was published less than 24 hours ago
- block when a package was published less than 1 hour ago

### Agent Policy

Controls what AI coding agents may do without human review.

The `agents` section should support a `default` policy and named agent policies such as:

- `codex`
- `claudeCode`
- future agent ids

Agent policy should be stricter than human-local defaults unless explicitly configured otherwise.

Useful controls:

- require human review for any new dependency
- require human review for new direct dependencies
- require human review for lifecycle scripts
- allow dependency additions only when covered by policy
- allow specific package names
- allow specific dependency groups, such as testing or type tooling
- set maximum risk score allowed without review
- override operating mode for a specific agent

An AI agent must not introduce dependencies outside its configured policy without an explicit human-review path.

### Detection Policy

Controls when `detect` runs automatically, which paths are scanned, and which severity threshold blocks execution.

### Script Policy

Allows or blocks known package lifecycle scripts and shell command patterns.

Policy entries should include a human-readable reason so future reviewers understand why the decision exists.

Allowed lifecycle script entries should be as narrow as practical:

- package name
- package version or version range
- lifecycle script name
- exact command or command hash when available
- reason

Broad package-level or global script allows should require explicit configuration and should never be the default persistence behavior.

Preview applies `scripts.allow`, `scripts.block`, and `preview.blockOnNewLifecycleScripts` across lifecycle findings from all accuracy levels.

## CI Guidance

CI should prefer JSON/YAML or a reviewed TS/JS config path.

CI defaults must be non-interactive. Protaction must never ask for confirmation in CI. Every run must pass or fail deterministically.

If configuration cannot resolve a risk decision, Protaction should fail closed according to the configured thresholds.
