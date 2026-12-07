import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeTest from "node:test";

const SCRIPT = NodePath.join(import.meta.dirname, "rebrand.ts");
const REPO_ROOT = NodePath.join(import.meta.dirname, "..");

const NOTICE =
  "**H3** is my personal, unofficial fork of T3 Code. I customize it and add features I want on top of the T3 Code source. H3 is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.";

// Snippets copied from Upstream v0.1.14, around the desktop identity Rebrand edits: the data
// folders under the OS app-data directory, the app user-model id, and Upstream's tests of them.
const DESKTOP_IDENTITY_FILES: Record<string, string> = {
  "apps/desktop/src/app/DesktopUserData.ts": [
    "    const names = input.isDevelopment",
    '      ? { current: "t3code-dev", legacy: "T3 Code (Dev)" }',
    '      : { current: "t3code-v2", legacy: "T3 Code (Alpha)" };',
    "    const destinationPath = path.join(input.appDataDirectory, names.current);",
    "    const sourceState = (yield* inspect(legacyState))",
    "      ? legacyState",
    '      : path.join(input.appDataDirectory, "t3code", "Local State");',
    "",
  ].join("\n"),
  "apps/desktop/src/app/DesktopLegacyLocalStorage.ts": [
    'const MARKER_FILE_NAME = "v1-local-storage-imported";',
    'const V1_PROFILE_NAMES = ["T3 Code (Alpha)", "t3code"];',
    "",
  ].join("\n"),
  "apps/desktop/src/backend/DesktopBackendRecovery.ts": [
    'const directoryName = "t3code-backend-recovery";',
    "const maxRecordBytes = 512;",
    "",
  ].join("\n"),
  "apps/desktop/src/app/DesktopEnvironment.ts": [
    "    appUserModelId: Option.getOrElse(config.appUserModelIdOverride, () =>",
    '      isDevelopment ? "com.t3tools.t3code.dev" : "com.t3tools.t3code",',
    "    ),",
    "",
  ].join("\n"),
  "apps/desktop/src/app/DesktopUserData.test.ts": [
    'it.effect.each(["t3code", "T3 Code (Alpha)"])(',
    '      const destination = path.join(directory, "t3code-v2");',
    '      yield* fs.makeDirectory(path.join(directory, "T3 Code (Alpha)"), { recursive: true });',
    "",
  ].join("\n"),
  "apps/desktop/src/app/DesktopAppIdentity.test.ts": [
    "                    input.legacyPathExists === true && /T3 Code \\((Alpha|Dev)\\)/.test(path),",
    '        assert.equal(userDataPath, "/Users/alice/Library/Application Support/t3code-v2");',
    "",
  ].join("\n"),
  "apps/desktop/src/app/DesktopClerk.test.ts": [
    '      name: "packaged macOS",',
    "      isDevelopment: false,",
    '      platform: "darwin" as const,',
    '      userData: "/tmp/app-data/t3code-v2",',
    "    },",
    "    {",
    '      name: "packaged Windows",',
    "      isDevelopment: false,",
    '      platform: "win32" as const,',
    '      userData: "/tmp/app-data/t3code-v2",',
    "    },",
    "    {",
    '      name: "development",',
    "      isDevelopment: true,",
    '      platform: "win32" as const,',
    '      userData: "/tmp/app-data/t3code-dev",',
    '          "setPath:userData:/tmp/app-data/t3code-v2",',
    "",
  ].join("\n"),
  "apps/desktop/src/backend/DesktopBackendRecovery.test.ts": [
    '      const records = NodePath.join(appDataDirectory, "t3code-backend-recovery");',
    "",
  ].join("\n"),
};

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
  "apps/web/src/components/settings/SettingsPanels.tsx": [
    "export function AboutSettingsPanel() {",
    "  return (",
    "    <SettingsPageContainer>",
    '      <SettingsSection id="about" title={gt`App`}>',
    "        <MobileAppSettingsRow />",
    "      </SettingsSection>",
    "    </SettingsPageContainer>",
    "  );",
    "}",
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
  ...DESKTOP_IDENTITY_FILES,
  ...SERVER_HOME_FILES,
};

function makeTree(t: NodeTest.TestContext, files: Record<string, string>): string {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "rebrand-test-"));
  t.after(() => NodeFS.rmSync(root, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    write(root, path, content);
  }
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
      files[NodePath.relative(root, path)] = NodeFS.readFileSync(path, "utf8");
    }
  }
  return files;
}

function rebrand(...args: string[]) {
  const result = NodeChildProcess.spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: "utf8",
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

NodeTest.describe("rebrand", () => {
  NodeTest.it("brands the app name, README and About notice, after which --check passes", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);

    const applied = rebrand(root);
    NodeAssert.equal(applied.code, 0, applied.stderr);

    NodeAssert.ok(read(root, "README.md").startsWith(`${NOTICE}\n`));
    NodeAssert.match(
      read(root, "apps/web/src/branding.ts"),
      /APP_BASE_NAME = injectedDesktopAppBranding\?\.baseName \?\? "H3"; \/\/ \[fork\]/,
    );
    NodeAssert.ok(
      read(root, "apps/web/src/components/settings/SettingsPanels.tsx").includes(
        NOTICE.replace("**H3**", "H3"),
      ),
    );

    const checked = rebrand("--check", root);
    NodeAssert.equal(checked.code, 0, checked.stdout + checked.stderr);
  });

  NodeTest.it("moves the desktop app to H3's own data folders and app id", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 0, applied.stderr);
    for (const path of Object.keys(DESKTOP_IDENTITY_FILES)) {
      NodeAssert.doesNotMatch(read(root, path), /t3code|T3 Code|com\.t3tools/, path);
    }
    const userData = read(root, "apps/desktop/src/app/DesktopUserData.ts");
    NodeAssert.match(userData, /current: "h3-dev"/);
    NodeAssert.match(userData, /current: "h3"/);
    NodeAssert.match(
      read(root, "apps/desktop/src/app/DesktopEnvironment.ts"),
      /"dev\.h3\.app\.dev" : "dev\.h3\.app"/,
    );
    NodeAssert.match(
      read(root, "apps/desktop/src/backend/DesktopBackendRecovery.ts"),
      /"h3-backend-recovery"/,
    );
    const clerkTest = read(root, "apps/desktop/src/app/DesktopClerk.test.ts");
    NodeAssert.equal(clerkTest.match(/\/tmp\/app-data\/h3"/g)?.length, 3);
    NodeAssert.match(clerkTest, /\/tmp\/app-data\/h3-dev"/);

    const checked = rebrand("--check", root);
    NodeAssert.equal(checked.code, 0, checked.stdout + checked.stderr);
  });

  NodeTest.it("moves the server home to ~/.h3 and never seeds from ~/.t3", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);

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

    const checked = rebrand("--check", root);
    NodeAssert.equal(checked.code, 0, checked.stdout + checked.stderr);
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

    const checked = rebrand("--check", root);

    NodeAssert.equal(checked.code, 1);
    NodeAssert.match(checked.stdout, /^apps\/web\/src\/components\/Header\.tsx:3: T3 Code/m);
  });

  NodeTest.it("leaves allowlisted files, comments and internal identifiers alone", (t) => {
    const allowed: Record<string, string> = {
      LICENSE: "Copyright (c) T3 Tools Inc. T3 Code\n",
      "TRADEMARK.md": "T3 Code is a trademark. See https://t3.codes\n",
      "third-party-licenses/foo.txt": "Bundled with T3 Code\n",
      "apps/web/src/terminal/fonts/LICENSE.opencode": "T3 Code\n",
      ".repos/other/README.md": "T3 Code\n",
      "fork/notes.md": "H3 is a fork of T3 Code.\n",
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
    const checked = rebrand("--check", root);

    NodeAssert.equal(checked.code, 0, checked.stdout);
    for (const [path, content] of Object.entries(allowed)) {
      NodeAssert.equal(read(root, path), content, path);
    }
  });

  NodeTest.it("reports a rule whose target text has disappeared", (t) => {
    const root = makeTree(t, {
      ...UPSTREAM_FILES,
      "apps/web/src/branding.ts": 'export const APP_BASE_NAME = "T3 Code Moved";\n',
    });

    const applied = rebrand(root);

    NodeAssert.equal(applied.code, 1);
    NodeAssert.match(applied.stderr, /TARGET NOT FOUND in apps\/web\/src\/branding\.ts/);
    NodeAssert.ok(read(root, "README.md").startsWith(NOTICE), "other rules still apply");
  });

  NodeTest.it("--check names a T3 icon file wherever it was copied", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);
    write(
      root,
      "apps/web/public/favicon-16x16.png",
      NodeFS.readFileSync(NodePath.join(REPO_ROOT, "assets/prod/t3-black-web-favicon-16x16.png")),
    );
    rebrand(root);

    const checked = rebrand("--check", root);

    NodeAssert.equal(checked.code, 1);
    NodeAssert.match(checked.stdout, /^apps\/web\/public\/favicon-16x16\.png: T3 icon file/m);
  });

  NodeTest.it("--check fails when the notice is missing", (t) => {
    const root = makeTree(t, UPSTREAM_FILES);
    rebrand(root);
    write(root, "README.md", '<p align="center">\n</p>\n');

    const checked = rebrand("--check", root);

    NodeAssert.equal(checked.code, 1);
    NodeAssert.match(checked.stdout, /^README\.md: rule not applied/m);
  });
});
