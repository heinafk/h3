// `node fork/sync.ts vX.Y.Z` brings one Release into H3 on `sync/vX.Y.Z` (steps: fork/SYNC.md).
// It stops on the Sync Branch at the first failure, never touches `main` and never pushes.
// `node fork/sync.ts --drop-workflows` runs only the workflows step, for a Sync finished by hand.

import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

export interface Command {
  readonly step: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
}

export interface SmokeCommand extends Command {
  // Printed by the dev command once it is up. Output is matched with ANSI colours removed.
  readonly ready: RegExp;
  readonly timeoutMs: number;
}

export interface Runner {
  // Runs a command to completion. `stdout` is always captured; it is echoed when the runner echoes.
  run(command: Command): Promise<{ code: number; stdout: string }>;
  // Starts a long-running dev command, waits for `ready` (or exit, or the timeout), then kills
  // its whole process tree.
  smoke(command: SmokeCommand): Promise<{ ready: boolean; detail: string }>;
}

export const RELEASE_TAG = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u;
const WORKFLOWS_DIR = ".github/workflows";
const KEPT_WORKFLOW = ".github/workflows/fork-check.yml";
// Upstream files that read the workflows H3 deletes; dropped together with them.
const WORKFLOW_COUPLED = "fork/workflow-coupled.json";
const SMOKE_KILL_GRACE_MS = 10_000;
// Dev servers colour their output; readiness is matched with the colour codes removed.
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/gu;

export interface SyncOptions {
  readonly tag: string;
  readonly root: string;
  readonly runner: Runner;
  readonly log: (line: string) => void;
}

class StepFailed extends Error {
  readonly step: string;
  constructor(step: string, message: string) {
    super(message);
    this.step = step;
  }
}

export async function sync(options: SyncOptions): Promise<number> {
  const { tag, root, runner, log } = options;
  if (!RELEASE_TAG.test(tag)) {
    log(
      `sync: ${JSON.stringify(tag)} is not a stable Release tag (vX.Y.Z); nightlies and other tags are never synced`,
    );
    return 2;
  }
  const branch = `sync/${tag}`;

  const exec = async (step: string, command: string, ...args: string[]) => {
    const result = await runner.run({ step, command, args, cwd: root });
    if (result.code !== 0) {
      throw new StepFailed(step, `${command} ${args.join(" ")} exited with ${result.code}`);
    }
    return result.stdout;
  };
  const query = async (step: string, ...args: string[]) =>
    runner.run({ step, command: "git", args, cwd: root });
  const node = process.execPath;

  // Preflight: read-only checks, so a refused Sync leaves the repo exactly as it was.
  const refusals: string[] = [];
  if ((await query("preflight", "remote", "get-url", "upstream")).code !== 0) {
    refusals.push("there is no `upstream` remote (git remote add upstream <Upstream URL>)");
  }
  if (
    (await query("preflight", "rev-parse", "--verify", "--quiet", "refs/heads/main")).code !== 0
  ) {
    refusals.push("there is no local `main` branch");
  }
  if (
    (await query("preflight", "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`)).code ===
    0
  ) {
    refusals.push(`the Sync Branch ${branch} already exists; finish it by hand or delete it first`);
  }
  const status = await query("preflight", "status", "--porcelain");
  if (status.code !== 0) {
    refusals.push(`${root} is not a git work tree`);
  } else if (status.stdout.trim() !== "") {
    refusals.push(
      "the working tree has uncommitted or untracked changes; commit or clean them first",
    );
  }
  if (refusals.length > 0) {
    for (const refusal of refusals) log(`sync: refused: ${refusal}`);
    log("sync: nothing was changed");
    return 2;
  }

  const steps: { name: string; run: () => Promise<void> }[] = [
    {
      name: "fetch",
      run: async () => {
        await exec(
          "fetch",
          "git",
          "fetch",
          "--no-tags",
          "upstream",
          `refs/tags/${tag}:refs/tags/${tag}`,
        );
      },
    },
    {
      name: "branch",
      run: async () => {
        await exec("branch", "git", "switch", "--create", branch, "main");
      },
    },
    {
      name: "merge",
      run: async () => {
        const merged = await query(
          "merge",
          "merge",
          "--no-ff",
          "--no-edit",
          "--no-verify",
          "-m",
          `Merge Upstream Release ${tag}`,
          `refs/tags/${tag}`,
        );
        if (merged.code === 0) return;
        // Upstream changing a file H3 deletes (a workflow, or a workflow-coupled `delete` file) is
        // a modify/delete conflict; resolve those by deleting. A conflict in a `replace` file (a
        // quarantined test) takes Upstream's side; the workflows step quarantines it again, or, if
        // Upstream deleted it, reports the stale entry as TARGET NOT FOUND. Any other conflict is
        // left for a human.
        const unmerged = (await exec("merge", "git", "diff", "--name-only", "--diff-filter=U"))
          .split("\n")
          .filter((file) => file !== "");
        const coupled = readWorkflowCoupled(root);
        const deletable = new Set(coupled.delete.map(({ file }) => file));
        const replaceable = new Set(coupled.replace.map(({ file }) => file));
        const isDeleted = (file: string) => isDroppedWorkflow(file) || deletable.has(file);
        if (unmerged.length === 0) {
          throw new StepFailed("merge", `git merge exited with ${merged.code}`);
        }
        const deleted = unmerged.filter(isDeleted);
        if (deleted.length > 0) await exec("merge", "git", "rm", "--quiet", "--", ...deleted);
        const upstreams = unmerged.filter((file) => !isDeleted(file) && replaceable.has(file));
        if (upstreams.length > 0) {
          // Entries are "<mode> <object> <stage>\t<file>", NUL-separated; stage 3 is Upstream's.
          const stages = await exec("merge", "git", "ls-files", "-z", "-u", "--", ...upstreams);
          const kept = new Set(
            stages
              .split("\0")
              .filter((line) => line.split("\t")[0]?.endsWith(" 3"))
              .map((line) => line.slice(line.indexOf("\t") + 1)),
          );
          const gone = upstreams.filter((file) => !kept.has(file));
          if (gone.length > 0) await exec("merge", "git", "rm", "--quiet", "--", ...gone);
          const theirs = upstreams.filter((file) => kept.has(file));
          if (theirs.length > 0) {
            await exec("merge", "git", "checkout", "--theirs", "--", ...theirs);
            await exec("merge", "git", "add", "--", ...theirs);
          }
        }
        const left = unmerged.filter((file) => !isDeleted(file) && !replaceable.has(file));
        if (left.length > 0) {
          throw new StepFailed("merge", `conflicts to resolve by hand: ${left.join(", ")}`);
        }
        await exec("merge", "git", "commit", "--no-edit", "--no-verify", "--quiet");
      },
    },
    {
      name: "rebrand",
      run: async () => {
        await exec("rebrand", node, "fork/rebrand.ts");
      },
    },
    {
      name: "workflows",
      run: async () => {
        const tracked = await exec("workflows", "git", "ls-files", "--", WORKFLOWS_DIR);
        const problems = dropWorkflows(root, tracked.split("\n"), log);
        if (problems.length > 0) {
          throw new StepFailed("workflows", `fix ${WORKFLOW_COUPLED}: ${problems.join("; ")}`);
        }
      },
    },
    {
      name: "commit",
      run: async () => {
        await exec("commit", "git", "add", "--all");
        const staged = await query("commit", "diff", "--cached", "--quiet");
        if (staged.code === 0) return;
        // Hooks would lint with dependencies from before `pnpm install`; lint runs below instead.
        await exec(
          "commit",
          "git",
          "commit",
          "--no-verify",
          "--quiet",
          "-m",
          `Rebrand and drop Upstream workflows for ${tag}`,
        );
      },
    },
    { name: "install", run: async () => void (await exec("install", "pnpm", "install")) },
    {
      name: "electron",
      run: async () =>
        void (await exec(
          "electron",
          "pnpm",
          "--filter",
          "@t3tools/desktop",
          "run",
          "ensure:electron",
        )),
    },
    {
      name: "typecheck",
      run: async () => void (await exec("typecheck", "pnpm", "run", "typecheck")),
    },
    { name: "lint", run: async () => void (await exec("lint", "pnpm", "run", "lint")) },
    { name: "test", run: async () => void (await exec("test", "pnpm", "run", "test")) },
    {
      name: "fork-test",
      run: async () => void (await exec("fork-test", node, "--test", "fork/**/*.test.ts")),
    },
    { name: "i18n", run: async () => void (await exec("i18n", "pnpm", "run", "i18n:check")) },
    {
      name: "rebrand-check",
      run: async () => void (await exec("rebrand-check", node, "fork/rebrand.ts", "--check")),
    },
    // Readiness lines seen on real runs: Vite's "➜  Local:   http://127.0.0.1:<port>/" (dev:web),
    // and the desktop log's "INFO (#…): backend ready" once the window's server answers
    // (dev:desktop prints Vite's line and Electron's "app ready" before that).
    {
      name: "smoke-web",
      run: async () => smoke("smoke-web", "dev:web", /\bLocal:\s+https?:\/\//u, 180_000),
    },
    {
      name: "smoke-desktop",
      run: async () => smoke("smoke-desktop", "dev:desktop", /\bbackend ready\b/u, 420_000),
    },
  ];

  async function smoke(step: string, script: string, ready: RegExp, timeoutMs: number) {
    const result = await runner.smoke({
      step,
      command: "pnpm",
      args: ["run", script],
      cwd: root,
      ready,
      timeoutMs,
    });
    if (!result.ready) throw new StepFailed(step, `pnpm run ${script}: ${result.detail}`);
  }

  for (const [index, step] of steps.entries()) {
    log(`sync: [${index + 1}/${steps.length}] ${step.name}`);
    try {
      await step.run();
    } catch (error) {
      if (!(error instanceof StepFailed)) throw error;
      const where = index >= 2 ? `You are on ${branch}; fix it there` : "No branch was created";
      log(`sync: step "${error.step}" failed: ${error.message}`);
      log(`sync: ${where}, then continue from fork/SYNC.md. main was not touched.`);
      return 1;
    }
  }
  log(
    `sync: ${branch} is ready. Review it, then push it and open a PR to main by hand (see fork/SYNC.md).`,
  );
  return 0;
}

function isDroppedWorkflow(file: string): boolean {
  return file.startsWith(`${WORKFLOWS_DIR}/`) && file !== KEPT_WORKFLOW;
}

interface WorkflowCoupled {
  readonly delete: readonly { readonly file: string }[];
  readonly replace: readonly {
    readonly file: string;
    readonly from: string;
    readonly to: string;
  }[];
}

function readWorkflowCoupled(root: string): WorkflowCoupled {
  return JSON.parse(
    NodeFS.readFileSync(NodePath.join(root, WORKFLOW_COUPLED), "utf8"),
  ) as WorkflowCoupled;
}

// Deletes Upstream's workflows (all but fork-check.yml) and applies fork/workflow-coupled.json.
// Idempotent. Returns problems: a `replace` whose file or target text is gone.
function dropWorkflows(
  root: string,
  tracked: readonly string[],
  log: (line: string) => void,
): string[] {
  for (const file of tracked.filter(isDroppedWorkflow)) {
    NodeFS.rmSync(NodePath.join(root, file), { force: true });
    log(`sync: deleted ${file}`);
  }
  const coupled = readWorkflowCoupled(root);
  for (const { file } of coupled.delete) {
    const path = NodePath.join(root, file);
    if (!NodeFS.existsSync(path)) continue;
    NodeFS.rmSync(path);
    log(`sync: deleted ${file} (workflow-coupled)`);
  }
  const problems: string[] = [];
  for (const { file, from, to } of coupled.replace) {
    const path = NodePath.join(root, file);
    const content = NodeFS.existsSync(path) ? NodeFS.readFileSync(path, "utf8") : undefined;
    if (content?.includes(to)) continue;
    if (content === undefined || !content.includes(from)) {
      problems.push(`TARGET NOT FOUND in ${file}: ${JSON.stringify(from)}`);
      continue;
    }
    NodeFS.writeFileSync(
      path,
      content.replace(from, () => to),
    );
    log(`sync: edited ${file} (workflow-coupled)`);
  }
  return problems;
}

// The real runner. `env` defaults to this process's environment; `echo` streams output.
export function makeRunner(options: { env?: NodeJS.ProcessEnv; echo?: boolean } = {}): Runner {
  const env = options.env ?? process.env;
  const echo = options.echo ?? true;
  return {
    run: (command) =>
      new Promise((resolve) => {
        const child = NodeChildProcess.spawn(command.command, command.args, {
          cwd: command.cwd,
          env,
          stdio: ["ignore", "pipe", echo ? "inherit" : "pipe"],
        });
        let stdout = "";
        child.stdout.setEncoding("utf8");
        child.stdout.on("data", (chunk: string) => {
          stdout += chunk;
          if (echo) process.stdout.write(chunk);
        });
        child.stderr?.resume();
        child.once("error", (error) => {
          if (echo) console.error(`${command.command}: ${error.message}`);
          resolve({ code: 127, stdout });
        });
        child.once("close", (code) => resolve({ code: code ?? 1, stdout }));
      }),
    smoke: (command) =>
      new Promise((resolve) => {
        // A new process group, so the whole tree (dev runner, vite, Electron) can be killed.
        const child = NodeChildProcess.spawn(command.command, command.args, {
          cwd: command.cwd,
          env,
          stdio: ["ignore", "pipe", "pipe"],
          detached: true,
        });
        let output = "";
        let settled = false;
        const finish = (ready: boolean, detail: string) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          void killGroup(child.pid).then(() => resolve({ ready, detail }));
        };
        const onData = (chunk: string) => {
          if (echo) process.stdout.write(chunk);
          output += chunk;
          if (command.ready.test(output.replace(ANSI, ""))) finish(true, "ready");
        };
        child.stdout.setEncoding("utf8").on("data", onData);
        child.stderr.setEncoding("utf8").on("data", onData);
        const timer = setTimeout(
          () => finish(false, `no readiness signal within ${command.timeoutMs / 1000}s`),
          command.timeoutMs,
        );
        child.once("error", (error) => finish(false, error.message));
        child.once("exit", (code, signal) =>
          finish(false, `exited before it was ready (${signal ?? `code ${code}`})`),
        );
      }),
  };
}

// SIGTERM the process group, wait for it to empty, then SIGKILL whatever is left.
async function killGroup(pid: number | undefined): Promise<void> {
  if (pid === undefined) return;
  const signalGroup = (signal: NodeJS.Signals | 0): boolean => {
    try {
      process.kill(-pid, signal);
      return true;
    } catch {
      return false;
    }
  };
  if (!signalGroup("SIGTERM")) return;
  for (let waited = 0; waited < SMOKE_KILL_GRACE_MS; waited += 100) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (!signalGroup(0)) return;
  }
  signalGroup("SIGKILL");
}

async function main(args: readonly string[]): Promise<number> {
  const root = NodePath.join(import.meta.dirname, "..");
  if (args.length === 1 && args[0] === "--drop-workflows") {
    // The workflows step on its own, for a Sync finished by hand (fork/SYNC.md).
    const tracked = NodeChildProcess.execFileSync("git", ["ls-files", "--", WORKFLOWS_DIR], {
      cwd: root,
      encoding: "utf8",
    });
    const problems = dropWorkflows(root, tracked.split("\n"), (line) => console.error(line));
    for (const problem of problems) console.error(`sync: ${problem}`);
    return problems.length > 0 ? 1 : 0;
  }
  if (args.length !== 1 || args[0]?.startsWith("-")) {
    console.error("usage: node fork/sync.ts vX.Y.Z | --drop-workflows");
    return 2;
  }
  return sync({
    tag: args[0] ?? "",
    root,
    runner: makeRunner(),
    log: (line) => console.error(line),
  });
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
