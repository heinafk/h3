import type { DesktopUpdateState } from "@t3tools/contracts";
import { msg } from "gt-react";

import { m, type MessageResolver } from "../../i18n/messages";

/** Must match the desktop's `forkSyncMessage` (apps/desktop/src/fork/forkUpdateBlock.ts). */
const FORK_SYNC_MESSAGE_PREFIX = "New upstream release";

/** The desktop blocked this offer: the release is a signal to sync the fork, not a download. */
export function isForkSyncState(state: DesktopUpdateState): boolean {
  return (
    state.status === "available" &&
    state.availableVersion !== null &&
    state.message?.startsWith(FORK_SYNC_MESSAGE_PREFIX) === true
  );
}

export function getForkSyncTooltip(
  state: DesktopUpdateState,
  resolve: MessageResolver = m,
): string | null {
  if (!isForkSyncState(state)) return null;
  return resolve(msg`New upstream release v${{ version: state.availableVersion }}: sync your fork`);
}
