import "~/index.css";
import { createMemoryHistory } from "@tanstack/react-router";
import { WS_METHODS } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, onTestFinished, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
// The route loads ChatView lazily, and its first transform takes seconds; importing it here
// keeps that out of the test's timeout.
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import { useRightPanelStore } from "~/rightPanelStore";
import {
  ENVIRONMENT_ID,
  answerRpc,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
  type FakeThread,
} from "../../../test/fakeEnvironment";
import { act, render } from "../../../test/render";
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

type LinkingThread = FakeThread & { readonly linkedFile: string };

/** A thread whose answer links the Workspace file `relativePath` at `line`. */
function threadLinking(name: string, relativePath: string, line: number): LinkingThread {
  const thread = threadWithHistory(name, 1);
  return {
    ...thread,
    linkedFile: relativePath,
    items: thread.items.map((item) =>
      item.type === "assistant_message"
        ? { ...item, text: `See [the file](${WORKSPACE}/${relativePath}#L${line}).` }
        : item,
    ),
  };
}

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

async function renderChatRoute(
  threads: ReadonlyArray<LinkingThread>,
  settings: { readonly explorerLayoutEnabled: boolean } = { explorerLayoutEnabled: true },
) {
  await page.viewport(1400, 900);
  useFilePaneStore.setState({ byThreadKey: {} });
  useRightPanelStore.setState({ byThreadKey: {} });
  const environment = installFakeEnvironment(threads);
  const files = serveWorkspaceFiles();
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    ...settings,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${threads[0]!.id}`] }),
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
    [Symbol.asyncDispose]: async () => {
      await app[Symbol.asyncDispose]();
      files[Symbol.dispose]();
      environment[Symbol.dispose]();
      __setClientSettingsForTests(DEFAULT_CLIENT_SETTINGS);
    },
  };
}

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
  const thread = threadLinking("h3-link", "src/app.ts", 12);
  await using screen = await renderChatRoute([thread]);

  await screen.clickFileLink(thread);

  await filePaneShows("app.ts");
  await vi.waitFor(() => expect(revealedLine()).toBe("12"));
  expect(document.querySelector("[data-right-panel-surface-content]")).toBeNull();
});

it("switching threads restores each thread's open file", async () => {
  const first = threadLinking("h3-first", "src/first.ts", 3);
  const second = threadLinking("h3-second", "docs/second.md", 5);
  const third = threadLinking("h3-third", "src/third.ts", 1);
  await using screen = await renderChatRoute([first, second, third]);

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
  const thread = threadLinking("h3-close", "src/app.ts", 1);
  await using screen = await renderChatRoute([thread]);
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
  const thread = threadLinking("h3-resize", "src/app.ts", 1);
  onTestFinished(() => localStorage.removeItem(FILE_PANE_FRACTION_KEY));
  const paneShare = () => {
    const pane = document.querySelector<HTMLElement>("[data-h3-file-pane]")!;
    const chat = pane.nextElementSibling as HTMLElement;
    return pane.clientHeight / (pane.clientHeight + chat.clientHeight);
  };
  {
    await using screen = await renderChatRoute([thread]);
    await screen.clickFileLink(thread);
    await filePaneShows("app.ts");
    expect(paneShare()).toBeCloseTo(0.5, 1);

    const divider = page.getByRole("separator", { name: "Resize File Pane" });
    await divider.click();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    await vi.waitFor(() => expect(paneShare()).toBeCloseTo(0.7, 1));
  }

  await using screen = await renderChatRoute([thread]);
  await screen.clickFileLink(thread);
  await filePaneShows("app.ts");
  expect(paneShare()).toBeCloseTo(0.7, 1);
});

it("with the layout off, a chat file link opens in the right panel", async () => {
  const thread = threadLinking("h3-off", "src/app.ts", 4);
  await using screen = await renderChatRoute([thread], { explorerLayoutEnabled: false });

  await screen.clickFileLink(thread);

  await expect
    .element(
      page.getByRole("navigation", { name: "File path" }).getByText("app.ts", { exact: true }),
    )
    .toBeVisible();
  expect(document.querySelector("[data-right-panel-surface-content]")).not.toBeNull();
  await expect.element(filePane()).not.toBeInTheDocument();
});
