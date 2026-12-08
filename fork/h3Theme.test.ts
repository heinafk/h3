import * as NodeAssert from "node:assert/strict";
import * as NodeFS from "node:fs";
import * as NodeTest from "node:test";

import { getGeneratedUniwindThemeOutputs } from "../apps/mobile/scripts/generate-uniwind-themes.mts";
import { THEME_CSS_MAX_LENGTH } from "../packages/contracts/src/server.ts";
import { THEME_CSS_HOOKS, themeCssLoadsRemoteFiles } from "../packages/shared/src/themeCss.ts";
import {
  BUILT_IN_THEME_IDS,
  BUILT_IN_THEMES,
  getThemeColorsForAppearance,
  RESERVED_THEME_IDS,
  THEME_COLOR_ROLES,
} from "../packages/shared/src/themePalettes.ts";

const theme = BUILT_IN_THEMES.find((candidate) => candidate.id === "h3");
const css = theme?.css ?? "";

/** Every rule of the H3 Theme's CSS as its comma-split selectors and its declared properties. */
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
  (rule) => ({
    selectors: rule[1]!.split(",").map((selector) => selector.trim()),
    properties: rule[2]!
      .split(";")
      .map((declaration) => declaration.split(":")[0]!.trim())
      .filter((property) => property !== ""),
  }),
);

NodeTest.describe("H3 Theme", () => {
  NodeTest.it("is a built-in theme with a reserved id", () => {
    NodeAssert.ok(BUILT_IN_THEME_IDS.includes("h3"));
    NodeAssert.equal(theme?.label, "H3");
    NodeAssert.ok(RESERVED_THEME_IDS.has("h3"));
  });

  for (const appearance of ["light", "dark"] as const) {
    NodeTest.it(`colors every role in ${appearance}`, () => {
      const colors = getThemeColorsForAppearance(theme!, appearance);
      for (const role of THEME_COLOR_ROLES) {
        NodeAssert.match(colors?.[role] ?? "", /^#[0-9a-f]{6}$/, role);
      }
    });
  }

  NodeTest.it("styles only stable theme CSS hooks and passes the theme CSS validator", () => {
    NodeAssert.notEqual(css, "");
    NodeAssert.ok(css.length <= THEME_CSS_MAX_LENGTH);
    NodeAssert.equal(themeCssLoadsRemoteFiles(css), false);
    NodeAssert.doesNotMatch(css, /font-size/);

    const hooks: ReadonlySet<string> = new Set(THEME_CSS_HOOKS.map((hook) => hook.selector));
    const selectors = rules.flatMap((rule) => rule.selectors);
    NodeAssert.ok(selectors.length > 0);
    for (const selector of selectors) {
      const pieces =
        selector.match(/\[[^\]]*\]|\.[\w-]+|:dir\((?:ltr|rtl)\)|::?[\w-]+|\*|[a-z][\w-]*/gi) ?? [];
      const unknown = pieces.filter((piece) => {
        if (piece === "*" || piece === ".dark" || piece.startsWith(":")) return false;
        if (hooks.has(piece)) return false;
        const attribute = /^\[([\w-]+)/.exec(piece)?.[1];
        return attribute === undefined || !hooks.has(`[${attribute}]`);
      });
      NodeAssert.deepEqual(unknown, [], selector);
      NodeAssert.match(
        pieces.reduce((rest, piece) => rest.replace(piece, ""), selector),
        /^[\s>+~]*$/,
        selector,
      );
    }
  });

  // Guest bubbles bring their own fill and pending outline, and media-only bubbles have neither.
  NodeTest.it("leaves the user bubble's fill, borders and padding to the app", () => {
    const bubbleProperties = rules
      .filter((rule) => rule.selectors.includes("[data-user-message-bubble]"))
      .flatMap((rule) => rule.properties);
    // Compiled `bg-message` reads --message-surface directly, so that is what tints the bubble.
    NodeAssert.ok(bubbleProperties.includes("--message-surface"));
    for (const property of bubbleProperties) {
      NodeAssert.doesNotMatch(property, /^(background|border(?!-radius)|padding)/, property);
    }
  });

  // A Sync merges these files from Upstream instead of regenerating them.
  NodeTest.it("keeps mobile's generated theme files current with the built-in themes", () => {
    for (const [filename, contents] of getGeneratedUniwindThemeOutputs()) {
      NodeAssert.equal(
        NodeFS.readFileSync(filename, "utf8"),
        contents,
        `${filename} is stale. Run vp run --filter @t3tools/mobile generate.`,
      );
    }
  });

  NodeTest.it("does not restyle everything inside a row, such as expanded tool output", () => {
    for (const selector of rules.flatMap((rule) => rule.selectors)) {
      NodeAssert.doesNotMatch(selector, /\[data-timeline-row-kind[^\]]*\][\s>]*\*/, selector);
    }
  });
});
