// H3 Author Names (fork/docs/adr/0004-author-names-in-every-theme.md): who wrote each message
// row, and whether it starts a run of rows by the same Author.
import { resolveUserMessagePresentation } from "@t3tools/client-runtime/user-message";
import {
  defaultInstanceIdForDriver,
  PROVIDER_DISPLAY_NAMES,
  ProviderDriverKind,
  type ProviderInstanceId,
  type RunId,
} from "@t3tools/contracts";
import { msg } from "gt-react";

import { APP_BASE_NAME } from "../branding";
import type { MessagesTimelineRow } from "../components/chat/MessagesTimeline.logic";
import { m, type MessageResolver } from "../i18n/messages";
import type { TimelineEntry } from "../session-logic";
import type { ChatMessage } from "../types";

export type AuthorKind = "user" | "agent" | "guest";

export interface RowAuthor {
  readonly kind: AuthorKind;
  readonly name: string;
  /** False on a follow-up row by the same Author, which shows the name to screen readers only. */
  readonly startsRun: boolean;
}

/** What the timeline needs to name Authors. Absent from the row input, rows carry no Author. */
export interface AuthorNamesContext {
  /** The user's git `user.name` for the thread's project; "You" when null. */
  readonly userName: string | null;
  /** The provider instance label of each run (message → run → provider instance → label). */
  readonly agentLabelByRunId: ReadonlyMap<RunId, string>;
  /** For agent messages whose run has no known label; "Agent" when absent. */
  readonly fallbackAgentLabel?: string;
  /**
   * Set only by the guest page, never inferred from the environment id, which the linked-thread
   * pane shares. The owner shows as "private", and an agent without a run label is named after
   * the shared view's model driver, since guests get no provider snapshots.
   */
  readonly guestMode?: { readonly modelDriver: ProviderDriverKind | null };
}

type Author = Omit<RowAuthor, "startsRun">;

function fallbackAgentName(context: AuthorNamesContext, resolve: MessageResolver): string {
  const guestDriver = context.guestMode?.modelDriver;
  return (
    (guestDriver ? PROVIDER_DISPLAY_NAMES[guestDriver] : undefined) ??
    context.fallbackAgentLabel ??
    resolve(msg({ context: "sender of a message from another agent" })`Agent`)
  );
}

function agentAuthor(
  runId: RunId | null,
  context: AuthorNamesContext,
  resolve: MessageResolver,
): Author {
  const label = runId === null ? undefined : context.agentLabelByRunId.get(runId);
  return { kind: "agent", name: label ?? fallbackAgentName(context, resolve) };
}

/** Null for a row that names itself: an automation, or another agent's folded message. */
function resolveAuthor(
  message: ChatMessage,
  context: AuthorNamesContext,
  resolve: MessageResolver = m,
): Author | null {
  if (message.role !== "user") return agentAuthor(message.runId, context, resolve);
  const presentation = resolveUserMessagePresentation(message);
  switch (presentation.attribution) {
    case "guest":
      return { kind: "guest", name: presentation.guestName ?? "" };
    case null:
      return {
        kind: "user",
        name: context.guestMode
          ? resolve(msg({ context: "the thread owner's name, hidden from guests" })`private`)
          : (context.userName ??
            resolve(msg({ context: "author of the user's own message" })`You`)),
      };
    case "t3code":
      return { kind: "agent", name: APP_BASE_NAME };
    case "automation":
    case "agent":
      return null;
  }
}

/**
 * Gives every message row, and every message an agent sent the user, its Author. A run continues
 * until the Author changes; rows of other kinds never end it. A row that names itself gets no
 * Author and ends the run, so the next message shows its name.
 */
export function withAuthors(
  rows: MessagesTimelineRow[],
  entries: ReadonlyArray<TimelineEntry>,
  context: AuthorNamesContext | undefined,
  resolve: MessageResolver = m,
): MessagesTimelineRow[] {
  if (context === undefined) return rows;
  const sentRunIds = new Map(
    entries.flatMap((entry) =>
      entry.kind === "sent-message" ? [[entry.id, entry.runId] as const] : [],
    ),
  );
  let previousKey: string | null = null;
  return rows.map((row) => {
    if (row.kind !== "message" && row.kind !== "sent-message") return row;
    const author =
      row.kind === "message"
        ? resolveAuthor(row.message, context, resolve)
        : agentAuthor(sentRunIds.get(row.id) ?? null, context, resolve);
    if (author === null) {
      previousKey = null;
      return row;
    }
    const key = `${author.kind}\0${author.name}`;
    const startsRun = key !== previousKey;
    previousKey = key;
    return { ...row, author: { ...author, startsRun } };
  });
}

/**
 * Each run's agent label: its provider instance's label, else the driver's name when the instance
 * is a driver's default one (a view without provider snapshots, such as a linked thread).
 */
export function agentLabelsByRun(
  runs: ReadonlyArray<{ readonly id: RunId; readonly providerInstanceId: ProviderInstanceId }>,
  labelByInstanceId: ReadonlyMap<ProviderInstanceId, string>,
): ReadonlyMap<RunId, string> {
  const labels = new Map<RunId, string>();
  for (const run of runs) {
    const label =
      labelByInstanceId.get(run.providerInstanceId) ??
      DRIVER_LABEL_BY_DEFAULT_INSTANCE.get(run.providerInstanceId);
    if (label !== undefined) labels.set(run.id, label);
  }
  return labels;
}

const DRIVER_LABEL_BY_DEFAULT_INSTANCE: ReadonlyMap<ProviderInstanceId, string> = new Map(
  Object.entries(PROVIDER_DISPLAY_NAMES).flatMap(([driver, label]) =>
    label === undefined
      ? []
      : [[defaultInstanceIdForDriver(ProviderDriverKind.make(driver)), label] as const],
  ),
);

export function sameRowAuthor(a: RowAuthor | undefined, b: RowAuthor | undefined): boolean {
  return a?.kind === b?.kind && a?.name === b?.name && a?.startsRun === b?.startsRun;
}
