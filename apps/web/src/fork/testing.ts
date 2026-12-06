import appCss from "~/index.css?inline";

import { useEditorPaneStore } from "./editor/editorPaneStore";

/** Loads the app stylesheet so layout assertions see real sizes. */
export function withAppCss(): Disposable {
  const style = document.createElement("style");
  style.textContent = appCss;
  document.head.append(style);
  return { [Symbol.dispose]: () => style.remove() };
}

/** Starts from empty storage and Editor Pane state, and leaves them empty. */
export function withCleanForkState(openFileByThreadKey: Record<string, string> = {}): Disposable {
  localStorage.clear();
  useEditorPaneStore.setState({ openFileByThreadKey });
  return {
    [Symbol.dispose]: () => {
      localStorage.clear();
      useEditorPaneStore.setState({ openFileByThreadKey: {} });
    },
  };
}
