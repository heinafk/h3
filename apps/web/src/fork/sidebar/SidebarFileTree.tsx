import { scopedThreadKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts";
import { lazy, Suspense } from "react";

import { useComposerDraftStore } from "../../composerDraftStore";
import { useShownThreadRouteTarget } from "../../hooks/useShownThreadRouteTarget";
import { useProject, useThreadShell } from "../../state/entities";
import { resolveActiveThreadRouteRef } from "../../threadRoutes";
import { useEditorPaneStore } from "../editor/editorPaneStore";
import { ForkSidebarZones } from "./ForkSidebarZones";

const FileBrowserPanel = lazy(() => import("../../components/files/FileBrowserPanel"));

/** The thread's worktree when it has one, otherwise its project folder, otherwise none. */
export function resolveThreadFolder(
  thread: { readonly worktreePath: string | null } | null,
  project: { readonly workspaceRoot: string | null | undefined } | null,
): string | null {
  if (thread === null) return null;
  return thread.worktreePath ?? project?.workspaceRoot ?? null;
}

/** The File Tree: the folder's file browser, opening files in the thread's Editor Pane. */
export function SidebarFileTree({
  environmentId,
  threadKey,
  cwd,
  projectName,
}: {
  environmentId: EnvironmentId;
  threadKey: string;
  cwd: string;
  projectName: string;
}) {
  const selectedPath = useEditorPaneStore((store) => store.openFileByThreadKey[threadKey] ?? null);
  const revealId = useEditorPaneStore((store) => store.revealId);
  return (
    <Suspense fallback={null}>
      <FileBrowserPanel
        key={`${environmentId}:${cwd}`}
        environmentId={environmentId}
        cwd={cwd}
        projectName={projectName}
        selectedPath={selectedPath}
        selectedPathRevealId={revealId}
        onOpenFile={(relativePath) => useEditorPaneStore.getState().open(threadKey, relativePath)}
        workspaceMutationId={null}
      />
    </Suspense>
  );
}

/** The Files Zone for the shown thread; renders nothing when that thread has no folder. */
export function SidebarFilesZone() {
  const { shownTarget } = useShownThreadRouteTarget();
  const routeDraftThread = useComposerDraftStore((store) =>
    shownTarget?.kind === "draft" ? store.getDraftSession(shownTarget.draftId) : null,
  );
  const threadRef = resolveActiveThreadRouteRef(shownTarget, routeDraftThread);
  const thread = useThreadShell(threadRef);
  const project = useProject(
    thread === null ? null : scopeProjectRef(thread.environmentId, thread.projectId),
  );
  const folder = resolveThreadFolder(thread, project);
  const files =
    threadRef !== null && thread !== null && folder !== null ? (
      <SidebarFileTree
        environmentId={thread.environmentId}
        threadKey={scopedThreadKey(threadRef)}
        cwd={folder}
        projectName={project?.title ?? folder}
      />
    ) : null;
  return <ForkSidebarZones files={files} />;
}
