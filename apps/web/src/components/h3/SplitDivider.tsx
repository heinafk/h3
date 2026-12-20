import * as Schema from "effect/Schema";
import { type KeyboardEvent, type PointerEvent, useRef } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";

const KEYBOARD_STEP = 0.05;

interface SplitBounds {
  /** Where this device remembers the pane's share. */
  readonly storageKey: string;
  readonly defaultFraction: number;
  readonly minFraction: number;
  readonly maxFraction: number;
}

// The pane's siblings that grow share the space with it; fixed ones (headers, footers) do not.
function splitHeight(pane: HTMLElement): number {
  let total = pane.offsetHeight;
  for (const sibling of pane.parentElement?.children ?? []) {
    if (sibling === pane || !(sibling instanceof HTMLElement)) continue;
    if (Number.parseFloat(getComputedStyle(sibling).flexGrow) > 0) total += sibling.offsetHeight;
  }
  return total;
}

/**
 * A vertical flex split between an H3 pane and the growing siblings below it, sized by a fraction
 * this device remembers. Drags move the pane's style directly and commit on release.
 */
export function useSplitPane<Pane extends HTMLElement>(bounds: SplitBounds) {
  const { defaultFraction, minFraction, maxFraction } = bounds;
  const clamp = (value: number) =>
    Number.isFinite(value) ? Math.min(maxFraction, Math.max(minFraction, value)) : defaultFraction;
  // The siblings grow by 1, so this share of the grow gives the pane `fraction` of the split.
  const flexGrowFor = (value: number) => value / (1 - value);
  const [stored, setStored] = useLocalStorage(bounds.storageKey, defaultFraction, Schema.Number);
  const fraction = clamp(stored);
  const paneRef = useRef<Pane>(null);
  const dragRef = useRef<{
    readonly pointerId: number;
    readonly startY: number;
    readonly startFraction: number;
    readonly totalHeight: number;
    fraction: number;
  } | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const pane = paneRef.current;
    if (event.button !== 0 || !pane) return;
    const totalHeight = splitHeight(pane);
    if (totalHeight <= 0) return;
    // Preventing the default also skips the focus a press would give, so the arrow keys follow it.
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startFraction: fraction,
      totalHeight,
      fraction,
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !paneRef.current) return;
    drag.fraction = clamp(drag.startFraction + (event.clientY - drag.startY) / drag.totalHeight);
    paneRef.current.style.flexGrow = String(flexGrowFor(drag.fraction));
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setStored(drag.fraction);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = {
      ArrowUp: fraction - KEYBOARD_STEP,
      ArrowDown: fraction + KEYBOARD_STEP,
      Home: minFraction,
      End: maxFraction,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    setStored(clamp(next));
  };

  return {
    paneRef,
    flexGrow: flexGrowFor(fraction),
    dividerProps: {
      "aria-valuenow": Math.round(fraction * 100),
      "aria-valuemin": minFraction * 100,
      "aria-valuemax": maxFraction * 100,
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onKeyDown,
    },
  };
}

/** The pane's bottom edge: an always-visible line that drags or arrow keys resize. */
export function SplitDivider(
  props: ReturnType<typeof useSplitPane>["dividerProps"] & { readonly "aria-label": string },
) {
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      tabIndex={0}
      className="group absolute inset-x-0 -bottom-1 z-40 h-2 cursor-row-resize touch-none select-none outline-none any-pointer-coarse:-bottom-2 any-pointer-coarse:h-4"
      {...props}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border transition-[height,background-color] duration-150 group-hover:h-0.5 group-hover:bg-primary/60 group-focus-visible:h-0.5 group-focus-visible:bg-primary group-active:h-0.5 group-active:bg-primary"
      />
    </div>
  );
}
