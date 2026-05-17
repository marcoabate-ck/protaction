# Milestones

## M0: Repository Bootstrap

Done when:

- `package.json` exists
- TypeScript strict build works
- Vitest works
- CLI entrypoint prints help
- `npm test`, `npm run build`, `npm run lint`, `npm run typecheck` exist

## M1: Config And Init

Done when:

- config defaults exist
- JSON/YAML loading works
- TS/JS loading is explicit
- project/user precedence works
- `protaction init` wizard works
- `protaction init --yes` creates conservative default config

## M2: Doctor

Done when:

- package managers are detected
- real binary paths are resolved
- shim status is reported
- config and policy are summarized
- Corepack, nvm, mise, asdf, Volta are detected when present
- JSON output is available

## M3: Policy And Scoring

Done when:

- `monitor`, `warn`, `strict` are implemented
- CI pass/fail behavior is implemented
- risk score and reason ids are deterministic
- agent policies work
- unknown AI agents use `agents.default`

## M4: npm Preview

Done when:

- `protaction preview npm install` builds a preview plan
- dependency categories render correctly
- lifecycle script deltas render correctly
- registry changes and graph growth are represented
- policy and scoring affect decision

## M5: Detect

Done when:

- `protaction detect` scans without executing code
- initial deterministic rules emit normalized findings
- output supports human and JSON modes
- scanner includes/excludes are honored

## M6: Shim

Done when:

- npm shim can be installed, diagnosed, and removed
- anti-recursion works
- shim delegates through guard runtime
- doctor reports shim state accurately

## M7: pnpm And Yarn

Done when:

- pnpm and yarn adapters classify commands
- preview supports install/add/update basics
- shims can be installed/removed/diagnosed
- Corepack interactions are documented and tested where feasible

## M8: Production Candidate

Done when:

- all tests pass
- build passes
- lint/typecheck pass
- README describes install and usage
- package metadata is publish-ready
- production checklist is complete

