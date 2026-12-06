# 0001: Sync by merging stable Release tags into a standalone repo

Status: accepted (2026-12-06)

## Context

H3 customizes T3 Code's web and desktop apps. Upstream ships a stable Release every 3–7 days and touches hundreds of files each time. A fork that falls behind gets expensive to sync, and desktop auto-update would replace the fork with the official build.

## Decision

- H3 is a standalone repo cloned from Upstream, with an `upstream` remote. The GitHub Fork button is not used, because a fork of a public repo cannot be made private.
- Each sync merges one stable Release tag (`vX.Y.Z`) into a `sync/vX.Y.Z` Sync Branch, runs the checks in `fork/SYNC.md`, then merges into `main`.
- Fork code lives in fork-owned folders. Each edit to an Upstream file is a small Fork Marker at a Hook Point listed in `fork/FORK_CHANGES.md`.

## Rejected alternatives

- **GitHub Fork button**: cannot make a fork of a public repo private, and ties visibility to Upstream.
- **Rebasing onto Upstream**: rewrites fork history and replays every fork commit on each sync. Merging keeps one reviewable merge per sync.
- **Syncing only when needed**: lets drift pile up until one sync is too big to review.
- **Tracking nightlies**: too much churn and too many half-finished changes.
