import { EnvironmentId, type ProjectEntry } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { withCleanForkState } from "../testing";
import { useEditorPaneStore } from "../editor/editorPaneStore";
import { forkWorkspaceMutationId, resolveThreadFolder, SidebarFileTree } from "./SidebarFileTree";

const listings: Record<string, readonly ProjectEntry[]> = {
  "/repo": [{ path: "README.md", kind: "file" }],
  "/repo/.worktrees/feature": [{ path: "FEATURE.md", kind: "file" }],
};
vi.mock("~/components/files/useDirectoryEntries", () => ({
  useDirectoryEntries: (_environmentId: string, cwd: string) => ({
    entries: listings[cwd] ?? [],
    load: () => Promise.resolve(),
    refresh: () => {},
    revalidate: () => {},
    ready: true,
    error: null,
    isPending: false,
    loadingDirectories: new Set<string>(),
  }),
}));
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

const environmentId = EnvironmentId.make("env-files");

describe("resolveThreadFolder", () => {
  it("prefers the thread's worktree, then its project folder", () => {
    const project = { workspaceRoot: "/repo" };
    expect(resolveThreadFolder({ worktreePath: "/repo/.worktrees/a" }, project)).toBe(
      "/repo/.worktrees/a",
    );
    expect(resolveThreadFolder({ worktreePath: null }, project)).toBe("/repo");
    expect(resolveThreadFolder({ worktreePath: null }, null)).toBeNull();
    expect(resolveThreadFolder(null, project)).toBeNull();
  });
});

describe("forkWorkspaceMutationId", () => {
  it("changes when the latest run starts and when it settles", () => {
    expect(forkWorkspaceMutationId(null)).toBeNull();
    expect(forkWorkspaceMutationId({ latestRun: null })).toBeNull();
    const running = forkWorkspaceMutationId({ latestRun: { runId: "r1", completedAt: null } });
    const settled = forkWorkspaceMutationId({
      latestRun: { runId: "r1", completedAt: "2026-12-06T10:00:00Z" },
    });
    const next = forkWorkspaceMutationId({ latestRun: { runId: "r2", completedAt: null } });
    expect(new Set([running, settled, next]).size).toBe(3);
  });
});

describe("SidebarFileTree", () => {
  it("opens a clicked file in the thread's Editor Pane and highlights it", async () => {
    using _state = withCleanForkState();
    await using _screen = await render(
      <SidebarFileTree
        environmentId={environmentId}
        threadKey="t1"
        cwd="/repo"
        projectName="repo"
      />,
    );
    await vi.waitFor(() => expect(findTreeRow("README.md")).not.toBeNull());
    findTreeRow("README.md")!.click();

    await vi.waitFor(() =>
      expect(useEditorPaneStore.getState().openFileByThreadKey).toEqual({ t1: "README.md" }),
    );
    await vi.waitFor(() =>
      expect(findTreeRow("README.md")!.getAttribute("aria-selected")).toBe("true"),
    );
  });

  it("follows a thread switch to that thread's folder and open file", async () => {
    using _state = withCleanForkState();
    useEditorPaneStore.setState({ openFileByThreadKey: { t2: "FEATURE.md" } });
    await using screen = await render(
      <SidebarFileTree
        environmentId={environmentId}
        threadKey="t1"
        cwd="/repo"
        projectName="repo"
      />,
    );
    await vi.waitFor(() => expect(findTreeRow("README.md")).not.toBeNull());

    await screen.rerender(
      <SidebarFileTree
        environmentId={environmentId}
        threadKey="t2"
        cwd="/repo/.worktrees/feature"
        projectName="repo"
      />,
    );
    await vi.waitFor(() => expect(findTreeRow("FEATURE.md")).not.toBeNull());
    expect(findTreeRow("README.md")).toBeNull();
    await vi.waitFor(() =>
      expect(findTreeRow("FEATURE.md")!.getAttribute("aria-selected")).toBe("true"),
    );
  });
});
