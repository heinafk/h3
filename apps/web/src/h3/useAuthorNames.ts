// H3 Author Names: the timeline's AuthorNamesContext for one thread, or none when the device's
// Author Names toggle is off.
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, RunId } from "@t3tools/contracts";
import { useState } from "react";

import { useClientSettings } from "../hooks/useSettings";
import { brandProviderInstanceEntries, deriveProviderInstanceEntries } from "../providerInstances";
import { serverEnvironment } from "../state/server";
import { agentLabelsByRun, type AuthorNamesContext } from "./authorNames";

/**
 * Kept as one object until a label or a run's provider changes: the timeline rows compare their
 * input by identity, so a new object per render would derive every row again.
 */
export function useAuthorNames(input: {
  readonly environmentId: EnvironmentId;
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
  const signature = `${guestMode ? `guest:${guestMode.modelDriver ?? ""}` : ""}\0${providerLabels}\0${input.runs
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
    userName: null,
    agentLabelByRunId,
    ...(latestRun ? { fallbackAgentLabel: agentLabelByRunId.get(latestRun.id)! } : {}),
    ...(guestMode ? { guestMode } : {}),
  };
  setState({ signature, value });
  return enabled ? value : undefined;
}
