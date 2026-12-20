import * as NodeAssert from "node:assert/strict";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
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

/** Every innermost rule of a stylesheet as its comma-split selectors and its declarations. */
const parseRules = (source: string) =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((rule) => ({
    selectors: rule[1]!.split(",").map((selector) => selector.trim()),
    properties: rule[2]!
      .split(";")
      .map((declaration) => declaration.split(":")[0]!.trim())
      .filter((property) => property !== ""),
  }));

const rules = parseRules(css);

const ROOT = NodePath.join(import.meta.dirname, "..");
const readSource = (file: string) => NodeFS.readFileSync(NodePath.join(ROOT, file), "utf8");
const messagesCss = readSource("apps/web/src/h3/h3Messages.css");
/** The rules that lay out H3's messages: the theme's own and the H3-owned sheet's. */
const messageRules = [...rules, ...parseRules(messagesCss)];
const webSources = NodeFS.globSync("apps/web/src/**/*.{css,ts,tsx}", { cwd: ROOT })
  .filter((file) => !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, text: NodeFS.readFileSync(NodePath.join(ROOT, file), "utf8") }));

/** WCAG relative luminance of a `#rrggbb` color. */
const linearChannel = (hex: string, start: number) => {
  const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
};

const relativeLuminance = (hex: string) =>
  0.2126 * linearChannel(hex, 1) + 0.7152 * linearChannel(hex, 3) + 0.0722 * linearChannel(hex, 5);

const readsVariable = (text: string, name: string) =>
  new RegExp(`(?:var\\(|\\()\\s*${name}(?![\\w-])`).test(text);

// A variable read only where `:root` or a non-inline `@theme` defines another variable is
// computed once at the root, so setting it on an element below changes nothing.
const readsPerElement = (name: string) =>
  webSources.some(({ file, text }) => {
    if (!file.endsWith(".css")) return readsVariable(text, name);
    const css = text.replace(/\/\*[\s\S]*?\*\//g, "");
    const blocks: string[] = [];
    let start = 0;
    let found = false;
    const check = (declaration: string) => {
      if (found || !readsVariable(declaration, name)) return;
      const atRoot =
        declaration.trim().startsWith("--") &&
        blocks.some(
          (header) =>
            /^@theme(?!\s+inline)\b/.test(header) ||
            header.split(",").every((selector) => selector.trim().startsWith(":root")),
        );
      found = !atRoot;
    };
    for (let index = 0; index < css.length; index++) {
      const char = css[index];
      if (char === "{") blocks.push(css.slice(start, index).trim());
      if (char === "}" || char === ";") check(css.slice(start, index));
      if (char === "}") blocks.pop();
      if (char === "{" || char === "}" || char === ";") start = index + 1;
    }
    return found;
  });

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

  NodeTest.it("in dark, sets the chat lighter than the sidebar and its surfaces sunken", () => {
    const colors = getThemeColorsForAppearance(theme!, "dark")!;
    const canvas = relativeLuminance(colors.canvas);
    NodeAssert.ok(canvas > relativeLuminance(colors.sidebar), "canvas vs sidebar");
    for (const role of ["surface", "surfaceOverlay", "codeBackground"] as const) {
      NodeAssert.ok(relativeLuminance(colors[role]) < canvas, `${role} vs canvas`);
    }
  });

  NodeTest.it("in dark, draws the pane lines dimmer than the border", () => {
    const borders = NodeFS.readFileSync(
      NodePath.join(ROOT, "apps/web/src/components/h3/h3ThemeBorders.css"),
      "utf8",
    );
    const variable = /\.dark\s*\{[^}]*--h3-pane-line:\s*var\(--app-theme-([\w-]+)\)/.exec(
      borders,
    )?.[1];
    const role = THEME_COLOR_ROLES.find(
      (candidate) => candidate.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`) === variable,
    );
    NodeAssert.ok(role, `--h3-pane-line reads ${variable}, not a color role`);
    const colors = getThemeColorsForAppearance(theme!, "dark")!;
    for (const base of ["canvas", "sidebar"] as const) {
      const contrast = (hex: string) =>
        Math.abs(relativeLuminance(hex) - relativeLuminance(colors[base]));
      NodeAssert.ok(contrast(colors[role]) < contrast(colors.border), `${role} vs ${base}`);
      NodeAssert.ok(contrast(colors[role]) > 0, `${role} on ${base} is invisible`);
    }
    // A substring match on rounded-* also catches the sidebar's switched-off variants.
    NodeAssert.doesNotMatch(borders, /\[class[*^$]=/);
  });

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
        /^[\s>+~()]*$/,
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

  NodeTest.it("sets variables on elements only where the web app reads them per element", () => {
    const elementVariables = new Set(
      rules
        .filter((rule) => !rule.selectors.every((selector) => selector === ":root"))
        .flatMap((rule) => rule.properties)
        .filter((property) => property.startsWith("--")),
    );
    NodeAssert.ok(elementVariables.size > 0);
    for (const name of elementVariables) {
      NodeAssert.ok(
        readsPerElement(name),
        `${name} is only read at :root, so setting it does nothing`,
      );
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

  NodeTest.it("registers the Author Name and its follow-up flag as theme CSS hooks", () => {
    const hooks = THEME_CSS_HOOKS.map((hook) => hook.selector as string);
    NodeAssert.ok(hooks.includes("[data-author-name]"));
    NodeAssert.ok(hooks.includes("[data-author-follow-up]"));
  });

  // A follow-up's name is hidden and out of flow, so its column stays empty and its text lines up.
  NodeTest.it("leaves the name column empty on grouped follow-up rows", () => {
    const nameSelectors = messageRules
      .flatMap((rule) => rule.selectors)
      .filter((selector) => /\[data-author-name\](?::not\([^)]*\))*$/.test(selector));
    NodeAssert.ok(nameSelectors.length > 0);
    for (const selector of nameSelectors) {
      NodeAssert.match(selector, /:not\(\[data-author-follow-up\]\)$/, selector);
    }
  });

  NodeTest.it("does not restyle everything inside a row, such as expanded tool output", () => {
    for (const selector of messageRules.flatMap((rule) => rule.selectors)) {
      NodeAssert.doesNotMatch(selector, /\[data-timeline-row-kind[^\]]*\][\s>]*\*/, selector);
    }
  });

  NodeTest.it("keys its message layout on the H3 Theme, so other themes keep Upstream's", () => {
    for (const selector of parseRules(messagesCss).flatMap((rule) => rule.selectors)) {
      // `&` nests inside a keyed block.
      NodeAssert.match(selector, /^(?:html\[data-theme-id="h3"\]|&)/, selector);
    }
  });

  // The name hangs left of the lane only where the side margin fits the name column and its gap.
  NodeTest.it("hangs names outside the lane only when the chat width leaves room", () => {
    const index = readSource("apps/web/src/index.css");
    const laneWidth = (block: string) =>
      Number(
        new RegExp(`${block}\\s*\\{[^}]*--chat-content-max-width:\\s*([\\d.]+)rem`).exec(
          index,
        )?.[1],
      );
    const comfortable = laneWidth(":root");
    const wide = laneWidth(':root\\[data-chat-width="wide"\\]');
    const column = /--h3-name-column:\s*([\d.]+)rem/.exec(messagesCss)?.[1];
    const gap = /--h3-name-gap:\s*([\d.]+)rem/.exec(messagesCss)?.[1];
    const thresholds = [
      ...messagesCss.matchAll(/@container h3-timeline \(width >= ([\d.]+)rem\)/g),
    ].map((match) => Number(match[1]));
    const margin = 2 * (Number(column) + Number(gap));
    NodeAssert.deepEqual(thresholds, [comfortable + margin, wide + margin]);
    NodeAssert.doesNotMatch(messagesCss, /\[data-chat-width="full"\]\s*\{/);
  });

  for (const appearance of ["light", "dark"] as const) {
    NodeTest.it(`in ${appearance}, draws the agent's name at text contrast`, () => {
      const mix =
        /color-mix\(in srgb, var\(--app-theme-accent\) (\d+)%, var\(--app-theme-text\)\)/.exec(
          messagesCss,
        )?.[1];
      NodeAssert.ok(mix, "the agent's name mixes the accent with the text color");
      const colors = getThemeColorsForAppearance(theme!, appearance)!;
      const channel = (start: number) => {
        const share = Number(mix) / 100;
        const from = (hex: string) => Number.parseInt(hex.slice(start, start + 2), 16);
        return Math.round(from(colors.accent) * share + from(colors.text) * (1 - share))
          .toString(16)
          .padStart(2, "0");
      };
      const name = `#${channel(1)}${channel(3)}${channel(5)}`;
      const [light, dark] = [relativeLuminance(name), relativeLuminance(colors.canvas)].sort(
        (a, b) => b - a,
      );
      NodeAssert.ok((light! + 0.05) / (dark! + 0.05) >= 4.5, `${name} on ${colors.canvas}`);
    });
  }
});
