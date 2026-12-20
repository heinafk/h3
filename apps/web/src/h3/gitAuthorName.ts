// H3 Author Names: the user's git name for a project, read on the environment hosting it.
import { createEnvironmentRpcQueryAtomFamily } from "@t3tools/client-runtime/state/runtime";
import { type EnvironmentId, type ProjectId, WS_METHODS } from "@t3tools/contracts";

import { connectionAtomRuntime } from "../connection/runtime";
import { useEnvironmentQueryData } from "../state/query";

const gitAuthorName = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:h3:git-author-name",
  tag: WS_METHODS.projectsGitAuthorName,
  // Matches the server's cache, so a changed name shows up on a later render.
  staleTimeMs: 30_000,
});

/** Null while loading, when the project has no git name, or when the server predates the RPC. */
export function useGitAuthorName(
  environmentId: EnvironmentId,
  projectId: ProjectId | undefined,
): string | null {
  const data = useEnvironmentQueryData(
    projectId === undefined ? null : gitAuthorName({ environmentId, input: { projectId } }),
  );
  return data?.name ?? null;
}
