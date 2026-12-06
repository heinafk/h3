import { useEffect } from "react";
import { describe, expect, it } from "vite-plus/test";

import { userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { withAppCss, withCleanForkState } from "../testing";
import { useEditorPaneStore } from "./editorPaneStore";
import { ForkEditorChatSplit } from "./ForkEditorChatSplit";

let chatMounts = 0;
function Chat() {
  useEffect(() => {
    chatMounts += 1;
  }, []);
  return <div data-testid="chat">chat</div>;
}

function MiddlePanel({ threadKey, height = 800 }: { threadKey: string | null; height?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", height, width: 900 }}>
      <ForkEditorChatSplit
        threadKey={threadKey}
        renderEditor={(path) => <div data-testid="editor">editing {path}</div>}
      >
        <Chat />
      </ForkEditorChatSplit>
    </div>
  );
}

describe("ForkEditorChatSplit", () => {
  it("shows only the Chat Pane, filling the panel, when no file is open", async () => {
    using _css = withAppCss();
    using _state = withCleanForkState();
    await using screen = await render(<MiddlePanel threadKey="t1" />);
    const chat = screen.getByRole("region", { name: "Chat" });
    await expect.element(chat).toBeVisible();
    expect(screen.getByRole("region", { name: "Editor" }).query()).toBeNull();
    expect(chat.element().getBoundingClientRect().height).toBe(800);
  });

  it("opens a file above the chat, replaces it, and × returns to chat only", async () => {
    using _css = withAppCss();
    using _state = withCleanForkState();
    chatMounts = 0;
    await using screen = await render(<MiddlePanel threadKey="t1" />);
    useEditorPaneStore.getState().open("t1", "src/one.ts");
    await expect.element(screen.getByTestId("editor")).toHaveTextContent("editing src/one.ts");

    const editor = screen.getByRole("region", { name: "Editor" }).element().getBoundingClientRect();
    const chat = screen.getByRole("region", { name: "Chat" }).element().getBoundingClientRect();
    expect(editor.bottom).toBeLessThanOrEqual(chat.top);
    expect(editor.width).toBe(900);

    useEditorPaneStore.getState().open("t1", "src/two.ts");
    await expect.element(screen.getByTestId("editor")).toHaveTextContent("editing src/two.ts");

    await screen.getByRole("button", { name: "Close editor" }).click();
    expect(screen.getByRole("region", { name: "Editor" }).query()).toBeNull();
    expect(
      screen.getByRole("region", { name: "Chat" }).element().getBoundingClientRect().height,
    ).toBe(800);
    expect(chatMounts).toBe(1);
  });

  it("restores each thread's open file when switching threads", async () => {
    using _css = withAppCss();
    using _state = withCleanForkState();
    useEditorPaneStore.setState({ openFileByThreadKey: { t1: "a.ts", t2: "b.ts" } });
    await using screen = await render(<MiddlePanel threadKey="t1" />);
    await expect.element(screen.getByTestId("editor")).toHaveTextContent("editing a.ts");
    await screen.rerender(<MiddlePanel threadKey="t2" />);
    await expect.element(screen.getByTestId("editor")).toHaveTextContent("editing b.ts");
    await screen.rerender(<MiddlePanel threadKey="t3" />);
    expect(screen.getByRole("region", { name: "Editor" }).query()).toBeNull();
    await screen.rerender(<MiddlePanel threadKey="t1" />);
    await expect.element(screen.getByTestId("editor")).toHaveTextContent("editing a.ts");
  });

  it("remembers the divider position across a remount", async () => {
    using _css = withAppCss();
    using _state = withCleanForkState();
    useEditorPaneStore.setState({ openFileByThreadKey: { t1: "a.ts" } });
    {
      await using screen = await render(<MiddlePanel threadKey="t1" />);
      const handle = screen.getByRole("separator", { name: "Resize editor" });
      await expect.element(handle).toHaveAttribute("aria-valuenow", "360");
      handle.element().focus();
      await userEvent.keyboard("{ArrowUp}");
      await expect.element(handle).toHaveAttribute("aria-valuenow", "336");
    }
    await using screen = await render(<MiddlePanel threadKey="t1" />);
    await expect
      .element(screen.getByRole("separator", { name: "Resize editor" }))
      .toHaveAttribute("aria-valuenow", "336");
    expect(
      screen.getByRole("region", { name: "Editor" }).element().getBoundingClientRect().height,
    ).toBe(336);
  });

  it("keeps the Chat Pane visible when a saved height no longer fits the window", async () => {
    using _css = withAppCss();
    using _state = withCleanForkState();
    localStorage.setItem("h3:editor-pane-height", "700");
    useEditorPaneStore.setState({ openFileByThreadKey: { t1: "a.ts" } });
    await using screen = await render(<MiddlePanel threadKey="t1" height={500} />);
    await expect.element(screen.getByTestId("editor")).toBeVisible();
    const chat = screen.getByRole("region", { name: "Chat" }).element().getBoundingClientRect();
    expect(chat.height).toBeGreaterThanOrEqual(190);
  });
});
