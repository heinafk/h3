import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import type { DesktopUpdateState } from "@t3tools/contracts";

/**
 * H3 keeps update checks for the upstream release signal, but never downloads or installs the
 * official build over the fork. A blocked action leaves the offer visible with this message.
 */
function forkSyncMessage(version: string | null): string {
  return version === null
    ? "New upstream release: sync your fork"
    : `New upstream release v${version}: sync your fork`;
}

/** An offered upstream release reads as a prompt to sync the fork, not to download. */
export function withForkSyncMessage(state: DesktopUpdateState): DesktopUpdateState {
  if (state.status !== "available" || state.availableVersion === null) return state;
  const message = forkSyncMessage(state.availableVersion);
  return state.message === message && !state.canRetry
    ? state
    : { ...state, message, canRetry: false };
}

export function reduceDesktopUpdateStateOnForkBlock(state: DesktopUpdateState): DesktopUpdateState {
  return {
    ...state,
    downloadPercent: null,
    downloadedVersion: null,
    message: forkSyncMessage(state.availableVersion),
    errorContext: null,
    canRetry: false,
  };
}

/** On in the app's layer graph; off by default so upstream's update tests keep their behaviour. */
export const ForkBlocksUpdateInstall = Context.Reference<boolean>(
  "@h3/desktop/fork/ForkBlocksUpdateInstall",
  { defaultValue: () => false },
);

export const layerForkBlocksUpdateInstall = Layer.succeed(ForkBlocksUpdateInstall, true);
