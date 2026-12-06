import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { lazy, Suspense, useState, type ReactNode } from "react";

import { useProject, useThreadShell } from "../../state/entities";
import { primaryServerKeybindingsAtom, serverEnvironment } from "../../state/server";
import { forkWorkspaceMutationId, resolveThreadFolder } from "../sidebar/SidebarFileTree";
import { useEditorPaneStore } from "./editorPaneStore";
import { EditorPaneUnavailable, ForkEditorChatSplit } from "./ForkEditorChatSplit";

const FilePreviewPanel = lazy(() => import("../../components/files/FilePreviewPanel"));

/** The Editor Pane over the Chat Pane for a server thread; drafts get the chat alone. */
export function ThreadEditorChatSplit({
  threadRef,
  children,
}: {
  threadRef: ScopedThreadRef | null;
  children: ReactNode;
}) {
  return (
    <ForkEditorChatSplit
      threadKey={threadRef === null ? null : scopedThreadKey(threadRef)}
      renderEditor={(relativePath) =>
        threadRef === null ? null : (
          <ThreadEditorPane threadRef={threadRef} relativePath={relativePath} />
        )
      }
    >
      {children}
    </ForkEditorChatSplit>
  );
}

function ThreadEditorPane({
  threadRef,
  relativePath,
}: {
  threadRef: ScopedThreadRef;
  relativePath: string;
}) {
  const threadKey = scopedThreadKey(threadRef);
  const thread = useThreadShell(threadRef);
  const project = useProject(
    thread === null ? null : scopeProjectRef(thread.environmentId, thread.projectId),
  );
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const availableEditors =
    useAtomValue(serverEnvironment.configValueAtom(threadRef.environmentId))?.availableEditors ??
    [];
  const revealId = useEditorPaneStore((store) => store.revealId);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const cwd = resolveThreadFolder(thread, project);
  if (cwd === null) return <EditorPaneUnavailable />;
  return (
    <Suspense fallback={null}>
      <FilePreviewPanel
        key={`${threadRef.environmentId}:${cwd}`}
        environmentId={threadRef.environmentId}
        cwd={cwd}
        projectName={project?.title ?? cwd}
        projectId={project?.id}
        threadRef={threadRef}
        composerDraftTarget={threadRef}
        keybindings={keybindings}
        availableEditors={availableEditors}
        // The right panel owns the "open in" shortcut.
        openInShortcutEnabled={false}
        relativePath={relativePath}
        revealLine={null}
        revealRequestId={revealId}
        onOpenFile={(path) => useEditorPaneStore.getState().open(threadKey, path)}
        // The Editor Pane shows files only; folders belong to the File Tree.
        onNavigateFolder={() => {}}
        folderTrail={undefined}
        onPendingChange={(path, pending) =>
          setPendingPath((current) => (pending ? path : current === path ? null : current))
        }
        selectedFilePending={pendingPath === relativePath}
        workspaceMutationId={forkWorkspaceMutationId(thread)}
        hideExplorer
      />
    </Suspense>
  );
}
