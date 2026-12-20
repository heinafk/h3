# 0005. Explorer and File Pane as an H3 layout around Upstream's file pieces

- Status: proposed (design settled 2026-12-20; building needs its own approval)
- Date: 2026-12-20

## Context

H3 wants an IDE-like layout on web and desktop: a file tree at the top of the sidebar (the Explorer) with the thread search, New thread and thread list below it, and the file being worked on shown above the chat (the File Pane). Upstream already has a file tree and an editable file viewer, but only inside the right panel, and its sidebar and chat view are among its largest, busiest components.

## Decision

- The Explorer and File Pane reuse Upstream's file tree and file viewer, including editing, saving and every preview type. H3 adds the layout around them, plus one optional viewer switch that hides the viewer's own file tree, since the Explorer already shows it. Purely visual tweaks to the reused pieces (header layout, surfaces, spacing) live in one H3 stylesheet keyed on Upstream's stable data attributes, so a Sync that breaks them breaks only the look.
- The H3 pieces (Explorer, File Pane, the sidebar and chat splits, the setting) live in H3-owned files in their own folder. Upstream files get one small Fork Marker each where a piece is mounted (the sidebar, the chat view, the per-device settings, and the right panel's `openFile`), and the file viewer gets markers around its one tree switch.
- Every workspace-file open (chat links, mentions, chips, project search, the file picker, diffs) goes to the File Pane through that single `openFile` switch. Uploaded attachments and Upstream's own right-panel Files tab stay in the right panel.
- The layout is a per-device setting, on by default. Turned off, H3 behaves exactly like Upstream. Web and desktop only; mobile keeps its own file navigator.
- The Explorer follows the active thread's Workspace and never delays a thread switch. It loads after the thread renders, reloads only when the Workspace changes or Upstream reports that its files changed, and keeps each Workspace's expanded folders in memory.

## Considered Options

- **Rewriting Upstream's sidebar and chat view in place.** Tighter integration, but large hand edits in two of Upstream's most-changed files would conflict on every Sync.
- **Building H3's own tree and viewer.** Full control, but it duplicates virtualization, previews, editing and remote support that Upstream already maintains.
- **Routing only chat links to the File Pane.** Fewer behaviour changes, but search and the file picker would then open files in a different place from chat.

## Consequences

- If Upstream renames `openFile`, restructures the sidebar or chat view, or changes its file components' props or data attributes, the mount points, the viewer switch or the H3 stylesheet must be re-checked on a Sync.
- With the layout on, Upstream's right-panel Files tab is a second tree that opens files in the File Pane. Hiding it would be a separate decision.
