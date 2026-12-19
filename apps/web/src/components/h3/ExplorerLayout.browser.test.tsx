import "~/index.css";
import { createMemoryHistory } from "@tanstack/react-router";
import {
  TurnItemId,
  WS_METHODS,
  type OrchestrationV2TurnItem,
  type ProjectEntry,
} from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import {
  DEFAULT_RESOLVED_KEYBINDINGS,
  compileResolvedKeybindingsConfig,
} from "@t3tools/shared/keybindings";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, onTestFinished, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
import { openCommandPalette } from "~/commandPaletteBus";
// The route loads ChatView lazily, and its first transform takes seconds; importing it here
// keeps that out of the test's timeout.
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import { useRightPanelStore } from "~/rightPanelStore";
import {
  ENVIRONMENT_ID,
  answerRpc,
  emitThreadEvent,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
  type FakeThread,
} from "../../../test/fakeEnvironment";
import { act, render } from "../../../test/render";
import { EXPLORER_COLLAPSED_KEY, EXPLORER_FRACTION_KEY } from "./explorerLayout";
import { FILE_PANE_FRACTION_KEY } from "./FilePane";
import { useFilePaneStore } from "./filePaneStore";

// The socket is the only fake layer.
vi.mock(
  "../../../../../packages/client-runtime/src/connection/driver.ts",
  async (importOriginal) => {
    const [actual, { fakeDriver }, Layer] = await Promise.all([
      importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
      import("../../../test/fakeEnvironment"),
      import("effect/Layer"),
    ]);
    return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
  },
);

vi.mock(import("~/rpc/requestLatencyState"), async (original) => ({
  ...(await original()),
  trackRpcRequestSent: () => {},
}));

const WORKSPACE = "/workspace/render";

const WORKTREE = "/worktrees/render-feature";

type LinkingThread = FakeThread & { readonly linkedFile: string };

/**
 * A thread whose answer links the Workspace file `relativePath` at `line`, after an edit that gives
 * the thread its own workspace-mutation id.
 */
function threadLinking(
  name: string,
  relativePath: string,
  line: number,
  worktreePath?: string,
): LinkingThread {
  const thread = threadWithHistory(name, 1);
  return {
    ...thread,
    ...(worktreePath === undefined ? {} : { worktreePath }),
    linkedFile: relativePath,
    items: thread.items.flatMap((item): OrchestrationV2TurnItem[] => {
      if (item.type !== "assistant_message") return [item];
      const { threadId, runId, startedAt, completedAt, updatedAt } = item;
      return [
        { ...item, text: `See [the file](${WORKSPACE}/${relativePath}#L${line}).` },
        {
          id: TurnItemId.make(`${name}-edit`),
          threadId,
          runId,
          nodeId: null,
          providerThreadId: null,
          providerTurnId: null,
          nativeItemRef: null,
          parentItemId: null,
          ordinal: item.ordinal + 1,
          status: "completed",
          title: null,
          startedAt,
          completedAt,
          updatedAt,
          type: "file_change",
          fileName: "CHANGELOG.txt",
          newStr: "",
        },
      ];
    }),
  };
}

// The shell snapshot is read once per file, so every test serves every thread.
const LINK_THREAD = threadLinking("h3-link", "src/app.ts", 12);
const FIRST_THREAD = threadLinking("h3-first", "src/first.ts", 3);
const SECOND_THREAD = threadLinking("h3-second", "docs/second.md", 5);
const THIRD_THREAD = threadLinking("h3-third", "src/third.ts", 1);
const CLOSE_THREAD = threadLinking("h3-close", "src/app.ts", 1);
const OFF_THREAD = threadLinking("h3-off", "src/app.ts", 4);
const RESIZE_THREAD = threadLinking("h3-resize", "src/app.ts", 1);
const WORKTREE_THREAD = threadLinking("h3-worktree", "FEATURE.md", 1, WORKTREE);
const COLLAPSE_THREAD = threadLinking("h3-collapse", "src/app.ts", 2);
const SPLIT_THREAD = threadLinking("h3-split", "src/app.ts", 3);
const TOGGLE_THREAD = threadLinking("h3-toggle", "src/app.ts", 5);
const THREADS = [
  LINK_THREAD,
  FIRST_THREAD,
  SECOND_THREAD,
  THIRD_THREAD,
  CLOSE_THREAD,
  OFF_THREAD,
  RESIZE_THREAD,
  WORKTREE_THREAD,
  COLLAPSE_THREAD,
  SPLIT_THREAD,
  TOGGLE_THREAD,
];

const basename = (relativePath: string) => relativePath.split("/").at(-1)!;
const fileLink = (thread: LinkingThread) =>
  page.getByRole("link", { name: new RegExp(basename(thread.linkedFile).replace(".", "\\.")) });

const fileContents = (relativePath: string) =>
  Array.from({ length: 40 }, (_, index) => `// ${relativePath} line ${index + 1}`).join("\n");

/** Serves every Workspace file as numbered comment lines. */
function serveWorkspaceFiles(): Disposable {
  return answerRpc(WS_METHODS.projectsReadFile, (input: { readonly relativePath: string }) => {
    const contents = fileContents(input.relativePath);
    return Effect.succeed({
      relativePath: input.relativePath,
      contents,
      byteLength: contents.length,
      truncated: false,
    });
  });
}

const WORKSPACE_LISTINGS: Readonly<Record<string, ReadonlyArray<ProjectEntry>>> = {
  [WORKSPACE]: [
    { path: "src", kind: "directory" },
    { path: "docs", kind: "directory" },
    { path: "README.md", kind: "file" },
    { path: "src/app.ts", kind: "file" },
    { path: "src/first.ts", kind: "file" },
    { path: "docs/second.md", kind: "file" },
  ],
  [WORKTREE]: [{ path: "FEATURE.md", kind: "file" }],
};

/** Lists each Workspace's folders and records every root listing. */
function serveWorkspaceListings() {
  const rootListings: string[] = [];
  const added: ProjectEntry[] = [];
  const answer = answerRpc(
    WS_METHODS.projectsListEntries,
    (input: { readonly cwd: string; readonly directoryPath?: string }) => {
      const directoryPath = input.directoryPath ?? "";
      if (directoryPath === "") rootListings.push(input.cwd);
      const listed = WORKSPACE_LISTINGS[input.cwd] ?? [];
      const entries = (input.cwd === WORKSPACE ? [...listed, ...added] : listed).filter(
        (entry) => entry.path.slice(0, Math.max(0, entry.path.lastIndexOf("/"))) === directoryPath,
      );
      return Effect.succeed({ entries, truncated: false });
    },
  );
  return {
    rootListings,
    /** Adds a file to the project folder, as an agent edit would. */
    addFile: (path: string) => added.push({ path, kind: "file" }),
    [Symbol.dispose]: () => answer[Symbol.dispose](),
  };
}

async function renderChatRoute(
  shown: LinkingThread,
  settings: { readonly explorerLayoutEnabled: boolean } = { explorerLayoutEnabled: true },
  keybindings = DEFAULT_RESOLVED_KEYBINDINGS,
) {
  await page.viewport(1400, 900);
  useFilePaneStore.setState({ byThreadKey: {} });
  useRightPanelStore.setState({ byThreadKey: {} });
  const environment = installFakeEnvironment(THREADS, { keybindings });
  const files = serveWorkspaceFiles();
  const listings = serveWorkspaceListings();
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    ...settings,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${shown.id}`] }),
  );
  await router.load();
  const app = await render(<AppRoot router={router} />, { router: false });
  const openThread = async (thread: LinkingThread) => {
    await act(() =>
      router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: ENVIRONMENT_ID, threadId: thread.id },
      }),
    );
    await expect.element(fileLink(thread)).toBeVisible();
  };
  const clickFileLink = (thread: LinkingThread) => fileLink(thread).click();
  return {
    openThread,
    clickFileLink,
    router,
    rootListings: listings.rootListings,
    addFile: listings.addFile,
    [Symbol.asyncDispose]: async () => {
      await app[Symbol.asyncDispose]();
      listings[Symbol.dispose]();
      files[Symbol.dispose]();
      environment[Symbol.dispose]();
      __setClientSettingsForTests(DEFAULT_CLIENT_SETTINGS);
    },
  };
}

const explorer = () => page.getByRole("region", { name: "Explorer" });
function explorerRow(path: string): HTMLElement | null {
  for (const host of document.querySelectorAll("[data-h3-explorer] *")) {
    const row = host.shadowRoot?.querySelector<HTMLElement>(`[data-item-path="${path}"]`);
    if (row) return row;
  }
  return null;
}
// The tree loads lazily, so its first rows can take longer than waitFor's default second.
const TREE_TIMEOUT = { timeout: 15_000 };
const explorerShows = (path: string) =>
  vi.waitFor(() => expect(explorerRow(path)).not.toBeNull(), TREE_TIMEOUT);
const explorerHighlights = (path: string) =>
  vi.waitFor(
    () => expect(explorerRow(path)?.getAttribute("aria-selected")).toBe("true"),
    TREE_TIMEOUT,
  );

const filePane = () => page.getByRole("region", { name: "File Pane" });
const filePaneShows = (relativePath: string) =>
  expect
    .element(
      filePane()
        .getByRole("navigation", { name: "File path" })
        .getByText(basename(relativePath), { exact: true }),
    )
    .toBeVisible();
const revealedLine = () =>
  document
    .querySelector("[data-h3-file-pane] diffs-container")
    ?.shadowRoot?.querySelector("[data-line][data-file-link-reveal]")
    ?.getAttribute("data-line") ?? null;

it("a chat file link opens in the File Pane at its line", async () => {
  const thread = LINK_THREAD;
  await using screen = await renderChatRoute(thread);

  await screen.clickFileLink(thread);

  await filePaneShows("app.ts");
  await vi.waitFor(() => expect(revealedLine()).toBe("12"));
  expect(document.querySelector("[data-right-panel-surface-content]")).toBeNull();
});

it("switching threads restores each thread's open file", async () => {
  const [first, second, third] = [FIRST_THREAD, SECOND_THREAD, THIRD_THREAD];
  await using screen = await renderChatRoute(first);

  await screen.clickFileLink(first);
  await filePaneShows("first.ts");

  await screen.openThread(second);
  await screen.clickFileLink(second);
  await filePaneShows("second.md");

  await screen.openThread(third);
  await expect.element(filePane()).not.toBeInTheDocument();

  await screen.openThread(first);
  await filePaneShows("first.ts");
  await screen.openThread(second);
  await filePaneShows("second.md");
});

it("the File Pane takes half the chat area, and closing it gives the chat its height back", async () => {
  const thread = CLOSE_THREAD;
  await using screen = await renderChatRoute(thread);
  const chatHeight = () =>
    document.querySelector("[data-chat-header] ~ div:not([data-h3-file-pane])")!.clientHeight;
  await expect.element(fileLink(thread)).toBeVisible();
  const fullHeight = chatHeight();

  await screen.clickFileLink(thread);
  await filePaneShows("app.ts");
  const paneHeight = document.querySelector("[data-h3-file-pane]")!.clientHeight;
  expect(Math.abs(paneHeight - chatHeight())).toBeLessThanOrEqual(1);
  expect(Math.abs(paneHeight + chatHeight() - fullHeight)).toBeLessThanOrEqual(1);

  await filePane().getByRole("button", { name: "Close file" }).click();
  await expect.element(filePane()).not.toBeInTheDocument();
  expect(chatHeight()).toBe(fullHeight);
});

it("a resized File Pane keeps its size on this device when it opens again", async () => {
  const thread = RESIZE_THREAD;
  onTestFinished(() => localStorage.removeItem(FILE_PANE_FRACTION_KEY));
  const paneShare = () => {
    const pane = document.querySelector<HTMLElement>("[data-h3-file-pane]")!;
    const chat = pane.nextElementSibling as HTMLElement;
    return pane.clientHeight / (pane.clientHeight + chat.clientHeight);
  };
  {
    await using screen = await renderChatRoute(thread);
    await screen.clickFileLink(thread);
    await filePaneShows("app.ts");
    expect(paneShare()).toBeCloseTo(0.5, 1);

    const divider = page.getByRole("separator", { name: "Resize File Pane" });
    await divider.click();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    await vi.waitFor(() => expect(paneShare()).toBeCloseTo(0.7, 1));
  }

  await using screen = await renderChatRoute(thread);
  await screen.clickFileLink(thread);
  await filePaneShows("app.ts");
  expect(paneShare()).toBeCloseTo(0.7, 1);
});

it("with the layout off, a chat file link opens in the right panel", async () => {
  const thread = OFF_THREAD;
  await using screen = await renderChatRoute(thread, { explorerLayoutEnabled: false });

  await screen.clickFileLink(thread);

  await expect
    .element(
      page.getByRole("navigation", { name: "File path" }).getByText("app.ts", { exact: true }),
    )
    .toBeVisible();
  expect(document.querySelector("[data-right-panel-surface-content]")).not.toBeNull();
  await expect.element(filePane()).not.toBeInTheDocument();
  await expect.element(explorer()).not.toBeInTheDocument();
});

it("the Explorer shows the active thread's Workspace and follows thread switches", async () => {
  const [first, sibling, worktree] = [FIRST_THREAD, SECOND_THREAD, WORKTREE_THREAD];
  await using screen = await renderChatRoute(first);

  await expect.element(explorer()).toBeVisible();
  await explorerShows("README.md");

  await screen.openThread(worktree);
  await explorerShows("FEATURE.md");
  expect(explorerRow("README.md")).toBeNull();

  await screen.openThread(first);
  await explorerShows("README.md");
  const listingsBefore = screen.rootListings.length;
  await screen.openThread(sibling);
  await explorerShows("README.md");
  expect(screen.rootListings.slice(listingsBefore)).toEqual([]);
});

it("the Explorer is empty when no thread is shown", async () => {
  const thread = LINK_THREAD;
  await using screen = await renderChatRoute(thread);
  await explorerShows("README.md");

  await act(() => screen.router.history.push("/pull-requests"));

  await vi.waitFor(() => expect(explorerRow("README.md")).toBeNull());
  expect(screen.rootListings.every((cwd) => cwd === WORKSPACE)).toBe(true);
});

it("clicking an Explorer file opens it in the File Pane, and the Explorer highlights the open file", async () => {
  const thread = LINK_THREAD;
  await using screen = await renderChatRoute(thread);

  await screen.clickFileLink(thread);
  await filePaneShows("app.ts");
  await explorerHighlights("src/app.ts");

  await explorerShows("README.md");
  explorerRow("README.md")!.click();
  await filePaneShows("README.md");
  await explorerHighlights("README.md");
});

it("an edit by the shown thread's agent refreshes the Explorer", async () => {
  const thread = LINK_THREAD;
  await using screen = await renderChatRoute(thread);
  await expect.element(fileLink(thread)).toBeVisible();
  await explorerShows("README.md");

  screen.addFile("NEW.md");
  const edit = thread.items.find((item) => item.type === "file_change")!;
  await act(() =>
    emitThreadEvent(thread.id, {
      type: "turn-item.updated",
      payload: { ...edit, id: TurnItemId.make("h3-link-edit-2"), ordinal: edit.ordinal + 1 },
    }),
  );

  await explorerShows("NEW.md");
});

it("a collapsed Explorer stays collapsed to its header on this device", async () => {
  const thread = COLLAPSE_THREAD;
  onTestFinished(() => localStorage.removeItem(EXPLORER_COLLAPSED_KEY));
  const toggle = () => explorer().getByRole("button", { name: "Explorer" });
  {
    await using _screen = await renderChatRoute(thread);
    await expect.element(fileLink(thread)).toBeVisible();
    await explorerShows("README.md");
    await expect.element(toggle()).toHaveAttribute("aria-expanded", "true");

    await toggle().click();
    await expect.element(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(explorerRow("README.md")).toBeNull();
  }

  await using _screen = await renderChatRoute(thread);
  await expect.element(fileLink(thread)).toBeVisible();
  await expect.element(toggle()).toHaveAttribute("aria-expanded", "false");
  expect(explorerRow("README.md")).toBeNull();
  await expect
    .element(page.getByRole("separator", { name: "Resize Explorer" }))
    .not.toBeInTheDocument();

  await toggle().click();
  await explorerShows("README.md");
});

it("a resized Explorer keeps its share of the sidebar on this device", async () => {
  const thread = SPLIT_THREAD;
  onTestFinished(() => localStorage.removeItem(EXPLORER_FRACTION_KEY));
  const explorerHeight = () => document.querySelector("[data-h3-explorer]")!.clientHeight;
  let resizedHeight: number;
  {
    await using _screen = await renderChatRoute(thread);
    await expect.element(fileLink(thread)).toBeVisible();
    const initialHeight = explorerHeight();

    await page.getByRole("separator", { name: "Resize Explorer" }).click();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    await vi.waitFor(() => expect(explorerHeight()).toBeGreaterThan(initialHeight + 50));
    resizedHeight = explorerHeight();
  }

  await using _screen = await renderChatRoute(thread);
  await expect.element(fileLink(thread)).toBeVisible();
  expect(Math.abs(explorerHeight() - resizedHeight)).toBeLessThanOrEqual(1);
});

it("Toggle Explorer in the command palette and its assigned shortcut collapse and expand the Explorer", async () => {
  const thread = TOGGLE_THREAD;
  onTestFinished(() => localStorage.removeItem(EXPLORER_COLLAPSED_KEY));
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
  const keybindings = [
    ...DEFAULT_RESOLVED_KEYBINDINGS,
    ...compileResolvedKeybindingsConfig([{ key: "mod+alt+x", command: "explorer.toggle" }]),
  ];
  await using _screen = await renderChatRoute(thread, { explorerLayoutEnabled: true }, keybindings);
  const header = explorer().getByRole("button", { name: "Explorer" });
  await expect.element(fileLink(thread)).toBeVisible();
  await expect.element(header).toHaveAttribute("aria-expanded", "true");

  openCommandPalette({ query: "Toggle Explorer" });
  await page.getByRole("option", { name: /Toggle Explorer/ }).click();
  await expect.element(header).toHaveAttribute("aria-expanded", "false");

  await userEvent.keyboard("{Control>}{Alt>}x{/Alt}{/Control}");
  await expect.element(header).toHaveAttribute("aria-expanded", "true");
  await explorerShows("README.md");
});
