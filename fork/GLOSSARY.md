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

## Relationships

- A **Sync** brings in exactly one **Release**, on its own **Sync Branch**.
- Each message has exactly one **Author**; consecutive messages from the same **Author** show the **Author Name** once.
- **Rebrand** is one step of a **Sync**. It is preferred over **Fork Marker** edits for changing Upstream files.
