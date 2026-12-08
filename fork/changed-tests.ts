// `node fork/changed-tests.ts <ref>` runs the Vitest files beside the files changed since the
// merge base with <ref>, picked like scripts/check-changed.ts, since H3 has no Upstream CI.
// Browser tests are listed and skipped: fork-check doesn't install Chromium.

import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

const CODE = /\.(?:[cm]?[jt]sx?|astro)$/;
const TEST = /\.test\.[cm]?[jt]sx?$/;
const BROWSER_TEST = /\.browser\.test\.[cm]?[jt]sx?$/;
const OWN_RUNNER = /^(?:fork|\.github)\//;

export const selectTests = (
  changed: readonly string[],
  listDir: (dir: string) => readonly string[],
) => {
  const tests = new Set<string>();
  for (const file of changed.filter((file) => CODE.test(file))) {
    if (TEST.test(file)) tests.add(file);
    const dir = NodePath.posix.dirname(file);
    const prefix = `${NodePath.posix.basename(file).replace(CODE, "")}.`;
    for (const entry of listDir(dir)) {
      if (entry.startsWith(prefix) && TEST.test(entry)) tests.add(NodePath.posix.join(dir, entry));
    }
  }
  const selected = [...tests].filter((file) => !OWN_RUNNER.test(file)).sort();
  return {
    run: selected.filter((file) => !BROWSER_TEST.test(file)),
    skipped: selected.filter((file) => BROWSER_TEST.test(file)),
  };
};

const git = (args: readonly string[]) =>
  NodeChildProcess.execFileSync("git", args, { encoding: "utf8" }).trim();

function main(args: readonly string[]) {
  const [ref] = args;
  if (args.length !== 1 || !ref) {
    console.error("usage: node fork/changed-tests.ts <ref>");
    return 2;
  }
  const base = git(["merge-base", "HEAD", ref]);
  const changed = git(["diff", "--name-only", "--no-renames", "--diff-filter=d", base, "HEAD"])
    .split("\n")
    .filter(Boolean);
  const { run, skipped } = selectTests(changed, (dir) =>
    NodeFS.existsSync(dir) ? NodeFS.readdirSync(dir) : [],
  );
  console.log(`${changed.length} files changed since ${base.slice(0, 12)} (${ref}).`);
  for (const file of skipped) console.log(`skipped browser test: ${file}`);
  if (run.length === 0) {
    console.log("No Vitest files beside the changed files.");
    return 0;
  }
  console.log(`Running ${run.length} test files:\n  ${run.join("\n  ")}`);
  const result = NodeChildProcess.spawnSync(
    "pnpm",
    ["exec", "vp", "test", "run", "--passWithNoTests", ...run],
    { stdio: "inherit" },
  );
  return result.status ?? 1;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
