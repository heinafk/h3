import { assert, describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as TestClock from "effect/testing/TestClock";

import * as DesktopUpdates from "../updates/DesktopUpdates.ts";
import { flushCallbacks, makeHarness } from "../updates/updatesTestHarness.ts";
import { layerForkBlocksUpdateInstall } from "./forkUpdateBlock.ts";

function makeForkHarness() {
  const harness = makeHarness({
    checkForUpdates: Effect.sync(() => {
      harness.emit("update-available", { version: "0.1.15" });
    }),
    downloadUpdate: Effect.sync(() => {
      harness.emit("update-downloaded", { version: "0.1.15" });
    }),
  });
  const layer = Layer.merge(
    TestClock.layer(),
    harness.layer.pipe(Layer.provide(layerForkBlocksUpdateInstall)),
  );
  return { harness, layer };
}

describe("H3 desktop update block", () => {
  it.effect("keeps checking and publishes the available upstream release", () => {
    const { harness, layer } = makeForkHarness();
    return Effect.scoped(
      Effect.gen(function* () {
        const updates = yield* DesktopUpdates.DesktopUpdates;
        yield* updates.configure;
        yield* TestClock.adjust("15 seconds");
        yield* flushCallbacks;
        assert.equal(harness.checkCount(), 1);
        const state = yield* updates.getState;
        assert.equal(state.status, "available");
        assert.equal(state.availableVersion, "0.1.15");
        assert.equal(state.message, "New upstream release v0.1.15: sync your fork");
      }),
    ).pipe(Effect.provide(layer));
  });

  it.effect("refuses download and install and tells the user to sync the fork", () => {
    const { harness, layer } = makeForkHarness();
    return Effect.scoped(
      Effect.gen(function* () {
        const updates = yield* DesktopUpdates.DesktopUpdates;
        yield* updates.configure;
        yield* updates.check("poll");
        yield* flushCallbacks;

        const download = yield* updates.download;
        yield* flushCallbacks;
        assert.isFalse(download.accepted);
        assert.isFalse(download.completed);
        assert.equal(harness.downloadCount(), 0);

        const install = yield* updates.install;
        assert.isFalse(install.accepted);
        const prepared = yield* updates.installPrepared("0.1.15");
        assert.isFalse(prepared.accepted);
        assert.equal(harness.quitAndInstalls(), 0);

        const state = yield* updates.getState;
        assert.equal(state.status, "available");
        assert.equal(state.availableVersion, "0.1.15");
        assert.isNull(state.downloadedVersion);
        assert.equal(state.message, "New upstream release v0.1.15: sync your fork");
        assert.isFalse(state.canRetry);
      }),
    ).pipe(Effect.provide(layer));
  });

  it.effect("leaves upstream's download path alone when the block is not provided", () => {
    const harness = makeHarness({
      checkForUpdates: Effect.sync(() => {
        harness.emit("update-available", { version: "0.1.15" });
      }),
      downloadUpdate: Effect.sync(() => {
        harness.emit("update-downloaded", { version: "0.1.15" });
      }),
    });
    return Effect.scoped(
      Effect.gen(function* () {
        const updates = yield* DesktopUpdates.DesktopUpdates;
        yield* updates.configure;
        yield* updates.check("poll");
        yield* flushCallbacks;
        const download = yield* updates.download;
        assert.isTrue(download.completed);
      }),
    ).pipe(Effect.provide(Layer.merge(TestClock.layer(), harness.layer)));
  });
});
