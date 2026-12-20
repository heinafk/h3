import type { ThemeColors, ThemeDefinition } from "./themePalettes.ts";

// Dark chat sits on the lighter base; the sidebar and surfaces inside the chat are sunken below it.
const DARK_CHAT_BASE = "#2c2f33";
const DARK_SUNKEN = "#23272a";

const H3_DARK_COLORS: ThemeColors = {
  canvas: DARK_CHAT_BASE,
  chrome: DARK_CHAT_BASE,
  toolbar: DARK_CHAT_BASE,
  toolbarForeground: "#f6f6f6",
  toolbarBorder: "#50555f",
  toolbarControl: DARK_SUNKEN,
  toolbarControlForeground: "#f6f6f6",
  toolbarControlHover: "#36393f",
  surface: DARK_SUNKEN,
  surfaceRaised: DARK_SUNKEN,
  surfaceOverlay: DARK_SUNKEN,
  text: "#f6f6f6",
  textMuted: "#99aab5",
  border: "#50555f",
  input: "#50555f",
  focus: "#5865f2",
  accent: "#5865f2",
  accentForeground: "#ffffff",
  secondary: DARK_SUNKEN,
  secondaryForeground: "#f6f6f6",
  muted: DARK_SUNKEN,
  mutedForeground: "#99aab5",
  placeholder: "#99aab5",
  secondaryLabel: "#babcd9",
  iconMuted: "#99aab5",
  error: "#de2761",
  errorForeground: "#f47ba0",
  errorSurface: "#3a2630",
  warning: "#fda220",
  warningForeground: "#fdb84f",
  warningSurface: "#3a3125",
  update: "#00b0f4",
  updateForeground: "#4cc8f7",
  updateSurface: "#1f3440",
  accentSurface: "#36393f",
  accentSurfaceForeground: "#f6f6f6",
  messageSurface: "#36393f",
  messageForeground: "#f6f6f6",
  messageAction: "#5865f2",
  messageActionForeground: "#ffffff",
  messageActionHover: "#3442d9",
  codeBackground: DARK_SUNKEN,
  codeForeground: "#f6f6f6",
  searchMatchBackground: "#7a5a14",
  searchMatchForeground: "#f6f6f6",
  searchMatchActiveBackground: "#fda220",
  searchMatchActiveForeground: "#23272a",
  sidebar: DARK_SUNKEN,
  sidebarForeground: "#f6f6f6",
  sidebarMutedForeground: "#babcd9",
  sidebarControlSurface: "#36393f",
  sidebarRowHover: "#36393f",
  sidebarRowActive: "#40444b",
  sidebarRowSelected: "#40444b",
  sidebarBorder: "#50555f",
  terminalBackground: DARK_SUNKEN,
  terminalForeground: "#f6f6f6",
  terminalCursor: "#8891f2",
  terminalSelection: "#3c4377",
  terminalScrollbar: "#50555f",
  terminalScrollbarHover: "#6b717c",
};

const H3_LIGHT_COLORS: ThemeColors = {
  canvas: "#ffffff",
  chrome: "#ffffff",
  toolbar: "#ffffff",
  toolbarForeground: "#23272a",
  toolbarBorder: "#e3e5e8",
  toolbarControl: "#f6f6f6",
  toolbarControlForeground: "#23272a",
  toolbarControlHover: "#ebedef",
  surface: "#ffffff",
  surfaceRaised: "#f6f6f6",
  surfaceOverlay: "#ffffff",
  text: "#23272a",
  textMuted: "#535c66",
  border: "#e3e5e8",
  input: "#d4d7dc",
  focus: "#5865f2",
  accent: "#5865f2",
  accentForeground: "#ffffff",
  secondary: "#f6f6f6",
  secondaryForeground: "#23272a",
  muted: "#f6f6f6",
  mutedForeground: "#535c66",
  placeholder: "#535c66",
  secondaryLabel: "#535c66",
  iconMuted: "#535c66",
  error: "#de2761",
  errorForeground: "#b81d4f",
  errorSurface: "#fce8ee",
  warning: "#fda220",
  warningForeground: "#9a5800",
  warningSurface: "#fff3e0",
  update: "#0086c2",
  updateForeground: "#00709f",
  updateSurface: "#e1f4fd",
  accentSurface: "#ebedef",
  accentSurfaceForeground: "#23272a",
  messageSurface: "#ebedef",
  messageForeground: "#23272a",
  messageAction: "#5865f2",
  messageActionForeground: "#ffffff",
  messageActionHover: "#3442d9",
  codeBackground: "#f6f6f6",
  codeForeground: "#23272a",
  searchMatchBackground: "#ffde8b",
  searchMatchForeground: "#23272a",
  searchMatchActiveBackground: "#fda220",
  searchMatchActiveForeground: "#23272a",
  sidebar: "#f6f6f6",
  sidebarForeground: "#23272a",
  sidebarMutedForeground: "#535c66",
  sidebarControlSurface: "#ebedef",
  sidebarRowHover: "#ebedef",
  sidebarRowActive: "#dcdfe3",
  sidebarRowSelected: "#dcdfe3",
  sidebarBorder: "#e3e5e8",
  terminalBackground: "#ffffff",
  terminalForeground: "#23272a",
  terminalCursor: "#5865f2",
  terminalSelection: "#d5d9fb",
  terminalScrollbar: "#d4d7dc",
  terminalScrollbarHover: "#b5bac1",
};

// Compact, flat, left-aligned chat for web and desktop. Only stable theme CSS hooks, and no
// font sizes, so Settings -> Appearance keeps control of text size.
const H3_CSS = `:root {
  --radius: 8px;
  --control-radius: 8px;
}

[data-message-role="user"] > * {
  align-items: flex-start;
}
[data-message-role="user"] > * > * {
  max-width: 100%;
  justify-content: flex-start;
}
/* The tint rides on the app's own message fill, so guest and media-only bubbles keep theirs. */
[data-user-message-bubble] {
  width: 100%;
  border-radius: 0 var(--radius) var(--radius) 0;
  box-shadow: inset 2px 0 0 var(--app-theme-accent);
  --message-surface: color-mix(in srgb, var(--app-theme-accent) 8%, transparent);
}
[data-user-message-bubble]:dir(rtl) {
  border-radius: var(--radius) 0 0 var(--radius);
  box-shadow: inset -2px 0 0 var(--app-theme-accent);
}
[data-user-message-bubble] * {
  --message-surface: var(--app-theme-message-surface);
}
/* Grouped messages float their hover actions past the bubble's start edge, off a full-width row.
   Put them in flow at the bubble's end, below the text. The bubble's other children are static. */
[data-user-message-bubble] > :last-child {
  position: static;
  translate: none;
  margin-inline-start: auto;
}

/* Author Names sit in a column left of the message, so every message's text starts at one edge.
   A follow-up row's name stays hidden and out of flow, which leaves its column empty. */
[data-timeline-row-kind] > :has(> [data-author-name]) {
  display: grid;
  grid-template-columns: 12ch minmax(0, 1fr);
  column-gap: 0.75rem;
}
[data-timeline-row-kind] > :has(> [data-author-name]) > * {
  grid-column: 2;
  align-self: baseline;
}
[data-timeline-row-kind] > :has(> [data-author-name]) > [data-author-name]:not([data-author-follow-up]) {
  grid-column: 1;
  grid-row: 1;
  justify-self: stretch;
  max-width: none;
  margin: 0;
  text-align: end;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

[data-timeline-row-kind="message"],
[data-timeline-row-kind="assistant-meta"],
[data-timeline-row-kind="proposed-plan"],
[data-timeline-row-kind="context-compaction"] {
  padding-bottom: 0.5rem;
}
[data-thread-item] {
  padding-block: 0;
}
[data-chat-header] {
  --workspace-gutter-start: calc(env(safe-area-inset-left) + 0.5rem);
  --workspace-gutter-end: calc(env(safe-area-inset-right) + 0.5rem);
}
.composer-tiptap {
  min-height: calc(1lh + 0.5rem);
  line-height: 1.5;
}
`;

export const H3_THEME: ThemeDefinition = {
  id: "h3",
  label: "H3",
  appearance: "dark",
  colors: H3_DARK_COLORS,
  variants: { light: H3_LIGHT_COLORS },
  css: H3_CSS,
};
