# Protaction Implementation Handoff

This folder is the handoff kit for a future Codex session that should implement Protaction autonomously from design to production-ready CLI.

Read in this order:

1. [Implementation Plan](IMPLEMENTATION_PLAN.md)
2. [Milestones](MILESTONES.md)
3. [Acceptance Criteria](ACCEPTANCE_CRITERIA.md)
4. [Production Checklist](PRODUCTION_CHECKLIST.md)
5. [Autonomous Codex Prompt](AUTONOMOUS_CODEX_PROMPT.md)

The implementation must preserve the product intent documented in the root docs:

- `preview`: package manager guard before execution
- `detect`: local codebase scanner
- `shim`: opt-in package manager interception
- `init`: safe config bootstrap
- `doctor`: environment diagnostics
- policy manager with `monitor`, `warn`, `strict`
- AI-agent-aware policy for tools such as Codex and Claude Code

