import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeTest from "node:test";

import { RULES as REAL_RULES } from "./rebrand.ts";

const SCRIPT = NodePath.join(import.meta.dirname, "rebrand.ts");
const REPO_ROOT = NodePath.join(import.meta.dirname, "..");

const NOTICE =
  "**H3** is my personal, unofficial fork of T3 Code. I customize it and add features I want on top of the T3 Code source. H3 is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.";

// Rules shaped like the real ones in fork/rebrand.ts, over a small fixture tree. The fixture rules
// live in the tree (rules.json), so a test controls exactly which Upstream files exist.
const RULES = [
  {
    kind: "replace",
    file: "apps/web/src/branding.ts",
    from: 'export const APP_BASE_NAME = injectedDesktopAppBranding?.baseName ?? "T3 Code";',
    to: 'export const APP_BASE_NAME = injectedDesktopAppBranding?.baseName ?? "H3"; // [fork] H3 app name',
  },
  {
    kind: "replace",
    file: "README.md",
    from: '<p align="center">',
    to: `<!-- H3 notice -->\n${NOTICE}\n\n<p align="center">`,
    guard: "<!-- H3 notice -->",
  },
];

// Snippets copied from Upstream v0.1.14, around the server home Rebrand edits: the default T3
// home (~/.t3) of the desktop app, the server and dev-runner, dev-runner's seed from
// ~/.t3/userdata, and Upstream's tests of them.
const SERVER_HOME_FILES: Record<string, string> = {
  "apps/desktop/src/app/DesktopStatePaths.ts": [
    "  return Option.getOrElse(normalizeConfiguredBaseDir(input.t3Home), () =>",
    '    input.joinPath(input.homeDirectory, ".t3"),',
    "  );",
    "",
  ].join("\n"),
  "apps/server/src/os-jank.ts": [
    "  if (!raw || raw.trim().length === 0) {",
    '    return join(yield* HostProcess.HomeDirectory, ".t3");',
    "  }",
    "",
  ].join("\n"),
  "apps/server/src/cli/browser.ts": [
    '  const home = entry.trim().split(":")[5];',
    "  const path = yield* Path.Path;",
    '  return home ? path.join(home, ".t3") : yield* resolveBaseDir(undefined);',
    "",
  ].join("\n"),
  "scripts/dev-runner.ts": [
    "export const DEFAULT_T3_HOME = Effect.map(Effect.service(Path.Path), (path) =>",
    '  path.join(NodeOS.homedir(), ".t3"),',
    ");",
    '  const isLiveHome = resolvedBaseDir === path.join(yield* HostProcess.HomeDirectory, ".t3");',
    '    const source = path.join(yield* HostProcess.HomeDirectory, ".t3", "userdata", "statev2.sqlite");',
    "  yield* prepareFirstStart({",
    "    mode: input.mode,",
    "    seed: input.seed !== false,",
    "    worktreeHome: baseDir === worktreeHome ? worktreeHome : undefined,",
    '  seed: Flag.Boolean("seed").pipe(',
    "    Flag.withDescription(",
    '      "Seed an empty worktree database from ~/.t3 on first start (read-only, via migrate-dev-db) if the source is at most 500 MiB. On by default; --no-seed or T3CODE_DEV_SEED=0 skips it.",',
    "    ),",
    "",
  ].join("\n"),
  "apps/desktop/src/app/DesktopEnvironment.test.ts": [
    '      assert.equal(development.stateDir, "/Users/alice/.t3/dev");',
    '      assert.equal(production.stateDir, "/Users/alice/.t3/userdata");',
    "",
  ].join("\n"),
  "scripts/dev-runner.test.ts": [
    "        // An explicit ~/.t3 would put state in the live userdata; leaving it implicit selects ~/.t3/dev.",
    '        assert.equal(yield* homeFor("~/.t3"), undefined);',
    '        assert.equal(yield* homeFor("/home/dev/.t3/"), undefined);',
    '      it.effect("seeds a worktree database from ~/.t3 only when it has none", () =>',
    "          const [seedArgs] = yield* spawnedArgs(undefined);",
    '          assert.includeMembers([...(seedArgs ?? [])], ["--base-dir", path.join(root, ".t3")]);',
    "",
  ].join("\n"),
};

// Snippets copied from Upstream v0.1.14, around the places Rebrand edits.
const UPSTREAM_FILES: Record<string, string> = {
  "apps/web/src/branding.ts": [
    'import type { DesktopAppBranding } from "@t3tools/contracts";',
    "",
    "const injectedDesktopAppBranding = readInjectedDesktopAppBranding();",
    'export const APP_BASE_NAME = injectedDesktopAppBranding?.baseName ?? "T3 Code";',
    "",
  ].join("\n"),
  "README.md": [
    '<p align="center">',
    '  <a href="./docs/README.md">Docs</a>',
    "</p>",
    "",
    "Run the `t3` CLI.",
    "",
  ].join("\n"),
};

// The real rules that edit the given fixture files, for testing them on Upstream snippets.
function realRulesFor(files: Record<string, string>): readonly object[] {
  return REAL_RULES.filter((rule) => "file" in rule && rule.file in files);
}

function makeTree(
  t: NodeTest.TestContext,
  files: Record<string, string>,
  rules: readonly object[] = RULES,
): string {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "rebrand-test-"));
  t.after(() => NodeFS.rmSync(root, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    write(root, path, content);
  }
  write(root, "fork/rules.json", JSON.stringify(rules));
  return root;
}

function write(root: string, path: string, content: string | Buffer): void {
  NodeFS.mkdirSync(NodePath.dirname(NodePath.join(root, path)), { recursive: true });
  NodeFS.writeFileSync(NodePath.join(root, path), content);
}

function read(root: string, path: string): string {
  return NodeFS.readFileSync(NodePath.join(root, path), "utf8");
}

function snapshot(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const entry of NodeFS.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const path = NodePath.join(entry.parentPath, entry.name);
      files[NodePath.relative(root, path)] = NodeFS.readFileSync(path).toString("base64");
    }
  }
  return files;
}

// Runs Rebrand on a fixture tree with the tree's own rules.json, as `node fork/rebrand.ts` would.
function rebrand(root: string, ...args: string[]) {
  const result = NodeChildProcess.spawnSync(
    process.execPath,
    [SCRIPT, ...args, "--rules", NodePath.join(root, "fork/rules.json"), root],
    { encoding: "utf8" },
  );
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

NodeTest.describe("rebrand", () => {
  NodeTest.it("brands the app name and README notice, after which --check passes", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);

    const applied = rebrand(root);
    NodeAssert.equal(applied.code, 0, applied.stderr);

    NodeAssert.ok(read(root, "README.md").startsWith(`<!-- H3 notice -->\n${NOTICE}\n`));
    NodeAssert.match(
      read(root, "apps/web/src/branding.ts"),
      /APP_BASE_NAME = injectedDesktopAppBranding\?\.baseName \?\? "H3"; \/\/ \[fork\]/,
    );

    const checked = rebrand(root, "--check");
    NodeAssert.equal(checked.code, 0, checked.stdout + checked.stderr);
  });

  NodeTest.it("moves the server home to ~/.h3 and never seeds from ~/.t3", (t) => {
    const root = makeTree(t, SERVER_HOME_FILES, realRulesFor(SERVER_HOME_FILES));

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 0, applied.stderr);
    for (const path of [
      "apps/desktop/src/app/DesktopStatePaths.ts",
      "apps/server/src/os-jank.ts",
      "apps/server/src/cli/browser.ts",
      "apps/desktop/src/app/DesktopEnvironment.test.ts",
    ]) {
      NodeAssert.doesNotMatch(read(root, path), /\.t3\b/, path);
      NodeAssert.match(read(root, path), /\.h3/, path);
    }
    const devRunner = read(root, "scripts/dev-runner.ts");
    NodeAssert.match(devRunner, /path\.join\(NodeOS\.homedir\(\), "\.h3"\)/);
    NodeAssert.match(devRunner, /isLiveHome = .*HostProcess\.HomeDirectory, "\.h3"\)/);
    NodeAssert.match(devRunner, /^    seed: false,/m);
    NodeAssert.doesNotMatch(devRunner, /seed: input\.seed/);
    NodeAssert.doesNotMatch(devRunner, /Seed an empty worktree database from ~\/\.t3/);
    const devRunnerTest = read(root, "scripts/dev-runner.test.ts");
    NodeAssert.match(devRunnerTest, /homeFor\("~\/\.h3"\), undefined/);
    NodeAssert.match(devRunnerTest, /homeFor\("\/home\/dev\/\.h3\/"\), undefined/);
    NodeAssert.match(
      devRunnerTest,
      /assert\.deepStrictEqual\(yield\* spawnedArgs\(undefined\), \[\]\);/,
    );
    NodeAssert.doesNotMatch(devRunnerTest, /seedArgs/);

    const checked = rebrand(root, "--check");
    NodeAssert.equal(checked.code, 0, checked.stdout + checked.stderr);
  });

  NodeTest.it("applies the real rules to the tree given as the only argument", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);

    const applied = NodeChildProcess.spawnSync(process.execPath, [SCRIPT, root], {
      encoding: "utf8",
    });

    // The other real rules' files aren't in this tree, so they report TARGET NOT FOUND.
    NodeAssert.equal(applied.status, 1);
    NodeAssert.match(read(root, "apps/web/src/branding.ts"), /\?\? "H3"; \/\/ \[fork\]/);
  });

  NodeTest.it("writes 'an H3' for 'a T3 Code' in any file the real rules rename", (t) => {
    // A renamed server file where Upstream has no "a T3 Code" today: a future Sync may add one,
    // and the catalog keys and test expectations (renameEnglish) already expect "an H3".
    const file = "packages/provider-pi/src/server/status.ts";
    const root = makeTree(t, {
      ...UPSTREAM_FILES,
      [file]: 'export const a = "Start a T3 Code server. A T3 Code thread runs here.";\n',
    });

    NodeChildProcess.spawnSync(process.execPath, [SCRIPT, root], { encoding: "utf8" });

    NodeAssert.equal(
      read(root, file),
      'export const a = "Start an H3 server. An H3 thread runs here.";\n',
    );
  });

  NodeTest.it("changes nothing when applied a second time", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);
    rebrand(root);
    const once = snapshot(root);

    const again = rebrand(root);

    NodeAssert.equal(again.code, 0, again.stderr);
    NodeAssert.deepEqual(snapshot(root), once);
  });

  NodeTest.it("--check names the file and line of a stray T3 Code", (t) => {
    const root = makeTree(t, {
      ...UPSTREAM_FILES,
      "apps/web/src/components/Header.tsx":
        'import { T } from "gt-react";\n\nconst name = "T3 Code";\n',
    });
    rebrand(root);

    const checked = rebrand(root, "--check");

    NodeAssert.equal(checked.code, 1);
    NodeAssert.match(checked.stdout, /^apps\/web\/src\/components\/Header\.tsx:3: T3 Code/m);
  });

  NodeTest.it("leaves allowlisted files, comments, tests and internal identifiers alone", (t) => {
    const allowed: Record<string, string> = {
      LICENSE: "Copyright (c) T3 Tools Inc. T3 Code\n",
      "TRADEMARK.md": "T3 Code is a trademark. See https://t3.codes\n",
      "third-party-licenses/foo.txt": "Bundled with T3 Code\n",
      "apps/web/src/terminal/fonts/LICENSE.opencode": "T3 Code\n",
      ".repos/other/README.md": "T3 Code\n",
      "fork/notes.md": "H3 is a fork of T3 Code.\n",
      "apps/mobile/src/App.tsx": 'const title = "T3 Code";\n',
      "apps/web/src/Header.test.tsx": 'expect(title).toBe("T3 Code");\n',
      "packages/shared/src/connectAuth.ts":
        'export const DEFAULT_HOSTED_APP_URL = "https://app.t3.codes";\n',
      "apps/web/src/internal.ts": [
        'import { thing } from "@t3tools/contracts";',
        "// T3 Code keeps this for the t3 CLI.",
        "/* T3 Code */",
        'export const command = "t3 serve";',
        "",
      ].join("\n"),
    };
    const root = makeTree(t, { ...UPSTREAM_FILES, ...allowed });

    rebrand(root);
    const checked = rebrand(root, "--check");

    NodeAssert.equal(checked.code, 0, checked.stdout);
    for (const [path, content] of Object.entries(allowed)) {
      NodeAssert.equal(read(root, path), content, path);
    }
  });

  NodeTest.it("--check reports server and package text the UI shows, not the t3 CLI's", (t) => {
    const root = makeTree(t, {
      ...UPSTREAM_FILES,
      "apps/server/src/provider/ClaudeProvider.ts":
        'const message = "Claude is disabled in T3 Code settings.";\n',
      "packages/contracts/src/pullRequest.ts":
        "return `No project in T3 Code is on ${this.host}.`;\n",
      "packages/provider-pi/src/server/status.ts":
        'message: "Pi is disabled in T3 Code settings.",\n',
      "apps/server/src/cli/service.ts": 'Command.withDescription("Manage the T3 Code service."),\n',
      "packages/provider-core/src/server/orchestrationInstructions.ts":
        "`## T3 Code orchestration\n",
    });
    rebrand(root);

    const checked = rebrand(root, "--check");

    NodeAssert.equal(checked.code, 1);
    NodeAssert.deepEqual(
      checked.stdout
        .split("\n")
        .filter((line) => line !== "")
        .map((line) => line.split(":")[0])
        .sort(),
      [
        "apps/server/src/provider/ClaudeProvider.ts",
        "packages/contracts/src/pullRequest.ts",
        "packages/provider-pi/src/server/status.ts",
      ],
    );
  });

  NodeTest.it("reports a rule whose target text has disappeared", (t) => {
    const root = makeTree(t, {
      ...UPSTREAM_FILES,
      "apps/web/src/branding.ts": 'export const APP_BASE_NAME = "T3 Code Moved";\n',
    });

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 1);
    NodeAssert.match(applied.stderr, /TARGET NOT FOUND in apps\/web\/src\/branding\.ts/);
    NodeAssert.ok(read(root, "README.md").includes(NOTICE), "other rules still apply");
  });

  NodeTest.it("--check names a T3 icon file wherever it was copied", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);
    write(
      root,
      "apps/web/public/favicon-16x16.png",
      NodeFS.readFileSync(NodePath.join(REPO_ROOT, "fork/fixtures/t3-favicon-16x16.png")),
    );
    rebrand(root);

    const checked = rebrand(root, "--check");

    NodeAssert.equal(checked.code, 1);
    NodeAssert.match(checked.stdout, /^apps\/web\/public\/favicon-16x16\.png: T3 icon file/m);
  });

  NodeTest.it("--check fails when the notice is missing", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);
    rebrand(root);
    write(root, "README.md", '<p align="center">\n</p>\n');

    const checked = rebrand(root, "--check");

    NodeAssert.equal(checked.code, 1);
    NodeAssert.match(checked.stdout, /^README\.md: rule not applied/m);
  });

  NodeTest.it("refuses to insert an edit again when an older version of it is present", (t) => {
    const root = makeTree(t, {
      ...UPSTREAM_FILES,
      "README.md": `<!-- H3 notice -->\nAn older notice.\n\n<p align="center">\n</p>\n`,
    });

    const applied = rebrand(root);
    const checked = rebrand(root, "--check");

    NodeAssert.equal(applied.code, 1);
    NodeAssert.match(applied.stderr, /README\.md: .*older version of this edit/);
    NodeAssert.equal(read(root, "README.md").split("<!-- H3 notice -->").length, 2, "no duplicate");
    NodeAssert.equal(checked.code, 1);
    NodeAssert.match(checked.stdout, /^README\.md: .*older version of this edit/m);
  });

  NodeTest.it("rewrites the same text in several places when each rule gives context", (t) => {
    // Shaped like #7's desktop data-folder rules for Upstream's DesktopClerk tests.
    const rules = [
      {
        kind: "replace",
        file: "apps/desktop/src/Clerk.test.ts",
        from: 'platform: "darwin" as const,\n      userData: "/tmp/app-data/t3code-v2",',
        to: 'platform: "darwin" as const,\n      userData: "/tmp/app-data/h3",',
      },
      {
        kind: "replace",
        file: "apps/desktop/src/Clerk.test.ts",
        from: 'platform: "win32" as const,\n      userData: "/tmp/app-data/t3code-v2",',
        to: 'platform: "win32" as const,\n      userData: "/tmp/app-data/h3",',
      },
    ];
    const upstream = [
      "const cases = [",
      "    {",
      '      platform: "darwin" as const,',
      '      userData: "/tmp/app-data/t3code-v2",',
      "    },",
      "    {",
      '      platform: "win32" as const,',
      '      userData: "/tmp/app-data/t3code-v2",',
      "    },",
      "];",
      "",
    ].join("\n");
    const root = makeTree(t, { "apps/desktop/src/Clerk.test.ts": upstream }, rules);

    const applied = rebrand(root);
    const again = rebrand(root);

    NodeAssert.equal(applied.code, 0, applied.stderr);
    NodeAssert.equal(
      read(root, "apps/desktop/src/Clerk.test.ts"),
      upstream.replaceAll("t3code-v2", "h3"),
    );
    NodeAssert.doesNotMatch(again.stdout, /rebranded/);
  });

  NodeTest.it("drops text when a rule's replacement is a part of its target", (t) => {
    const rules = [
      {
        kind: "replace",
        file: "apps/web/src/Brand.tsx",
        from: "<Wordmark />\n      <span>Code</span>",
        to: "<Wordmark />",
      },
    ];
    const root = makeTree(
      t,
      { "apps/web/src/Brand.tsx": "<b>\n      <Wordmark />\n      <span>Code</span>\n</b>\n" },
      rules,
    );

    const applied = rebrand(root);
    const again = rebrand(root);

    NodeAssert.equal(applied.code, 0, applied.stderr);
    NodeAssert.equal(read(root, "apps/web/src/Brand.tsx"), "<b>\n      <Wordmark />\n</b>\n");
    NodeAssert.doesNotMatch(again.stdout, /rebranded/);
  });

  NodeTest.it("still counts an edit as applied after the formatter re-wraps it", (t) => {
    const rules = [
      {
        kind: "replace",
        file: "apps/web/src/a.test.ts",
        from: 'message,\n    "Restart T3 Code, then try again."',
        to: 'message,\n    "Restart H3, then try again."',
      },
    ];
    const root = makeTree(
      t,
      {
        "apps/web/src/a.test.ts":
          'it("x", () => {\n  assert.equal(\n    message,\n    "Restart T3 Code, then try again.",\n  );\n});\n',
      },
      rules,
    );
    NodeAssert.equal(rebrand(root).code, 0);
    write(
      root,
      "apps/web/src/a.test.ts",
      'it("x", () => {\n  assert.equal(message, "Restart H3, then try again.");\n});\n',
    );

    const again = rebrand(root);

    NodeAssert.equal(again.code, 0, again.stderr);
    NodeAssert.doesNotMatch(again.stdout, /rebranded/);
    NodeAssert.equal(rebrand(root, "--check").code, 0);
  });

  NodeTest.it("renames visible text in listed files, keeping comments and allowed lines", (t) => {
    const rules = [
      {
        kind: "rename",
        from: "T3 Code",
        to: "H3",
        files: ["apps/web/src/Title.tsx", "apps/desktop/src/Shim.ts", "apps/web/index.html"],
      },
    ];
    const root = makeTree(
      t,
      {
        "apps/web/src/Title.tsx": [
          "// T3 Code shows this title.",
          "export const title = gt`Open T3 Code`;",
          "export const Heading = () => <T>Restart T3 Code, then T3 Code works.</T>;",
          "",
        ].join("\n"),
        "apps/desktop/src/Shim.ts": [
          'export const MARKER = "Written by T3 Code: runs the desktop app\'s bundled t3 CLI.";',
          'const MOVED = "T3 Code has moved or been removed.";',
          "",
        ].join("\n"),
        "apps/web/index.html": "<title>T3 Code</title>\n",
      },
      rules,
    );

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 0, applied.stderr);
    NodeAssert.equal(
      read(root, "apps/web/src/Title.tsx"),
      [
        "// T3 Code shows this title.",
        "export const title = gt`Open H3`;",
        "export const Heading = () => <T>Restart H3, then H3 works.</T>;",
        "",
      ].join("\n"),
    );
    NodeAssert.equal(
      read(root, "apps/desktop/src/Shim.ts"),
      [
        'export const MARKER = "Written by T3 Code: runs the desktop app\'s bundled t3 CLI.";',
        'const MOVED = "H3 has moved or been removed.";',
        "",
      ].join("\n"),
    );
    NodeAssert.equal(read(root, "apps/web/index.html"), "<title>H3</title>\n");
    NodeAssert.equal(rebrand(root, "--check").code, 0);
  });

  NodeTest.it("writes 'an H3' where Upstream wrote 'a T3 Code', and only there", (t) => {
    const files = ["apps/web/src/Palette.tsx"];
    const before = [
      { from: "a T3 Code", to: "an H3" },
      { from: "A T3 Code", to: "An H3" },
    ];
    const rules = [{ kind: "rename", from: "T3 Code", to: "H3", before, files }];
    const root = makeTree(
      t,
      {
        "apps/web/src/Palette.tsx": [
          "// Opens a T3 Code problem report.",
          "export const a = gt`An agent investigates a T3 Code problem`;",
          'export const b = "A T3 Code server is already running.";',
          'export const c = gt({ context: "a T3 Code server to pick" })`Environment`;',
          'export const d = "Signed in via T3 Code\\na T3 Code thread";',
          "",
        ].join("\n"),
      },
      rules,
    );

    const applied = rebrand(root);
    const again = rebrand(root);

    NodeAssert.equal(applied.code, 0, applied.stderr);
    NodeAssert.equal(
      read(root, "apps/web/src/Palette.tsx"),
      [
        "// Opens a T3 Code problem report.",
        "export const a = gt`An agent investigates an H3 problem`;",
        'export const b = "An H3 server is already running.";',
        'export const c = gt({ context: "an H3 server to pick" })`Environment`;',
        'export const d = "Signed in via H3\\nan H3 thread";',
        "",
      ].join("\n"),
    );
    NodeAssert.equal(again.code, 0, again.stderr);
    NodeAssert.doesNotMatch(again.stdout, /rebranded/);
  });

  NodeTest.it("reports a rename rule whose file no longer names T3 Code at all", (t) => {
    const rules = [{ kind: "rename", from: "T3 Code", to: "H3", files: ["apps/web/src/a.ts"] }];
    const root = makeTree(t, { "apps/web/src/a.ts": 'export const name = "Other";\n' }, rules);

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 1);
    NodeAssert.match(applied.stderr, /TARGET NOT FOUND in apps\/web\/src\/a\.ts/);
  });

  NodeTest.it("re-keys renamed messages in every locale catalog, keeping translations", (t) => {
    const rules = [
      {
        kind: "catalog",
        dir: "apps/web/src/i18n/translations",
        renames: [{ from: "T3 Code", to: "H3" }],
        keys: { aaaa000000000001: "bbbb000000000001", aaaa000000000002: "bbbb000000000002" },
      },
    ];
    const root = makeTree(
      t,
      {
        "apps/web/src/i18n/translations/en.json": [
          "{",
          '  "cccc000000000000": "Thread",',
          '  "aaaa000000000001": "Restart T3 Code.",',
          '  "aaaa000000000002": [',
          '    ["host"],',
          '    " runs an older T3 Code and a very long sentence that the formatter wrapped"',
          "  ],",
          '  "cccc000000000001": "Back"',
          "}",
          "",
        ].join("\n"),
        "apps/web/src/i18n/translations/de.json": [
          "{",
          '  "cccc000000000000": "Thread",',
          '  "aaaa000000000001": "Starte T3 Code neu.",',
          '  "aaaa000000000002": [["host"], " nutzt ein älteres T3 Code"],',
          '  "cccc000000000001": "Zurück"',
          "}",
          "",
        ].join("\n"),
      },
      rules,
    );

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 0, applied.stderr);
    NodeAssert.deepEqual(JSON.parse(read(root, "apps/web/src/i18n/translations/de.json")), {
      cccc000000000000: "Thread",
      bbbb000000000001: "Starte H3 neu.",
      bbbb000000000002: [["host"], " nutzt ein älteres H3"],
      cccc000000000001: "Zurück",
    });
    NodeAssert.deepEqual(
      Object.keys(JSON.parse(read(root, "apps/web/src/i18n/translations/en.json"))),
      ["cccc000000000000", "bbbb000000000001", "bbbb000000000002", "cccc000000000001"],
    );
    NodeAssert.equal(rebrand(root, "--check").code, 0);
  });

  NodeTest.it("renames localized spellings and fixes the English article in catalogs", (t) => {
    const rules = [
      {
        kind: "catalog",
        dir: "apps/web/src/i18n/translations",
        renames: [
          { from: "a T3 Code", to: "an H3", locales: ["en"] },
          { from: "T3 Code", to: "H3" },
          { from: "T3-Code", to: "H3" },
        ],
        keys: { aaaa000000000001: "bbbb000000000001", aaaa000000000002: "bbbb000000000002" },
      },
    ];
    const catalog = (entries: Record<string, string>) =>
      `{\n${Object.entries(entries)
        .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`)
        .join(",\n")}\n}\n`;
    const dir = "apps/web/src/i18n/translations";
    const root = makeTree(
      t,
      {
        [`${dir}/en.json`]: catalog({
          aaaa000000000001: "Update a T3 Code version, via T3 Code.",
          // Moved by an earlier Rebrand that did not know the German spelling yet.
          bbbb000000000002: "Open H3 home",
        }),
        [`${dir}/de.json`]: catalog({
          aaaa000000000001: "Aktualisiere eine T3-Code-Version.",
          bbbb000000000002: "T3-Code-Startseite öffnen",
        }),
        [`${dir}/pt-BR.json`]: catalog({
          aaaa000000000001: "Atualize a T3 Code.",
          bbbb000000000002: "Abrir a T3 Code",
        }),
      },
      rules,
    );

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 0, applied.stderr);
    NodeAssert.deepEqual(JSON.parse(read(root, `${dir}/en.json`)), {
      bbbb000000000001: "Update an H3 version, via H3.",
      bbbb000000000002: "Open H3 home",
    });
    NodeAssert.deepEqual(JSON.parse(read(root, `${dir}/de.json`)), {
      bbbb000000000001: "Aktualisiere eine H3-Version.",
      bbbb000000000002: "H3-Startseite öffnen",
    });
    NodeAssert.deepEqual(JSON.parse(read(root, `${dir}/pt-BR.json`)), {
      bbbb000000000001: "Atualize a H3.",
      bbbb000000000002: "Abrir a H3",
    });
    NodeAssert.equal(rebrand(root, "--check").code, 0);
  });

  NodeTest.it("--check reports the German spelling T3-Code", (t) => {
    const root = makeTree(t, {
      ...UPSTREAM_FILES,
      "apps/desktop/src/i18n/translations/de.json": '{\n  "cccc000000000000": "T3-Code-App"\n}\n',
    });
    rebrand(root);

    const checked = rebrand(root, "--check");

    NodeAssert.equal(checked.code, 1);
    NodeAssert.match(
      checked.stdout,
      /^apps\/desktop\/src\/i18n\/translations\/de\.json:2: T3-Code: /m,
    );
  });

  NodeTest.it("reports a catalog key that is neither the old nor the new one", (t) => {
    const rules = [
      {
        kind: "catalog",
        dir: "apps/web/src/i18n/translations",
        renames: [{ from: "T3 Code", to: "H3" }],
        keys: { aaaa000000000001: "bbbb000000000001" },
      },
    ];
    const root = makeTree(
      t,
      { "apps/web/src/i18n/translations/en.json": '{\n  "cccc000000000000": "Thread"\n}\n' },
      rules,
    );

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 1);
    NodeAssert.match(applied.stderr, /TARGET NOT FOUND in apps\/web\/src\/i18n\/translations/);
    NodeAssert.match(applied.stderr, /aaaa000000000001/);
  });

  NodeTest.it("swaps icon files for H3's placeholders", (t) => {
    const rules = [
      { kind: "swap", file: "assets/prod/icon-16.png", source: "icons/h3-16.png" },
      { kind: "swap", file: "assets/prod/app-icon.icon/icon.json", source: "icons/icon.json" },
    ];
    const root = makeTree(t, {}, rules);
    write(
      root,
      "assets/prod/icon-16.png",
      NodeFS.readFileSync(NodePath.join(REPO_ROOT, "fork/fixtures/t3-favicon-16x16.png")),
    );
    write(root, "assets/prod/app-icon.icon/icon.json", '{ "fill": "t3" }\n');
    write(root, "fork/icons/h3-16.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]));
    write(root, "fork/icons/icon.json", '{ "fill": "h3" }\n');

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 0, applied.stderr);
    NodeAssert.deepEqual(
      NodeFS.readFileSync(NodePath.join(root, "assets/prod/icon-16.png")),
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]),
    );
    NodeAssert.equal(read(root, "assets/prod/app-icon.icon/icon.json"), '{ "fill": "h3" }\n');
    NodeAssert.equal(rebrand(root, "--check").code, 0);
  });
});
