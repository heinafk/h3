import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import { type ComponentProps, lazy, Suspense, useEffect } from "react";

import { useClientSettings } from "../../hooks/useSettings";
import { useRightPanelStore } from "../../rightPanelStore";
import type FilePreviewPanelComponent from "../files/FilePreviewPanel";
import { Button } from "../ui/button";
import {
  closeFilePane,
  mountFilePane,
  selectFilePaneFile,
  useFilePaneStore,
} from "./filePaneStore";

const FilePreviewPanel = lazy(() => import("../files/FilePreviewPanel"));

type ViewerProps = ComponentProps<typeof FilePreviewPanelComponent>;

interface FilePaneProps {
  readonly threadRef: ScopedThreadRef;
  readonly projectId: ViewerProps["projectId"];
  readonly projectName: string | null;
  readonly workspaceRoot: string | undefined;
  readonly composerDraftTarget: ViewerProps["composerDraftTarget"];
  readonly keybindings: ViewerProps["keybindings"];
  readonly availableEditors: ViewerProps["availableEditors"];
  readonly pendingSurfaceIds: ReadonlySet<string>;
  readonly onPendingChange: ViewerProps["onPendingChange"];
  readonly onAttachFile: ViewerProps["onAttachFile"];
  readonly workspaceMutationId: string | null;
}

/** The area above the chat that shows the thread's open Workspace file, wrapping Upstream's viewer. */
export function FilePane(props: FilePaneProps) {
  const { threadRef } = props;
  const gt = useGT();
  const enabled = useClientSettings((settings) => settings.explorerLayoutEnabled);
  const file = useFilePaneStore((state) => selectFilePaneFile(state.byThreadKey, threadRef));

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers this thread's File Pane with the right panel's openFile switch while it is shown
  useEffect(() => (enabled ? mountFilePane(threadRef) : undefined), [enabled, threadRef]);

  if (!enabled || file === null || props.projectName === null || !props.workspaceRoot) return null;
  const openFile = (relativePath: string) =>
    useRightPanelStore.getState().openFile(threadRef, relativePath);
  return (
    <section
      aria-label={gt`File Pane`}
      data-h3-file-pane
      className="flex min-h-0 min-w-0 flex-1 basis-0 overflow-hidden border-b border-border"
    >
      <Suspense fallback={null}>
        <FilePreviewPanel
          key={`${threadRef.environmentId}:${props.workspaceRoot}`}
          environmentId={threadRef.environmentId}
          cwd={props.workspaceRoot}
          projectName={props.projectName}
          projectId={props.projectId}
          threadRef={threadRef}
          composerDraftTarget={props.composerDraftTarget}
          keybindings={props.keybindings}
          availableEditors={props.availableEditors}
          openInShortcutEnabled
          relativePath={file.relativePath}
          revealLine={file.revealLine}
          revealRequestId={file.revealRequestId}
          onOpenFile={openFile}
          onAttachFile={props.onAttachFile}
          onNavigateFolder={openFile}
          folderTrail={undefined}
          onPendingChange={props.onPendingChange}
          selectedFilePending={props.pendingSurfaceIds.has(`file:${file.relativePath}`)}
          workspaceMutationId={props.workspaceMutationId}
        />
      </Suspense>
      {/* Sits beside the viewer's own header row, which already names the file. */}
      <div className="flex h-10 shrink-0 items-center border-b border-border/60 pe-2">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={gt`Close file`}
          onClick={() => closeFilePane(threadRef)}
        >
          <XIcon />
        </Button>
      </div>
    </section>
  );
}
