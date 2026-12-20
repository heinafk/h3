import { MessageId, ProviderDriverKind, RunId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  computeStableMessagesTimelineRows,
  deriveMessagesTimelineRows,
} from "../components/chat/MessagesTimeline.logic";
import type { TimelineEntry } from "../session-logic";
import type { AuthorNamesContext } from "./authorNames";

const runA = RunId.make("run-a");
const runB = RunId.make("run-b");
let clock = 0;
const at = () => `2026-01-01T00:00:${String(clock++).padStart(2, "0")}Z`;

function message(
  id: string,
  role: "user" | "assistant",
  runId: RunId | null,
  extra: Record<string, unknown> = {},
): TimelineEntry {
  const createdAt = at();
  return {
    id,
    kind: "message",
    createdAt,
    message: {
      id: MessageId.make(id),
      role,
      text: `${id} text`,
      runId,
      createdAt,
      updatedAt: createdAt,
      streaming: false,
      ...extra,
    },
  };
}

function work(id: string, runId: RunId): TimelineEntry {
  const createdAt = at();
  return {
    id,
    kind: "work",
    createdAt,
    entry: {
      id,
      createdAt,
      runId,
      label: "Ran command",
      tone: "tool",
      itemType: "command_execution",
      toolLifecycleStatus: "completed",
    },
  };
}

const context: AuthorNamesContext = {
  userName: null,
  agentLabelByRunId: new Map([
    [runA, "Claude"],
    [runB, "Codex"],
  ]),
};

function authors(timelineEntries: ReadonlyArray<TimelineEntry>, authorNames?: AuthorNamesContext) {
  return deriveMessagesTimelineRows({
    timelineEntries,
    isWorking: false,
    turnDiffSummaries: [],
    supportsConversationRollback: false,
    toolCallVisibility: "showAll",
    // Unfold finished runs so every message shows.
    expandedRunIds: new Set([runA, runB]),
    ...(authorNames ? { authorNames } : {}),
  }).flatMap((row) =>
    row.kind === "message" || row.kind === "sent-message" ? [[row.id, row.author] as const] : [],
  );
}

describe("Author Names in timeline rows", () => {
  it("starts an Author run only when the Author changes", () => {
    expect(
      authors(
        [
          message("u1", "user", runA),
          message("u2", "user", runA),
          message("a1", "assistant", runA),
          message("a2", "assistant", runA),
          message("u3", "user", runB),
        ],
        context,
      ),
    ).toEqual([
      ["u1", { kind: "user", name: "You", startsRun: true }],
      ["u2", { kind: "user", name: "You", startsRun: false }],
      ["a1", { kind: "agent", name: "Claude", startsRun: true }],
      ["a2", { kind: "agent", name: "Claude", startsRun: false }],
      ["u3", { kind: "user", name: "You", startsRun: true }],
    ]);
  });

  it("keeps tool and work rows inside the agent's run", () => {
    expect(
      authors(
        [
          message("u1", "user", runA),
          message("a1", "assistant", runA),
          work("w1", runA),
          work("w2", runA),
          message("a2", "assistant", runA),
        ],
        context,
      ),
    ).toEqual([
      ["u1", { kind: "user", name: "You", startsRun: true }],
      ["a1", { kind: "agent", name: "Claude", startsRun: true }],
      ["a2", { kind: "agent", name: "Claude", startsRun: false }],
    ]);
  });

  it("labels each agent message with the provider of its own run after a handoff", () => {
    expect(
      authors(
        [
          message("a1", "assistant", runA),
          message("a2", "assistant", runB),
          message("a3", "assistant", null),
        ],
        { ...context, fallbackAgentLabel: "Cursor" },
      ),
    ).toEqual([
      ["a1", { kind: "agent", name: "Claude", startsRun: true }],
      ["a2", { kind: "agent", name: "Codex", startsRun: true }],
      ["a3", { kind: "agent", name: "Cursor", startsRun: true }],
    ]);
  });

  it("names an agent's sent message by its run's provider, in the agent's run", () => {
    const sent: TimelineEntry = {
      id: "s1",
      kind: "sent-message",
      createdAt: at(),
      runId: runB,
      text: "Sent to you",
    };
    expect(
      authors([message("a1", "assistant", runB), sent, message("u1", "user", runB)], context),
    ).toEqual([
      ["a1", { kind: "agent", name: "Codex", startsRun: true }],
      ["s1", { kind: "agent", name: "Codex", startsRun: false }],
      ["u1", { kind: "user", name: "You", startsRun: true }],
    ]);
  });

  it("shows the name on the first visible message after a row that names itself", () => {
    expect(
      authors(
        [
          message("a1", "assistant", runA),
          message("f1", "user", runA, { createdBy: "agent", linkedSender: { title: "Claude" } }),
          message("a2", "assistant", runA),
          message("t1", "user", runA, { scheduledTaskId: "task-1" }),
          message("a3", "assistant", runA),
        ],
        context,
      ),
    ).toEqual([
      ["a1", { kind: "agent", name: "Claude", startsRun: true }],
      ["f1", undefined],
      ["a2", { kind: "agent", name: "Claude", startsRun: true }],
      ["t1", undefined],
      ["a3", { kind: "agent", name: "Claude", startsRun: true }],
    ]);
  });

  it("names the user by their git name, and a guest by the name they gave", () => {
    const guest = (id: string, name: string) =>
      message(id, "user", runA, { context: { guest: { name, text: "hi" } } });
    expect(
      authors([message("u1", "user", runA), guest("g1", "Ana"), guest("g2", "Ana")], {
        ...context,
        userName: "Hein",
      }),
    ).toEqual([
      ["u1", { kind: "user", name: "Hein", startsRun: true }],
      ["g1", { kind: "guest", name: "Ana", startsRun: true }],
      ["g2", { kind: "guest", name: "Ana", startsRun: false }],
    ]);
  });

  it("re-renders a row when its Author Name changes", () => {
    const timelineEntries = [message("u-stable", "user", runA)];
    const derive = (userName: string | null) =>
      deriveMessagesTimelineRows({
        timelineEntries,
        isWorking: false,
        turnDiffSummaries: [],
        supportsConversationRollback: false,
        authorNames: { ...context, userName },
      });
    const first = computeStableMessagesTimelineRows(derive(null), { byId: new Map(), result: [] });
    expect(computeStableMessagesTimelineRows(derive(null), first)).toBe(first);
    const renamed = computeStableMessagesTimelineRows(derive("Hein"), first);
    expect(renamed.result[0]).toMatchObject({ author: { name: "Hein" } });
  });

  it('in guest mode names the owner "private" and the agent by the shared model\'s provider', () => {
    const guest = message("g1", "user", runA, { context: { guest: { name: "Ana", text: "hi" } } });
    expect(
      authors([message("u1", "user", runA), message("a1", "assistant", null), guest], {
        userName: "Hein",
        agentLabelByRunId: new Map(),
        guestMode: { modelDriver: ProviderDriverKind.make("codex") },
      }),
    ).toEqual([
      ["u1", { kind: "user", name: "private", startsRun: true }],
      ["a1", { kind: "agent", name: "Codex", startsRun: true }],
      ["g1", { kind: "guest", name: "Ana", startsRun: true }],
    ]);
  });

  it("leaves every row as it was before Author Names when the toggle is off", () => {
    const sent: TimelineEntry = {
      id: "s1",
      kind: "sent-message",
      createdAt: at(),
      runId: runA,
      text: "Sent to you",
    };
    const guest = message("g1", "user", runA, { context: { guest: { name: "Ana", text: "hi" } } });
    const rows = deriveMessagesTimelineRows({
      timelineEntries: [message("u1", "user", runA), guest, message("a1", "assistant", runA), sent],
      isWorking: false,
      turnDiffSummaries: [],
      supportsConversationRollback: false,
      expandedRunIds: new Set([runA]),
    });
    expect(rows.map((row) => [row.id, "author" in row])).toEqual([
      ["u1", false],
      ["g1", false],
      ["a1", false],
      ["s1", false],
    ]);
  });
});
