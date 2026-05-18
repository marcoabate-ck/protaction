# Protaction

Protaction is a terminal-first Node.js/TypeScript CLI for safer package manager workflows. It previews package manager operations before execution, scans local codebases for suspicious execution paths, and can install explicit package manager shims for ongoing protection.

It is designed for local developers, CI, platform teams, and AI coding agents that need deterministic guardrails around dependency changes and lifecycle scripts.

Repository: [marcoabate-ck/protaction](https://github.com/marcoabate-ck/protaction)

## Requirements

- Node.js `>=22.13.0`
- pnpm `11.1.2`

This repository pins pnpm through `packageManager` and `.nvmrc`. The workspace also sets:

- `minimumReleaseAge: 1440`, delaying newly published packages by 24 hours, including transitives.
- `onlyBuiltDependencies: [esbuild]`, so dependency lifecycle/build scripts are not broadly pre-approved. `esbuild` is narrowly allowed because Protaction uses it to build the release bundle.

## Install

From npm:

```sh
npm install -g protaction
```

From Homebrew after a release has published `Formula/protaction.rb`:

```sh
brew install marcoabate-ck/protaction/protaction
```

From GitHub Releases with checksum verification:

```sh
curl -fsSL https://raw.githubusercontent.com/marcoabate-ck/protaction/main/install.sh | sh
```

The shell installer downloads `protaction.mjs` from GitHub Releases, verifies `protaction.mjs.sha256`, installs into `~/.protaction/bin`, and prints PATH instructions. It does not mutate shell profiles.

From a checkout:

```sh
pnpm install
pnpm run build
pnpm link --global
```

After publishing, the package is intended to expose:

```sh
protaction --help
```

## Release

Releases are tag-driven. A tag such as `v0.1.0` runs `.github/workflows/release.yml`, which:

- tests, builds, lints, and typechecks;
- builds the self-contained `release/protaction.mjs` bundle;
- creates SHA-256 checksum files;
- renders `Formula/protaction.rb`;
- publishes to npm with provenance through trusted publishing/OIDC;
- uploads release assets to GitHub Releases.

The release jobs use the protected `release` environment.

## Quickstart

Create a conservative data-only config:

```sh
protaction init --yes
```

Preview a package manager operation without executing the package manager:

```sh
protaction preview npm install
protaction preview pnpm add react
protaction preview yarn add react
```

Scan the current project without executing project code:

```sh
protaction detect
protaction detect --json
```

Inspect local package manager and shim resolution:

```sh
protaction doctor
protaction doctor --json
```

Install explicit shims:

```sh
protaction shim --npm
protaction shim --pnpm
protaction shim --yarn
protaction shim status --all
```

Remove shims:

```sh
protaction shim remove --npm
protaction shim remove --all
```

## Configuration Example

```yaml
schemaVersion: 1
mode: warn
packageManagers:
  npm:
    enabled: true
    preview: auto
  pnpm:
    enabled: true
    preview: auto
  yarn:
    enabled: true
    preview: auto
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
agents:
  default:
    enabled: true
    mode: strict
    requireHumanReviewForNewDependencies: true
    requireHumanReviewForNewDirectDependencies: true
    requireHumanReviewForLifecycleScripts: true
    allowDependencyAdditions: policy-only
```

Supported project config files:

- `protaction.config.json`
- `protaction.config.yaml`
- `protaction.config.yml`
- `protaction.config.js`
- `protaction.config.ts`

JSON and YAML are data-only. JS and TS config are executable and are loaded only when explicitly allowed by the relevant command.

## CI

CI must be non-interactive. Use JSON output and treat non-zero exit codes as policy failures:

```sh
protaction preview --ci --json --actor codex npm install
protaction detect --json
protaction doctor --json
```

In CI, `warn` thresholds fail instead of prompting.

## Security Boundaries

Protaction guarantees these baseline boundaries:

- Preview does not execute the wrapped package manager command.
- Detect does not execute project code or import JS/TS project config.
- Doctor reports environment state without mutating PATH, shell profiles, shims, or config.
- Init does not install shims, mutate shell profiles, install dependencies, or execute project code.
- Shims are explicit, reversible, and resolve the real package manager while skipping Protaction shim paths.
- CI never prompts.

## Limitations

Current preview is static and offline. It uses manifest and available lockfile metadata, but it does not fetch registry metadata or fully resolve future transitive dependency graphs. pnpm and Yarn preview support currently covers install/add/update basics and reports limitations where full lockfile parsing is not yet available.

Detection is deterministic and intentionally conservative. False positives are expected; findings include stable rule ids, evidence, severity, confidence, and recommendations to make review manageable.

## Development

```sh
pnpm install
pnpm test
pnpm run build
pnpm run lint
pnpm run typecheck
pnpm run pack:dry-run
```

## Documentation

- [Product Brief](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Command Design](docs/COMMANDS.md)
- [CLI Output](docs/OUTPUT.md)
- [Detection Design](docs/DETECTION.md)
- [Shim Design](docs/SHIM.md)
- [Configuration](docs/CONFIGURATION.md)
- [Policy And Risk Scoring](docs/POLICY.md)
- [Security Model](docs/SECURITY_MODEL.md)
