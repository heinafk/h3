# 0001. Sync by merging stable Release tags

- Status: accepted
- Date: 2026-12-08
- Spec: heinafk/h3#3

## Context

H3 is a personal, unofficial fork of T3 Code (Upstream: `pingdotgg/t3code`). It lives in its own public repo, `heinafk/h3`. I need a repeatable way to bring each new Upstream Release into H3, without redoing the setup by hand each time, and without rewriting `main`'s history.

Upstream ships about 30 GitHub Actions workflows (release, AUR publish, relay deploy, issue/PR bots). Left in place, they would run against my fork.

## Decision

- H3 is a **standalone public repo**, not a GitHub fork. Upstream is reached through an `upstream` remote.
- H3 tracks **stable Releases only** (`vX.Y.Z`). Nightlies never count.
- Each Sync **merges** one Release tag into H3 on its own Sync Branch `sync/vX.Y.Z`, created from `main`. The first one (`v0.1.14`) is a fresh merge with `--allow-unrelated-histories`.
- A Sync runs Rebrand and the checks on the Sync Branch, and reaches `main` only through a PR. It never touches or pushes `main`, and `main` is never force-pushed.
- **Upstream workflows are dropped.** Every Sync deletes `.github/workflows/*` except H3's own `fork-check.yml`.
- `node fork/sync.ts vX.Y.Z` runs the procedure; `fork/SYNC.md` is the checklist for following or auditing it by hand.

## Rejected alternatives

- **The GitHub Fork button.** A GitHub fork stays tied to Upstream: `gh` and the GitHub UI default to the parent repo, PRs aim at Upstream by default, and it suggests a contribution relationship H3 doesn't have. A standalone repo with an `upstream` remote gives the same merge path without that.
- **Rebasing H3 onto each Release.** Rebasing rewrites H3's history and needs a force-push to `main` every time. Merging keeps history intact, records which Release came in when, and resolves conflicts once per Sync.
- **Tracking nightlies (or Upstream `main`).** Nightlies change daily and aren't stable. Following them would mean constant Syncs, Rebrand rule upkeep and breakage. Stable tags are known-good points worth the cost of a Sync.
- **Keeping Upstream's workflows.** They would release, publish, deploy and run bots from my fork. H3 runs one CI check of its own instead.

## Consequences

- Each Sync is one command plus a PR review, and conflicts land on a Sync Branch, never on `main`.
- H3 lags Upstream until the next stable Release.
- Any Upstream workflow change is discarded on each Sync; `fork-check.yml` is the only CI.
