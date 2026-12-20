// Rebrand (fork/docs/adr/0002-rebrand-by-script.md). `node fork/rebrand.ts [root]` applies every
// rule (idempotent; a rule whose file or target text is gone prints TARGET NOT FOUND and exits 1).
// `node fork/rebrand.ts --check [root]` lists unapplied rules and leftover visible T3 branding.
// Rules and allowlists are data; `--rules <file.json>` swaps in another rule list (tests).

import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import { H3_GLYPH_PATH } from "./icons/generate.ts";

type Rule =
  // Rewrites the first `from` in `file`; applied once `file` contains `to`. Both are matched with
  // whitespace runs as wildcards, so make them unique. A file holding `guard` (text only this edit
  // inserts) but not `to` has an older version of the edit: reported, never inserted twice.
  | { kind: "replace"; file: string; from: string; to: string; guard?: string }
  // Copies `source` (relative to fork/) over `file`.
  | { kind: "swap"; file: string; source: string }
  // Replaces `from` with `to` on every line of each file that --check would report (so comments
  // and allowlisted lines stay Upstream's). A file with neither is reported as TARGET NOT FOUND.
  // `before` renames run first on those lines, e.g. the English article ("a T3 Code" is "an H3").
  | {
      kind: "rename";
      files: readonly string[];
      from: string;
      to: string;
      before?: readonly TextRename[];
    }
  // Locale catalogs in `dir` are keyed by a hash of the English source (gt), so renaming a source
  // string changes its key. Moves each old key to its new key in every `*.json` and applies
  // `renames` in order to that entry only, so translations survive. Keys come from
  // fork/rebrand-catalog-keys.json; regenerate it with `node fork/rebrand-catalog-keys.ts`.
  | {
      kind: "catalog";
      dir: string;
      renames: readonly CatalogRename[];
      keys: Readonly<Record<string, string>>;
    };

interface TextRename {
  readonly from: string;
  readonly to: string;
}

// One text change inside the renamed catalog entries. `locales` (catalog file names without
// `.json`) limits it to those catalogs, e.g. English grammar that other languages don't share.
interface CatalogRename extends TextRename {
  readonly locales?: readonly string[];
}

const NOTICE_BODY =
  "is my personal, unofficial fork of T3 Code. I customize it and add features I want on top of the T3 Code source. H3 is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.";
const NOTICE_MARKDOWN = `**H3** ${NOTICE_BODY}`;
const NOTICE_PLAIN = `H3 ${NOTICE_BODY}`;

const H3_REPOSITORY_URL = "https://github.com/heinafk/h3";

// #6: every remaining visible "T3 Code" in what dev:web and dev:desktop show. Files are listed
// one by one, so a Sync that moves or drops a string is reported. Comments, tests and the lines
// ALLOWED_LINE_TEXT names are left alone. The desktop user-data and legacy-storage modules belong
// to #7 and are not listed here.
const WEB_RENAMED_FILES: readonly string[] = [
  "apps/web/index.html",
  "apps/web/public/manifest.webmanifest",
  "apps/web/src/cloud/linkEnvironment.ts",
  "apps/web/src/components/ChatView.tsx",
  "apps/web/src/components/CommandPalette.tsx",
  "apps/web/src/components/EnvironmentContextChip.tsx",
  "apps/web/src/components/GitHubStarPrompt.tsx",
  "apps/web/src/components/HostedEmptyState.tsx",
  "apps/web/src/components/RightPanelTabs.tsx",
  "apps/web/src/components/ServerUpdateAction.tsx",
  "apps/web/src/components/auth/ConnectAgentSurface.tsx",
  "apps/web/src/components/chat/McpSignInCard.tsx",
  "apps/web/src/components/chat/QueuedRunsControl.tsx",
  "apps/web/src/components/chat/RightPanelSurfaceContent.tsx",
  "apps/web/src/components/chat/ThreadDetailsMachineLoad.tsx",
  "apps/web/src/components/chat/TimelineAssistantRows.tsx",
  "apps/web/src/components/chat/TimelineUserMessageRow.tsx",
  "apps/web/src/components/chat/TriageDraftHero.tsx",
  "apps/web/src/components/chat/turnDetailAnnouncement.ts",
  "apps/web/src/components/chat/useSystemComposerBanners.tsx",
  "apps/web/src/components/clerk/MobileClientsUserProfilePage.logic.ts",
  "apps/web/src/components/clerk/MobileClientsUserProfilePage.tsx",
  "apps/web/src/components/cloud/RelayClientInstallDialog.tsx",
  "apps/web/src/components/desktop/SshPasswordPromptDialog.tsx",
  "apps/web/src/components/desktopUpdate.logic.ts",
  "apps/web/src/components/issue/IssuesPage.tsx",
  "apps/web/src/components/mcp/UseInAnotherAppDialog.tsx",
  "apps/web/src/components/onboarding/FirstRunGate.tsx",
  "apps/web/src/components/onboarding/WelcomePage.tsx",
  "apps/web/src/components/preview/PreviewPanel.tsx",
  "apps/web/src/components/preview/PreviewView.tsx",
  "apps/web/src/components/promptLinks/HostedPromptLinkLanding.tsx",
  "apps/web/src/components/promptLinks/NewThreadLinkView.tsx",
  "apps/web/src/components/promptLinks/linkedPrompt.ts",
  "apps/web/src/components/pullRequest/PullRequestsPage.tsx",
  "apps/web/src/components/settings/BrowserImportWizard.tsx",
  "apps/web/src/components/settings/CaptureShortcutConfig.tsx",
  "apps/web/src/components/settings/ChatGptWelcomeCoordinator.tsx",
  "apps/web/src/components/settings/CliCommandSettingsRow.tsx",
  "apps/web/src/components/settings/CodexSetupSection.tsx",
  "apps/web/src/components/settings/ConnectionsSettings.tsx",
  "apps/web/src/components/settings/DatabaseStorageNotice.tsx",
  "apps/web/src/components/settings/IntegrationsSettings.tsx",
  "apps/web/src/components/settings/KeybindingsSettings.tsx",
  "apps/web/src/components/settings/LabsSettingsPanel.tsx",
  "apps/web/src/components/settings/LinkedEnvironmentsSettings.tsx",
  "apps/web/src/components/settings/LocalEnvironmentSetting.tsx",
  "apps/web/src/components/settings/McpServerDialog.tsx",
  "apps/web/src/components/settings/MultipleAccountsNote.tsx",
  "apps/web/src/components/settings/NotificationSettings.tsx",
  "apps/web/src/components/settings/ProviderSettingsForm.tsx",
  "apps/web/src/components/settings/ProviderSettingsPanel.tsx",
  "apps/web/src/components/settings/SavedEnvironmentRows.tsx",
  "apps/web/src/components/settings/ScheduledTasksSettings.tsx",
  "apps/web/src/components/settings/SecretsSettings.tsx",
  "apps/web/src/components/settings/SettingsPanels.logic.ts",
  "apps/web/src/components/settings/SettingsPanels.tsx",
  "apps/web/src/components/settings/SnapShotSettings.tsx",
  "apps/web/src/components/settings/SnapShotSetupDialog.tsx",
  "apps/web/src/components/settings/ThemeImportDialog.tsx",
  "apps/web/src/components/settings/ToolsSettingsPanel.tsx",
  "apps/web/src/components/settings/UpdateTrackSwitchDialog.tsx",
  "apps/web/src/components/settings/providerStatus.ts",
  "apps/web/src/components/settings/scopedSettings.ts",
  "apps/web/src/components/settings/settingsSearch.ts",
  "apps/web/src/components/sidebar/SidebarChrome.tsx",
  "apps/web/src/components/sidebar/SidebarFolderDrop.tsx",
  "apps/web/src/components/sidebar/SidebarHostPressureWarning.tsx",
  "apps/web/src/components/sidebar/UpdateEverythingDialog.tsx",
  "apps/web/src/components/sidebar/updateEverything.logic.ts",
  "apps/web/src/components/sidebar/updateEverythingRun.tsx",
  "apps/web/src/components/ui/standalone-page.tsx",
  "apps/web/src/components/usage/UsageAccessDialog.tsx",
  "apps/web/src/components/usage/UsageAccessReads.tsx",
  "apps/web/src/components/workflows/WorkflowsPage.tsx",
  "apps/web/src/connection/clientMetadata.ts",
  "apps/web/src/connection/platform.ts",
  "apps/web/src/desktopAppActivation.ts",
  "apps/web/src/hooks/useOpenLocalWorkspace.ts",
  "apps/web/src/hooks/useStartTriage.ts",
  "apps/web/src/lib/bootError.ts",
  "apps/web/src/shortcuts/chatRouteCommands.ts",
  "apps/web/src/versionSkew.ts",
  "apps/web/vite.config.ts",
];
const DESKTOP_RENAMED_FILES: readonly string[] = [
  "apps/desktop/scripts/electron-launcher.mjs",
  "apps/desktop/src/app/DesktopApp.ts",
  "apps/desktop/src/app/DesktopAppActivation.ts",
  "apps/desktop/src/app/DesktopAppActivationBroker.ts",
  "apps/desktop/src/app/DesktopCliCommand.ts",
  "apps/desktop/src/app/DesktopCliShim.ts",
  "apps/desktop/src/app/DesktopEnvironment.ts",
  "apps/desktop/src/app/DesktopStartupRecovery.ts",
  "apps/desktop/src/backend/DesktopBackendPool.ts",
  "apps/desktop/src/backend/DesktopHomeOwner.ts",
  "apps/desktop/src/backend/DesktopLocalEnvironmentAuth.ts",
  "apps/desktop/src/electron/WindowsForeground.ts",
  "apps/desktop/src/permissions/MacPermissionHelper.ts",
  "apps/desktop/src/preview/BrowserSession.ts",
  "apps/desktop/src/snapShot/DesktopSnapShot.ts",
  "apps/desktop/src/snapShot/GnomeCaptureSetup.ts",
  "apps/desktop/src/snapShot/HyprlandSnapShot.ts",
  "apps/desktop/src/snapShot/KdeSnapShot.ts",
  "apps/desktop/src/snapShot/LinuxSnapShot.ts",
  "apps/desktop/src/snapShot/NiriCaptureShortcut.ts",
  "apps/desktop/src/snapShot/NiriSnapShot.ts",
  "apps/desktop/src/snapShot/PortalCaptureShortcut.ts",
  "apps/desktop/src/snapShot/SnapShotTransition.ts",
  "apps/desktop/src/ssh/DesktopSshEnvironment.ts",
  "apps/desktop/src/ssh/DesktopSshPasswordPrompts.ts",
  "apps/desktop/src/updates/DesktopUpdatePolicy.ts",
  "apps/desktop/src/updates/DesktopUpdates.ts",
  "apps/desktop/src/window/DesktopApplicationMenu.ts",
  "apps/desktop/src/wsl/DesktopWslBackend.ts",
  "apps/desktop/src/wsl/DesktopWslEnvironment.ts",
];
// Shared client code whose msg() strings web and desktop render (mobile renders them too).
const CLIENT_PACKAGE_RENAMED_FILES: readonly string[] = [
  "packages/client-runtime/src/connection/compatibility.ts",
  "packages/client-runtime/src/connection/diagnosis.ts",
  "packages/client-runtime/src/connection/errors.ts",
  "packages/client-runtime/src/connection/hostFreeze.ts",
  "packages/client-runtime/src/connection/outdatedHostUpdate.ts",
  "packages/client-runtime/src/contractLabels.ts",
  "packages/client-runtime/src/relay/errorPresentation.ts",
  "packages/client-runtime/src/state/peerPairingCode.ts",
  "packages/client-runtime/src/state/projectRemoval.ts",
  "packages/client-runtime/src/state/pullRequestDiffHttp.ts",
  "packages/client-runtime/src/state/threadRequests.ts",
  "packages/shared/src/codexAuthCallback.ts",
  "packages/shared/src/codexAuthHandoff.ts",
  "packages/shared/src/managedPolicyFile.ts",
  "packages/shared/src/otelEnvironment.ts",
  "packages/shared/src/promptLinks.ts",
  "packages/shared/src/promptLinksCopy.ts",
  "packages/shared/src/relayClient.ts",
  "packages/shared/src/themeCss.ts",
  "packages/shared/src/usageLimits.ts",
];
// Server and package text that reaches the H3 UI: errors and statuses it shows verbatim, provider
// settings, pages the server serves to the browser, and names other apps show (OAuth clients,
// commit authors, sleep inhibitors). CLI help, agent prompts and tool text are allowlisted instead.
const SERVER_RENAMED_FILES: readonly string[] = [
  "apps/server/src/auth/EnvironmentAuth.ts",
  "apps/server/src/auth/McpOAuth.ts",
  "apps/server/src/background/KeepAwake.ts",
  "apps/server/src/cloud/ConnectReachability.ts",
  "apps/server/src/cloud/RelayClientLedger.ts",
  "apps/server/src/cloud/bootService.ts",
  "apps/server/src/cloud/relayResponse.ts",
  "apps/server/src/cloud/selfUpdate.ts",
  "apps/server/src/desktopUpdate/DesktopAppUpdate.ts",
  "apps/server/src/device/DeviceToolchain.ts",
  "apps/server/src/device/EasDeviceHost.ts",
  "apps/server/src/device/SshDeviceHost.ts",
  "apps/server/src/feedback/FeedbackReport.ts",
  "apps/server/src/httpResponseErrorGuard.ts",
  "apps/server/src/issue/IssueService.ts",
  "apps/server/src/mcp/McpClientOAuth.ts",
  "apps/server/src/mcp/McpSignInNotices.ts",
  "apps/server/src/mcpApps/McpSignIn.ts",
  "apps/server/src/orchestration-v2/Adapters/ClaudeAdapterV2.ts",
  "apps/server/src/orchestration-v2/Adapters/CodexAdapterV2.ts",
  "apps/server/src/orchestration-v2/Orchestrator.ts",
  "apps/server/src/orchestration-v2/ProviderTurnStartService.ts",
  "apps/server/src/orchestration-v2/PullRequestWatchReactor.ts",
  "apps/server/src/orchestration-v2/RestartContinuation.ts",
  "apps/server/src/orchestration-v2/UserFacingErrors.ts",
  "apps/server/src/orchestration-v2/pullRequestWatch.ts",
  "apps/server/src/peer/PeerClientPairing.ts",
  "apps/server/src/peer/PeerLinks.ts",
  "apps/server/src/peer/PeerMcpClient.ts",
  "apps/server/src/peer/PeerThreadRelay.ts",
  "apps/server/src/peer/handoff/HandoffGit.ts",
  "apps/server/src/persistence/DatabaseMaintenance.ts",
  "apps/server/src/persistence/DatabaseStorage.ts",
  "apps/server/src/persistence/Sqlite.ts",
  "apps/server/src/preview/PreviewTunnel.ts",
  "apps/server/src/preview/ServerBrowser.ts",
  "apps/server/src/preview/ServerBrowserPage.ts",
  "apps/server/src/project/ManagedProjectFolders.ts",
  "apps/server/src/provider/AntigravityInstallation.ts",
  "apps/server/src/provider/AntigravityProvider.ts",
  "apps/server/src/provider/ClaudeProvider.ts",
  "apps/server/src/provider/CodexAuthCallbackPage.ts",
  "apps/server/src/provider/CodexChatGptAuth.ts",
  "apps/server/src/provider/CodexInstallation.ts",
  "apps/server/src/provider/CodexProvider.ts",
  "apps/server/src/provider/Drivers/AntigravityDriver.ts",
  "apps/server/src/provider/ProviderAuthService.ts",
  "apps/server/src/provider/providerCompatibility.ts",
  "apps/server/src/provider/providerInstallation.ts",
  "apps/server/src/provider/providerMaintenanceRunner.ts",
  "apps/server/src/serverOwnership.ts",
  "apps/server/src/serverRuntimeStartup.ts",
  "apps/server/src/startupAccess.ts",
  "apps/server/src/textGeneration/textGeneratorDrivers.ts",
  "apps/server/src/vcs/GitVcsDriver.ts",
  "packages/contracts/src/agentTools.ts",
  "packages/contracts/src/browserImport.ts",
  "packages/contracts/src/device.ts",
  "packages/contracts/src/managedPolicy.ts",
  "packages/contracts/src/preview.ts",
  "packages/contracts/src/pullRequest.ts",
  "packages/provider-acp-registry/src/server/driver.ts",
  "packages/provider-acp/src/server/adapter.ts",
  "packages/provider-core/src/server/compatibility.ts",
  "packages/provider-core/src/server/failure.ts",
  "packages/provider-core/src/server/maintenanceResolver.ts",
  "packages/provider-cursor/src/server/adapter.ts",
  "packages/provider-cursor/src/server/auth.ts",
  "packages/provider-cursor/src/server/status.ts",
  "packages/provider-cursor/src/server/textGeneration.ts",
  "packages/provider-fx/src/server/status.ts",
  "packages/provider-kiro/src/server/status.ts",
  "packages/provider-muse/src/server/adapter.ts",
  "packages/provider-muse/src/server/status.ts",
  "packages/provider-muse/src/server/textGeneration.ts",
  "packages/provider-opencode/src/server/OpenCodeServerLedger.ts",
  "packages/provider-opencode/src/server/status.ts",
  "packages/provider-opencode/src/server/textGeneration.ts",
  "packages/provider-opencode/src/server/v2/adapter.ts",
  "packages/provider-opencode/src/server/v2/textGeneration.ts",
  "packages/provider-opencode/src/settings.ts",
  "packages/provider-pi/src/server/adapter.ts",
  "packages/provider-pi/src/server/mcpInjection.ts",
  "packages/provider-pi/src/server/status.ts",
  "packages/provider-pi/src/server/textGeneration.ts",
  "packages/source-control-forgejo/src/server/ForgejoCli.ts",
  "packages/source-control-forgejo/src/server/ForgejoPullRequestProvider.ts",
  "packages/source-control-gitcafe/src/server/GitCafePullRequestProvider.ts",
  "packages/source-control-github/src/server/githubStackRebase.ts",
  "packages/source-control-tanstack-source/src/server/TanStackSourcePullRequestProvider.ts",
];

// What the renamed catalog entries change, in order: the English article first ("a T3 Code" is
// "an H3"; other languages keep theirs), then the name, then German's hyphenated "T3-Code"
// ("T3-Code-Version" becomes "H3-Version"). No other catalog spells the name differently.
const CATALOG_RENAMES: readonly CatalogRename[] = [
  { from: "a T3 Code", to: "an H3", locales: ["en"] },
  { from: "A T3 Code", to: "An H3", locales: ["en"] },
  { from: "T3 Code", to: "H3" },
  { from: "T3-Code", to: "H3", locales: ["de"] },
];

const ENGLISH_RENAMES = CATALOG_RENAMES.filter((rename) => rename.locales?.includes("en") ?? true);

// The English article renames, which the source rename rules apply before the name (`before`), so
// sources, the English catalog, its keys and test expectations all say "an H3".
const ENGLISH_ARTICLE_RENAMES = ENGLISH_RENAMES.filter((rename) => rename.locales !== undefined);

// English text renamed the way the sources and the English catalog are.
export function renameEnglish(text: string): string {
  return ENGLISH_RENAMES.reduce((renamed, { from, to }) => renameText(renamed, from, to), text);
}

// Locale catalogs whose keys change with the renamed strings (see the catalog rule kind). The
// mobile catalog is here only for the client-runtime and shared strings it also renders.
const CATALOG_KEYS_FILE = NodePath.join(import.meta.dirname, "rebrand-catalog-keys.json");
const CATALOG_RULES: readonly Rule[] = Object.entries(
  JSON.parse(NodeFS.readFileSync(CATALOG_KEYS_FILE, "utf8")) as Record<
    string,
    Record<string, string>
  >,
).map(([dir, keys]) => ({ kind: "catalog", dir, renames: CATALOG_RENAMES, keys }));

// Renaming shortens one JSX message enough that the formatter re-flows it and drops its `{" "}`,
// which changes the message and its key. These rules write the formatted form and its English
// catalog value directly, so formatting the rebranded tree keeps `i18n:check` green.
const REFLOWED_MESSAGE_RULES: readonly Rule[] = [
  {
    kind: "replace",
    file: "apps/web/src/components/settings/CaptureShortcutConfig.tsx",
    from: 'Turn capture off in H3 to stop it. Remove the shortcut from <Var>{desktop}</Var>{" "}\n to free up the keys.',
    to: "Turn capture off in H3 to stop it. Remove the shortcut from <Var>{desktop}</Var> to\n free up the keys.",
  },
  {
    kind: "replace",
    file: "apps/web/src/i18n/translations/en.json",
    from: '"5b7e0b03753a21fe": [\n "Turn capture off in H3 to stop it. Remove the shortcut from ",\n { "i": 1, "v": "v" },\n " ",\n "to free up the keys."\n ]',
    to: '"5b7e0b03753a21fe": [\n "Turn capture off in H3 to stop it. Remove the shortcut from ",\n { "i": 1, "v": "v" },\n " to free up the keys."\n ]',
  },
];

// Upstream draws its name as the "T3" wordmark followed by the word "Code". The wordmark now
// reads "H3", so the trailing "Code" goes.
const WORDMARK_RULES: readonly Rule[] = [
  {
    kind: "replace",
    file: "apps/web/src/components/ui/standalone-page.tsx",
    from: [
      '<T3Wordmark className="h-3 w-auto shrink-0 text-foreground" aria-hidden />',
      "{/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}",
      '<span className="text-lg font-medium tracking-tight">Code</span>',
    ].join("\n"),
    to: '<T3Wordmark className="h-3 w-auto shrink-0 text-foreground" aria-hidden />',
  },
  {
    kind: "replace",
    file: "apps/web/src/components/sidebar/SidebarChrome.tsx",
    from: [
      '<T3Wordmark aria-label="H3" className="h-[1cap] w-auto shrink-0" />',
      "<span",
      "className={cn(",
      '"truncate [text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:py-1",',
      'onBackdrop ? "text-white/70" : "text-muted-foreground",',
      ")}",
      ">",
      "{/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}",
      '{"Code"}',
      "</span>",
    ].join("\n"),
    // Same colours the brand link already sets, so `onBackdrop` stays in use.
    to: '<T3Wordmark\n aria-label="H3"\n className={cn("h-[1cap] w-auto shrink-0", onBackdrop ? "text-white" : "text-foreground")}\n />',
  },
];

// Placeholder icons from fork/icons/generate.ts over every Upstream icon dev:web and dev:desktop
// can show, for all three channels (dev, nightly, prod), plus the dev copies in apps/web/public.
function iconSwaps(dir: string, app: string, web: string, extraLayers: readonly string[]): Rule[] {
  const swap = (file: string, source: string): Rule => ({
    kind: "swap",
    file: `${dir}/${file}`,
    source: `icons/${source}`,
  });
  return [
    swap(`${app}-ios-1024.png`, "h3-1024.png"),
    swap(`${app}-universal-1024.png`, "h3-1024.png"),
    swap(`${app}-macos-1024.png`, "h3-macos-1024.png"),
    swap(`${web}-web-apple-touch-180.png`, "h3-180.png"),
    swap(`${web}-web-favicon-16x16.png`, "h3-16.png"),
    swap(`${web}-web-favicon-32x32.png`, "h3-32.png"),
    swap(`${web}-web-icon-192x192.png`, "h3-192.png"),
    swap(`${web}-web-icon-512x512.png`, "h3-512.png"),
    swap(`${web}-web-favicon.ico`, "h3.ico"),
    swap(`${web}-windows.ico`, "h3.ico"),
    swap("app-icon.icon/icon.json", "icon.json"),
    swap("app-icon.icon/Assets/text.svg", "text.svg"),
    ...extraLayers.map((layer) => swap(`app-icon.icon/Assets/${layer}`, "empty-layer.svg")),
  ];
}
const ICON_RULES: readonly Rule[] = [
  ...iconSwaps("assets/dev", "blueprint", "blueprint", ["annotations.svg", "background.svg"]),
  ...iconSwaps("assets/nightly", "nightly", "nightly", [
    "background.svg",
    "cloud-lower-left.svg",
    "cloud-upper-right.svg",
  ]),
  ...iconSwaps("assets/prod", "black", "t3-black", []),
  { kind: "swap", file: "assets/prod/logo.svg", source: "icons/logo.svg" },
  { kind: "swap", file: "apps/web/public/favicon.ico", source: "icons/h3.ico" },
  { kind: "swap", file: "apps/web/public/favicon-16x16.png", source: "icons/h3-16.png" },
  { kind: "swap", file: "apps/web/public/favicon-32x32.png", source: "icons/h3-32.png" },
  { kind: "swap", file: "apps/web/public/apple-touch-icon.png", source: "icons/h3-180.png" },
  { kind: "swap", file: "apps/web/public/icon-192x192.png", source: "icons/h3-192.png" },
  { kind: "swap", file: "apps/web/public/icon-512x512.png", source: "icons/h3-512.png" },
];

// Upstream tests that assert a renamed string, so the Upstream suite stays green. The expected
// text is renamed the way the English source is (article first).
const expectation = (file: string, from: string): Rule => ({
  kind: "replace",
  file,
  from,
  to: renameEnglish(from),
});
const TEST_EXPECTATION_RULES: readonly Rule[] = [
  expectation(
    "packages/shared/src/managedPolicyFile.test.ts",
    '"cannot load its registry reader; reinstall T3 Code"',
  ),
  expectation(
    "packages/shared/src/managedPolicyFile.test.ts",
    '[policyKey([organization, text("MaxMode", "auto")]), "not a T3 Code policy value"]',
  ),
  expectation(
    "packages/shared/src/managedPolicyFile.test.ts",
    '"Other is not a T3 Code policy key"',
  ),
  expectation(
    "packages/shared/src/managedPolicyFile.test.ts",
    '"Clients\\\\Nested is not a T3 Code policy key"',
  ),
  expectation(
    "packages/shared/src/managedPolicyFile.test.ts",
    '"set the Organization policy whenever another T3 Code policy is set"',
  ),
  expectation(
    "packages/client-runtime/src/connection/diagnosis.test.ts",
    '"Tunnel works, but T3 Code on Mac mini did not answer"',
  ),
  expectation(
    "packages/client-runtime/src/connection/resolver.test.ts",
    '"Update T3 Code on Compatible environment"',
  ),
  expectation(
    "packages/client-runtime/src/rpc/session.test.ts",
    '"This address now runs a different T3 Code install (environment-2, not environment-1).',
  ),
  expectation(
    "apps/desktop/src/app/DesktopAppIdentity.test.ts",
    "assert.equal(runtimeName, `T3 Code ${stage}`);",
  ),
  expectation(
    "apps/desktop/src/app/DesktopAppIdentity.test.ts",
    "applicationName, `T3 Code (${stage})`);",
  ),
  expectation("apps/desktop/src/app/DesktopPreReadyPlatform.test.ts", '"Name=T3 Code (Beta)"'),
  expectation(
    "apps/desktop/src/preview/BrowserSession.test.ts",
    '"macOS blocked T3 Code from using your microphone"',
  ),
  expectation(
    "apps/desktop/src/snapShot/DesktopSnapShot.test.ts",
    'revoked.message,\n        "Allow Screen Recording in System Settings, then restart T3 Code."',
  ),
  expectation(
    "apps/desktop/src/snapShot/DesktopSnapShot.test.ts",
    'blocked.message,\n        "Allow Screen Recording in System Settings, then restart T3 Code."',
  ),
  expectation("apps/desktop/src/wsl/DesktopWslBackend.test.ts", '"Another T3 Code server"'),
  expectation(
    "apps/web/src/versionSkew.test.ts",
    '"Version mismatch. Try syncing the client and server to the same T3 Code version."',
  ),
  expectation(
    "apps/web/src/components/settings/ProjectSettingsPanel.logic.test.ts",
    "Those threads and any archived threads are deleted from T3 Code.",
  ),
  {
    kind: "rename",
    from: "T3 Code",
    to: "H3",
    files: [
      "apps/web/src/components/chat/turnDetailAnnouncement.test.ts",
      "apps/web/src/components/chat/ThreadActivityAnnouncer.browser.test.tsx",
    ],
  },
  expectation(
    "apps/web/src/components/chat/McpAppFrame.browser.test.tsx",
    '"The Demo app needs a newer T3 Code server on this environment. Update the server to use it."',
  ),
  expectation(
    "apps/web/src/components/settings/scopedSettings.test.ts",
    '"This environment does not support this setting. Update T3 Code on it."',
  ),
  expectation(
    "apps/web/src/components/sidebar/updateEverything.logic.test.ts",
    '["wsl-backend", "update T3 Code on that machine"]',
  ),
  expectation(
    "apps/web/src/components/sidebar/updateEverything.logic.test.ts",
    '["behind-desktop", "update T3 Code on that machine"]',
  ),
  expectation(
    "apps/web/src/components/sidebar/updateEverything.logic.test.ts",
    '"Example Corp manages T3 Code updates. Only stable releases can be installed."',
  ),
  // Server and provider packages (SERVER_RENAMED_FILES).
  expectation(
    "apps/server/src/orchestration-v2/Adapters/CodexAdapterV2.test.ts",
    '"Codex 0.144.3 does not work with this T3 Code release. Update Codex to >=0.159.0, then retry."',
  ),
  expectation(
    "apps/server/src/orchestration-v2/Adapters/OpenCode2AdapterV2.test.ts",
    '"OpenCode is waiting on a request T3 Code couldn\'t answer."',
  ),
  expectation(
    "apps/server/src/orchestration-v2/ProviderTurnStartService.test.ts",
    '"T3 Code could not start this turn. Send the message again; if it keeps failing, check the server logs."',
  ),
  expectation(
    "apps/server/src/provider/Drivers/AntigravityDriver.test.ts",
    '["1.4.5", "does not work with this T3 Code release"],',
  ),
  expectation(
    "apps/server/src/provider/Drivers/AntigravityDriver.test.ts",
    '["1.5.0", "only serves allowlisted editors, not T3 Code"],',
  ),
  expectation(
    "apps/server/src/cli/update.test.ts",
    'assert.equal(error.message, "Example Corp manages T3 Code updates.");',
  ),
  expectation(
    "apps/server/src/cli/update.test.ts",
    '"Example Corp manages T3 Code updates. Only stable releases can be installed.",',
  ),
  expectation(
    "apps/server/src/cloud/selfUpdate.test.ts",
    ').toBe("Example Corp manages T3 Code updates.");',
  ),
  expectation(
    "apps/server/src/cloud/selfUpdate.test.ts",
    ').toBe("Example Corp manages T3 Code updates. Only stable releases can be installed.");',
  ),
  expectation(
    "apps/server/src/peer/PeerMcpClient.test.ts",
    "says: [/answered HTTP 502 instead of T3 Code/,",
  ),
  expectation(
    "apps/server/src/peer/PeerMcpClient.test.ts",
    "says: [/answered HTTP 524 instead of T3 Code/,",
  ),
  expectation("apps/server/src/startupAccess.test.ts", '"T3 Code server is ready.",'),
  expectation("apps/server/src/cli/doctor.test.ts", "`Stop T3 Code server process ${state.pid},"),
  expectation(
    "apps/server/src/orchestration-v2/ProviderAdapterRegistry.test.ts",
    '"0.100.0 does not work with this T3 Code release"',
  ),
  expectation(
    "apps/server/src/provider/CodexChatGptAuth.test.ts",
    'assert.strictEqual(first.searchParams.get("agent_name_hint"), "T3 Code");',
  ),
  expectation(
    "packages/provider-core/src/server/maintenanceResolver.test.ts",
    '"Version 2.1.117 is out. T3 Code runs /Applications/Tool.app/',
  ),
  expectation(
    "packages/provider-cursor/src/server/status.test.ts",
    '"Grok Build needs a paid plan to run in T3 Code. Upgrade the account that owns CURSOR_API_KEY',
  ),
  expectation(
    "packages/provider-pi/src/server/mcpInjection.test.ts",
    "\"Pi launch argument '--mode' is controlled by T3 Code and cannot be overridden.\"",
  ),
];

// Rule groups by ticket (#11, #7, #6), so parallel edits merge cleanly.
export const RULES: readonly Rule[] = [
  // #11: the app name switch and the unofficial-fork notice.
  {
    kind: "replace",
    file: "apps/web/src/branding.ts",
    from: 'export const APP_BASE_NAME = injectedDesktopAppBranding?.baseName ?? "T3 Code";',
    to: 'export const APP_BASE_NAME = injectedDesktopAppBranding?.baseName ?? "H3"; // [fork] H3 app name',
  },
  {
    kind: "replace",
    file: "README.md",
    from: '<p align="center">',
    to: `<!-- H3 unofficial-fork notice (fork/rebrand.ts) -->\n\n${NOTICE_MARKDOWN}\n\n<p align="center">`,
    guard: "<!-- H3 unofficial-fork notice (fork/rebrand.ts) -->",
  },
  {
    kind: "replace",
    file: "apps/web/src/components/settings/SettingsPanels.tsx",
    from: "        <MobileAppSettingsRow />\n",
    to: [
      "        {/* H3 unofficial-fork notice (fork/rebrand.ts) */}",
      "        <SettingsRow",
      '          title="H3"',
      "          // oxlint-disable-next-line t3code/no-untranslated-copy -- the unofficial-fork notice is fixed legal English",
      `          description="${NOTICE_PLAIN}"`,
      "        />",
      "        <MobileAppSettingsRow />",
      "",
    ].join("\n"),
    guard: "{/* H3 unofficial-fork notice (fork/rebrand.ts) */}",
  },
  // Desktop identity (#7): H3 never reads or writes the installed T3 Code app's folders under the OS app-data directory
  // (~/Library/Application Support on macOS). Data folders: dev h3-dev, packaged h3. The legacy
  // names Upstream adopts or migrates from become H3's own (H3 (Dev), H3 (Alpha), h3-v1), which
  // never exist, so those branches are inert. The protocol scheme and packaging bundle id stay.
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.ts",
    from: [
      '      ? { current: "t3code-dev", legacy: "T3 Code (Dev)" }',
      '      : { current: "t3code-v2", legacy: "T3 Code (Alpha)" };',
    ].join("\n"),
    to: [
      '      ? { current: "h3-dev", legacy: "H3 (Dev)" } // [fork] H3 data folders',
      '      : { current: "h3", legacy: "H3 (Alpha)" };',
    ].join("\n"),
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.ts",
    from: '      : path.join(input.appDataDirectory, "t3code", "Local State");',
    to: '      : path.join(input.appDataDirectory, "h3-v1", "Local State"); // [fork] H3 data folder',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopLegacyLocalStorage.ts",
    from: 'const V1_PROFILE_NAMES = ["T3 Code (Alpha)", "t3code"];',
    to: 'const V1_PROFILE_NAMES = ["H3 (Alpha)", "h3-v1"]; // [fork] H3 data folders',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/backend/DesktopBackendRecovery.ts",
    from: 'const directoryName = "t3code-backend-recovery";',
    to: 'const directoryName = "h3-backend-recovery"; // [fork] H3 data folder',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopEnvironment.ts",
    from: '      isDevelopment ? "com.t3tools.t3code.dev" : "com.t3tools.t3code",',
    to: '      isDevelopment ? "dev.h3.app.dev" : "dev.h3.app",',
  },
  // Upstream's tests of the above.
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.test.ts",
    from: 'it.effect.each(["t3code", "T3 Code (Alpha)"])(',
    to: 'it.effect.each(["h3-v1", "H3 (Alpha)"])(',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.test.ts",
    from: 'const destination = path.join(directory, "t3code-v2");',
    to: 'const destination = path.join(directory, "h3");',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopUserData.test.ts",
    from: 'yield* fs.makeDirectory(path.join(directory, "T3 Code (Alpha)"), { recursive: true });',
    to: 'yield* fs.makeDirectory(path.join(directory, "H3 (Alpha)"), { recursive: true });',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopAppIdentity.test.ts",
    from: "input.legacyPathExists === true && /T3 Code \\((Alpha|Dev)\\)/.test(path),",
    to: "input.legacyPathExists === true && /H3 \\((Alpha|Dev)\\)/.test(path),",
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopAppIdentity.test.ts",
    from: 'assert.equal(userDataPath, "/Users/alice/Library/Application Support/t3code-v2");',
    to: 'assert.equal(userDataPath, "/Users/alice/Library/Application Support/h3");',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopClerk.test.ts",
    from: 'platform: "darwin" as const,\n      userData: "/tmp/app-data/t3code-v2",',
    to: 'platform: "darwin" as const,\n      userData: "/tmp/app-data/h3",',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopClerk.test.ts",
    from: 'platform: "win32" as const,\n      userData: "/tmp/app-data/t3code-v2",',
    to: 'platform: "win32" as const,\n      userData: "/tmp/app-data/h3",',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopClerk.test.ts",
    from: 'userData: "/tmp/app-data/t3code-dev",',
    to: 'userData: "/tmp/app-data/h3-dev",',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopClerk.test.ts",
    from: '"setPath:userData:/tmp/app-data/t3code-v2",',
    to: '"setPath:userData:/tmp/app-data/h3",',
  },
  {
    kind: "replace",
    file: "apps/desktop/src/backend/DesktopBackendRecovery.test.ts",
    from: 'NodePath.join(appDataDirectory, "t3code-backend-recovery");',
    to: 'NodePath.join(appDataDirectory, "h3-backend-recovery");',
  },
  // Server home (#7, owner decision): H3's default T3 home is ~/.h3 (dev state ~/.h3/dev, packaged
  // ~/.h3/userdata) for the desktop app, the server and dev-runner, and dev-runner never seeds a
  // worktree database from ~/.t3/userdata. T3CODE_HOME, the t3 CLI and a worktree's own .t3 stay.
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopStatePaths.ts",
    from: '    input.joinPath(input.homeDirectory, ".t3"),',
    to: '    input.joinPath(input.homeDirectory, ".h3"),',
  },
  {
    kind: "replace",
    file: "apps/server/src/os-jank.ts",
    from: '    return join(yield* HostProcess.HomeDirectory, ".t3");',
    to: '    return join(yield* HostProcess.HomeDirectory, ".h3"); // [fork] H3 server home',
  },
  {
    kind: "replace",
    file: "apps/server/src/cli/browser.ts",
    from: '  return home ? path.join(home, ".t3") : yield* resolveBaseDir(undefined);',
    to: '  return home ? path.join(home, ".h3") : yield* resolveBaseDir(undefined); // [fork] H3 server home',
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.ts",
    from: '  path.join(NodeOS.homedir(), ".t3"),',
    to: '  path.join(NodeOS.homedir(), ".h3"),',
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.ts",
    from: '  const isLiveHome = resolvedBaseDir === path.join(yield* HostProcess.HomeDirectory, ".t3");',
    to: '  const isLiveHome = resolvedBaseDir === path.join(yield* HostProcess.HomeDirectory, ".h3");',
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.ts",
    from: "    seed: input.seed !== false,",
    to: "    seed: false, // [fork] H3 never seeds from ~/.t3",
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.ts",
    from: [
      "    Flag.withDescription(",
      '      "Seed an empty worktree database from ~/.t3 on first start (read-only, via migrate-dev-db) if the source is at most 500 MiB. On by default; --no-seed or T3CODE_DEV_SEED=0 skips it.",',
      "    ),",
    ].join("\n"),
    to: '    Flag.withDescription("Ignored: H3 never seeds a worktree database from ~/.t3."),',
  },
  // Upstream's tests of the above.
  {
    kind: "replace",
    file: "apps/desktop/src/app/DesktopEnvironment.test.ts",
    from: [
      '      assert.equal(development.stateDir, "/Users/alice/.t3/dev");',
      '      assert.equal(production.stateDir, "/Users/alice/.t3/userdata");',
    ].join("\n"),
    to: [
      '      assert.equal(development.stateDir, "/Users/alice/.h3/dev");',
      '      assert.equal(production.stateDir, "/Users/alice/.h3/userdata");',
    ].join("\n"),
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.test.ts",
    from: [
      '        assert.equal(yield* homeFor("~/.t3"), undefined);',
      '        assert.equal(yield* homeFor("/home/dev/.t3/"), undefined);',
    ].join("\n"),
    to: [
      '        assert.equal(yield* homeFor("~/.h3"), undefined);',
      '        assert.equal(yield* homeFor("/home/dev/.h3/"), undefined);',
    ].join("\n"),
  },
  {
    kind: "replace",
    file: "scripts/dev-runner.test.ts",
    from: [
      "          const [seedArgs] = yield* spawnedArgs(undefined);",
      '          assert.includeMembers([...(seedArgs ?? [])], ["--base-dir", path.join(root, ".t3")]);',
    ].join("\n"),
    to: [
      "          // [fork] H3 never seeds from ~/.t3, even when asked.",
      "          assert.deepStrictEqual(yield* spawnedArgs(undefined), []);",
      "          assert.deepStrictEqual(yield* spawnedArgs(true), []);",
    ].join("\n"),
  },

  // #6: the rest of the visible branding (web UI, desktop shell, client strings, locale catalogs,
  // links to t3.codes, the wordmark and the icons).
  // The README of a project folder the server creates links the app that made it.
  {
    kind: "replace",
    file: "apps/server/src/project/ManagedProjectFolders.ts",
    from: '"Created in [T3 Code](https://t3.codes).",',
    to: `"Created in [H3](${H3_REPOSITORY_URL}).",`,
  },
  // #16: the stock theme (`t3-code`) is "Classic", so only the H3 Theme is called "H3". These run
  // before the renames below, which would otherwise make it a second "H3".
  {
    kind: "replace",
    file: "apps/web/src/components/settings/ThemePreviewCircles.tsx",
    from: 'id: "default",\n    label: "T3 Code",',
    to: [
      'id: "default",',
      "    // oxlint-disable-next-line t3code/no-untranslated-copy -- built-in theme names are not translated",
      '    label: "Classic",',
    ].join("\n"),
  },
  {
    kind: "replace",
    file: "packages/shared/src/mobileTheme.ts",
    from: '{ id: DEFAULT_MOBILE_THEME_ID, label: "T3 Code" },',
    to: '{ id: DEFAULT_MOBILE_THEME_ID, label: "Classic" },',
  },
  {
    kind: "replace",
    file: "packages/shared/src/themeCss.ts",
    from: "the stock T3 Code theme,",
    to: "the stock Classic theme,",
  },
  {
    kind: "rename",
    from: "T3 Code",
    to: "H3",
    before: ENGLISH_ARTICLE_RENAMES,
    files: WEB_RENAMED_FILES,
  },
  {
    kind: "rename",
    from: "T3 Code",
    to: "H3",
    before: ENGLISH_ARTICLE_RENAMES,
    files: DESKTOP_RENAMED_FILES,
  },
  {
    kind: "rename",
    from: "T3 Code",
    to: "H3",
    before: ENGLISH_ARTICLE_RENAMES,
    files: CLIENT_PACKAGE_RENAMED_FILES,
  },
  {
    kind: "rename",
    from: "T3 Code",
    to: "H3",
    before: ENGLISH_ARTICLE_RENAMES,
    files: SERVER_RENAMED_FILES,
  },
  // The OpenCode replay fixture records the session title the server sends.
  {
    kind: "rename",
    from: "T3 Code",
    to: "H3",
    before: ENGLISH_ARTICLE_RENAMES,
    files: ["apps/server/src/textGeneration/OpenCode2TextGeneration.fixture.ts"],
  },
  ...CATALOG_RULES,
  ...REFLOWED_MESSAGE_RULES,
  {
    kind: "replace",
    file: "apps/desktop/package.json",
    from: '"productName": "T3 Code (Beta)"',
    to: '"productName": "H3"',
  },
  // #17, #41: Hanken Grotesk is the default interface font; a Sync's install then updates the lockfile.
  {
    kind: "replace",
    file: "apps/web/package.json",
    from: '"@fontsource-variable/inter": "^5.3.0",',
    to: '"@fontsource-variable/hanken-grotesk": "^5.3.1",\n    "@fontsource-variable/inter": "^5.3.0",',
  },
  // t3.codes download and mobile pages: H3 has neither, so they point at H3's repository.
  {
    kind: "replace",
    file: "apps/web/src/branding.ts",
    from: 'export const DESKTOP_DOWNLOAD_URL = "https://t3.codes/download";',
    to: `export const DESKTOP_DOWNLOAD_URL = "${H3_REPOSITORY_URL}";`,
  },
  {
    kind: "replace",
    file: "apps/web/src/branding.ts",
    from: 'export const MOBILE_APP_URL = "https://t3.codes/mobile";',
    to: `export const MOBILE_APP_URL = "${H3_REPOSITORY_URL}";`,
  },
  {
    kind: "replace",
    file: "apps/web/src/lib/bootError.ts",
    from: 'const DOWNLOAD_URL = "https://t3.codes/download";',
    to: `const DOWNLOAD_URL = "${H3_REPOSITORY_URL}";`,
  },
  // The "T3" wordmark (sidebar, standalone pages, timeline) becomes "H3".
  {
    kind: "replace",
    file: "apps/web/src/components/T3Wordmark.tsx",
    from: '<svg {...props} viewBox="15.5309 37 94.3941 56.96" xmlns="http://www.w3.org/2000/svg">',
    to: '<svg {...props} viewBox="18 36 92 56" xmlns="http://www.w3.org/2000/svg">',
  },
  {
    kind: "replace",
    file: "apps/web/src/components/T3Wordmark.tsx",
    from: 'd="M33.4509 93V47.56H15.5309V37H64.3309V47.56H46.4109V93H33.4509ZM86.7253 93.96C82.832 93.96 78.9653 93.4533 75.1253 92.44C71.2853 91.3733 68.032 89.88 65.3653 87.96L70.4053 78.04C72.5386 79.5867 75.0186 80.8133 77.8453 81.72C80.672 82.6267 83.5253 83.08 86.4053 83.08C89.6586 83.08 92.2186 82.44 94.0853 81.16C95.952 79.88 96.8853 78.12 96.8853 75.88C96.8853 73.7467 96.0586 72.0667 94.4053 70.84C92.752 69.6133 90.0853 69 86.4053 69H80.4853V60.44L96.0853 42.76L97.5253 47.4H68.1653V37H107.365V45.4L91.8453 63.08L85.2853 59.32H89.0453C95.9253 59.32 101.125 60.8667 104.645 63.96C108.165 67.0533 109.925 71.0267 109.925 75.88C109.925 79.0267 109.099 81.9867 107.445 84.76C105.792 87.48 103.259 89.6933 99.8453 91.4C96.432 93.1067 92.0586 93.96 86.7253 93.96Z"',
    to: `d="${H3_GLYPH_PATH}"`,
  },
  {
    kind: "replace",
    file: "apps/web/src/components/sidebar/SidebarChrome.tsx",
    from: '<T3Wordmark aria-label="T3"',
    to: '<T3Wordmark aria-label="H3"',
  },
  ...WORDMARK_RULES,
  ...ICON_RULES,
  ...TEST_EXPECTATION_RULES,
];

// Visible branding the check looks for, line by line, in text files.
// "T3-Code" is how the German catalogs spell the name.
const BRANDING_PATTERNS: readonly string[] = ["T3 Code", "T3-Code", "t3.codes"];

// SHA-256 of Upstream v0.1.14's icon files under assets/. Any file with these bytes is a T3 icon.
const T3_ICON_HASHES: Readonly<Record<string, string>> = {
  a24a330d4f54798d1fa11f6decc1a300c1079caba13090376ee095e444c3555c:
    "assets/dev/app-icon.icon/Assets/annotations.svg",
  "9e1a20813a22f651978d6d3fc3cc6a9b9785538c0a3b634b94977b0026cae9f0":
    "assets/dev/app-icon.icon/Assets/background.svg",
  "47f4843215db64e8acd7f235c7f7edee468aaaaf4a04d7dc08325e500ab9ab19":
    "assets/*/app-icon.icon/Assets/text.svg",
  d4c51fecaac2557d494f4fa30db42d56dc9b0fa7c0ee1e24aaede856f0924ac8:
    "assets/dev/blueprint-ios-1024.png",
  af81af88788b6c90ccb974616a07e5f920885ecdafa34de67cf174e689673ea9:
    "assets/dev/blueprint-macos-1024.png",
  "4943ac41cc004f826c95d6da34e0b04c387cf54982fc424ba3da8b68dc4598db":
    "assets/dev/blueprint-web-apple-touch-180.png",
  "347273f37a0bcdc0e9b168ff1252a33ad297271f5a84ad412c18c5e5ede8f450":
    "assets/dev/blueprint-web-favicon-16x16.png",
  "25f17fd73b3ecdebf05609b7f7625b824f490e017147ed56dc1dcb85251754e4":
    "assets/dev/blueprint-web-favicon-32x32.png",
  "7fdcd08e83aedc4fc0d15a015a171b7bbd6025d37b2861e6ceb29a571813a91a":
    "assets/dev/blueprint-web-favicon.ico",
  "739c4be276931776259477715c1c4b0d1f0da56ec7f1c05cc04fc5eec13f1d70":
    "assets/dev/blueprint-web-icon-192x192.png",
  "5220baf09c460ff95cabcc5f25d77ce532f73bd03df0fe5e41506f20bb1c310d":
    "assets/dev/blueprint-web-icon-512x512.png",
  "98c0d91226cb253e421898c263c724f9bf2520a0983fc94052495ce184de9715":
    "assets/nightly/app-icon.icon/Assets/background.svg",
  ec7e5c1b807e42fbda6b7bb4e4974f31668157e389f522bf4885b357a8ec9596:
    "assets/nightly/app-icon.icon/Assets/cloud-lower-left.svg",
  e90f86b99e3126891caae7225cc0800d0a9efc7b3c216ab5cbce1a6586885111:
    "assets/nightly/app-icon.icon/Assets/cloud-upper-right.svg",
  "7e59b6394016ef83ed1e946847769e01bf36d4062c5c5af2577fd3e228285fd9":
    "assets/nightly/nightly-ios-1024.png",
  f6039d9905a16ab1ac0c473b9abd1e3b778f139c783de3acbfb655632a75833c:
    "assets/nightly/nightly-macos-1024.png",
  "0b2e0bdd72508db0a5f475da22cfa603b0c1710c06cb411eaa5656fe5a39c495":
    "assets/nightly/nightly-web-apple-touch-180.png",
  "7690419d25fb1b66520ee670742888557baac73c52de209228f9db82ca7d12ea":
    "assets/nightly/nightly-web-favicon-16x16.png",
  "56a867bb173cee4e331cd434be4eaed632edcf1eff4208edbb5ed9bc2e7a5c8d":
    "assets/nightly/nightly-web-favicon-32x32.png",
  e5bbd356347235456e424603fd0a7c0813d8cc6dd70bb9a82ca20f117e38a6f7:
    "assets/nightly/nightly-web-favicon.ico",
  "29cd36f845a07695a6dc3320c11ef823d9691e34f049cd9660202e3bb1c98dd0":
    "assets/nightly/nightly-web-icon-192x192.png",
  "5c14507f3b5836f2f59f2a89af5a33f8736487800c65b1d78c9d371b626d9489":
    "assets/nightly/nightly-web-icon-512x512.png",
  "403e874556ffbecee8d1b2b5d612a874303fac791212a261bb3bd1b71d83e78d":
    "assets/prod/black-ios-1024.png",
  f169d0a3bbcec493dd8aaa9e7afba6aff90b4f18c9d9b0e48c3c4d12d7c5d1e5:
    "assets/prod/black-macos-1024.png",
  fbceddbceeb75136fb8e2c702cf0fe459d153b629abbda6262a63d7c4c65e673: "assets/prod/logo.svg",
  "0a380d584db609cff025d0b99965062358021378f2102cf37196c616e444d1c8":
    "assets/prod/t3-black-web-apple-touch-180.png",
  "07792ad6e3f37735622e6c6077ff4e0b1f8d0a0e6f7822927f27521ff6a15781":
    "assets/prod/t3-black-web-favicon-16x16.png",
  e37b0f916fbc3c536206e64e1f865a1578374b575d2b7d7dc2968173d407b3b3:
    "assets/prod/t3-black-web-favicon-32x32.png",
  "4512bba57cc8358616bdc10ada3890ddc15ddc74da41db117fa4275407781db4":
    "assets/prod/t3-black-web-favicon.ico",
  a96f75ed8b084f7753251df69e57dbad26bbdc35b70db0380379dd5d785cc2f9:
    "assets/prod/t3-black-web-icon-192x192.png",
  "8eaf06fcb61e2dc07c9bd028e8914e98c9e8cbef1b073cbf30be3f3c7d8483e9":
    "assets/prod/t3-black-web-icon-512x512.png",
};
const ICON_EXTENSIONS: readonly string[] = [".png", ".ico", ".icns", ".svg", ".webp"];

// Folders that are not part of the source tree (dependencies, VCS, dev data, build output, worktrees).
const SKIPPED_DIRS: readonly string[] = [
  ".git",
  ".t3",
  ".claude",
  "node_modules",
  ".pnpm-store",
  ".turbo",
  "dist",
  "dist-electron",
  "dist-exe",
  ".electron-runtime",
  ".vercel",
  ".alchemy",
  ".tanstack",
  ".astro",
  "playwright-report",
  "__screenshots__",
];

// Paths the check never reports. A trailing "/" means a folder. Rebrand covers what dev:web and
// dev:desktop show (apps/web, apps/desktop, the client-runtime and shared packages they render
// text from, and server and package text that reaches the UI); everything below is either not
// shown by H3's dev builds or out of scope.
const ALLOWED_PATHS: readonly string[] = [
  ".repos/", // Upstream's vendored reference repos
  "fork/", // H3's own docs and tooling, which name T3 Code on purpose
  "LICENSE",
  "TRADEMARK.md",
  "third-party-licenses/",
  "third-party-licenses.config.json",
  "scripts/licenses/",
  // Out of scope per the spec: mobile apps, marketing site, relay infra.
  "apps/mobile/",
  "apps/mobile-nitro/",
  "apps/marketing/",
  "apps/docs/", // the docs site, deployed with the marketing site
  "infra/",
  // Upstream owns /docs (spec), and its repo meta files describe Upstream's project.
  "docs/",
  "README.md", // the notice is on top; the rest stays Upstream's to keep Syncs small
  "AGENTS.md",
  "CLAUDE.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  ".github/SECURITY.md",
  ".github/triage/",
  ".github/scripts/", // Upstream release/mobile automation; only workflows run it (#8)
  ".agents/",
  ".cursor/",
  ".devcontainer/",
  ".env.example",
  "skills/",
  "evals/",
  "t3.json", // T3's own project file for this repo (schema URL, icon path)
  // Build, release and packaging tooling: dev builds never run or show it (no release builds).
  "scripts/",
  "packaging/",
  "patches/",
  "apps/desktop/resources/", // DMG, NSIS and Linux packaging resources
  "apps/desktop/gnome-extension/", // packaged GNOME extension; its uuid is a functional id
  "apps/web/vercel.ts", // hosted deployment routing for T3's app.t3.codes, not a dev surface
  // Server and package text the H3 UI never shows; the rest is renamed (SERVER_RENAMED_FILES).
  // The `t3` CLI (an internal name H3 keeps): its help, prompts and terminal output.
  "apps/server/src/cli/",
  "apps/server/src/binCli.ts",
  "apps/server/src/cloud/cliAuthHtml.ts", // the sign-in page `t3 connect login` opens
  "apps/server/src/serviceLauncher.ts", // the background service `t3 service` installs; logs only
  // Admin templates `t3 policy` writes (ADMX, plist); their ids must match T3's policy keys.
  "apps/server/src/policy/policyTemplates.ts",
  // Agent-facing text: prompts, MCP tool descriptions and results, and the MCP and ACP bridges
  // agents talk to. Agents see it, users of H3 don't.
  "apps/server/src/triage/triagePrompt.ts",
  "apps/server/src/mcp/AcpMcpStdioBridge.ts",
  "apps/server/src/mcp/McpGatewayHttp.ts",
  "apps/server/src/mcp/McpHttpServer.ts",
  "apps/server/src/mcp/McpInvocationContext.ts",
  "apps/server/src/mcp/WorktreeMcpService.ts",
  "apps/server/src/mcp/toolkits/device/handlers.ts",
  "apps/server/src/mcp/toolkits/feedback/tools.ts",
  "apps/server/src/mcp/toolkits/issues/tools.ts",
  "apps/server/src/mcp/toolkits/project/tools.ts",
  "apps/server/src/mcp/toolkits/pullRequests/handlers.ts",
  "apps/server/src/mcp/toolkits/theme/tools.ts",
  "apps/server/src/mcp/toolkits/toolSearch/tools.ts",
  "apps/server/src/device/AgentDeviceShim.ts", // the device command shim agents run
  "packages/provider-acp/src/server/mcpOverAcpBridge.ts",
  "packages/provider-core/src/server/orchestrationInstructions.ts",
  "packages/provider-core/src/server/runtimeInstructions.ts",
  "packages/provider-core/src/server/textGenerationPrompts.ts",
  "packages/provider-pi/src/server/mcpExtensionSource.ts", // the extension Pi loads
  // Contributor docs and test tooling.
  "apps/server/README.md",
  "apps/server/scripts/", // mock agents for tests
  "packages/provider-testing/",
  // The t3.json schema: t3.json and its schema URL are internal identifiers H3 keeps.
  "packages/contracts/src/t3ProjectFile.ts",
  // The ssh-askpass helper scripts; their text only reaches ssh's stderr.
  "packages/ssh/src/auth.ts",
  "native/", // Linux capture helpers and the secret-store shim, not built by dev:desktop on macOS
  "oxlint-plugin-t3code/", // lint rules (an allowlist of proper nouns, test fixtures)
];
// Paths matching these are allowed too: licences anywhere (LICENSE.opencode, LICENCE.md), and
// tests, which no user sees. Rebrand still updates tests whose expected text it renames.
const ALLOWED_FILE_NAME = /^LICEN[CS]E/u;
const ALLOWED_FILE_PATTERNS: readonly RegExp[] = [
  /\.(?:test|browser\.test|spec)\.[cm]?[jt]sx?$/u,
  /(?:^|\/)(?:test|tests|__tests__|testkit|__fixtures__|fixtures)\//u,
  /\.fixture\.[jt]sx?$/u,
  /\.(?:testkit|integration)\.[jt]sx?$/u,
];
// Lines that contain one of these are allowed.
const ALLOWED_LINE_TEXT: readonly string[] = [
  NOTICE_BODY, // the notice itself
  // Markers the desktop app writes into files it owns and later looks for (CLI shim, Linux URL
  // handler, shell rc line); renaming them would orphan files an install already wrote.
  "Written by T3 Code:",
  "# Added by T3 Code",
  // Hosts the code talks to, never shown as links: T3's hosted app (sign-in return, pairing,
  // thread links) and its auth host.
  "app.t3.codes",
  "clerk.t3.codes",
  // The remote-server install commands. They install the `t3` CLI (an internal name the spec
  // keeps), which is the server H3 connects to; H3 publishes no installer of its own.
  "https://t3.codes/install.sh",
  "https://t3.codes/install.ps1",
  // T3 Tools' privacy policy still governs the product usage data and relay traffic that
  // Upstream code sends to T3 Tools' services, so About > Legal keeps linking it.
  "https://t3.codes/privacy-policy",
  // Names other software matches on, so they stay T3's: the label prefix linked environments
  // recognise each other by, the client name Codex and ACP agents (Antigravity serves only
  // allowlisted editors) see, and T3 Tools' GitHub App, which H3 still signs in through.
  'LINK_CLIENT_NAME_PREFIX = "T3 Code · "',
  'CODEX_CLIENT_NAME = "T3 Code"',
  'clientInfo: { name: "t3-code", title: "T3 Code"',
  'clientInfo: { name: "t3_code", title: "T3 Code"',
  '"T3 Code for GitHub"',
  // Agent-facing notes the server puts in front of a prompt an agent or a task sent.
  "`[T3 Code: ",
  '"[T3 Code: ',
  // T3's relay API (out of scope), analytics host and commit e-mail address.
  '"T3 Code Relay API"',
  "ingest.t3.codes",
  "noreply@t3.codes",
  // The AppArmor profile `t3 browser setup` (the CLI) writes.
  "# Written by \\`t3 browser setup\\`",
];
// Code comments stay Upstream's; in these files, comment lines are not reported.
const CODE_EXTENSIONS: readonly string[] = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
  ".css",
  ".swift",
  ".kt",
  ".rs",
];
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*|\{\/\*)/u;

interface Problem {
  readonly file: string;
  readonly message: string;
}

interface RuleSet {
  readonly rules: readonly Rule[];
  // Folder that swap sources are relative to.
  readonly sourceDir: string;
}

function isAllowedPath(file: string): boolean {
  if (ALLOWED_FILE_NAME.test(NodePath.posix.basename(file))) return true;
  if (ALLOWED_FILE_PATTERNS.some((pattern) => pattern.test(file))) return true;
  return ALLOWED_PATHS.some((allowed) =>
    allowed.endsWith("/") ? file.startsWith(allowed) : file === allowed,
  );
}

// Whether --check reports `line` of `file` for `pattern`. Rename rules rewrite exactly these lines.
function isBrandingLine(file: string, line: string, pattern: string): boolean {
  if (!line.includes(pattern)) return false;
  if (ALLOWED_LINE_TEXT.some((allowed) => line.includes(allowed))) return false;
  const isCode = CODE_EXTENSIONS.includes(NodePath.extname(file).toLowerCase());
  return !(isCode && COMMENT_LINE.test(line));
}

// Finds `text` in `content` the way a formatter can't break: surrounding whitespace is ignored and
// any whitespace run inside matches any other, so a re-wrapped edit still counts as applied.
function findLoosely(content: string, text: string): { start: number; end: number } | undefined {
  const pattern = text
    .trim()
    .split(/\s+/u)
    .map((word) => word.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
    .join("\\s+");
  const match = new RegExp(pattern, "u").exec(content);
  return match === null ? undefined : { start: match.index, end: match.index + match[0].length };
}

function readText(root: string, file: string): string | undefined {
  const path = NodePath.join(root, file);
  return NodeFS.existsSync(path) ? NodeFS.readFileSync(path, "utf8") : undefined;
}

function catalogFiles(root: string, dir: string): string[] {
  const path = NodePath.join(root, dir);
  if (!NodeFS.existsSync(path)) return [];
  return NodeFS.readdirSync(path)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => `${dir}/${name}`);
}

// Replaces every `from` in `text` that doesn't continue a word, so "a T3 Code" leaves "via T3
// Code" alone. A letter right after a backslash is an escape (`\n`), not part of a word.
export function renameText(text: string, from: string, to: string): string {
  const escaped = from.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return text.replaceAll(new RegExp(`(?<!(?<!\\\\)[\\p{L}\\p{N}])${escaped}`, "gu"), () => to);
}

// Moves one catalog entry from `oldKey` to `newKey` (unless an earlier run did) and applies
// `renames` inside it. The entry runs from its key to the next top-level key (two-space indent)
// or the closing brace, so the file keeps its formatting.
function rekeyEntry(
  content: string,
  oldKey: string,
  newKey: string,
  renames: readonly CatalogRename[],
): string {
  let start = content.indexOf(`\n  "${oldKey}":`);
  if (start === -1) start = content.indexOf(`\n  "${newKey}":`);
  if (start === -1) return content;
  let end = content.indexOf('\n  "', start + 1);
  if (end === -1) end = content.lastIndexOf("\n}");
  let entry = content.slice(start, end).replace(`"${oldKey}"`, `"${newKey}"`);
  for (const { from, to } of renames) entry = renameText(entry, from, to);
  return content.slice(0, start) + entry + content.slice(end);
}

// What applying `rule` would do: the files it would write, and why it can't apply, if it can't.
function planRule(
  root: string,
  rule: Rule,
  sourceDir: string,
): { writes: Map<string, string | Buffer>; problems: Problem[] } {
  const writes = new Map<string, string | Buffer>();
  const problems: Problem[] = [];
  if (rule.kind === "swap") {
    const path = NodePath.join(root, rule.file);
    if (!NodeFS.existsSync(path)) {
      problems.push({ file: rule.file, message: "file is missing" });
      return { writes, problems };
    }
    const source = NodeFS.readFileSync(NodePath.join(sourceDir, rule.source));
    if (!NodeFS.readFileSync(path).equals(source)) writes.set(rule.file, source);
    return { writes, problems };
  }
  if (rule.kind === "replace") {
    const content = readText(root, rule.file);
    const target = content === undefined ? undefined : findLoosely(content, rule.from);
    if (content === undefined) {
      problems.push({ file: rule.file, message: "file is missing" });
    } else if (
      findLoosely(content, rule.to) !== undefined &&
      (target === undefined || rule.to.includes(rule.from.trim()))
    ) {
      // applied: `to` is there, and `from` is gone unless `to` inserts around it
    } else if (rule.guard !== undefined && findLoosely(content, rule.guard) !== undefined) {
      problems.push({
        file: rule.file,
        message: `an older version of this edit is in the file (it holds ${JSON.stringify(rule.guard)}); remove it, then re-run`,
      });
    } else if (target === undefined) {
      problems.push({ file: rule.file, message: `target not found: ${JSON.stringify(rule.from)}` });
    } else {
      writes.set(
        rule.file,
        content.slice(0, target.start) + rule.to.trim() + content.slice(target.end),
      );
    }
    return { writes, problems };
  }
  if (rule.kind === "rename") {
    for (const file of rule.files) {
      const content = readText(root, file);
      if (content === undefined) {
        problems.push({ file, message: "file is missing" });
        continue;
      }
      const renamed = content
        .split("\n")
        .map((line) =>
          isBrandingLine(file, line, rule.from)
            ? [...(rule.before ?? []), rule].reduce(
                (renamed, { from, to }) => renameText(renamed, from, to),
                line,
              )
            : line,
        )
        .join("\n");
      if (renamed !== content) {
        writes.set(file, renamed);
      } else if (!content.includes(rule.to)) {
        problems.push({ file, message: `target not found: ${JSON.stringify(rule.from)}` });
      }
    }
    return { writes, problems };
  }
  const files = catalogFiles(root, rule.dir);
  const english = readText(root, `${rule.dir}/en.json`);
  if (english === undefined) {
    problems.push({ file: rule.dir, message: "catalog en.json is missing" });
    return { writes, problems };
  }
  const gone = Object.entries(rule.keys).filter(
    ([oldKey, newKey]) => !english.includes(`"${oldKey}":`) && !english.includes(`"${newKey}":`),
  );
  if (gone.length > 0) {
    problems.push({
      file: rule.dir,
      message: `target not found: catalog keys ${gone.map(([oldKey]) => oldKey).join(", ")} (regenerate with node fork/rebrand-catalog-keys.ts, see fork/SYNC.md)`,
    });
  }
  for (const file of files) {
    const content = readText(root, file) ?? "";
    const locale = NodePath.basename(file, ".json");
    const renames = rule.renames.filter(
      (rename) => rename.locales === undefined || rename.locales.includes(locale),
    );
    let next = content;
    for (const [oldKey, newKey] of Object.entries(rule.keys)) {
      next = rekeyEntry(next, oldKey, newKey, renames);
    }
    if (next !== content) writes.set(file, next);
  }
  return { writes, problems };
}

function applyRules(root: string, ruleSet: RuleSet): { changed: string[]; missing: Problem[] } {
  const changed: string[] = [];
  const missing: Problem[] = [];
  for (const rule of ruleSet.rules) {
    const { writes, problems } = planRule(root, rule, ruleSet.sourceDir);
    for (const [file, content] of writes) {
      NodeFS.writeFileSync(NodePath.join(root, file), content);
      changed.push(file);
    }
    missing.push(...problems);
  }
  return { changed, missing };
}

function unappliedRules(root: string, ruleSet: RuleSet): Problem[] {
  const problems: Problem[] = [];
  for (const rule of ruleSet.rules) {
    const plan = planRule(root, rule, ruleSet.sourceDir);
    for (const problem of plan.problems) {
      problems.push({ file: problem.file, message: `rule not applied: ${problem.message}` });
    }
    for (const file of plan.writes.keys()) {
      problems.push({ file, message: "rule not applied, run node fork/rebrand.ts" });
    }
  }
  return problems;
}

function* walk(root: string, dir = ""): Generator<string> {
  for (const entry of NodeFS.readdirSync(NodePath.join(root, dir), { withFileTypes: true })) {
    const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.includes(entry.name)) yield* walk(root, path);
    } else if (entry.isFile()) {
      yield path;
    }
  }
}

function scanBranding(root: string): Problem[] {
  const problems: Problem[] = [];
  for (const file of walk(root)) {
    if (isAllowedPath(file)) continue;
    const bytes = NodeFS.readFileSync(NodePath.join(root, file));
    const extension = NodePath.extname(file).toLowerCase();
    if (ICON_EXTENSIONS.includes(extension)) {
      const hash = NodeCrypto.createHash("sha256").update(bytes).digest("hex");
      const original = T3_ICON_HASHES[hash];
      if (original !== undefined) {
        problems.push({ file, message: `T3 icon file (same bytes as Upstream's ${original})` });
        continue;
      }
    }
    if (bytes.subarray(0, 8000).includes(0)) continue;
    const lines = bytes.toString("utf8").split("\n");
    for (const [index, line] of lines.entries()) {
      const pattern = BRANDING_PATTERNS.find((candidate) => isBrandingLine(file, line, candidate));
      if (pattern === undefined) continue;
      problems.push({ file: `${file}:${index + 1}`, message: `${pattern}: ${line.trim()}` });
    }
  }
  return problems;
}

function loadRuleSet(rulesFile: string | undefined): RuleSet {
  if (rulesFile === undefined) return { rules: RULES, sourceDir: import.meta.dirname };
  const path = NodePath.resolve(rulesFile);
  const rules = JSON.parse(NodeFS.readFileSync(path, "utf8")) as Rule[];
  return { rules, sourceDir: NodePath.dirname(path) };
}

function main(args: readonly string[]): number {
  const check = args.includes("--check");
  const rulesIndex = args.indexOf("--rules");
  const rulesFile = rulesIndex === -1 ? undefined : args[rulesIndex + 1];
  const positional = args.filter(
    (arg, index) =>
      arg !== "--check" &&
      (rulesIndex === -1 || (index !== rulesIndex && index !== rulesIndex + 1)),
  );
  if (
    (rulesIndex !== -1 && rulesFile === undefined) ||
    positional.length > 1 ||
    positional.some((arg) => arg.startsWith("-"))
  ) {
    console.error("usage: node fork/rebrand.ts [--check] [--rules <file.json>] [root]");
    return 2;
  }
  const root = NodePath.resolve(positional[0] ?? NodePath.join(import.meta.dirname, ".."));
  const ruleSet = loadRuleSet(rulesFile);

  if (check) {
    const problems = [...unappliedRules(root, ruleSet), ...scanBranding(root)];
    for (const problem of problems) console.log(`${problem.file}: ${problem.message}`);
    if (problems.length > 0) {
      console.error(`rebrand --check: ${problems.length} problem(s) with visible T3 branding`);
      return 1;
    }
    console.log("rebrand --check: no visible T3 branding left");
    return 0;
  }

  const { changed, missing } = applyRules(root, ruleSet);
  for (const file of changed) console.log(`rebranded ${file}`);
  for (const problem of missing) {
    console.error(`rebrand: TARGET NOT FOUND in ${problem.file}: ${problem.message}`);
  }
  if (missing.length > 0) {
    console.error(
      `rebrand: ${missing.length} rule(s) could not be applied; Upstream moved the text, update the rule in fork/rebrand.ts`,
    );
    return 1;
  }
  console.log(
    `rebrand: ${changed.length} file(s) changed, ${ruleSet.rules.length} rule(s) applied`,
  );
  return 0;
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
