# 0004. Author Names in every theme

- Status: accepted
- Date: 2026-12-09
- Supersedes: the layout decision in [0003](0003-h3-theme-with-layout-in-theme-css.md)

## Context

H3 wants its chat to read like a conversation between named people: every message shows its Author Name, and consecutive messages from the same Author show it once. ADR 0003 made the theme the layout choice, with the H3 Theme getting its flat chat from theme CSS alone and no Upstream component edits. A visible name is a new element, not a restyle, so theme CSS cannot add it. H3 also means to grow its own features over time rather than stay a reskin.

## Decision

- Author Names are a feature of the chat, not of a theme. They work in every theme behind a per-device Appearance toggle, on by default.
- Components render the name. Upstream themes put it above the bubble, on the bubble's side. The H3 Theme's CSS turns it into a fixed, right-aligned name column on the left, using new stable theme CSS hooks.
- The user's Author Name is their git `user.name` for the thread's project, read on the server. Guests see "private" in its place, so a guest link never exposes it.
- Upstream edits are thin wiring in Fork Markers; the logic lives in H3-owned modules.

## Considered Options

- **Names only in the H3 Theme.** It keeps "theme = layout", but the name element and the data behind it are needed anyway, and other themes would lose the feature for no gain.
- **A profile name set in Settings.** It needs storage and UI of its own. The git name already exists and is per project.
- **Sending the name on the project stream.** It fits the existing data, but it means editing the stream's update logic. A small request per project touches less Upstream code.

## Consequences

- More Fork Markers in busy Upstream chat components, so Syncs touching the timeline need more care.
- The H3 Theme's layout now depends on both theme CSS and the new hooks. If Upstream changes the rows, the hook test should catch it on a Sync.
- Mobile is unchanged. Author Names on mobile would be a separate decision.
