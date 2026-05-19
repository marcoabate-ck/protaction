# Protaction Shim Design

## Purpose

`protaction shim` installs package manager shims so developers and AI agents can keep using familiar commands such as `npm install`, while Protaction automatically applies preview, detection, and policy checks before the real package manager executes.

The goal is a protective layer that can be enabled explicitly and removed cleanly.

## Command Shape

```sh
protaction shim --npm
protaction shim --pnpm
protaction shim --yarn
protaction shim --all
protaction shim status
protaction shim remove --npm
protaction shim remove --all
```

## Expected Behavior

After enabling the npm shim:

```sh
protaction shim --npm
```

This command:

```sh
npm install lodash
```

should be routed through Protaction before the real npm binary runs.

Conceptually:

```text
npm install lodash
  -> Protaction npm shim
  -> Protaction guard runtime
  -> project/user config loading
  -> preview and/or detect policy
  -> user or CI decision
  -> real npm binary, only if approved
```

## Shim Installation

Shims should be installed into a Protaction-managed directory such as:

```text
~/.protaction/shims/npm
~/.protaction/shims/pnpm
~/.protaction/shims/yarn
```

The directory must appear before the real package manager binaries in `PATH`.

Protaction should not silently mutate shell profiles. It may print clear setup instructions or offer an explicit opt-in command for shell profile changes later.

## Anti-Recursion

The shim must never recursively invoke itself.

The implementation should use a real package manager resolver that:

- skips the Protaction shim directory when resolving the package manager
- stores or discovers the real binary path safely
- validates that the resolved target is not the active shim
- reports a clear error if the real package manager cannot be found

## Guard Runtime

The shim should delegate to a guard runtime that classifies the intercepted command.

`guard` is an internal Protaction entrypoint used by generated shims. Users should normally run package manager commands through active shims rather than invoking `protaction guard` directly.

Package manager install/update commands should normally trigger `preview`:

- `npm install`
- `npm i`
- `npm update`
- `pnpm install`
- `pnpm add`
- `yarn install`
- `yarn add`

Package manager script commands may trigger `detect` before execution, depending on configuration:

- `npm run dev`
- `npm run build`
- `npm start`
- `pnpm dev`
- `yarn dev`

## Local And CI Behavior

Local interactive mode may ask the user to block, allow once, or allow selected lifecycle scripts once. Persistent policy changes are shown as explicit snippets first; Protaction should not silently rewrite configuration.

CI mode must be non-interactive. Shims must never prompt in CI. If policy cannot decide, Protaction should fail closed for configured risk thresholds.

## Removal

Shim removal must be reversible and explicit. Removing a shim should delete only Protaction-managed files and should not remove the real package manager.

`protaction shim status` should report:

- enabled package manager shims
- shim directory
- whether the shim directory is currently active in `PATH`
- resolved real package manager paths
- detected recursion or configuration problems

For deeper diagnostics, `protaction doctor` should report package manager resolution, active shims, PATH ordering, Corepack routing, and version manager interactions.

## Corepack Notes

pnpm and Yarn may be routed through Corepack before the final package manager binary is selected. Protaction shims must still be placed before Corepack-managed binaries in `PATH`, and `protaction doctor` should be used after enabling pnpm or Yarn shims to confirm the active path order.
