import { describe, expect, it } from "vite-plus/test";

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
});
