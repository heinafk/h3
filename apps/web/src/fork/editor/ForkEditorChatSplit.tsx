import { T, useGT } from "gt-react";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useVerticalSplit } from "../layout/useVerticalSplit";
import { useEditorPaneStore } from "./editorPaneStore";

const EDITOR_PANE_SIZE_STORAGE_KEY = "h3:editor-pane-height";

/**
 * Splits the middle panel into the Editor Pane (top) and the Chat Pane (bottom). With no open
 * file only the Chat Pane renders. The Chat Pane keeps its slot either way, so opening or
 * closing a file never remounts the chat.
 */
export function ForkEditorChatSplit({
  threadKey,
  renderEditor,
  children,
}: {
  /** The thread whose open file the Editor Pane shows; null shows only the chat. */
  threadKey: string | null;
  renderEditor: (relativePath: string) => ReactNode;
  children: ReactNode;
}) {
  const gt = useGT();
  const openPath = useEditorPaneStore((store) =>
    threadKey === null ? null : (store.openFileByThreadKey[threadKey] ?? null),
  );
  const { size, maxHeight, setContainer, handleProps } = useVerticalSplit({
    storageKey: EDITOR_PANE_SIZE_STORAGE_KEY,
    defaultSize: 360,
    minSize: 120,
    minRemaining: 200,
  });
  const editorOpen = threadKey !== null && openPath !== null;
  return (
    <div ref={setContainer} className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
      {editorOpen ? (
        <section
          aria-label={gt`Editor`}
          className="flex min-h-0 shrink-0 flex-col border-border/60 border-b"
          style={{ height: size, maxHeight }}
        >
          <div className="flex h-8 shrink-0 items-center gap-2 border-border/60 border-b px-3 text-xs">
            <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
              {openPath}
            </span>
            <button
              type="button"
              aria-label={gt`Close editor`}
              onClick={() => useEditorPaneStore.getState().close(threadKey)}
              className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {renderEditor(openPath)}
          </div>
        </section>
      ) : null}
      {editorOpen ? (
        <div
          {...handleProps}
          aria-label={gt`Resize editor`}
          className="h-1 shrink-0 cursor-row-resize outline-none hover:bg-border focus-visible:bg-ring"
        />
      ) : null}
      <section aria-label={gt`Chat`} className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
        {children}
      </section>
    </div>
  );
}

export function EditorPaneUnavailable() {
  return (
    <div className="flex flex-1 items-center justify-center text-muted-foreground text-sm">
      <T>This thread has no folder to open files from.</T>
    </div>
  );
}
