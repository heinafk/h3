import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useVerticalSplit } from "../layout/useVerticalSplit";

const FILES_ZONE_SIZE_STORAGE_KEY = "h3:sidebar-files-zone-height";
const FILES_ZONE_FOLDED_STORAGE_KEY = "h3:sidebar-files-zone-folded";

/**
 * The Files Zone and its drag handle. It renders as the first children of the sidebar's flex
 * column, so the Threads Zone below (upstream's thread list) keeps its own scroll area and
 * takes the remaining height. Inserting siblings, not wrapping, keeps the Hook Point one line.
 */
export function ForkSidebarZones({
  files,
}: {
  /** The File Tree, or null to hide the Files Zone. */
  files: ReactNode | null;
}) {
  const gt = useGT();
  const [folded, setFolded] = useLocalStorage(FILES_ZONE_FOLDED_STORAGE_KEY, false, Schema.Boolean);
  const { size, maxHeight, setContainer, handleProps } = useVerticalSplit({
    storageKey: FILES_ZONE_SIZE_STORAGE_KEY,
    defaultSize: 280,
    minSize: 96,
    minRemaining: 160,
  });
  if (files === null) return null;
  return (
    <>
      <section
        ref={(node) => setContainer(node?.parentElement ?? null)}
        aria-label={gt`Files`}
        className="flex min-h-0 shrink-0 flex-col"
        style={folded ? undefined : { height: size, maxHeight }}
      >
        <button
          type="button"
          aria-expanded={!folded}
          aria-label={folded ? gt`Show files` : gt`Fold files`}
          onClick={() => setFolded(!folded)}
          className="flex h-7 shrink-0 items-center gap-1 px-3 text-left text-muted-foreground text-xs font-medium hover:text-foreground"
        >
          {folded ? (
            <ChevronRightIcon className="size-3.5" />
          ) : (
            <ChevronDownIcon className="size-3.5" />
          )}
          <T>Files</T>
        </button>
        {folded ? null : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{files}</div>
        )}
      </section>
      {folded ? null : (
        <div
          {...handleProps}
          aria-label={gt`Resize files`}
          className="relative h-1 shrink-0 cursor-row-resize border-border/60 border-b outline-none hover:bg-border focus-visible:bg-ring"
        />
      )}
    </>
  );
}
