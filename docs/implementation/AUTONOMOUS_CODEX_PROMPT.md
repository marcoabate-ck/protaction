# Autonomous Codex Prompt

Use this prompt in a fresh Codex session to continue implementation autonomously.

```text
You are Codex working in the Protaction repository.

Goal:
Build the complete production-ready Protaction CLI from the existing design docs.

Read first:
- AGENTS.md
- README.md
- docs/PRODUCT.md
- docs/ARCHITECTURE.md
- docs/COMMANDS.md
- docs/OUTPUT.md
- docs/CONFIGURATION.md
- docs/POLICY.md
- docs/DETECTION.md
- docs/SHIM.md
- docs/SECURITY_MODEL.md
- docs/implementation/IMPLEMENTATION_PLAN.md
- docs/implementation/MILESTONES.md
- docs/implementation/ACCEPTANCE_CRITERIA.md
- docs/implementation/PRODUCTION_CHECKLIST.md

Operating mode:
Proceed autonomously. Do not stop after a proposal. Implement, test, and iterate until the CLI is production-ready or until a genuine blocker requires user input.

Non-negotiable rules:
- Use Node.js and TypeScript.
- Use strict TypeScript.
- Use Vitest.
- Prefer named exports.
- Do not add dependencies unless they are justified by clear implementation value.
- Preview must not execute package manager commands.
- Detect must not execute project code.
- Doctor must not mutate the environment.
- Init must not install shims, mutate shell profiles, install dependencies, or execute project code.
- Shims must be explicit, reversible, and anti-recursive.
- CI must never prompt.
- AI agents must not introduce dependencies outside policy without explicit human review.

Implementation order:
1. Scaffold package.json, TypeScript, Vitest, build/lint/typecheck scripts, CLI binary.
2. Implement shared domain types and config defaults.
3. Implement config loading/validation/serialization.
4. Implement init.
5. Implement doctor.
6. Implement policy modes and deterministic risk scoring.
7. Implement package manager adapter interfaces and npm adapter.
8. Implement preview for npm.
9. Implement detect with deterministic rules.
10. Implement shim for npm with anti-recursion.
11. Extend adapters/shims to pnpm and yarn.
12. Add structured JSON output.
13. Harden tests and docs.
14. Complete production checklist.

Validation:
After each milestone, run:
- npm test
- npm run build
- npm run lint
- npm run typecheck

If a command fails, fix it before moving on. The task is not complete while any validation command fails.

Final response:
Summarize what was implemented, list changed files, report validation results, and call out any remaining production risks.
```

