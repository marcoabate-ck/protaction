# Milestones

## M0: Repository Bootstrap

Status: completed on 2026-05-18.

Done when:

- [x] `package.json` exists
- [x] TypeScript strict build works
- [x] Vitest works
- [x] CLI entrypoint prints help
- [x] `pnpm test`, `pnpm run build`, `pnpm run lint`, `pnpm run typecheck` exist

## M1: Config And Init

Status: completed on 2026-05-18.

Done when:

- [x] config defaults exist
- [x] JSON/YAML loading works
- [x] TS/JS loading is explicit
- [x] project/user precedence works
- [x] `protaction init` wizard works
- [x] `protaction init --yes` creates conservative default config

## M2: Doctor

Status: completed on 2026-05-18.

Done when:

- [x] package managers are detected
- [x] real binary paths are resolved
- [x] shim status is reported
- [x] config and policy are summarized
- [x] Corepack, nvm, mise, asdf, Volta are detected when present
- [x] JSON output is available

## M3: Policy And Scoring

Status: completed on 2026-05-18.

Done when:

- [x] `monitor`, `warn`, `strict` are implemented
- [x] CI pass/fail behavior is implemented
- [x] risk score and reason ids are deterministic
- [x] agent policies work
- [x] unknown AI agents use `agents.default`

## M4: npm Preview

Status: completed on 2026-05-18.

Done when:

- [x] `protaction preview npm install` builds a preview plan
- [x] dependency categories render correctly
- [x] lifecycle script deltas render correctly
- [x] registry changes and graph growth are represented
- [x] policy and scoring affect decision

## M5: Detect

Status: completed on 2026-05-18.

Done when:

- [x] `protaction detect` scans without executing code
- [x] initial deterministic rules emit normalized findings
- [x] output supports human and JSON modes
- [x] scanner includes/excludes are honored

## M6: Shim

Status: completed on 2026-05-18.

Done when:

- [x] npm shim can be installed, diagnosed, and removed
- [x] anti-recursion works
- [x] shim delegates through guard runtime
- [x] doctor reports shim state accurately

## M7: pnpm And Yarn

Status: completed on 2026-05-18.

Done when:

- [x] pnpm and yarn adapters classify commands
- [x] preview supports install/add/update basics
- [x] shims can be installed/removed/diagnosed
- [x] Corepack interactions are documented and tested where feasible

## M8: Production Candidate

Status: completed on 2026-05-18.

Done when:

- [x] all tests pass
- [x] build passes
- [x] lint/typecheck pass
- [x] README describes install and usage
- [x] package metadata is publish-ready
- [x] production checklist is complete

## M9: Release And Distribution

Status: completed on 2026-05-18.

Decisions:

- GitHub repository: `marcoabate-ck/protaction`
- npm package name: `protaction`
- Homebrew distribution should live in the `protaction` repository unless implementation reveals a technical need for a separate `homebrew-protaction` tap.
- A bundling dev dependency is acceptable so the shell installer can work without relying on npm at install time.
- The package may become scoped in the future if Callstack internalizes ownership, but the current release target remains unscoped.

Done when:

- [x] GitHub Actions CI tests, builds, lints, and typechecks pull requests and pushes
- [x] Release workflow publishes tagged releases only
- [x] npm registry publishing uses trusted publishing/OIDC with provenance
- [x] Release workflow builds a self-contained CLI bundle artifact
- [x] GitHub Release uploads bundle, npm tarball, install script, and SHA-256 checksums
- [x] Homebrew formula installs Protaction from a release artifact and verifies checksum
- [x] `install.sh` installs from GitHub Releases, verifies checksum, does not silently mutate shell profiles, and supports uninstall guidance
- [x] README documents npm, Homebrew, and curl installer paths
- [x] Release workflow is protected by an approval environment
- [x] Package dry-run and release smoke tests pass in CI
