# Protaction Detection Design

## Purpose

`protaction detect` scans a local codebase for suspicious scripts, obfuscated code, and hidden execution paths before a developer or AI agent runs project commands.

The command is designed for unfamiliar or low-trust repositories, including interview exercises, cloned examples, generated projects, and third-party templates.

## Baseline Behavior

The baseline scanner must be deterministic, local, and offline-capable.

It must not:

- execute project code
- run package scripts
- import JavaScript or TypeScript config files
- install dependencies
- require an AI or cloud service

It should:

- scan a bounded project path
- respect explicit include and exclude options
- ignore dependency directories by default
- inspect package scripts and common executable config files
- produce normalized findings with severity and confidence

## High-Risk Surfaces

Initial scanner support should prioritize:

- `package.json` scripts
- JavaScript and TypeScript config files
- build tool configuration
- styling tool configuration, such as `tailwind.config.js`
- shell scripts
- files referenced by `dev`, `build`, `start`, `prepare`, `postinstall`, and similar scripts

Config files are important because developers often trust them as passive configuration, even though many of them are executable JavaScript.

## Initial Signal Families

### Obfuscation

Signals may include:

- very long encoded strings
- suspicious base64 or hex payloads
- string array indirection
- computed property chains that obscure APIs
- minified code in files that are usually hand-authored configs

### Dynamic Execution

Signals may include:

- `eval`
- `Function` constructor
- dynamic `import` with suspicious inputs
- string-to-code patterns
- indirect references to dynamic execution APIs

### Process And Shell Execution

Signals may include:

- `child_process`
- `exec`, `execSync`, `spawn`, `spawnSync`
- shell redirection or command chaining inside package scripts
- encoded commands passed to shell interpreters

### Network And Exfiltration

Signals may include:

- unexpected HTTP clients in config files
- calls to unknown domains
- use of environment variables combined with outbound requests
- filesystem reads followed by network writes

### Filesystem And Environment Access

Signals may include:

- reading SSH keys, npm tokens, shell history, or cloud credentials
- writing outside the project directory
- modifying shell startup files
- accessing sensitive environment variables in config files

## Finding Model

Each finding should include:

- rule id
- severity
- confidence
- file path
- location when available
- short summary
- evidence summary
- likely trigger when inferable
- recommendation

Severity should describe impact. Confidence should describe how sure Protaction is that the signal is meaningful.

## AI-Assisted Future

AI-assisted analysis should be an enrichment layer, not the scanner foundation.

It may eventually help with:

- explaining why a finding matters
- summarizing suspicious control flow
- grouping related findings
- decoding or interpreting bounded snippets
- suggesting questions for human review

AI-assisted analysis must be opt-in, clearly labeled, and separated from deterministic rule results.

## False Positives

False positives are expected. The product should make them manageable by:

- providing stable rule ids
- explaining evidence concisely
- allowing explicit ignores later
- keeping confidence separate from severity
- avoiding absolute claims unless evidence is conclusive
