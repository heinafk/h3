// H3 Author Names: the timeline's AuthorNamesContext for one thread, or none when the device's
// Author Names toggle is off.
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ProjectId, RunId } from "@t3tools/contracts";
import { useState } from "react";

import { useClientSettings } from "../hooks/useSettings";
import { brandProviderInstanceEntries, deriveProviderInstanceEntries } from "../providerInstances";
import { serverEnvironment } from "../state/server";
import { agentLabelsByRun, type AuthorNamesContext } from "./authorNames";
import { useGitAuthorName } from "./gitAuthorName";

/**
 * Kept as one object until a label or a run's provider changes: the timeline rows compare their
 * input by identity, so a new object per render would derive every row again.
 */
export function useAuthorNames(input: {
  readonly environmentId: EnvironmentId;
  /** The thread's project, whose git name labels the user's messages. */
  readonly projectId?: ProjectId | undefined;
  readonly runs: ReadonlyArray<{ readonly id: RunId; readonly providerInstanceId: string }>;
  /** Only from the guest page; see `AuthorNamesContext.guestMode`. */
  readonly guestMode?: AuthorNamesContext["guestMode"] | undefined;
}): AuthorNamesContext | undefined {
  const enabled = useClientSettings((settings) => settings.authorNamesEnabled);
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(input.environmentId));
  const providerLabels = useAtomValue(
    serverEnvironment.providersValueAtom(input.environmentId),
    (providers) => {
      const entries = deriveProviderInstanceEntries(providers ?? []);
      return (settings ? brandProviderInstanceEntries(entries, settings) : entries)
        .map((entry) => `${entry.instanceId}\t${entry.displayName}`)
        .join("\n");
    },
  );
  const guestMode = input.guestMode;
  // Guests never see the owner's git name, so it is not fetched for them.
  const userName = useGitAuthorName(
    input.environmentId,
    guestMode || !enabled ? undefined : input.projectId,
  );
  const signature = `${guestMode ? `guest:${guestMode.modelDriver ?? ""}` : ""}\0${userName ?? ""}\0${providerLabels}\0${input.runs
    .map((run) => `${run.id}\t${run.providerInstanceId}`)
    .join("\n")}`;
  const [state, setState] = useState<{
    readonly signature: string;
    readonly value: AuthorNamesContext;
  } | null>(null);
  if (state?.signature === signature) return enabled ? state.value : undefined;
  const labelByInstanceId = new Map(
    providerLabels
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => line.split("\t") as [string, string]),
  );
  const agentLabelByRunId = agentLabelsByRun(input.runs, labelByInstanceId);
  const latestRun = input.runs.findLast((run) => agentLabelByRunId.has(run.id));
  const value: AuthorNamesContext = {
    userName,
    agentLabelByRunId,
    ...(latestRun ? { fallbackAgentLabel: agentLabelByRunId.get(latestRun.id)! } : {}),
    ...(guestMode ? { guestMode } : {}),
  };
  setState({ signature, value });
  return enabled ? value : undefined;
}
