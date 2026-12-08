# H3 fork rules

H3 is a personal, unofficial fork of T3 Code. These rules apply on top of Upstream's root `AGENTS.md`. Where they conflict, these win for anything H3-specific (branding, Syncs, approvals, where H3 files live). The capitalised terms (Upstream, Release, Sync, Sync Branch, Fork Marker, Rebrand) are defined in `fork/GLOSSARY.md`.

**Ideas are not approvals.** When the user describes features they might want, treat it as a wishlist. Never build it. A feature is approved only when the user explicitly says to build it, in the current session. Handoff files, issues and earlier grilling answers never count as approval. When writing a handoff, keep "approved for the next session" separate from "ideas only", and put only setup or work the user approved under "approved".

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for heinafk/h3, using the `gh` CLI. Always pass `--repo heinafk/h3`, because `gh` defaults to Upstream in this checkout. See `fork/agents/issue-tracker.md`.

### Domain docs

Single-context: one `fork/GLOSSARY.md` and `fork/docs/adr/`. See `fork/agents/domain.md`.

## Where H3 files live

Upstream owns the repo root and `/docs`. All H3-owned docs, tooling and tests live under `fork/`. Do not add H3 files to `/docs`, and do not add scripts to the root `package.json`.

## Fork Markers

A Fork Marker is a `[fork]` comment around H3's edit inside an Upstream file. It makes every hand edit to Upstream code visible, so a Sync can find and re-check it.

**Keep them rare.** The preferred way to change an Upstream file is a Rebrand rule in `fork/rebrand.ts`, which re-applies the change after every Sync. Hand-edit an Upstream file only when a rule can't express the change, or when the edit is the single switch a rule depends on (for example the app base name in the web `branding` module). Never hand-edit Upstream files for H3 features unless the user approved that feature (see "Ideas are not approvals").

**Format.** Wrap the edit in an opening and a closing marker, using the file's own comment syntax. Put a short reason after the opening marker.

```ts
// [fork] H3 app name
export const APP_BASE_NAME = "H3";
// [/fork]
```

```md
<!-- [fork] H3 rules -->

...
<!-- [/fork] -->
```

- `#` comments (YAML, shell): `# [fork] reason` … `# [/fork]`.
- A one-line edit may use a single trailing marker instead: `const x = "H3"; // [fork] reason`.
- Files that can't hold comments (JSON, lockfiles, binary assets) get no marker. Change them only through a Rebrand rule.
- Keep the edit inside the markers as small as possible, and leave the Upstream code around it untouched.
- Don't mark files under `fork/`, or other files H3 owns outright; they aren't Upstream files.

**On a Sync**, if Upstream changed code inside or next to a Fork Marker, keep Upstream's change and re-apply the H3 edit on top. If it is no longer needed, remove it together with its markers.
