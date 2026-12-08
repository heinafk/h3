// H3 Author Names: the timeline's AuthorNamesContext for one thread, or none when the device's
// Author Names toggle is off.
import { useAtomValue } from "@effect/atom-react";
import {
  type EnvironmentId,
  type ProjectId,
  ProviderInstanceId,
  type RunId,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { useClientSettings } from "../hooks/useSettings";
import { brandProviderInstanceEntries, deriveProviderInstanceEntries } from "../providerInstances";
import { serverEnvironment } from "../state/server";
import { agentLabelsByRun, type AuthorNamesContext } from "./authorNames";
import { useGitAuthorName } from "./gitAuthorName";

const ProviderLabelsJson = Schema.fromJsonString(
  Schema.Array(Schema.Tuple([ProviderInstanceId, Schema.String])),
);
const encodeProviderLabels = Schema.encodeSync(ProviderLabelsJson);
const decodeProviderLabels = Schema.decodeSync(ProviderLabelsJson);

/**
 * Kept as one object until a label or a run's provider changes: the timeline rows compare their
 * input by identity, so a new object per render would derive every row again.
 */
export function useAuthorNames(input: {
  readonly environmentId: EnvironmentId;
  /** The thread's project, whose git name labels the user's messages. */
  readonly projectId?: ProjectId | undefined;
  readonly runs: ReadonlyArray<{
    readonly id: RunId;
    readonly providerInstanceId: ProviderInstanceId;
  }>;
  /** Only from the guest page; see `AuthorNamesContext.guestMode`. */
  readonly guestMode?: AuthorNamesContext["guestMode"] | undefined;
}): AuthorNamesContext | undefined {
  const enabled = useClientSettings((settings) => settings.authorNamesEnabled);
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(input.environmentId));
  // A string, so the timeline re-renders only when a label changes, not on every snapshot.
  const providerLabels = useAtomValue(
    serverEnvironment.providersValueAtom(input.environmentId),
    (providers) => {
      const entries = deriveProviderInstanceEntries(providers ?? []);
      return encodeProviderLabels(
        (settings ? brandProviderInstanceEntries(entries, settings) : entries)
          .map((entry) => [entry.instanceId, entry.displayName] as const)
          .toSorted(([a], [b]) => a.localeCompare(b)),
      );
    },
  );
  const guestMode = input.guestMode;
  // Guests never see the owner's git name, so it is not fetched for them.
  const userName = useGitAuthorName(
    input.environmentId,
    guestMode || !enabled ? undefined : input.projectId,
  );
  const signature = JSON.stringify([
    guestMode ?? null,
    userName,
    providerLabels,
    input.runs.map((run) => [run.id, run.providerInstanceId]),
  ]);
  const [state, setState] = useState<{
    readonly signature: string;
    readonly value: AuthorNamesContext;
  } | null>(null);
  if (state?.signature === signature) return enabled ? state.value : undefined;
  const agentLabelByRunId = agentLabelsByRun(
    input.runs,
    new Map(decodeProviderLabels(providerLabels)),
  );
  const fallbackAgentLabel = input.runs
    .map((run) => agentLabelByRunId.get(run.id))
    .findLast((label) => label !== undefined);
  const value: AuthorNamesContext = {
    userName,
    agentLabelByRunId,
    ...(fallbackAgentLabel === undefined ? {} : { fallbackAgentLabel }),
    ...(guestMode ? { guestMode } : {}),
  };
  setState({ signature, value });
  return enabled ? value : undefined;
}
