# Protaction

An AI-first CLI designed to help prevent supply chain disruptions in local and CI package manager workflows.

Protaction acts as a protective wrapper around package managers. Before a command such as `npm install` is executed for real, users and AI agents can run:

```sh
protaction preview npm install
```

The CLI reconstructs the intended dependency and lifecycle impact, highlights scripts or package changes that may run, and lets the operator decide whether to continue, block, or selectively allow risky actions.

Protaction also provides local codebase detection for suspicious scripts and obfuscated code:

```sh
protaction detect
```

`detect` scans project files before the developer or an AI agent runs application scripts, helping identify hidden payloads in places such as package scripts, framework config files, and build tooling.

For users who want ongoing protection, Protaction can install package manager shims:

```sh
protaction shim --npm
```

After a shim is enabled, familiar package manager commands can be routed through Protaction automatically according to project or user configuration.

Protaction can also apply agent-specific policy for AI coding tools such as Codex or Claude Code, requiring human review before agents introduce unapproved dependencies or lifecycle-script risk.

To bootstrap configuration without editing files manually:

```sh
protaction init
```

To inspect package manager resolution, shims, config, and policy:

```sh
protaction doctor
```

## Current Scope

This repository now includes the initial Node.js and TypeScript CLI scaffold. Product behavior is being implemented milestone by milestone from the design documents.

## Development

```sh
pnpm install
pnpm test
pnpm run build
pnpm run lint
pnpm run typecheck
```

The repository uses `pnpm@11.1.2` on Node `>=22.13.0`. `pnpm-workspace.yaml` sets a 24-hour `minimumReleaseAge` for resolved packages, including transitive dependencies, and does not pre-approve dependency lifecycle/build scripts.

Start here:

- [Product Brief](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Command Design](docs/COMMANDS.md)
- [CLI Output](docs/OUTPUT.md)
- [Detection Design](docs/DETECTION.md)
- [Shim Design](docs/SHIM.md)
- [Configuration](docs/CONFIGURATION.md)
- [Policy And Risk Scoring](docs/POLICY.md)
- [Security Model](docs/SECURITY_MODEL.md)
- [Implementation Handoff](docs/implementation/README.md)
