# H3 Glossary

Vocabulary for the H3 fork. Upstream's own glossary (`docs/internals/00_glossary.md`) covers T3 Code terms and is never edited here.

- **Upstream**: `pingdotgg/t3code`, the `upstream` git remote.
- **Release**: an Upstream stable tag `vX.Y.Z`. Nightlies and `-preview` tags are not Releases.
- **Sync Branch**: `sync/vX.Y.Z`, branched from `main`, where one Release is merged and checked before it lands on `main`.
- **Fork Marker**: the comment pair wrapping a fork edit in an Upstream file: `// [fork] start: <reason>` … `// [fork] end` (`<!-- [fork] start: … -->` in Markdown).
- **Hook Point**: a place in an Upstream file that holds a Fork Marker. Every Hook Point is listed in `FORK_CHANGES.md`.
- **File Tree**: the file browser for the active thread's folder (its worktree if it has one, otherwise its project folder).
- **Files Zone**: the top part of the left sidebar, showing the File Tree. Hidden when the active thread has no folder.
- **Threads Zone**: the bottom part of the left sidebar, Upstream's thread list unchanged.
- **Editor Pane**: the top part of the middle panel, showing one file at a time (no tabs).
- **Chat Pane**: the bottom part of the middle panel, Upstream's chat unchanged. Fills the middle panel when no file is open.
