// Rebrand (fork/docs/adr/0002-rebrand-by-script.md). `node fork/rebrand.ts [root]` applies every
// rule (idempotent; a rule whose file or target text is gone prints TARGET NOT FOUND and exits 1).
// `node fork/rebrand.ts --check [root]` lists unapplied rules and leftover visible T3 branding.
// Rules and allowlists are data: Syncs and later tickets only add or edit entries.

import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

type Rule =
  | { kind: "replace"; file: string; from: string; to: string }
  | { kind: "swap"; file: string; source: string };

const NOTICE_BODY =
  "is my personal, unofficial fork of T3 Code. I customize it and add features I want on top of the T3 Code source. H3 is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.";
const NOTICE_MARKDOWN = `**H3** ${NOTICE_BODY}`;
const NOTICE_PLAIN = `H3 ${NOTICE_BODY}`;

// `replace` rewrites the first `from` in `file` and counts as applied once `file` contains `to`,
// so give both enough context to be unique. `swap` copies `source` (relative to fork/) over `file`.
// #6 adds rules for the remaining visible strings, t3.codes links and icon swaps; #7 adds the
// desktop data folders, app id and the matching Upstream test expectations.
const RULES: readonly Rule[] = [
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
    to: `${NOTICE_MARKDOWN}\n\n<p align="center">`,
  },
  {
    kind: "replace",
    file: "apps/web/src/components/settings/SettingsPanels.tsx",
    from: "        <MobileAppSettingsRow />\n",
    to: [
      "        <SettingsRow",
      '          title="H3"',
      "          // oxlint-disable-next-line t3code/no-untranslated-copy -- the unofficial-fork notice is fixed legal English",
      `          description="${NOTICE_PLAIN}"`,
      "        />",
      "        <MobileAppSettingsRow />",
      "",
    ].join("\n"),
  },

  // Desktop identity (#7): H3 never reads or writes the installed T3 Code app's folders under the OS app-data directory
  // (~/Library/Application Support on macOS). Data folders: dev h3-dev, packaged h3. The legacy
  // names Upstream adopts or migrates from become H3's own (H3 (Dev), H3 (Alpha), h3-v1), which
  // never exist, so those branches are inert. The protocol scheme and packaging bundle id stay.
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.ts",
    from: [
      '      ? { current: "t3code-dev", legacy: "T3 Code (Dev)" }',
      '      : { current: "t3code-v2", legacy: "T3 Code (Alpha)" };',
    ].join("\n"),
    to: [
      '      ? { current: "h3-dev", legacy: "H3 (Dev)" } // [fork] H3 data folders',
      '      : { current: "h3", legacy: "H3 (Alpha)" };',
    ].join("\n"),
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.ts",
    from: '      : path.join(input.appDataDirectory, "t3code", "Local State");',
    to: '      : path.join(input.appDataDirectory, "h3-v1", "Local State"); // [fork] H3 data folder',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopLegacyLocalStorage.ts",
    from: 'const V1_PROFILE_NAMES = ["T3 Code (Alpha)", "t3code"];',
    to: 'const V1_PROFILE_NAMES = ["H3 (Alpha)", "h3-v1"]; // [fork] H3 data folders',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/backend/DesktopBackendRecovery.ts",
    from: 'const directoryName = "t3code-backend-recovery";',
    to: 'const directoryName = "h3-backend-recovery"; // [fork] H3 data folder',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopEnvironment.ts",
    from: '      isDevelopment ? "com.t3tools.t3code.dev" : "com.t3tools.t3code",',
    to: '      isDevelopment ? "dev.h3.app.dev" : "dev.h3.app",',
  },
  // Upstream's tests of the above.
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.test.ts",
    from: 'it.effect.each(["t3code", "T3 Code (Alpha)"])(',
    to: 'it.effect.each(["h3-v1", "H3 (Alpha)"])(',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.test.ts",
    from: 'const destination = path.join(directory, "t3code-v2");',
    to: 'const destination = path.join(directory, "h3");',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.test.ts",
    from: 'yield* fs.makeDirectory(path.join(directory, "T3 Code (Alpha)"), { recursive: true });',
    to: 'yield* fs.makeDirectory(path.join(directory, "H3 (Alpha)"), { recursive: true });',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopAppIdentity.test.ts",
    from: "input.legacyPathExists === true && /T3 Code \\((Alpha|Dev)\\)/.test(path),",
    to: "input.legacyPathExists === true && /H3 \\((Alpha|Dev)\\)/.test(path),",
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopAppIdentity.test.ts",
    from: 'assert.equal(userDataPath, "/Users/alice/Library/Application Support/t3code-v2");',
    to: 'assert.equal(userDataPath, "/Users/alice/Library/Application Support/h3");',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopClerk.test.ts",
    from: 'platform: "darwin" as const,\n      userData: "/tmp/app-data/t3code-v2",',
    to: 'platform: "darwin" as const,\n      userData: "/tmp/app-data/h3",',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopClerk.test.ts",
    from: 'platform: "win32" as const,\n      userData: "/tmp/app-data/t3code-v2",',
    to: 'platform: "win32" as const,\n      userData: "/tmp/app-data/h3",',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopClerk.test.ts",
    from: 'userData: "/tmp/app-data/t3code-dev",',
    to: 'userData: "/tmp/app-data/h3-dev",',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopClerk.test.ts",
    from: '"setPath:userData:/tmp/app-data/t3code-v2",',
    to: '"setPath:userData:/tmp/app-data/h3",',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/backend/DesktopBackendRecovery.test.ts",
    from: 'NodePath.join(appDataDirectory, "t3code-backend-recovery");',
    to: 'NodePath.join(appDataDirectory, "h3-backend-recovery");',
  },
  // Server home (#7, owner decision): H3's default T3 home is ~/.h3 (dev state ~/.h3/dev, packaged
  // ~/.h3/userdata) for the desktop app, the server and dev-runner, and dev-runner never seeds a
  // worktree database from ~/.t3/userdata. T3CODE_HOME, the t3 CLI and a worktree's own .t3 stay.
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopStatePaths.ts",
    from: '    input.joinPath(input.homeDirectory, ".t3"),',
    to: '    input.joinPath(input.homeDirectory, ".h3"),',
  },
  {
    kind: "replace",
    file: "apps/server/src/os-jank.ts",
    from: '    return join(yield* HostProcess.HomeDirectory, ".t3");',
    to: '    return join(yield* HostProcess.HomeDirectory, ".h3"); // [fork] H3 server home',
  },
  {
    kind: "replace",
    file: "apps/server/src/cli/browser.ts",
    from: '  return home ? path.join(home, ".t3") : yield* resolveBaseDir(undefined);',
    to: '  return home ? path.join(home, ".h3") : yield* resolveBaseDir(undefined); // [fork] H3 server home',
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.ts",
    from: '  path.join(NodeOS.homedir(), ".t3"),',
    to: '  path.join(NodeOS.homedir(), ".h3"),',
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.ts",
    from: '  const isLiveHome = resolvedBaseDir === path.join(yield* HostProcess.HomeDirectory, ".t3");',
    to: '  const isLiveHome = resolvedBaseDir === path.join(yield* HostProcess.HomeDirectory, ".h3");',
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.ts",
    from: "    seed: input.seed !== false,",
    to: "    seed: false, // [fork] H3 never seeds from ~/.t3",
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.ts",
    from: [
      "    Flag.withDescription(",
      '      "Seed an empty worktree database from ~/.t3 on first start (read-only, via migrate-dev-db) if the source is at most 500 MiB. On by default; --no-seed or T3CODE_DEV_SEED=0 skips it.",',
      "    ),",
    ].join("\n"),
    to: '    Flag.withDescription("Ignored: H3 never seeds a worktree database from ~/.t3."),',
  },
  // Upstream's tests of the above.
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopEnvironment.test.ts",
    from: [
      '      assert.equal(development.stateDir, "/Users/alice/.t3/dev");',
      '      assert.equal(production.stateDir, "/Users/alice/.t3/userdata");',
    ].join("\n"),
    to: [
      '      assert.equal(development.stateDir, "/Users/alice/.h3/dev");',
      '      assert.equal(production.stateDir, "/Users/alice/.h3/userdata");',
    ].join("\n"),
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.test.ts",
    from: [
      '        assert.equal(yield* homeFor("~/.t3"), undefined);',
      '        assert.equal(yield* homeFor("/home/dev/.t3/"), undefined);',
    ].join("\n"),
    to: [
      '        assert.equal(yield* homeFor("~/.h3"), undefined);',
      '        assert.equal(yield* homeFor("/home/dev/.h3/"), undefined);',
    ].join("\n"),
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.test.ts",
    from: [
      "          const [seedArgs] = yield* spawnedArgs(undefined);",
      '          assert.includeMembers([...(seedArgs ?? [])], ["--base-dir", path.join(root, ".t3")]);',
    ].join("\n"),
    to: [
      "          // [fork] H3 never seeds from ~/.t3, even when asked.",
      "          assert.deepStrictEqual(yield* spawnedArgs(undefined), []);",
      "          assert.deepStrictEqual(yield* spawnedArgs(true), []);",
    ].join("\n"),
  },
];

// Visible branding the check looks for, line by line, in text files.
const BRANDING_PATTERNS: readonly string[] = ["T3 Code", "t3.codes"];

// SHA-256 of Upstream v0.1.14's icon files under assets/. Any file with these bytes is a T3 icon.
const T3_ICON_HASHES: Readonly<Record<string, string>> = {
  a24a330d4f54798d1fa11f6decc1a300c1079caba13090376ee095e444c3555c:
    "assets/dev/app-icon.icon/Assets/annotations.svg",
  "9e1a20813a22f651978d6d3fc3cc6a9b9785538c0a3b634b94977b0026cae9f0":
    "assets/dev/app-icon.icon/Assets/background.svg",
  "47f4843215db64e8acd7f235c7f7edee468aaaaf4a04d7dc08325e500ab9ab19":
    "assets/*/app-icon.icon/Assets/text.svg",
  d4c51fecaac2557d494f4fa30db42d56dc9b0fa7c0ee1e24aaede856f0924ac8:
    "assets/dev/blueprint-ios-1024.png",
  af81af88788b6c90ccb974616a07e5f920885ecdafa34de67cf174e689673ea9:
    "assets/dev/blueprint-macos-1024.png",
  "4943ac41cc004f826c95d6da34e0b04c387cf54982fc424ba3da8b68dc4598db":
    "assets/dev/blueprint-web-apple-touch-180.png",
  "347273f37a0bcdc0e9b168ff1252a33ad297271f5a84ad412c18c5e5ede8f450":
    "assets/dev/blueprint-web-favicon-16x16.png",
  "25f17fd73b3ecdebf05609b7f7625b824f490e017147ed56dc1dcb85251754e4":
    "assets/dev/blueprint-web-favicon-32x32.png",
  "7fdcd08e83aedc4fc0d15a015a171b7bbd6025d37b2861e6ceb29a571813a91a":
    "assets/dev/blueprint-web-favicon.ico",
  "739c4be276931776259477715c1c4b0d1f0da56ec7f1c05cc04fc5eec13f1d70":
    "assets/dev/blueprint-web-icon-192x192.png",
  "5220baf09c460ff95cabcc5f25d77ce532f73bd03df0fe5e41506f20bb1c310d":
    "assets/dev/blueprint-web-icon-512x512.png",
  "98c0d91226cb253e421898c263c724f9bf2520a0983fc94052495ce184de9715":
    "assets/nightly/app-icon.icon/Assets/background.svg",
  ec7e5c1b807e42fbda6b7bb4e4974f31668157e389f522bf4885b357a8ec9596:
    "assets/nightly/app-icon.icon/Assets/cloud-lower-left.svg",
  e90f86b99e3126891caae7225cc0800d0a9efc7b3c216ab5cbce1a6586885111:
    "assets/nightly/app-icon.icon/Assets/cloud-upper-right.svg",
  "7e59b6394016ef83ed1e946847769e01bf36d4062c5c5af2577fd3e228285fd9":
    "assets/nightly/nightly-ios-1024.png",
  f6039d9905a16ab1ac0c473b9abd1e3b778f139c783de3acbfb655632a75833c:
    "assets/nightly/nightly-macos-1024.png",
  "0b2e0bdd72508db0a5f475da22cfa603b0c1710c06cb411eaa5656fe5a39c495":
    "assets/nightly/nightly-web-apple-touch-180.png",
  "7690419d25fb1b66520ee670742888557baac73c52de209228f9db82ca7d12ea":
    "assets/nightly/nightly-web-favicon-16x16.png",
  "56a867bb173cee4e331cd434be4eaed632edcf1eff4208edbb5ed9bc2e7a5c8d":
    "assets/nightly/nightly-web-favicon-32x32.png",
  e5bbd356347235456e424603fd0a7c0813d8cc6dd70bb9a82ca20f117e38a6f7:
    "assets/nightly/nightly-web-favicon.ico",
  "29cd36f845a07695a6dc3320c11ef823d9691e34f049cd9660202e3bb1c98dd0":
    "assets/nightly/nightly-web-icon-192x192.png",
  "5c14507f3b5836f2f59f2a89af5a33f8736487800c65b1d78c9d371b626d9489":
    "assets/nightly/nightly-web-icon-512x512.png",
  "403e874556ffbecee8d1b2b5d612a874303fac791212a261bb3bd1b71d83e78d":
    "assets/prod/black-ios-1024.png",
  f169d0a3bbcec493dd8aaa9e7afba6aff90b4f18c9d9b0e48c3c4d12d7c5d1e5:
    "assets/prod/black-macos-1024.png",
  fbceddbceeb75136fb8e2c702cf0fe459d153b629abbda6262a63d7c4c65e673: "assets/prod/logo.svg",
  "0a380d584db609cff025d0b99965062358021378f2102cf37196c616e444d1c8":
    "assets/prod/t3-black-web-apple-touch-180.png",
  "07792ad6e3f37735622e6c6077ff4e0b1f8d0a0e6f7822927f27521ff6a15781":
    "assets/prod/t3-black-web-favicon-16x16.png",
  e37b0f916fbc3c536206e64e1f865a1578374b575d2b7d7dc2968173d407b3b3:
    "assets/prod/t3-black-web-favicon-32x32.png",
  "4512bba57cc8358616bdc10ada3890ddc15ddc74da41db117fa4275407781db4":
    "assets/prod/t3-black-web-favicon.ico",
  a96f75ed8b084f7753251df69e57dbad26bbdc35b70db0380379dd5d785cc2f9:
    "assets/prod/t3-black-web-icon-192x192.png",
  "8eaf06fcb61e2dc07c9bd028e8914e98c9e8cbef1b073cbf30be3f3c7d8483e9":
    "assets/prod/t3-black-web-icon-512x512.png",
};
const ICON_EXTENSIONS: readonly string[] = [".png", ".ico", ".icns", ".svg", ".webp"];

// Folders that are not part of the source tree (dependencies, git, build output, worktrees).
const SKIPPED_DIRS: readonly string[] = [
  ".git",
  ".claude",
  "node_modules",
  ".pnpm-store",
  ".turbo",
  "dist",
  "dist-electron",
  "dist-exe",
  ".electron-runtime",
  ".vercel",
  ".alchemy",
  ".tanstack",
  ".astro",
  "playwright-report",
  "__screenshots__",
];

// Paths the check never reports. A trailing "/" means a folder. #6 adds what the spec leaves
// alone (mobile, marketing site, relay infra) once each is decided.
const ALLOWED_PATHS: readonly string[] = [
  ".repos/", // Upstream's vendored reference repos
  "fork/", // H3's own docs and tooling, which name T3 Code on purpose
  "LICENSE",
  "TRADEMARK.md",
  "third-party-licenses/",
  "third-party-licenses.config.json",
  "scripts/licenses/",
];
// Licence files anywhere, e.g. LICENSE.opencode, LICENCE.md.
const ALLOWED_FILE_NAME = /^LICEN[CS]E/u;
// Lines that contain one of these are allowed: the notice itself.
const ALLOWED_LINE_TEXT: readonly string[] = [NOTICE_BODY];
// Code comments stay Upstream's; in these files, comment lines are not reported.
const CODE_EXTENSIONS: readonly string[] = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
  ".css",
  ".swift",
  ".kt",
  ".rs",
];
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*|\{\/\*)/u;

interface Problem {
  readonly file: string;
  readonly message: string;
}

function applyRules(root: string): { changed: string[]; missing: Problem[] } {
  const changed: string[] = [];
  const missing: Problem[] = [];
  for (const rule of RULES) {
    const path = NodePath.join(root, rule.file);
    if (!NodeFS.existsSync(path)) {
      missing.push({ file: rule.file, message: "file is missing" });
      continue;
    }
    if (rule.kind === "swap") {
      const source = NodeFS.readFileSync(NodePath.join(import.meta.dirname, rule.source));
      if (!NodeFS.readFileSync(path).equals(source)) {
        NodeFS.writeFileSync(path, source);
        changed.push(rule.file);
      }
      continue;
    }
    const content = NodeFS.readFileSync(path, "utf8");
    if (content.includes(rule.to)) continue;
    if (!content.includes(rule.from)) {
      missing.push({ file: rule.file, message: `target not found: ${JSON.stringify(rule.from)}` });
      continue;
    }
    NodeFS.writeFileSync(
      path,
      content.replace(rule.from, () => rule.to),
    );
    changed.push(rule.file);
  }
  return { changed, missing };
}

function unappliedRules(root: string): Problem[] {
  const problems: Problem[] = [];
  for (const rule of RULES) {
    const path = NodePath.join(root, rule.file);
    if (!NodeFS.existsSync(path)) {
      problems.push({ file: rule.file, message: "rule not applied: file is missing" });
      continue;
    }
    const applied =
      rule.kind === "swap"
        ? NodeFS.readFileSync(path).equals(
            NodeFS.readFileSync(NodePath.join(import.meta.dirname, rule.source)),
          )
        : NodeFS.readFileSync(path, "utf8").includes(rule.to);
    if (!applied) {
      problems.push({ file: rule.file, message: "rule not applied, run node fork/rebrand.ts" });
    }
  }
  return problems;
}

function* walk(root: string, dir = ""): Generator<string> {
  for (const entry of NodeFS.readdirSync(NodePath.join(root, dir), { withFileTypes: true })) {
    const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.includes(entry.name)) yield* walk(root, path);
    } else if (entry.isFile()) {
      yield path;
    }
  }
}

function isAllowedPath(file: string): boolean {
  if (ALLOWED_FILE_NAME.test(NodePath.posix.basename(file))) return true;
  return ALLOWED_PATHS.some((allowed) =>
    allowed.endsWith("/") ? file.startsWith(allowed) : file === allowed,
  );
}

function scanBranding(root: string): Problem[] {
  const problems: Problem[] = [];
  for (const file of walk(root)) {
    if (isAllowedPath(file)) continue;
    const bytes = NodeFS.readFileSync(NodePath.join(root, file));
    const extension = NodePath.extname(file).toLowerCase();
    if (ICON_EXTENSIONS.includes(extension)) {
      const hash = NodeCrypto.createHash("sha256").update(bytes).digest("hex");
      const original = T3_ICON_HASHES[hash];
      if (original !== undefined) {
        problems.push({ file, message: `T3 icon file (same bytes as Upstream's ${original})` });
        continue;
      }
    }
    if (bytes.subarray(0, 8000).includes(0)) continue;
    const isCode = CODE_EXTENSIONS.includes(extension);
    const lines = bytes.toString("utf8").split("\n");
    for (const [index, line] of lines.entries()) {
      const pattern = BRANDING_PATTERNS.find((candidate) => line.includes(candidate));
      if (pattern === undefined) continue;
      if (ALLOWED_LINE_TEXT.some((allowed) => line.includes(allowed))) continue;
      if (isCode && COMMENT_LINE.test(line)) continue;
      problems.push({ file: `${file}:${index + 1}`, message: `${pattern}: ${line.trim()}` });
    }
  }
  return problems;
}

function main(args: readonly string[]): number {
  const check = args.includes("--check");
  const positional = args.filter((arg) => arg !== "--check");
  if (positional.length > 1 || positional.some((arg) => arg.startsWith("-"))) {
    console.error("usage: node fork/rebrand.ts [--check] [root]");
    return 2;
  }
  const root = NodePath.resolve(positional[0] ?? NodePath.join(import.meta.dirname, ".."));

  if (check) {
    const problems = [...unappliedRules(root), ...scanBranding(root)];
    for (const problem of problems) console.log(`${problem.file}: ${problem.message}`);
    if (problems.length > 0) {
      console.error(`rebrand --check: ${problems.length} problem(s) with visible T3 branding`);
      return 1;
    }
    console.log("rebrand --check: no visible T3 branding left");
    return 0;
  }

  const { changed, missing } = applyRules(root);
  for (const file of changed) console.log(`rebranded ${file}`);
  for (const problem of missing) {
    console.error(`rebrand: TARGET NOT FOUND in ${problem.file}: ${problem.message}`);
  }
  if (missing.length > 0) {
    console.error(
      `rebrand: ${missing.length} rule(s) could not be applied; Upstream moved the text, update the rule in fork/rebrand.ts`,
    );
    return 1;
  }
  console.log(`rebrand: ${changed.length} file(s) changed, ${RULES.length} rule(s) applied`);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
