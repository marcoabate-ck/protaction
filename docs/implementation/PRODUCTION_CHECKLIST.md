# Production Checklist

## Build

- [x] `pnpm test` passes
- [x] `pnpm run build` passes
- [x] `pnpm run lint` passes
- [x] `pnpm run typecheck` passes
- [x] CLI binary works from built package

## Security Boundaries

- [x] Preview does not execute package manager command
- [x] Detect does not execute project code
- [x] Doctor does not mutate environment
- [x] Init does not install shims or dependencies
- [x] Shim cannot recursively call itself
- [x] CI never prompts

## Policy

- [x] `monitor` behavior tested
- [x] `warn` local behavior tested
- [x] `warn` CI failure behavior tested
- [x] `strict` blocking behavior tested
- [x] agent policy tested
- [x] unknown agent fallback tested
- [x] hard block policy tested

## Output

- [x] Preview human output matches spec
- [x] Preview JSON output is stable
- [x] Detect human output is readable
- [x] Detect JSON output is stable
- [x] Doctor human output is readable
- [x] Doctor JSON output is stable
- [x] Color can be disabled because no color is emitted yet

## Docs

- [x] README install instructions
- [x] README quickstart
- [x] command examples
- [x] config examples
- [x] security limitations
- [x] CI examples
- [x] agent policy examples

## Packaging

- [x] package name verified
- [x] bin entry configured
- [x] files whitelist configured
- [x] license set
- [x] version set
- [x] npm package dry-run reviewed

## Release And Distribution

- [x] CI tests, builds, lints, typechecks, bundles, and smoke-tests the CLI
- [x] release workflow is tag-driven and protected by the `release` environment
- [x] npm publish uses provenance/OIDC
- [x] GitHub Release assets include bundle, npm tarball, install script, Homebrew formula, and SHA-256 checksums
- [x] `install.sh` verifies checksums and does not mutate shell profiles
- [x] Homebrew formula installs the release bundle with checksum verification
