# H3 fork changes

Every edit H3 makes to an Upstream file, so a sync can re-apply each Hook Point after a conflict. Fork code itself lives in fork-owned folders and is not listed file by file.

- **Last sync**: Upstream Release `v0.1.14` (2026-12-05).
- **Find every marker**: `git grep -n '\[fork\] start'`. Each block below is one reason; a file can hold several markers for it.

## Fork-owned folders

| Folder                   | Holds                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| `fork/`                  | Fork docs: `GLOSSARY.md`, `FORK_CHANGES.md`, `SYNC.md`, `docs/adr/`                                   |
| `apps/web/src/fork/`     | Files Zone, File Tree, Editor Pane, Editor Pane store, split hook, H3 theme, update pill label, tests |
| `apps/desktop/src/fork/` | Desktop update block and its tests                                                                    |

## Hook Points

| #   | File                                                    | Reason                            | What it wraps                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `apps/web/src/components/Sidebar.tsx`                   | Files Zone above the Threads Zone | Import, and `<SidebarFilesZone />` inserted between `SidebarChromeHeader` and `SidebarContent`. Main sync risk: the file is ~4,000 lines and changes often. If Upstream reshapes the area around `SidebarContent`, re-apply this line first.              |
| 2   | `apps/web/src/components/ThreadRouteView.tsx`           | Editor Pane above the Chat Pane   | Import, and `<ThreadEditorChatSplit threadRef={serverThreadRef ?? draftRedirect ?? null}>` around `{view}` inside `HiddenThreadContext`.                                                                                                                  |
| 3   | `apps/web/src/components/files/FilePreviewPanel.tsx`    | Editor Pane hides the explorer    | Optional `hideExplorer` prop (interface and destructuring), `!hideExplorer &&` in front of `showExplorer`, and the guard on the explorer toggle button.                                                                                                   |
| 4   | `apps/web/src/themePalette.ts`                          | H3 theme preset and default       | Import, and `...FORK_THEMES` appended to `BUILT_IN_THEME_DEFINITIONS` (theme lookup).                                                                                                                                                                     |
| 4   | `apps/web/src/hooks/useTheme.ts`                        | H3 theme preset and default       | Import, and `readThemePreference` returning `FORK_DEFAULT_THEME` when nothing valid is stored. A stored choice (including `system`) still wins.                                                                                                           |
| 4   | `apps/web/src/components/settings/ThemeSettings.tsx`    | H3 theme preset and default       | Import, and `...FORK_THEMES` in `MAINTAINER_THEMES` (Settings → Appearance list).                                                                                                                                                                         |
| 4   | `apps/web/src/components/CommandPaletteThemeItems.tsx`  | H3 theme preset and default       | Import, and `...FORK_THEMES` in the command palette theme list.                                                                                                                                                                                           |
| 4   | `apps/web/index.html`                                   | H3 theme preset and default       | Boot script: `findCustomTheme` returns H3's splash colors for `h3`, and an empty `t3code:theme` reads as `h3`. Keep its colors in step with `apps/web/src/fork/themes/h3Theme.ts`.                                                                        |
| 5   | `apps/desktop/src/updates/DesktopUpdates.ts`            | Block download and install        | Import; `make` reads `ForkBlocksUpdateInstall`; `setState` puts the "sync your fork" message on an offered release; `downloadAvailableUpdate` and `installWithExpectedVersion` refuse and return early.                                                   |
| 5   | `apps/desktop/src/main.ts`                              | Block download and install        | Import, and `Layer.provide(layerForkBlocksUpdateInstall)` on the `DesktopUpdates.layer` in the app graph. The flag defaults to off, so Upstream's own update tests keep passing.                                                                          |
| 6   | `apps/web/src/components/desktopUpdate.logic.ts`        | Update pill label                 | Import, and `getDesktopUpdateButtonTooltip` returning the translated "New upstream release vX: sync your fork" for a blocked offer. The pill keeps its action so it and the release notes stay visible; the desktop refuses the download without a toast. |
| 6   | `apps/web/src/components/sidebar/SidebarUpdatePill.tsx` | Update pill label                 | Import, and `forkSyncOffer` keeping a blocked app update out of "Update everything" (`localUpdateVersion` is null for it).                                                                                                                                |
| —   | `AGENTS.md`                                             | H3 fork agent config              | Fork section appended in a Markdown Fork Marker.                                                                                                                                                                                                          |
| —   | `docs/agents/domain.md`                                 | H3 fork agent config              | Points the domain docs at `fork/GLOSSARY.md` and `fork/docs/adr/` (fork-added file, no marker).                                                                                                                                                           |

## Translations

New UI text is appended at the end of each `apps/web/src/i18n/translations/*.json` catalog, not regenerated in place, because `gt generate` reorders Upstream's entries. On a conflict, take theirs, then re-append the fork keys: "Editor", "Close editor", "Resize editor", "This thread has no folder to open files from.", "Show files", "Fold files", "Resize files", and "New upstream release v{version}: sync your fork". Run `pnpm run i18n:check` afterwards.

## Extra npm packages

None.

## Branding

T3 branding is kept while H3 is private. To publish, rebrand through `apps/web/src/branding.ts`, `apps/web/src/branding.logic.ts` and `assets/`, remove T3 names and logos, and say the app is unofficial, as `TRADEMARK.md` requires.

## Known gaps

- The File Tree and Editor Pane refresh when the thread's latest run starts or settles, not after every agent file change mid-run.
- Links inside the Editor Pane that point at a folder do nothing; folders belong to the File Tree.
