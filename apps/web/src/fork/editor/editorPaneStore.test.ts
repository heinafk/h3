import { describe, expect, it } from "vite-plus/test";

import { createMemoryStorage } from "../../lib/storage";
import { createEditorPaneStore, EDITOR_PANE_MAX_THREADS } from "./editorPaneStore";

describe("editorPaneStore", () => {
  it("opens one file per thread, replacing the previous one", () => {
    const store = createEditorPaneStore(createMemoryStorage());
    store.getState().open("env:a", "src/one.ts");
    store.getState().open("env:a", "src/two.ts");
    store.getState().open("env:b", "README.md");

    expect(store.getState().openFileByThreadKey).toEqual({
      "env:a": "src/two.ts",
      "env:b": "README.md",
    });
  });

  it("close clears only that thread's file", () => {
    const store = createEditorPaneStore(createMemoryStorage());
    store.getState().open("env:a", "src/one.ts");
    store.getState().open("env:b", "README.md");
    store.getState().close("env:a");

    expect(store.getState().openFileByThreadKey).toEqual({ "env:b": "README.md" });
  });

  it("remembers each thread's open file across a reload", async () => {
    const storage = createMemoryStorage();
    const first = createEditorPaneStore(storage);
    first.getState().open("env:a", "src/one.ts");

    const reloaded = createEditorPaneStore(storage);
    await reloaded.persist.rehydrate();

    expect(reloaded.getState().openFileByThreadKey).toEqual({ "env:a": "src/one.ts" });
  });

  it("forgets the least recently opened threads past the cap", () => {
    const store = createEditorPaneStore(createMemoryStorage());
    for (let index = 0; index <= EDITOR_PANE_MAX_THREADS; index += 1) {
      store.getState().open(`env:${index}`, "a.ts");
    }
    store.getState().open("env:1", "b.ts");
    store.getState().open("env:new", "c.ts");

    const files = store.getState().openFileByThreadKey;
    expect(Object.keys(files)).toHaveLength(EDITOR_PANE_MAX_THREADS);
    expect(files["env:0"]).toBeUndefined();
    expect(files["env:2"]).toBeUndefined();
    expect(files["env:1"]).toBe("b.ts");
    expect(files["env:new"]).toBe("c.ts");
  });
});
