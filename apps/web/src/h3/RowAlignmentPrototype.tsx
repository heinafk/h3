// PROTOTYPE, throwaway: how H3 shows Author Names, switched by `?variant=` on the chat view.
// Dev builds only. Verdict: variant E won (heinafk/h3#24). Kept on chore/author-names-prototype only.
import { useEffect, useState } from "react";

const NAME_GRID = "[data-timeline-row-kind] > :has(> [data-author-name])";
const NAME = `${NAME_GRID} > [data-author-name]:not([data-author-follow-up])`;

// Names sit above the message by default. They hang into the side margin left of the lane only
// when the margin fits the 7.5rem name + 0.75rem gap: lane + 2 x 8.25rem. Full width never fits.
const HANG = `& ${NAME_GRID} {
    display: grid !important;
    grid-template-columns: 7.5rem minmax(0, 1fr) !important;
    margin-inline-start: -8.25rem;
  }
  & ${NAME} { text-align: end !important; margin: 0 !important; align-self: baseline !important; }
  & ${NAME_GRID} > [data-author-name] + * { align-self: baseline !important; }`;
const OUTSIDE = `.messages-timeline-scroll { container: h3-timeline / inline-size; }
.messages-timeline-scroll .chat-content-lane { overflow-x: visible !important; }
${NAME_GRID} { display: flex !important; flex-direction: column; align-items: stretch !important; }
${NAME_GRID} > :not([data-author-name]) { align-self: stretch !important; justify-self: stretch !important; }
${NAME} { text-align: start !important; margin: 0 0 0.125rem !important; }
@container h3-timeline (width >= 62.5rem) {
  :root:not([data-chat-width="wide"], [data-chat-width="full"]) { ${HANG} }
}
@container h3-timeline (width >= 88.5rem) {
  :root[data-chat-width="wide"] { ${HANG} }
}`;

const FOLDED = '[data-user-message-attribution="agent"]';
const AGENT_LABEL = `${FOLDED}::before {
  content: "Agent";
  font-size: 0.6875rem;
  font-weight: 500;
  color: var(--muted-foreground);
  white-space: nowrap;
  margin-bottom: 0.125rem;
}`;
const HANG_AGENT = `& ${FOLDED} { position: relative; }
  & ${FOLDED}::before {
    position: absolute;
    inset-inline-start: -8.25rem;
    top: 0.7rem;
    width: 7.5rem;
    text-align: end;
  }`;

// The H3 8px cap matches `rounded-2xl` tokens only, so `before:rounded-2xl` fills (composer glass) stay 16px
// inside an 8px outline and the corner gaps. Cap the pseudo-element radii too.
const PSEUDO_RADIUS = `html[data-theme-id="h3"] :is(
  [class~="before:rounded-lg"], [class~="before:rounded-xl"], [class~="before:rounded-2xl"], [class~="before:rounded-3xl"]
)::before,
html[data-theme-id="h3"] :is(
  [class~="after:rounded-lg"], [class~="after:rounded-xl"], [class~="after:rounded-2xl"], [class~="after:rounded-3xl"]
)::after { border-radius: 8px !important; }
html[data-theme-id="h3"] :is([data-slot="composer-host"], [data-slot="composer-host"] *)::after {
  box-shadow: none !important;
}`;

// Shared by every variant: no accent bar, no fills, folded agent prompt outlined with "Agent" as its name.
const COMMON = `[data-user-message-bubble] {
  box-shadow: none !important;
  --message-surface: transparent !important;
}
html[data-theme-id] ${FOLDED} > [data-user-message-bubble][data-user-message-bubble] {
  border: 1px solid var(--border);
  border-radius: var(--radius) !important;
}
${FOLDED} > [data-user-message-bubble] > button > span:first-of-type { display: none; }
[data-message-role="assistant"] > * > [data-author-name] {
  color: var(--app-theme-accent, var(--primary)) !important;
}
[data-message-role="user"] > * > [data-author-name] {
  font-weight: 700 !important;
  font-size: 0.8125rem !important;
  line-height: 1.25rem !important;
}
${AGENT_LABEL}
@container h3-timeline (width >= 62.5rem) {
  :root:not([data-chat-width="wide"], [data-chat-width="full"]) { ${HANG_AGENT} }
}
@container h3-timeline (width >= 88.5rem) {
  :root[data-chat-width="wide"] { ${HANG_AGENT} }
}`;

const USER = `html[data-theme-id] :not(${FOLDED}) > [data-user-message-bubble][data-user-message-bubble]`;
// User text starts where agent text starts: no box, so no inner padding.
const FLAT_USER = `${USER} { border-radius: 0 !important; padding: 0.25rem 0 !important; }`;

const VARIANTS = [
  {
    key: "E",
    name: "Name column outside the lane, above when narrow",
    css: `${OUTSIDE}
${PSEUDO_RADIUS}
${COMMON}
${FLAT_USER}`,
  },
] as const;

function readVariantIndex() {
  const key = new URLSearchParams(window.location.search).get("variant");
  return Math.max(
    0,
    VARIANTS.findIndex((variant) => variant.key === key),
  );
}

function measureTextStart() {
  const name = document.querySelector("[data-author-name]:not([data-author-follow-up])");
  const grid = name?.parentElement;
  const row = grid?.closest("[data-timeline-row-kind]");
  if (!name || !grid || !row || getComputedStyle(grid).display !== "grid") return;
  const textStart =
    grid.getBoundingClientRect().left -
    row.getBoundingClientRect().left +
    Number.parseFloat(getComputedStyle(grid).gridTemplateColumns) +
    Number.parseFloat(getComputedStyle(grid).columnGap);
  document.documentElement.style.setProperty("--h3proto-text-start", `${textStart}px`);
}

export function RowAlignmentPrototype() {
  const [index, setIndex] = useState(readVariantIndex);
  const variant = VARIANTS[index]!;

  const go = (step: number) => {
    const next = (index + step + VARIANTS.length) % VARIANTS.length;
    const url = new URL(window.location.href);
    url.searchParams.set("variant", VARIANTS[next]!.key);
    window.history.replaceState(window.history.state, "", url);
    setIndex(next);
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- PROTOTYPE: listens to window keys and measures the live DOM
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === "ArrowRight") go(1);
    };
    const frame = requestAnimationFrame(measureTextStart);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", measureTextStart);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", measureTextStart);
    };
  });

  return (
    <>
      <style>{variant.css}</style>
      <div
        style={{
          position: "fixed",
          bottom: 16,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 9999,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 10px",
          borderRadius: 999,
          background: "#111",
          color: "#fff",
          font: "12px/1 ui-monospace, monospace",
          boxShadow: "0 4px 16px rgb(0 0 0 / 0.35)",
        }}
      >
        <button type="button" onClick={() => go(-1)} style={{ padding: "2px 6px" }}>
          {"←"}
        </button>
        <span>{`${variant.key} (${variant.name})`}</span>
        <button type="button" onClick={() => go(1)} style={{ padding: "2px 6px" }}>
          {"→"}
        </button>
      </div>
    </>
  );
}
