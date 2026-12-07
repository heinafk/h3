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
