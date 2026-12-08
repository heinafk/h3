import { THEME_CSS_MAX_LENGTH } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { THEME_CSS_HOOKS, themeCssLoadsRemoteFiles } from "./themeCss.ts";
import {
  BUILT_IN_THEME_IDS,
  BUILT_IN_THEMES,
  getThemeColorsForAppearance,
  RESERVED_THEME_IDS,
  THEME_COLOR_ROLES,
} from "./themePalettes.ts";

describe("H3 Theme", () => {
  it("is a built-in theme with a reserved id", () => {
    expect(BUILT_IN_THEME_IDS).toContain("h3");
    expect(BUILT_IN_THEMES.find((theme) => theme.id === "h3")?.label).toBe("H3");
    expect(RESERVED_THEME_IDS.has("h3")).toBe(true);
  });

  it.each(["light", "dark"] as const)("colors every role in %s", (appearance) => {
    const theme = BUILT_IN_THEMES.find((candidate) => candidate.id === "h3")!;
    const colors = getThemeColorsForAppearance(theme, appearance);
    for (const role of THEME_COLOR_ROLES) {
      expect(colors?.[role], role).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("styles only stable theme CSS hooks and passes the theme CSS validator", () => {
    const css = BUILT_IN_THEMES.find((theme) => theme.id === "h3")?.css ?? "";
    expect(css).not.toBe("");
    expect(css.length).toBeLessThanOrEqual(THEME_CSS_MAX_LENGTH);
    expect(themeCssLoadsRemoteFiles(css)).toBe(false);
    expect(css).not.toMatch(/font-size/);

    const hooks: ReadonlySet<string> = new Set(THEME_CSS_HOOKS.map((hook) => hook.selector));
    const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{[^{}]*\}/g)]
      .flatMap((rule) => rule[1]!.split(","))
      .map((selector) => selector.trim());
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) {
      const pieces = selector.match(/\[[^\]]*\]|\.[\w-]+|::?[\w-]+|\*|[a-z][\w-]*/gi) ?? [];
      const unknown = pieces.filter((piece) => {
        if (piece === "*" || piece === ".dark" || piece.startsWith(":")) return false;
        if (hooks.has(piece)) return false;
        const attribute = /^\[([\w-]+)/.exec(piece)?.[1];
        return attribute === undefined || !hooks.has(`[${attribute}]`);
      });
      expect(unknown, selector).toEqual([]);
      expect(
        pieces.reduce((rest, piece) => rest.replace(piece, ""), selector),
        selector,
      ).toMatch(/^[\s>+~]*$/);
    }
  });
});
