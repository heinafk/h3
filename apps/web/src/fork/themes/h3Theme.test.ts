import { describe, expect, it, vi } from "vite-plus/test";

import indexHtml from "../../../index.html?raw";
import { readAppearanceModePreference, readThemePreference } from "../../hooks/useTheme";
import {
  getThemeDefinition,
  getThemePreferenceMode,
  invalidateCustomThemes,
  isKnownThemePreference,
  toCanonicalThemeColor,
} from "../../themePalette";
import { H3_THEME } from "./h3Theme";

function withStorage(storage: Record<string, string>): Disposable {
  vi.stubGlobal("window", {
    localStorage: { getItem: (key: string) => storage[key] ?? null },
    matchMedia: () => ({ matches: false }),
  });
  invalidateCustomThemes();
  return {
    [Symbol.dispose]: () => {
      vi.unstubAllGlobals();
      invalidateCustomThemes();
    },
  };
}

/** Runs index.html's pre-mount boot script against fake globals. */
function runBootScript(storage: Record<string, string>) {
  const script = indexHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw new Error("Could not find the inline boot script in index.html");
  const classes = new Set<string>();
  const documentElement = {
    dataset: {} as Record<string, string | undefined>,
    classList: {
      add: (name: string) => void classes.add(name),
      remove: (name: string) => void classes.delete(name),
      toggle: (name: string, force?: boolean) => {
        if (force ?? !classes.has(name)) classes.add(name);
        else classes.delete(name);
      },
    },
    style: { backgroundColor: "", setProperty: () => {} },
  };
  new Function("window", "document", "CSS", script)(
    {
      localStorage: { getItem: (key: string) => storage[key] ?? null },
      matchMedia: () => ({ matches: false }),
    },
    { documentElement, querySelectorAll: () => [] },
    { supports: (_property: string, value: string) => toCanonicalThemeColor(value) !== null },
  );
  return { isDark: classes.has("dark"), themeId: documentElement.dataset.themeId };
}

describe("H3 theme", () => {
  it("is registered with the theme system as a dark-only preset", () => {
    using _storage = withStorage({});
    expect(getThemeDefinition("h3")).toBe(H3_THEME);
    expect(isKnownThemePreference("h3")).toBe(true);
    expect(getThemePreferenceMode("h3")).toBe("dark");
  });

  it("is the default when no preference is stored", () => {
    using _storage = withStorage({});
    expect(readThemePreference()).toBe("h3");
    expect(readAppearanceModePreference("h3")).toBe("dark");
  });

  it("gives way to a stored user choice", () => {
    {
      using _storage = withStorage({ "t3code:theme": "grove" });
      expect(readThemePreference()).toBe("grove");
    }
    using _storage = withStorage({ "t3code:theme": "system" });
    expect(readThemePreference()).toBe("system");
  });

  it("paints H3 before the app mounts on a fresh install, and respects a stored choice", () => {
    expect(runBootScript({})).toEqual({ isDark: true, themeId: "h3" });
    expect(runBootScript({ "t3code:theme": "light" })).toEqual({
      isDark: false,
      themeId: undefined,
    });
  });
});
