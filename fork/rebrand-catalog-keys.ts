// Regenerates fork/rebrand-catalog-keys.json (old -> new keys of renamed messages) by running
// `gt generate` in each app and restoring the catalogs. Needs `pnpm install`, renamed sources and
// Upstream's catalogs in place; then run `node fork/rebrand.ts` again (steps: fork/SYNC.md).

import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import { renameEnglish } from "./rebrand.ts";

const ROOT = NodePath.join(import.meta.dirname, "..");
const KEYS_FILE = NodePath.join(import.meta.dirname, "rebrand-catalog-keys.json");
const APPS = ["apps/web", "apps/desktop", "apps/mobile"];

type Message =
  | string
  | number
  | boolean
  | null
  | readonly Message[]
  | { readonly [key: string]: Message };

function rename(message: Message): Message {
  if (typeof message === "string") return renameEnglish(message);
  if (typeof message !== "object" || message === null) return message;
  if (Array.isArray(message)) return message.map(rename);
  return Object.fromEntries(Object.entries(message).map(([key, value]) => [key, rename(value)]));
}

function readCatalog(path: string): Record<string, Message> {
  return JSON.parse(NodeFS.readFileSync(path, "utf8")) as Record<string, Message>;
}

const existing: Record<string, Record<string, string>> = NodeFS.existsSync(KEYS_FILE)
  ? (JSON.parse(NodeFS.readFileSync(KEYS_FILE, "utf8")) as Record<string, Record<string, string>>)
  : {};
const result: Record<string, Record<string, string>> = {};
let failed = false;

for (const app of APPS) {
  const dir = `${app}/src/i18n/translations`;
  const catalogDir = NodePath.join(ROOT, dir);
  const saved = new Map<string, Buffer>();
  for (const name of NodeFS.readdirSync(catalogDir)) {
    saved.set(name, NodeFS.readFileSync(NodePath.join(catalogDir, name)));
  }
  const before = readCatalog(NodePath.join(catalogDir, "en.json"));
  const gt = NodeChildProcess.spawnSync(
    process.execPath,
    ["node_modules/gt/bin/main.js", "generate"],
    { cwd: NodePath.join(ROOT, app), encoding: "utf8" },
  );
  const after = gt.status === 0 ? readCatalog(NodePath.join(catalogDir, "en.json")) : undefined;
  for (const [name, bytes] of saved) NodeFS.writeFileSync(NodePath.join(catalogDir, name), bytes);
  if (after === undefined) {
    console.error(`${app}: gt generate failed\n${gt.stdout}${gt.stderr}`);
    failed = true;
    continue;
  }

  // Keys Rebrand already moved stay, as long as gt still produces the new key.
  const keys: Record<string, string> = {};
  for (const [oldKey, newKey] of Object.entries(existing[dir] ?? {})) {
    if (newKey in after) keys[oldKey] = newKey;
  }
  const removed = Object.keys(before).filter((key) => !(key in after));
  const added = Object.keys(after).filter((key) => !(key in before));
  const unmatched: string[] = [];
  for (const newKey of added) {
    const expected = JSON.stringify(after[newKey]);
    const oldKey = removed.find(
      (key) => !(key in keys) && JSON.stringify(rename(before[key] as Message)) === expected,
    );
    if (oldKey === undefined) unmatched.push(newKey);
    else keys[oldKey] = newKey;
  }
  for (const key of unmatched) {
    console.warn(`${app}: new key ${key} is not a renamed message: ${JSON.stringify(after[key])}`);
  }
  console.log(`${app}: ${Object.keys(keys).length} renamed message key(s)`);
  if (Object.keys(keys).length > 0) result[dir] = keys;
}

if (failed) {
  process.exitCode = 1;
} else {
  NodeFS.writeFileSync(KEYS_FILE, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`wrote ${NodePath.relative(ROOT, KEYS_FILE)}; now run node fork/rebrand.ts`);
}
