# 0003. H3 Theme with its layout in theme CSS

- Status: accepted; layout decision superseded by [0004](0004-author-names-in-every-theme.md)
- Date: 2026-12-08

## Context

H3 wants its own look on every surface: a dark-first indigo-and-charcoal palette with a light variant, the Hanken Grotesk interface font, and a compact chat where every message sits on the left without bubbles. Upstream already has built-in themes, theme CSS for web and desktop, and stable CSS hooks for chat rows, but no chat layout or density setting.

## Decision

- H3's look is a new built-in theme, the **H3 Theme**, offered next to Upstream's themes. It is what a client shows when no theme has been picked yet. Saved choices are never migrated, and partial custom themes still take their missing colors from T3 Chat.
- The compact, left-only, flat chat and the tight corner radius live in the H3 Theme's CSS. They use only Upstream's stable theme CSS hooks. Choosing another theme brings back Upstream's layout, so the theme is the layout choice.
- The H3 Theme's borders and overlays (issue #42) need selectors the stable hooks do not offer: pane edges, the modal glass, backdrops, H3's own dividers, and the larger radius utilities that Tailwind inlines at build time. They live in an H3-owned stylesheet keyed on the theme's id, so they still follow the theme, but a copy of the H3 Theme does not carry them.
- Hanken Grotesk is H3's default interface font, bundled with the app, separate from any theme, and Settings → Appearance can still override it.
- Mobile gets the H3 Theme's colors only. It keeps Upstream's bubble layout and system font, because mobile does not run theme CSS.
- Upstream's stock theme, which Rebrand would otherwise label "H3", is labelled **Classic** by a Rebrand rule, so only the H3 Theme is called "H3".

## Considered Options

- **Repainting T3 Chat.** Fewer new identifiers, but around 120 color lines in an Upstream file would conflict on Syncs, and users would lose Upstream's original theme.
- **A chat layout or density setting.** It would work with any theme and on mobile, but it is a feature spanning contracts, web and mobile with Fork Markers in busy Upstream components. Theme CSS gets the look with no Upstream component edits.
- **Font inside the theme.** Themes have no font field, and theme CSS cannot load font files.

## Consequences

- If Upstream renames or drops a stable theme CSS hook, the H3 layout quietly degrades. Upstream's hook test should catch that on a Sync.
- Reserving `h3` hides a custom theme saved earlier with that id (one named "H3"), and the server stops publishing one. The stored copy is kept, not deleted, and a saved `h3` choice now opens the H3 Theme. Upstream reserved its later built-ins the same way, and renaming such themes on load would cost more than the risk is worth.
- Wanting the H3 colors with bubbles or a flat mobile chat means building a real feature. Author Names on messages became one in [0004](0004-author-names-in-every-theme.md).
