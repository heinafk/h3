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

const DEPLOY_TEST = 'it("deploys", () => {});\nit("reads release.yml", () => {});\n';
const SKIP = {
  file: "scripts/deploy.test.ts",
  from: 'it("reads release.yml",',
  to: '// [fork] quarantine: #9 reads release.yml\nit.skip("reads release.yml",',
};
const WORKFLOW_COUPLED = {
  delete: [{ file: ".github/scripts/release.test.cjs", reason: "reads release.yml" }],
  replace: [{ ...SKIP, reason: "reads release.yml" }],
};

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
  write(upstream, ".github/scripts/release.test.cjs", "read('../workflows/release.yml');\n");
  write(upstream, "scripts/deploy.test.ts", DEPLOY_TEST);
  git(upstream, "add", "-A");
  git(upstream, "commit", "--quiet", "-m", "v1.0.0");
  git(upstream, "tag", "-a", "v1.0.0", "-m", "v1.0.0");

  const root = NodePath.join(home, "h3");
  git(home, "clone", "--quiet", upstream, root);
  git(root, "remote", "rename", "origin", "upstream");
  write(root, "fork/rebrand.ts", FAKE_REBRAND);
  write(root, ".github/workflows/fork-check.yml", "name: H3 check\n");
  write(root, "fork/workflow-coupled.json", JSON.stringify(WORKFLOW_COUPLED, null, 2));
  git(
    root,
    "rm",
    "--quiet",
    ".github/workflows/ci.yml",
    ".github/workflows/release.yml",
    ".github/scripts/release.test.cjs",
  );
  write(root, "scripts/deploy.test.ts", DEPLOY_TEST.replace(SKIP.from, SKIP.to));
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
  write(
    upstream,
    ".github/scripts/release.test.cjs",
    "read('../workflows/release.yml', 'utf8');\n",
  );
  write(upstream, "scripts/deploy.test.ts", `it("builds", () => {});\n${DEPLOY_TEST}`);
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

NodeTest.test(
  "a happy Sync ends on the Sync Branch with the Release merged, Rebrand applied and workflows dropped",
  async (t) => {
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
    NodeAssert.equal(fixture.git(fixture.root, "ls-files", ".github/scripts"), "");
    NodeAssert.equal(
      NodeFS.readFileSync(NodePath.join(fixture.root, "scripts/deploy.test.ts"), "utf8"),
      'it("builds", () => {});\nit("deploys", () => {});\n// [fork] quarantine: #9 reads release.yml\nit.skip("reads release.yml", () => {});\n',
    );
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
    // Lines `pnpm run dev:web` and `pnpm run dev:desktop` printed on a real run (colours removed).
    const [web, desktop] = recorder.smokes;
    NodeAssert.match("  ➜  Local:   http://127.0.0.1:7401/", web!.ready);
    NodeAssert.doesNotMatch("  VITE+ v1.8.0  ready in 515 ms", web!.ready);
    NodeAssert.match("[02:58:15.876] INFO (#102): backend ready", desktop!.ready);
    // dev:desktop starts the web dev server too, and Electron is up before its backend is.
    NodeAssert.doesNotMatch("  ➜  Local:   http://127.0.0.1:7401/", desktop!.ready);
    NodeAssert.doesNotMatch("[02:58:14.133] INFO (#1): app ready", desktop!.ready);
    NodeAssert.match(output, /sync\/v1\.1\.0 is ready/);
  },
);

const STEPS = [
  "fetch",
  "branch",
  "merge",
  "rebrand",
  "workflows",
  "commit",
  "install",
  "electron",
  "typecheck",
  "lint",
  "test",
  "fork-test",
  "i18n",
  "rebrand-check",
  "smoke-web",
  "smoke-desktop",
];

NodeTest.test(
  "a failure at any step stops there on the Sync Branch, names the step and leaves main alone",
  async (t) => {
    for (const step of STEPS) {
      const fixture = makeFixture(t);
      const mainBefore = fixture.git(fixture.root, "rev-parse", "main");
      const originBefore = refs(fixture, fixture.origin);

      const { code, output } = await runSync(fixture, TAG, recordingRunner(fixture, step).runner);

      NodeAssert.equal(code, 1, `${step}: ${output}`);
      NodeAssert.match(output, new RegExp(`step "${step}" failed`, "u"));
      NodeAssert.equal(fixture.git(fixture.root, "rev-parse", "main"), mainBefore, step);
      NodeAssert.equal(refs(fixture, fixture.origin), originBefore, step);
      const expectedBranch = step === "fetch" || step === "branch" ? "main" : SYNC_BRANCH;
      NodeAssert.equal(currentBranch(fixture), expectedBranch, step);
      const nextStep = STEPS[STEPS.indexOf(step) + 1];
      if (nextStep !== undefined) NodeAssert.ok(!output.includes(`] ${nextStep}\n`), step);
    }
  },
);

NodeTest.test(
  "a conflict outside the dropped files stops at merge with the conflict left to resolve",
  async (t) => {
    const fixture = makeFixture(t);
    fixture.write(fixture.upstream, "app.txt", "Welcome to T3 Code, again\n");
    fixture.git(fixture.upstream, "commit", "--quiet", "-am", "conflict");
    fixture.git(fixture.upstream, "tag", "-a", "v1.2.0", "-m", "v1.2.0");
    const mainBefore = fixture.git(fixture.root, "rev-parse", "main");

    const { code, output } = await runSync(fixture, "v1.2.0", recordingRunner(fixture).runner);

    NodeAssert.equal(code, 1, output);
    NodeAssert.match(output, /step "merge" failed: conflicts to resolve by hand: app\.txt/u);
    NodeAssert.equal(currentBranch(fixture), "sync/v1.2.0");
    NodeAssert.equal(
      fixture.git(fixture.root, "diff", "--name-only", "--diff-filter=U"),
      "app.txt",
    );
    NodeAssert.equal(fixture.git(fixture.root, "rev-parse", "main"), mainBefore);
  },
);

NodeTest.test(
  "a conflict in a quarantined test takes Upstream's side and quarantines it again",
  async (t) => {
    const fixture = makeFixture(t);
    fixture.write(
      fixture.upstream,
      "scripts/deploy.test.ts",
      'it("deploys", () => {});\nit("reads release.yml", () => { read(); });\n',
    );
    fixture.git(fixture.upstream, "commit", "--quiet", "-am", "touch the quarantined test");
    fixture.git(fixture.upstream, "tag", "-a", "v1.2.0", "-m", "v1.2.0");

    const { code, output } = await runSync(fixture, "v1.2.0", recordingRunner(fixture).runner);

    NodeAssert.equal(code, 0, output);
    NodeAssert.equal(currentBranch(fixture), "sync/v1.2.0");
    NodeAssert.equal(
      NodeFS.readFileSync(NodePath.join(fixture.root, "scripts/deploy.test.ts"), "utf8"),
      'it("deploys", () => {});\n// [fork] quarantine: #9 reads release.yml\nit.skip("reads release.yml", () => { read(); });\n',
    );
    NodeAssert.equal(fixture.git(fixture.root, "status", "--porcelain"), "");
  },
);

NodeTest.test(
  "a quarantined test Upstream deleted is deleted, and its stale entry fails the workflows step",
  async (t) => {
    const fixture = makeFixture(t);
    fixture.git(fixture.upstream, "rm", "--quiet", "scripts/deploy.test.ts");
    fixture.git(fixture.upstream, "commit", "--quiet", "-m", "delete the quarantined test");
    fixture.git(fixture.upstream, "tag", "-a", "v1.2.0", "-m", "v1.2.0");

    const { code, output } = await runSync(fixture, "v1.2.0", recordingRunner(fixture).runner);

    NodeAssert.equal(code, 1, output);
    NodeAssert.match(
      output,
      /step "workflows" failed: .*TARGET NOT FOUND in scripts\/deploy\.test\.ts/u,
    );
    NodeAssert.equal(currentBranch(fixture), "sync/v1.2.0");
    NodeAssert.equal(fixture.git(fixture.root, "diff", "--name-only", "--diff-filter=U"), "");
    NodeAssert.ok(!NodeFS.existsSync(NodePath.join(fixture.root, "scripts/deploy.test.ts")));
  },
);

NodeTest.test(
  "a workflow-coupled edit whose target Upstream removed fails the workflows step loudly",
  async (t) => {
    const fixture = makeFixture(t);
    const coupled = {
      ...WORKFLOW_COUPLED,
      replace: [...WORKFLOW_COUPLED.replace, { file: "app.txt", from: "gone", to: "x" }],
    };
    fixture.write(fixture.root, "fork/workflow-coupled.json", JSON.stringify(coupled));
    fixture.git(fixture.root, "commit", "--quiet", "-am", "stale entry");

    const { code, output } = await runSync(fixture, TAG, recordingRunner(fixture).runner);

    NodeAssert.equal(code, 1, output);
    NodeAssert.match(output, /step "workflows" failed: .*TARGET NOT FOUND in app\.txt: "gone"/u);
    NodeAssert.equal(currentBranch(fixture), SYNC_BRANCH);
  },
);

NodeTest.test(
  "nothing is pushed: origin and upstream keep their refs and no push is run",
  async (t) => {
    const fixture = makeFixture(t);
    const originBefore = refs(fixture, fixture.origin);
    const upstreamBefore = refs(fixture, fixture.upstream);
    const recorder = recordingRunner(fixture);

    const { code, output } = await runSync(fixture, TAG, recorder.runner);

    NodeAssert.equal(code, 0, output);
    NodeAssert.equal(refs(fixture, fixture.origin), originBefore);
    NodeAssert.equal(refs(fixture, fixture.upstream), upstreamBefore);
    NodeAssert.ok(recorder.commands.every((command) => !command.args.includes("push")));
  },
);

NodeTest.test("nightly and malformed tags are rejected before any git command", async (t) => {
  const fixture = makeFixture(t);
  const before = refs(fixture);
  for (const tag of ["v1.1.1-nightly.20261208.1", "1.1.0", "v1.1", "v1.1.0.1", "v01.1.0", "main"]) {
    const recorder = recordingRunner(fixture);
    const { code, output } = await runSync(fixture, tag, recorder.runner);
    NodeAssert.equal(code, 2, tag);
    NodeAssert.match(output, /not a stable Release tag/u, tag);
    NodeAssert.equal(recorder.commands.length, 0, tag);
  }
  NodeAssert.equal(refs(fixture), before);
  NodeAssert.equal(currentBranch(fixture), "main");
});

NodeTest.test("the CLI rejects a nightly tag with a non-zero exit and changes nothing", (t) => {
  const fixture = makeFixture(t);
  const before = refs(fixture);
  const result = NodeChildProcess.spawnSync(
    process.execPath,
    [SCRIPT, "v1.1.1-nightly.20261208.1"],
    {
      cwd: fixture.root,
      env: fixture.env,
      encoding: "utf8",
    },
  );
  NodeAssert.equal(result.status, 2);
  NodeAssert.match(result.stderr, /not a stable Release tag/u);
  NodeAssert.equal(refs(fixture), before);
});

NodeTest.test("a dirty working tree is refused before any git change", async (t) => {
  const fixture = makeFixture(t);
  fixture.write(fixture.root, "scratch.txt", "untracked\n");
  const before = refs(fixture);

  const { code, output } = await runSync(fixture, TAG, recordingRunner(fixture).runner);

  NodeAssert.equal(code, 2, output);
  NodeAssert.match(output, /refused: the working tree has uncommitted or untracked changes/u);
  NodeAssert.equal(refs(fixture), before);
  NodeAssert.equal(currentBranch(fixture), "main");
});

NodeTest.test("an existing Sync Branch is refused before any git change", async (t) => {
  const fixture = makeFixture(t);
  fixture.git(fixture.root, "branch", SYNC_BRANCH, "main");
  const before = refs(fixture);

  const { code, output } = await runSync(fixture, TAG, recordingRunner(fixture).runner);

  NodeAssert.equal(code, 2, output);
  NodeAssert.match(output, /refused: the Sync Branch sync\/v1\.1\.0 already exists/u);
  NodeAssert.equal(refs(fixture), before);
  NodeAssert.equal(currentBranch(fixture), "main");
});

// A dev command stand-in: starts a grandchild, records both pids, then prints the readiness
// signal, stays silent, or exits early.
function devScript(t: NodeTest.TestContext, behaviour: "ready" | "silent" | "exit") {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "h3-sync-smoke-"));
  t.after(() => NodeFS.rmSync(dir, { recursive: true, force: true }));
  const pids = NodePath.join(dir, "pids");
  const script = NodePath.join(dir, "dev.mjs");
  NodeFS.writeFileSync(
    script,
    [
      'import * as NodeChildProcess from "node:child_process";',
      'import * as NodeFS from "node:fs";',
      'const child = NodeChildProcess.spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });',
      `NodeFS.writeFileSync(${JSON.stringify(pids)}, JSON.stringify([process.pid, child.pid]));`,
      behaviour === "ready"
        ? 'console.log("\\u001b[32m  ➜  Local:\\u001b[39m   http://127.0.0.1:5733/");'
        : "",
      behaviour === "exit" ? "process.exit(3);" : "",
      "setInterval(() => {}, 1000);",
    ].join("\n"),
  );
  const alive = (): boolean[] =>
    (JSON.parse(NodeFS.readFileSync(pids, "utf8")) as number[]).map((pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    });
  const command: SmokeCommand = {
    step: "smoke-web",
    command: process.execPath,
    args: [script],
    cwd: dir,
    ready: /\bLocal:\s+https?:\/\//u,
    timeoutMs: 2000,
  };
  return { command, alive };
}

NodeTest.test(
  "the smoke test passes on the readiness signal and kills the whole process tree",
  async (t) => {
    const dev = devScript(t, "ready");
    const result = await makeRunner({ echo: false }).smoke(dev.command);
    NodeAssert.deepEqual(result, { ready: true, detail: "ready" });
    NodeAssert.deepEqual(dev.alive(), [false, false]);
  },
);

NodeTest.test(
  "the smoke test fails without a readiness signal before the timeout, and kills the tree",
  async (t) => {
    const dev = devScript(t, "silent");
    const result = await makeRunner({ echo: false }).smoke(dev.command);
    NodeAssert.equal(result.ready, false);
    NodeAssert.match(result.detail, /no readiness signal within 2s/u);
    NodeAssert.deepEqual(dev.alive(), [false, false]);
  },
);

NodeTest.test("the smoke test fails when the dev command exits before it is ready", async (t) => {
  const dev = devScript(t, "exit");
  const result = await makeRunner({ echo: false }).smoke(dev.command);
  NodeAssert.equal(result.ready, false);
  NodeAssert.match(result.detail, /exited before it was ready \(code 3\)/u);
  NodeAssert.deepEqual(dev.alive(), [false, false]);
});
