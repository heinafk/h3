# 0002. Rebrand by script

- Status: accepted
- Date: 2026-12-08
- Spec: heinafk/h3#3

## Context

The `heinafk/h3` repo is public on purpose. Upstream's `TRADEMARK.md` requires a public fork to use its own branding and to say clearly that it is unofficial, so H3 can't ship Upstream's code with T3 Code's name, icons and links.

At `v0.1.14` the visible branding is spread wide: about 176 hardcoded "T3 Code" lines across about 120 web UI files, about 15 desktop files, `t3.codes` links, the desktop `productName`, app ids and data folders, and the icons in `assets/`. That is about 190 edits, and every Sync can bring them back.

## Decision

- Branding is applied by **Rebrand**, a re-runnable script at `fork/rebrand.ts`.
- Its rules are **data**: a declarative list of targeted string replacements on named files and file swaps (icons), plus an allowlist. When a Sync moves a string, the fix is editing one entry.
- Applying is **idempotent**: running Rebrand twice gives the same result as running it once, so a re-run after a Sync is always safe.
- A rule whose target has disappeared is reported loudly, not skipped silently.
- `fork/rebrand.ts --check` fails and lists each file and line where visible T3 branding remains, honouring the allowlist (the notice itself, `LICENSE`, `TRADEMARK.md`, third-party licence files, internal identifiers). It runs in every Sync and in `fork-check.yml`, so branding regressions can't slip through.
- Only **user-visible** branding changes. Internal names (`@t3tools/*` packages, the `t3` CLI, code comments, the packaging bundle id) stay Upstream's, so Syncs stay small and conflict-free.
- Fork Marker hand edits are kept to the minimum: the single switch in the web `branding` module.

## Rejected alternatives

- **Hand edits with Fork Markers.** About 190 marked edits across Upstream files would conflict on nearly every Sync and would have to be redone and re-checked by hand each time. Nothing would catch a new "T3 Code" string that Upstream adds. A script re-applies the edits and its `--check` mode catches what it missed.
- **Keeping T3 branding.** The repo is public, and Upstream's `TRADEMARK.md` requires a public fork to use its own branding and say it is unofficial. Keeping T3 Code's name and icons would break that, and would make H3 easy to confuse with the official app installed on the same machine.

## Consequences

- After each Sync, Rebrand runs as one step; `--check` turns any leftover branding into a failing check.
- The rule list needs upkeep when Upstream moves strings; the loud "target not found" report exists for that.
- Upstream's tests that assert T3 names (for example the desktop identity modules) get their expectations updated by Rebrand, so Upstream's suite stays green.
- `TRADEMARK.md` should be re-read on each Sync in case its terms change.
