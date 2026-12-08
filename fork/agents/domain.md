# Domain Docs

How the engineering skills should consume H3's domain documentation when exploring the codebase.

H3 is a fork of T3 Code. Upstream owns the repo root and `/docs`, so all H3 domain docs live under `fork/`.

## Before exploring, read these

- **`fork/GLOSSARY.md`**: H3's single glossary (single-context).
- **`fork/docs/adr/`**: read ADRs that touch the area you're about to work in.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved. When it does, it writes to `fork/GLOSSARY.md` and `fork/docs/adr/`, never to a root `GLOSSARY.md` or Upstream's `/docs`.

## File structure

Single-context, scoped to `fork/`:

```
/
├── AGENTS.md                ← Upstream's, plus the [fork] block at the top
├── docs/                    ← Upstream's; H3 does not write here
└── fork/
    ├── AGENTS.md
    ├── GLOSSARY.md
    ├── agents/
    │   ├── domain.md
    │   └── issue-tracker.md
    └── docs/adr/
        ├── 0001-sync-by-merging-stable-release-tags.md
        └── 0002-rebrand-by-script.md
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `fork/GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR in `fork/docs/adr/`, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0001 (sync by merging stable Release tags), but worth reopening because…_
