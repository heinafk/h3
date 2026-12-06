import { EnvironmentId, type ProjectEntry } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import FileBrowserPanel from "~/components/files/FileBrowserPanel";
import type { ReactNode } from "react";

import { render } from "../../../test/render";
import { withAppCss, withCleanForkState } from "../testing";
import { ForkSidebarZones } from "./ForkSidebarZones";

const directory = {
  entries: [
    { path: "src", kind: "directory" },
    { path: "README.md", kind: "file" },
  ] as readonly ProjectEntry[],
  load: () => Promise.resolve(),
  refresh: () => {},
  revalidate: () => {},
  ready: true,
  error: null,
  isPending: false,
  loadingDirectories: new Set<string>() as ReadonlySet<string>,
};
vi.mock("~/components/files/useDirectoryEntries", () => ({ useDirectoryEntries: () => directory }));
vi.mock("~/state/queries", () => ({
  useProjectPathSearch: () => ({
    entries: [],
    isPending: false,
    error: null,
    truncated: false,
    refresh: () => {},
  }),
}));
vi.mock("~/fileContextMenu", () => ({
  useFileContextMenu: () => ({ buildItems: () => [], activate: () => Promise.resolve() }),
}));
vi.mock("~/components/files/useFileDownload", () => ({ useFileDownload: () => vi.fn() }));
vi.mock("~/hooks/useWorkspaceMutationRefresh", () => ({ useWorkspaceMutationRefresh: () => {} }));

function findTreeRow(path: string): HTMLElement | null {
  for (const host of document.querySelectorAll("*")) {
    const row = host.shadowRoot?.querySelector<HTMLElement>(`[data-item-path="${path}"]`);
    if (row) return row;
  }
  return null;
}

function Sidebar({ files }: { files: ReactNode | null }) {
  return (
    <div
      data-testid="sidebar"
      style={{ display: "flex", flexDirection: "column", height: 600, width: 280 }}
    >
      <ForkSidebarZones files={files} />
      <div data-testid="threads" style={{ overflowY: "auto", minHeight: 0, flex: 1 }}>
        <div style={{ height: 3000 }}>threads</div>
      </div>
    </div>
  );
}

const fileTree = (
  <FileBrowserPanel
    environmentId={EnvironmentId.make("env-files")}
    cwd="/repo"
    projectName="repo"
    selectedPath={null}
    selectedPathRevealId={0}
    onOpenFile={() => {}}
    workspaceMutationId={null}
  />
);

describe("ForkSidebarZones", () => {
  it("hides the Files Zone when there is no folder", async () => {
    using _css = withAppCss();
    using _state = withCleanForkState();
    await using screen = await render(<Sidebar files={null} />);
    await expect.element(screen.getByTestId("threads")).toBeVisible();
    expect(screen.getByRole("region", { name: "Files" }).query()).toBeNull();
    expect(screen.getByRole("separator").query()).toBeNull();
  });

  it("shows the File Tree above the threads, each scrolling on its own", async () => {
    using _css = withAppCss();
    using _state = withCleanForkState();
    await using screen = await render(<Sidebar files={fileTree} />);
    await vi.waitFor(() => expect(findTreeRow("README.md")).not.toBeNull());
    const files = screen.getByRole("region", { name: "Files" }).element();
    const threads = screen.getByTestId("threads").element();

    threads.scrollTop = 1000;
    expect(threads.scrollTop).toBeGreaterThan(0);
    const filesBox = files.getBoundingClientRect();
    const threadsBox = threads.getBoundingClientRect();
    const sidebarBox = screen.getByTestId("sidebar").element().getBoundingClientRect();
    expect(filesBox.top).toBeGreaterThanOrEqual(sidebarBox.top);
    expect(threadsBox.top).toBeGreaterThanOrEqual(filesBox.bottom);
    expect(threadsBox.bottom).toBeLessThanOrEqual(sidebarBox.bottom);
  });

  it("remembers the handle position across a remount", async () => {
    using _css = withAppCss();
    using _state = withCleanForkState();
    const ui = <Sidebar files={fileTree} />;
    {
      await using screen = await render(ui);
      const handle = screen.getByRole("separator", { name: "Resize files" });
      await expect.element(handle).toHaveAttribute("aria-valuenow", "280");
      handle.element().focus();
      await userEvent.keyboard("{ArrowDown}{ArrowDown}");
      await expect.element(handle).toHaveAttribute("aria-valuenow", "328");
      expect(screen.getByRole("region", { name: "Files" }).element().clientHeight).toBe(328);
    }
    await using screen = await render(ui);
    await expect
      .element(screen.getByRole("separator", { name: "Resize files" }))
      .toHaveAttribute("aria-valuenow", "328");
  });

  it("folds the Files Zone and remembers it", async () => {
    using _css = withAppCss();
    using _state = withCleanForkState();
    const ui = <Sidebar files={fileTree} />;
    {
      await using screen = await render(ui);
      await vi.waitFor(() => expect(findTreeRow("README.md")).not.toBeNull());
      await screen.getByRole("button", { name: "Fold files" }).click();
      expect(findTreeRow("README.md")).toBeNull();
      expect(screen.getByRole("separator").query()).toBeNull();
    }
    await using screen = await render(ui);
    await expect.element(screen.getByRole("button", { name: "Show files" })).toBeVisible();
    expect(findTreeRow("README.md")).toBeNull();
    await screen.getByRole("button", { name: "Show files" }).click();
    await vi.waitFor(() => expect(findTreeRow("README.md")).not.toBeNull());
  });
});
