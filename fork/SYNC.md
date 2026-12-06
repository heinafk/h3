# Syncing H3 with Upstream

Sync only stable Releases (`vX.Y.Z`). Never merge nightlies or `-preview` tags. Merge, never rebase. Aim to stay less than two weeks behind Upstream.

## Checklist

1. **Fetch tags**: `git fetch upstream --tags`, then pick the newest stable tag: `git tag -l 'v*' --sort=-v:refname | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head -1`.
2. **Branch**: `git switch main && git switch -c sync/vX.Y.Z`.
3. **Merge**: `git merge vX.Y.Z`.
4. **Resolve conflicts**:
   - Generated files (`pnpm-lock.yaml`, `apps/web/src/routeTree.gen.ts`): `git checkout --theirs <file>`, then regenerate in step 5. Never hand-merge them.
   - Upstream files with a Fork Marker: take theirs, then re-apply each Hook Point from `FORK_CHANGES.md`. If Upstream reshaped the sidebar thread scroll area, re-apply that wrapper first.
   - Find leftovers with `git grep -n '\[fork\] start'` and compare with `FORK_CHANGES.md`.
5. **Regenerate**: `pnpm install` (rewrites the lockfile), then build or run `dev:web` once so TanStack regenerates the route tree.
6. **Check** (all must pass):
   - `pnpm run typecheck`
   - `pnpm run lint`
   - `pnpm run test`
   - `pnpm run i18n:check`
7. **Smoke-test**: `pnpm run dev:web` and `pnpm run dev:desktop`. Check the Files Zone, Editor Pane, H3 theme and the update pill.
8. **Land**: `git switch main && git merge --no-ff sync/vX.Y.Z`.
9. **Record**: update `FORK_CHANGES.md` (Hook Points that moved, the synced Release in "Last sync").
