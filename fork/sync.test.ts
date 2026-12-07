import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeTest from "node:test";

import { makeRunner, sync, type Command, type Runner, type SmokeCommand } from "./sync.ts";

const SCRIPT = NodePath.join(import.meta.dirname, "sync.ts");
const TAG = "v1.1.0";
const SYNC_BRANCH = `sync/${TAG}`;

// Stand-in for fork/rebrand.ts inside the scratch repo: swaps "T3 Code" for "H3" in every file
// outside fork/ and .git, and with --check fails while any "T3 Code" is left.
const FAKE_REBRAND = `
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
const root = NodePath.join(import.meta.dirname, "..");
const files = NodeFS.readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => NodePath.relative(root, NodePath.join(entry.parentPath, entry.name)))
  .filter((file) => !file.startsWith(".git" + NodePath.sep) && !file.startsWith("fork" + NodePath.sep));
let left = 0;
for (const file of files) {
  const content = NodeFS.readFileSync(NodePath.join(root, file), "utf8");
  if (process.argv.includes("--check")) left += content.includes("T3 Code") ? 1 : 0;
  else NodeFS.writeFileSync(NodePath.join(root, file), content.replaceAll("T3 Code", "H3"));
}
process.exitCode = left > 0 ? 1 : 0;
`;

// git isolated from the user's config and from GIT_* variables a hook may export.
function gitEnv(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!key.startsWith("GIT_")) env[key] = value;
  }
  const config = NodePath.join(home, "empty.gitconfig");
  NodeFS.writeFileSync(config, "");
  const settings: Record<string, string> = {
    "user.name": "Fixture",
    "user.email": "fixture@example.invalid",
    "commit.gpgsign": "false",
    "tag.gpgsign": "false",
    "core.hooksPath": NodePath.join(home, "no-hooks"),
    "init.defaultBranch": "main",
    "advice.detachedHead": "false",
  };
  env.GIT_CONFIG_GLOBAL = config;
  env.GIT_CONFIG_NOSYSTEM = "1";
  env.GIT_CONFIG_COUNT = String(Object.keys(settings).length);
  for (const [index, [key, value]] of Object.entries(settings).entries()) {
    env[`GIT_CONFIG_KEY_${index}`] = key;
    env[`GIT_CONFIG_VALUE_${index}`] = value;
  }
  return env;
}

interface Fixture {
  readonly root: string;
  readonly upstream: string;
  readonly origin: string;
  readonly env: NodeJS.ProcessEnv;
  git(cwd: string, ...args: string[]): string;
  write(cwd: string, path: string, content: string): void;
}

// Upstream repo with Release v1.0.0 and v1.1.0 (plus a nightly), an H3 clone whose `main` holds
// v1.0.0 with Rebrand applied and Upstream's workflows dropped, and a bare `origin` for H3.
function makeFixture(t: NodeTest.TestContext): Fixture {
  const home = NodeFS.realpathSync(
    NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "h3 sync & (fixture) ")),
  );
  t.after(() => NodeFS.rmSync(home, { recursive: true, force: true }));
  const env = gitEnv(home);
  const git = (cwd: string, ...args: string[]): string =>
    NodeChildProcess.execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
  const write = (cwd: string, path: string, content: string): void => {
    NodeFS.mkdirSync(NodePath.dirname(NodePath.join(cwd, path)), { recursive: true });
    NodeFS.writeFileSync(NodePath.join(cwd, path), content);
  };

  const upstream = NodePath.join(home, "upstream");
  NodeFS.mkdirSync(upstream);
  git(upstream, "init", "--quiet");
  write(upstream, "README.md", "# T3 Code\n");
  write(upstream, "app.txt", "Welcome to T3 Code\n");
  write(upstream, ".github/workflows/ci.yml", "name: CI\n");
  write(upstream, ".github/workflows/release.yml", "name: Release\n");
  git(upstream, "add", "-A");
  git(upstream, "commit", "--quiet", "-m", "v1.0.0");
  git(upstream, "tag", "-a", "v1.0.0", "-m", "v1.0.0");

  const root = NodePath.join(home, "h3");
  git(home, "clone", "--quiet", upstream, root);
  git(root, "remote", "rename", "origin", "upstream");
  write(root, "fork/rebrand.ts", FAKE_REBRAND);
  write(root, ".github/workflows/fork-check.yml", "name: H3 check\n");
  git(root, "rm", "--quiet", ".github/workflows/ci.yml", ".github/workflows/release.yml");
  NodeChildProcess.execFileSync(process.execPath, ["fork/rebrand.ts"], { cwd: root, env });
  git(root, "add", "-A");
  git(root, "commit", "--quiet", "-m", "H3 on v1.0.0");

  const origin = NodePath.join(home, "origin.git");
  git(home, "init", "--quiet", "--bare", origin);
  git(root, "remote", "add", "origin", origin);
  git(root, "push", "--quiet", "origin", "main");

  write(upstream, "feature.txt", "New in T3 Code\n");
  write(upstream, ".github/workflows/ci.yml", "name: CI\non: push\n");
  write(upstream, ".github/workflows/nightly.yml", "name: Nightly\n");
  git(upstream, "add", "-A");
  git(upstream, "commit", "--quiet", "-m", "v1.1.0");
  git(upstream, "tag", "-a", TAG, "-m", TAG);
  write(upstream, "nightly.txt", "nightly\n");
  git(upstream, "add", "-A");
  git(upstream, "commit", "--quiet", "-m", "nightly");
  git(upstream, "tag", "-a", "v1.1.1-nightly.20261208.1", "-m", "nightly");

  return { root, upstream, origin, env, git, write };
}

interface Recorder {
  readonly runner: Runner;
  readonly commands: Command[];
  readonly smokes: SmokeCommand[];
}

// Runs git and node for real; replaces pnpm and the dev smoke tests, and fails `failStep`.
function recordingRunner(fixture: Fixture, failStep?: string): Recorder {
  const real = makeRunner({ env: fixture.env, echo: false });
  const commands: Command[] = [];
  const smokes: SmokeCommand[] = [];
  const runner: Runner = {
    run: async (command) => {
      commands.push(command);
      if (command.step === failStep) return { code: 1, stdout: "" };
      if (command.command === "pnpm") return { code: 0, stdout: "" };
      if (command.command === process.execPath && command.args[0] === "--test") {
        return { code: 0, stdout: "" };
      }
      return real.run(command);
    },
    smoke: async (command) => {
      smokes.push(command);
      return command.step === failStep
        ? { ready: false, detail: "exited before it was ready" }
        : { ready: true, detail: "ready" };
    },
  };
  return { runner, commands, smokes };
}

async function runSync(fixture: Fixture, tag: string, runner: Runner) {
  const lines: string[] = [];
  const code = await sync({
    tag,
    root: fixture.root,
    runner,
    log: (line) => lines.push(line),
  });
  return { code, output: lines.join("\n") };
}

function refs(fixture: Fixture, cwd = fixture.root): string {
  return fixture.git(cwd, "for-each-ref", "--format=%(refname) %(objectname)");
}

function currentBranch(fixture: Fixture): string {
  return fixture.git(fixture.root, "branch", "--show-current");
}

function trackedWorkflows(fixture: Fixture): string {
  return fixture.git(fixture.root, "ls-files", ".github/workflows");
}

NodeTest.test("a happy Sync ends on the Sync Branch with the Release merged, Rebrand applied and workflows dropped", async (t) => {
  const fixture = makeFixture(t);
  const mainBefore = fixture.git(fixture.root, "rev-parse", "main");
  const recorder = recordingRunner(fixture);

  const { code, output } = await runSync(fixture, TAG, recorder.runner);

  NodeAssert.equal(code, 0, output);
  NodeAssert.equal(currentBranch(fixture), SYNC_BRANCH);
  fixture.git(fixture.root, "merge-base", "--is-ancestor", TAG, "HEAD");
  NodeAssert.equal(
    NodeFS.readFileSync(NodePath.join(fixture.root, "feature.txt"), "utf8"),
    "New in H3\n",
  );
  NodeAssert.equal(trackedWorkflows(fixture), ".github/workflows/fork-check.yml");
  NodeAssert.equal(fixture.git(fixture.root, "status", "--porcelain"), "");
  NodeAssert.equal(fixture.git(fixture.root, "rev-parse", "main"), mainBefore);
  NodeAssert.deepEqual(
    recorder.commands
      .filter((command) => command.command === "pnpm" || command.args[0] === "--test")
      .map((command) => [command.command, ...command.args].join(" ")),
    [
      "pnpm install",
      "pnpm --filter @t3tools/desktop run ensure:electron",
      "pnpm run typecheck",
      "pnpm run lint",
      "pnpm run test",
      `${process.execPath} --test fork/**/*.test.ts`,
      "pnpm run i18n:check",
    ],
  );
  NodeAssert.deepEqual(
    recorder.smokes.map((smoke) => smoke.args.join(" ")),
    ["run dev:web", "run dev:desktop"],
  );
  NodeAssert.match(output, /sync\/v1\.1\.0 is ready/);
});
