import type { DesktopUpdateState } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  getDesktopUpdateButtonTooltip,
  resolveDesktopUpdateButtonAction,
} from "../../components/desktopUpdate.logic";

const available: DesktopUpdateState = {
  enabled: true,
  status: "available",
  channel: "latest",
  currentVersion: "0.1.14",
  hostArch: "arm64",
  appArch: "arm64",
  runningUnderArm64Translation: false,
  availableVersion: "0.1.15",
  downloadedVersion: null,
  releaseNotes: [{ version: "0.1.15", items: ["Faster threads"], totalItems: 1 }],
  omittedReleaseCount: 0,
  downloadPercent: null,
  checkedAt: null,
  message: null,
  errorContext: null,
  canRetry: false,
};

describe("H3 update pill", () => {
  it("labels a blocked upstream release as a fork sync", () => {
    const blocked = { ...available, message: "New upstream release v0.1.15: sync your fork" };
    expect(getDesktopUpdateButtonTooltip(blocked)).toBe(
      "New upstream release v0.1.15: sync your fork",
    );
    // The pill keeps its action so it and the release notes stay visible; the desktop refuses it.
    expect(resolveDesktopUpdateButtonAction(blocked)).toBe("download");
  });

  it("leaves an unblocked offer with upstream's label", () => {
    expect(getDesktopUpdateButtonTooltip(available)).toBe("Update 0.1.15 ready to download");
  });
});
