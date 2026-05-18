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

## M10: Runtime Review Decisions

Status: completed on 2026-05-18.

Finding:

- `review` is currently only a policy result, not an executable runtime decision.
- `protaction preview` reports `review` but exits successfully without making clear what action is required.
- Shim/guard execution blocks every decision that is not `allow`, so local reviewable operations cannot be approved by a human.
- CI and non-interactive execution must remain deterministic and fail closed.

Affected areas:

- `src/policy/types.ts`
- `src/policy/evaluate.ts`
- `src/commands/preview/preview.ts`
- `src/preview/render.ts`
- `src/guard/guard.ts`
- `src/cli/context.ts`
- future `src/decision` runtime decision module
- future audit event integration

Implementation direction:

- Keep `PolicyDecision = "allow" | "review" | "block"` as the deterministic policy result for compatibility.
- Introduce a separate runtime decision layer that resolves policy output into an operational action.
- Model runtime decisions separately from policy decisions, for example:
  - `policy-allow`
  - `allow-once`
  - `block`
  - `cancel`
- Track decision source, for example:
  - `policy`
  - `human-prompt`
  - `ci`
  - `non-interactive`
- Add a resolver such as `resolveRuntimeDecision(plan, context, options)`:
  - `allow` resolves to a policy allow action.
  - `block` resolves to block without prompting.
  - `review` in CI or non-interactive mode resolves to block.
  - `review` in local interactive mode prompts for a human decision.
- Keep `preview` analytical:
  - it must never execute the wrapped package manager command.
  - it should not approve or block through a prompt by default.
  - it should clearly expose that human review is required.
- Make guard/shim execution operational:
  - `allow` executes the real package manager.
  - `block` does not execute.
  - local interactive `review` prompts for `allow once` or `block`.
  - local non-interactive and CI `review` fail closed.
- Add a minimal audit event shape for decision recording, even if durable file persistence is deferred.

Expected CLI behavior:

- `protaction preview ...`
  - exits `0` for successful `allow` or `review` analysis.
  - exits `1` for `block`.
  - JSON output includes both `policy.decision` and a stable required action such as `none`, `human-review`, or `blocked`.
- `protaction preview --ci ...`
  - never prompts.
  - fails closed for policy outcomes that require review.
- Shim/guard execution:
  - prompts only for local interactive `review`.
  - never prompts for `block`.
  - never prompts in CI.
  - does not treat `review` as implicit allow.

Exit code compatibility:

- Keep current exit codes for this milestone unless a focused exit-code change is explicitly planned:
  - `0` success
  - `1` policy block, user denial/cancel, non-interactive review required, or package manager failure
  - `2` usage error
  - `70` internal error

Done when:

- [x] runtime decision types and resolver exist separately from policy evaluation
- [x] `preview` output clearly distinguishes policy decision from required action
- [x] `preview` remains non-executing and does not prompt by default
- [x] guard/shim allows local interactive users to approve `review` once
- [x] guard/shim blocks local interactive denial/cancel without executing the package manager
- [x] guard/shim blocks `review` in CI and non-interactive mode without prompting
- [x] `block` never prompts
- [x] JSON output remains backward compatible and adds required-action metadata
- [x] minimal decision audit event shape exists and is tested
- [x] tests cover local approval, local denial, CI review block, non-interactive review block, preview no-execute behavior, and block no-prompt behavior

## M11: Preview Baseline Observations

Status: completed on 2026-05-18.

Finding:

- Static preview currently scans the current lockfile and treats already-present registry origins and lifecycle scripts as if the current package manager command introduced them.
- This can make `registryChanges`, `scriptsAdded`, `decisionRequired`, scoring, and policy reflect baseline project state instead of operation delta.
- Guard/shim can then block unrelated installs because of lifecycle scripts or non-default registries already present before the command.

Affected areas:

- `src/preview/types.ts`
- `src/preview/static-preview.ts`
- `src/preview/render.ts`
- `tests/npm-preview.spec.ts`
- guard tests that rely on preview policy behavior

Implementation direction:

- Keep existing delta fields for compatibility:
  - `registryChanges`
  - `scriptsAdded`
  - `scriptsRemoved`
  - `scriptsUpdated`
- Correct their semantics so they contain only changes attributable to the current operation.
- Add baseline observations for risks already present in the current project state.
- Do not feed baseline observations into operation risk scoring, `decisionRequired`, or policy by default.
- Keep offline preview conservative: when future lifecycle scripts or registry origins cannot be proven, report the limitation instead of inventing deltas.

Expected CLI behavior:

- Existing lifecycle scripts in the current lockfile are shown as baseline observations, not `Scripts added`.
- Existing non-default registry origins in the current lockfile are shown as baseline observations, not `Registry changes`.
- `Risk reasons` and policy decisions are based on the operation preview, not historical baseline state.
- JSON output keeps existing fields and adds stable baseline observation metadata.

Done when:

- [x] preview plan includes baseline observations
- [x] current lockfile lifecycle scripts are not emitted as `scriptsAdded`
- [x] current lockfile non-default registry origins are not emitted as `registryChanges`
- [x] baseline observations render in human output
- [x] baseline observations appear in JSON output
- [x] baseline observations do not contribute to operation risk score by default
- [x] baseline observations do not populate `decisionRequired`
- [x] guard/shim is not blocked only because of baseline lifecycle scripts
- [x] tests cover baseline lifecycle scripts, baseline non-default registries, risk scoring, policy, JSON output, and guard behavior

## M12: Package Manager Lockfile Boundaries

Status: completed on 2026-05-18.

Finding:

- pnpm and Yarn preview check for `pnpm-lock.yaml` / `yarn.lock`, but the shared static preview currently reads dependency state through the npm package-lock reader.
- pnpm and Yarn projects can therefore produce misleading dependency deltas, graph counts, baseline observations, scoring, and policy decisions.
- A pnpm/yarn project with no `package-lock.json` can classify existing manifest dependencies as new.
- A pnpm/yarn project with a stale or unrelated `package-lock.json` can accidentally use npm lockfile state as if it were authoritative.

Affected areas:

- `src/preview/static-preview.ts`
- `src/preview/pnpm-preview.ts`
- `src/preview/yarn-preview.ts`
- `src/preview/types.ts`
- `src/package-managers/npm/manifest.ts`
- future package-manager snapshot reader/normalizer module
- `tests/pnpm-yarn.spec.ts`
- guard tests covering fail-closed preview behavior

Implementation direction:

- Introduce a package-manager-aware project snapshot layer.
- npm may continue to read `package-lock.json`.
- pnpm and Yarn must not read or trust `package-lock.json`.
- Until real pnpm/yarn lockfile parsers exist, mark their lockfile snapshot as unsupported/unreliable even when `pnpm-lock.yaml` or `yarn.lock` exists.
- Use only explicit package specs from the command as operation-level new direct dependencies for pnpm/yarn.
- Do not classify all manifest dependencies as new when pnpm/yarn lockfile parsing is unsupported.
- Do not produce registry changes, lifecycle deltas, baseline observations, or graph counts from a foreign npm lockfile for pnpm/yarn.
- Add clear limitations explaining that full pnpm/yarn lockfile parsing is not available yet.
- Preserve npm behavior as a regression baseline.

Expected CLI behavior:

- `protaction preview pnpm install` in a project with `pnpm-lock.yaml` but no `package-lock.json` does not mark all manifest dependencies as new.
- `protaction preview pnpm add react` marks only `react` as the explicit new direct dependency.
- `protaction preview pnpm ...` ignores any stale or unrelated `package-lock.json`.
- `protaction preview yarn ...` follows the same conservative behavior.
- Dependency graph output for unsupported pnpm/yarn lockfile parsing must not pretend to be fully reconstructed.
- CI/guard fail closed when preview reliability is insufficient and `preview.failClosed` is enabled.
- Human local preview can complete, but must clearly show the limitation and required action when policy requires review.

Policy and scoring direction:

- Add explicit risk reasons for unsupported/unreliable preview state instead of reusing `local.first_time_seen` for manifest dependencies.
- Suggested reason ids:
  - `preview.lockfile.unsupported`
  - `preview.delta.unreliable`
- `newDependencies` and `newDirectDependencies` passed to policy must include only command-explicit package specs when pnpm/yarn lockfile parsing is unsupported.
- Unsupported pnpm/yarn lockfile preview should become a hard block in CI/guard non-interactive paths when `preview.failClosed` is enabled.

Done when:

- [x] static preview reads a package-manager-aware snapshot
- [x] pnpm/yarn preview never reads `package-lock.json`
- [x] pnpm/yarn install without explicit package specs does not mark all manifest dependencies as new
- [x] pnpm/yarn add marks only explicit package specs as new direct dependencies
- [x] pnpm/yarn preview reports unsupported lockfile reconstruction as a stable limitation
- [x] unsupported pnpm/yarn lockfile preview contributes explicit unreliable-preview risk reasons
- [x] unsupported pnpm/yarn lockfile preview fails closed in CI/guard when configured
- [x] npm preview continues using `package-lock.json`
- [x] tests cover pnpm without package-lock, pnpm with stale package-lock, yarn without package-lock, explicit add commands, CI fail-closed, guard fail-closed, and npm regression

## M13: Accuracy Levels And Lifecycle Source Inspection

Status: in progress on 2026-05-18.

Finding:

- Current preview is `basic`: static, local, offline, and fast.
- npm lifecycle detection currently relies on lifecycle metadata already present in `package-lock.json` and reports it as baseline observations.
- pnpm and Yarn lockfiles are not parsed for lifecycle scripts yet.
- Newly requested direct dependencies and future transitive dependencies are not inspected for lifecycle scripts.
- The current lifecycle script set is too narrow and does not include all high-signal install, publish, pack, test, start, dev, build, and version hooks.
- The product needs explicit accuracy levels so users can choose speed/offline behavior, registry metadata inspection, or tarball inspection.

New configuration:

- Add `accuracy` with allowed values:
  - `basic`
  - `intermediate`
  - `advanced`
- Default must be conservative and documented. Suggested default for initial release: `basic`, preserving current offline behavior unless the user opts into network/tarball inspection.
- `accuracy` must be available in project/user config and surfaced in preview/doctor output.
- CLI overrides may be added if useful, but config support is required.

Accuracy semantics:

- `basic`
  - Use the current static/offline model.
  - Parse local manifests and supported lockfiles only.
  - Do not contact registries.
  - Do not download tarballs.
  - Do not install packages or scan `node_modules`.
  - Fastest, safest runtime boundary, lowest accuracy for future package metadata.
- `intermediate`
  - Parse package-manager lockfiles, including shrinkwrap formats.
  - Extract normalized `name@version`, resolved URL, integrity, dependency edge, and package manager source metadata where available.
  - Query registries for package metadata and lifecycle scripts after lockfile parsing.
  - Must support npm registry-compatible metadata APIs and `npm view`-equivalent behavior without executing package code.
  - Must support private registries and auth via documented npm/pnpm/yarn registry config where feasible.
  - Must use caching, deduplication, bounded concurrency, and deterministic timeout/error handling.
- `advanced`
  - Parse lockfiles as in `intermediate`.
  - Resolve tarball URLs and integrity data.
  - Download and inspect actual tarballs without executing package code.
  - Read `package/package.json` from each tarball and extract lifecycle scripts from the artifact that would be installed.
  - Verify integrity when lockfile integrity is available.
  - Must support npm registry tarballs, private registry tarballs, non-npm tarball URLs where feasible, and clear unsupported-source diagnostics.
  - Must use caching, deduplication, bounded concurrency, size limits, archive entry limits, and deterministic timeout/error handling.

Lockfiles and shrinkwrap scope:

- npm:
  - `package-lock.json`
  - `npm-shrinkwrap.json`
- pnpm:
  - `pnpm-lock.yaml`
- Yarn classic:
  - `yarn.lock`
- Yarn Berry:
  - `yarn.lock`
  - Berry-specific metadata and cache references where feasible
- Workspaces/monorepos:
  - lockfile importer/workspace sections must be handled where the package manager format exposes them.
  - root and workspace manifests must be represented without collapsing unrelated projects.

Lifecycle/script hooks to inspect:

- `preinstall`
- `install`
- `postinstall`
- `prepublish`
- `prepublishOnly`
- `preprepare`
- `prepare`
- `postprepare`
- `prepack`
- `postpack`
- `publish`
- `postpublish`
- `prebuild`
- `build`
- `postbuild`
- `pretest`
- `test`
- `posttest`
- `prestart`
- `start`
- `poststart`
- `predev`
- `dev`
- `postdev`
- `preversion`
- `version`
- `postversion`

Implementation direction:

- Introduce a normalized dependency artifact model used by all accuracy levels.
- Separate:
  - lockfile parsing
  - registry metadata fetching
  - tarball fetching
  - lifecycle extraction
  - policy/scoring
  - output rendering
- Add package-manager-specific lockfile parsers before relying on intermediate/advanced modes.
- Do not execute package manager install commands to discover scripts.
- Do not scan `node_modules` as the primary source for preview accuracy; it may be considered later as a separate diagnostic mode.
- Preserve existing `basic` behavior as a fast offline path.
- Make `intermediate` and `advanced` explicit opt-ins until registry/tarball security boundaries are documented and stable.
- Add cache keys based on package identity and source:
  - registry metadata: registry URL + package name + version
  - tarball inspection: resolved tarball URL + integrity when available
- Deduplicate repeated packages and duplicate versions across dependency graphs.
- Bound network and archive work with configurable or documented limits:
  - max concurrency
  - request timeout
  - max tarball size
  - max archive entries
  - max package count inspected
- Fail closed in CI/guard when configured accuracy cannot be achieved and `preview.failClosed` is enabled.

Policy and scoring direction:

- Add stable reason ids for:
  - lifecycle script found from lockfile metadata
  - lifecycle script found from registry metadata
  - lifecycle script found from tarball
  - registry metadata unavailable
  - tarball unavailable
  - tarball integrity mismatch
  - unsupported lockfile source
  - unsupported tarball source
  - accuracy degraded
- Risk and policy must distinguish source confidence:
  - lockfile metadata
  - registry metadata
  - tarball artifact
- `advanced` tarball findings should have highest confidence because they reflect the install artifact.
- `intermediate` registry metadata findings must account for metadata drift relative to lockfile/tarball.
- Existing `scripts.allow` / `scripts.block` policy should apply to all inspected lifecycle/script hooks.

Expected CLI behavior:

- Preview output shows the active accuracy level.
- Preview output shows the source used for lifecycle findings:
  - `lockfile`
  - `registry`
  - `tarball`
  - `unknown`
- JSON output includes accuracy, source confidence, fetch/cache status, and degradation reasons.
- `basic` remains offline and should never perform network requests.
- `intermediate` may perform network requests to registries and must disclose registry access in limitations/output.
- `advanced` may download tarballs and must disclose tarball inspection, integrity status, and unsupported tarball sources.
- If requested accuracy cannot be achieved:
  - local interactive preview may report degraded accuracy and require review.
  - CI/non-interactive guard must fail closed when `preview.failClosed` is enabled.

Security requirements:

- Never execute package code while inspecting lifecycle scripts.
- Never run package manager install commands for preview accuracy.
- Verify tarball integrity when integrity data exists.
- Treat missing integrity as a risk reason in `advanced`.
- Redact auth tokens from output, logs, cache keys, and errors.
- Treat registry and tarball network access as explicit security boundaries.
- Cache must not store auth tokens.
- Cache entries must be scoped by registry/source to avoid cross-registry confusion.

Done when:

- [x] config schema supports `accuracy: basic | intermediate | advanced`
- [x] defaults and init output include documented accuracy behavior
- [x] preview and doctor output report active accuracy
- [x] lifecycle hook list includes all hooks listed in this milestone
- [x] npm `package-lock.json` and `npm-shrinkwrap.json` are parsed into a normalized lockfile model
- [x] pnpm `pnpm-lock.yaml` is parsed into the normalized lockfile model
- [x] Yarn classic `yarn.lock` is parsed or explicitly separated from unsupported Berry cases
- [x] Yarn Berry lock/cache metadata is parsed where feasible or fails with explicit unsupported diagnostics
- [ ] workspace/importer sections are represented without collapsing unrelated workspace projects
- [x] `basic` remains static, local, offline, and fast
- [x] `intermediate` queries registry metadata for normalized lockfile packages
- [x] `advanced` downloads and inspects tarballs without executing package code
- [x] `advanced` verifies integrity when available
- [ ] registry and tarball fetches use caching, deduplication, bounded concurrency, and deterministic timeouts
- [ ] private registry/auth behavior is documented and tested with token redaction
- [x] lifecycle findings record source confidence and accuracy level
- [x] policy/scoring consume lifecycle findings from all accuracy levels
- [x] CI/guard fail closed when configured accuracy cannot be achieved and `preview.failClosed` is enabled
- [ ] tests cover npm package-lock, npm shrinkwrap, pnpm lockfile, Yarn classic, Yarn Berry unsupported/handled behavior, workspaces, scoped packages, aliases, duplicate versions, private registry URLs, tarball URLs, integrity mismatch, cache hits, timeout/fetch failures, all configured lifecycle hooks, and no-code-execution guarantees
