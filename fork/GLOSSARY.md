# H3 Glossary

H3 is a personal, unofficial fork of T3 Code. These are the words H3's docs, issues, tickets and tooling use.

## Terms

**Upstream**
pingdotgg/t3code.

**Release**
A stable tag `vX.Y.Z`; nightlies never count.

**Sync**
The whole procedure of bringing one Release into H3: merge, Rebrand and checks.

**Sync Branch**
`sync/vX.Y.Z`.

**Fork Marker**
A `[fork]` comment around H3's edit inside an Upstream file.

**Rebrand**
Re-applying H3's name, icons and notice to Upstream files; one step of a Sync.

**H3 Theme**
H3's own theme, offered next to Upstream's themes. Every H3 client shows it until the user picks another.

**Author**
Who sent a message in a thread: the user, the agent, or a guest.
_Avoid_: sender

**Author Name**
The name shown for an Author on their messages.
_Avoid_: username, handle

**Workspace**
The folder a thread works in: its worktree if it has one, otherwise its project's folder.

**Explorer**
The file tree at the top of the sidebar, showing the active thread's Workspace.
_Avoid_: project folder, file browser

**File Pane**
The area above the chat that shows the one Workspace file opened from the Explorer, chat, search or a diff.
_Avoid_: middle panel, editor

## Relationships

- A **Sync** brings in exactly one **Release**, on its own **Sync Branch**.
- Each message has exactly one **Author**; consecutive messages from the same **Author** show the **Author Name** once.
- The **Explorer** follows the active thread's **Workspace**; every Workspace file opened, from it or elsewhere, shows in the **File Pane**, one file at a time, remembered per thread.
- **Rebrand** is one step of a **Sync**. It is preferred over **Fork Marker** edits for changing Upstream files.
