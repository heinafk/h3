# Sync checklist

A **Sync** brings one Upstream **Release** (a stable `vX.Y.Z` tag) into H3 on its own **Sync Branch** `sync/vX.Y.Z` (terms: `fork/GLOSSARY.md`; why: `fork/docs/adr/0001-sync-by-merging-stable-release-tags.md`).

One command runs it:

```sh
node fork/sync.ts vX.Y.Z
```

This checklist is the same procedure, step for step, for running a Sync by hand, finishing one that stopped, or auditing one. The step names match what `fork/sync.ts` prints (`sync: [n/16] <step>`); when it stops it prints `step "<step>" failed`. Fix the problem on the Sync Branch, then carry on from the next step below.

Sync never checks out, commits to or pushes `main`, and never pushes anything. Opening the PR is manual.

## Before you start

- [ ] Toolchain from the Release's root `package.json` (`engines.node`, `packageManager`), e.g. `export PATH=$HOME/.nvm/versions/node/v26.13.1/bin:$PATH` with pnpm enabled through corepack. Never change nvm's default alias.
- [ ] The Release is a stable tag `vX.Y.Z`. Nightlies (`vX.Y.Z-nightly.*`) and anything else are never synced. Sync refuses them.
- [ ] An `upstream` remote points at Upstream: `git remote -v` (add it with `git remote add upstream https://github.com/pingdotgg/t3code.git`).
- [ ] Local `main` is up to date with `origin/main` (`git fetch origin` then, on `main`, `git merge --ff-only origin/main`). Sync branches from local `main` and never updates it.
- [ ] The working tree is clean, untracked files included (`git status --porcelain` prints nothing). Sync refuses otherwise.
- [ ] `sync/vX.Y.Z` does not exist yet. Sync refuses otherwise; finish that branch by hand with this list, or delete it.
- [ ] Nothing else is running `dev:web` / `dev:desktop` from this checkout (the dev runner holds a lock and the smoke steps would fail).
- [ ] Re-read Upstream's `TRADEMARK.md` at the tag in case its terms changed.

Sync checks the four refusals above (remote, `main`, clean tree, Sync Branch) before it changes anything.

## Steps

1. [ ] **fetch**: fetch the tag from Upstream (only that tag, no nightlies):
       `git fetch --no-tags upstream refs/tags/vX.Y.Z:refs/tags/vX.Y.Z`
2. [ ] **branch**: create the Sync Branch from `main` and switch to it:
       `git switch --create sync/vX.Y.Z main`
3. [ ] **merge**: merge the Release:
       `git merge --no-ff --no-edit --no-verify -m "Merge Upstream Release vX.Y.Z" refs/tags/vX.Y.Z`
       Conflicts on files H3 deletes (`.github/workflows/*` except `fork-check.yml`, and the `delete` files in `fork/workflow-coupled.json`) are resolved by deleting them with `git rm -- <file>`. Conflicts on the `replace` files in `fork/workflow-coupled.json` (quarantined tests) take Upstream's side, `git checkout --theirs -- <file>` then `git add -- <file>`; the workflows step quarantines them again. If Upstream deleted one, it is deleted too (`git rm -- <file>`), and the workflows step reports its entry as `TARGET NOT FOUND`: remove that entry. Sync does both itself. Resolve any other conflict by hand: keep Upstream's change and re-apply H3's edit on top (see "Fork Markers" in `fork/AGENTS.md`), then `git commit --no-edit --no-verify`.
4. [ ] **rebrand**: `node fork/rebrand.ts`. If it reports `TARGET NOT FOUND`, Upstream moved a string: update that rule in `fork/rebrand.ts` and run it again.
5. [ ] **workflows**: `node fork/sync.ts --drop-workflows`. It deletes every `.github/workflows/*` file except `fork-check.yml`, and applies `fork/workflow-coupled.json`: it deletes the Upstream files listed under `delete` (tests of release/deploy tooling that read the deleted workflows) and applies each `replace` (quarantines single Upstream tests that read a deleted workflow). A `TARGET NOT FOUND` means Upstream changed that test: update the entry, keeping the cut as narrow as possible. When an Upstream test newly fails because it reads a workflow, add it to that file.
6. [ ] **commit**: `git add --all`, then, if anything is staged, `git commit --no-verify -m "Rebrand and drop Upstream workflows for vX.Y.Z"`. (Hooks are skipped because dependencies aren't installed for the new tree yet; lint runs below.)
7. [ ] **install**: `pnpm install`
8. [ ] **electron**: `pnpm --filter @t3tools/desktop run ensure:electron` (Electron's install script is not run by `pnpm install`; typecheck and `dev:desktop` need it).
9. [ ] **typecheck**: `pnpm run typecheck`
10. [ ] **lint**: `pnpm run lint`
11. [ ] **test**: `pnpm run test` (Upstream's suites. The web browser tests need Playwright's Chromium once: `node apps/web/node_modules/playwright/cli.js install --only-shell chromium`.)
12. [ ] **fork-test**: `node --test 'fork/**/*.test.ts'` (quoted, so Node expands the glob)
13. [ ] **i18n**: `pnpm run i18n:check`
14. [ ] **rebrand-check**: `node fork/rebrand.ts --check` lists any visible T3 branding left. Add a Rebrand rule (or an allowlist entry, if the mention is legitimate) and go back to step 4.
15. [ ] **smoke-web**: `pnpm run dev:web` prints Vite's `➜  Local:   http://127.0.0.1:<port>/` line within 3 minutes; then stop it (Ctrl-C). Sync kills the whole process tree itself.
16. [ ] **smoke-desktop**: `pnpm run dev:desktop` prints the desktop log line `INFO (#…): backend ready` within 7 minutes (it prints Vite's `Local:` line and Electron's `app ready` earlier; neither counts) and the H3 window opens; then stop it.

Commit any fixes you made after step 6 on the Sync Branch.

If a Release changes an English message Rebrand renames, step 4 reports its catalog key as `TARGET NOT FOUND`. Regenerate the keys with Upstream's catalogs in place: `git checkout vX.Y.Z -- apps/web/src/i18n/translations apps/desktop/src/i18n/translations apps/mobile/src/i18n/translations`, then `node fork/rebrand-catalog-keys.ts`, `node fork/rebrand.ts` and `pnpm exec vp fmt apps/web/src/i18n/translations apps/desktop/src/i18n/translations apps/mobile/src/i18n/translations`.

## Root scripts H3 retires

These Upstream root scripts stay in `package.json` (H3 never edits it), but H3 doesn't use them, and `icons:check` and `release:smoke` fail on H3's tree:

- `pnpm icons:export` / `pnpm icons:check`: render the `assets/*/app-icon.icon` bundles with Icon Composer and compare the PNG/ICO exports byte for byte. H3's icons are the placeholders `fork/icons/generate.ts` draws, which Rebrand's swap rules copy over every export, so the check always reports them as stale. Don't run `icons:export`: it overwrites them (re-run `node fork/rebrand.ts` if it happened). Regenerate H3's icons with `node fork/icons/generate.ts` instead.
- `pnpm release:smoke`: Upstream's release tooling check. It runs `.github/scripts/relay-state-output.test.cjs`, which H3 deletes with Upstream's workflows (`fork/workflow-coupled.json`), and H3 makes no releases.

## After the Sync

- [ ] `git log main..sync/vX.Y.Z` shows the merge of `vX.Y.Z` and H3's commits only. `git diff main...sync/vX.Y.Z -- .github/workflows` deletes Upstream workflows only.
- [ ] Push the Sync Branch and open a PR to `main` by hand: `git push -u origin sync/vX.Y.Z`, then `gh pr create --repo heinafk/h3 --base main --head sync/vX.Y.Z`.
- [ ] `fork-check` passes on the PR. Merge it (never force-push `main`).
