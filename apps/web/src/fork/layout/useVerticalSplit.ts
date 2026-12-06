import * as Schema from "effect/Schema";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useState,
} from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";

export interface VerticalSplitOptions {
  /** localStorage key that remembers the top section's height. */
  readonly storageKey: string;
  readonly defaultSize: number;
  readonly minSize: number;
  /** The bottom section keeps at least this much height. */
  readonly minRemaining: number;
}

const KEYBOARD_STEP = 24;

/**
 * Height of the top section of a vertical split, remembered in localStorage.
 * Drags update a local size every move and persist once on release.
 */
export function useVerticalSplit(options: VerticalSplitOptions) {
  const { storageKey, defaultSize, minSize, minRemaining } = options;
  const [storedSize, setStoredSize] = useLocalStorage(storageKey, defaultSize, Schema.Finite);
  const [dragSize, setDragSize] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ pointerId: number; startY: number; startSize: number } | null>(
    null,
  );
  const [container, setContainer] = useState<HTMLElement | null>(null);

  const clamp = (value: number) => {
    const height = container?.clientHeight ?? 0;
    const max = height > 0 ? Math.max(minSize, height - minRemaining) : Number.POSITIVE_INFINITY;
    return Math.round(Math.max(minSize, Math.min(max, value)));
  };

  const size = dragSize ?? Math.max(minSize, storedSize);

  const handleProps = {
    role: "separator",
    "aria-orientation": "horizontal",
    "aria-valuenow": size,
    "aria-valuemin": minSize,
    tabIndex: 0,
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({ pointerId: event.pointerId, startY: event.clientY, startSize: size });
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      const active = drag;
      if (!active || active.pointerId !== event.pointerId) return;
      setDragSize(clamp(active.startSize + event.clientY - active.startY));
    },
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => {
      const active = drag;
      if (!active || active.pointerId !== event.pointerId) return;
      setDrag(null);
      const next = clamp(active.startSize + event.clientY - active.startY);
      setDragSize(null);
      if (next !== active.startSize) setStoredSize(next);
    },
    onPointerCancel: () => {
      setDrag(null);
      setDragSize(null);
    },
    onLostPointerCapture: () => {
      setDrag(null);
      setDragSize(null);
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
      const delta =
        event.key === "ArrowUp" ? -KEYBOARD_STEP : event.key === "ArrowDown" ? KEYBOARD_STEP : 0;
      if (delta === 0) return;
      event.preventDefault();
      setStoredSize(clamp(size + delta));
    },
  } as const;

  /** Caps the top section at render too, so a size saved on a taller window never hides the bottom. */
  const maxHeight = `calc(100% - ${minRemaining}px)`;

  /** `setContainer` is a callback ref for the element whose height bounds the split. */
  return { size, maxHeight, setContainer, handleProps };
}
