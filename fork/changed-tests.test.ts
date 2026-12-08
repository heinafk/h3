import * as NodeAssert from "node:assert/strict";
import * as NodeTest from "node:test";

import { selectTests } from "./changed-tests.ts";

const tree: Record<string, readonly string[]> = {
  "apps/web/src": ["themeBoot.ts", "themeBoot.test.ts", "Chat.tsx", "Chat.browser.test.tsx"],
  "packages/shared/src": ["h3Theme.ts", "h3ThemeExtra.test.ts"],
  fork: ["rebrand.ts", "rebrand.test.ts"],
};

NodeTest.test(
  "runs changed tests and the tests beside changed files, skipping browser tests",
  () => {
    NodeAssert.deepEqual(
      selectTests(
        [
          "apps/web/src/themeBoot.ts",
          "apps/web/src/Chat.tsx",
          "packages/shared/src/h3Theme.ts",
          "fork/rebrand.ts",
          "README.md",
        ],
        (dir) => tree[dir] ?? [],
      ),
      { run: ["apps/web/src/themeBoot.test.ts"], skipped: ["apps/web/src/Chat.browser.test.tsx"] },
    );
  },
);
