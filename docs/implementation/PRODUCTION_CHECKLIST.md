# Production Checklist

## Build

- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] `npm run lint` passes
- [ ] `npm run typecheck` passes
- [ ] CLI binary works from built package

## Security Boundaries

- [ ] Preview does not execute package manager command
- [ ] Detect does not execute project code
- [ ] Doctor does not mutate environment
- [ ] Init does not install shims or dependencies
- [ ] Shim cannot recursively call itself
- [ ] CI never prompts

## Policy

- [ ] `monitor` behavior tested
- [ ] `warn` local behavior tested
- [ ] `warn` CI failure behavior tested
- [ ] `strict` blocking behavior tested
- [ ] agent policy tested
- [ ] unknown agent fallback tested
- [ ] hard block policy tested

## Output

- [ ] Preview human output matches spec
- [ ] Preview JSON output is stable
- [ ] Detect human output is readable
- [ ] Detect JSON output is stable
- [ ] Doctor human output is readable
- [ ] Doctor JSON output is stable
- [ ] Color can be disabled

## Docs

- [ ] README install instructions
- [ ] README quickstart
- [ ] command examples
- [ ] config examples
- [ ] security limitations
- [ ] CI examples
- [ ] agent policy examples

## Packaging

- [ ] package name verified
- [ ] bin entry configured
- [ ] files whitelist configured
- [ ] license set
- [ ] version set
- [ ] npm package dry-run reviewed

