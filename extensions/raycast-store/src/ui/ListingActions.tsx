import type { ReactElement } from "react";
import { Action, ActionPanel, Icon, type Keyboard, showToast, Toast } from "@raycast/api";
import { showFailureToast } from "@raycast/utils";
import { run } from "../runtime.ts";
import { installListing } from "../installListing.ts";
import type { StoreListing } from "../store/schema.ts";
import type { InstalledManifest, InstallState } from "../tinycast/installed.ts";
import { Tinycast } from "../tinycast/Tinycast.ts";
import { Changelog } from "./Changelog.tsx";

const installTitles: Record<InstallState["_tag"], string> = {
  NotInstalled: "Install in Tinycast",
  Installed: "Reinstall in Tinycast",
  UpdateAvailable: "Update in Tinycast",
};

const install = async (listing: StoreListing, onInstalled: () => void) => {
  const toast = await showToast({ style: Toast.Style.Animated, title: `Installing ${listing.title}…` });
  try {
    const title = await run(installListing(listing));
    toast.style = Toast.Style.Success;
    toast.title = `Installed ${title}`;
    onInstalled();
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = `Couldn't install ${listing.title}`;
    toast.message = error instanceof Error ? error.message : String(error);
  }
};

function InstallAction({
  listing,
  state,
  shortcut,
  onInstalled,
}: {
  readonly listing: StoreListing;
  readonly state: InstallState;
  readonly shortcut?: Keyboard.Shortcut;
  readonly onInstalled: () => void;
}) {
  return (
    <Action
      title={installTitles[state._tag]}
      icon={state._tag === "UpdateAvailable" ? Icon.ArrowClockwise : Icon.Download}
      shortcut={shortcut}
      onAction={() => install(listing, onInstalled)}
    />
  );
}

/** Commands a launch can open: a menu-bar command only lives in the menu bar. */
const launchable = (manifest: InstalledManifest) =>
  (manifest.commands ?? []).filter((command) => command.mode !== "menu-bar");

function OpenCommandActions({ manifest }: { readonly manifest: InstalledManifest }) {
  const commands = launchable(manifest);
  const open = (name: string) =>
    run(Tinycast.use((tinycast) => tinycast.runCommand(manifest, name))).catch((error: unknown) =>
      showFailureToast(error, { title: "Couldn't run the command" }),
    );
  const [only] = commands;
  if (commands.length === 1 && only) {
    return (
      <Action
        title={`Open ${only.title ?? only.name}`}
        icon={Icon.ArrowRightCircle}
        onAction={() => open(only.name)}
      />
    );
  }
  if (commands.length === 0) return null;
  return (
    <ActionPanel.Submenu title="Open Command" icon={Icon.ArrowRightCircle}>
      {commands.map((command) => (
        <Action
          key={command.name}
          title={command.title ?? command.name}
          onAction={() => open(command.name)}
        />
      ))}
    </ActionPanel.Submenu>
  );
}

/**
 * Both screens share the panel. On a result, ↵ reads more and ⌘↵ installs; on the details page,
 * where the reading is done, installing comes first.
 */
export function ListingActions({
  listing,
  state,
  details,
  onTogglePreview,
  onRefresh,
}: {
  readonly listing: StoreListing;
  readonly state: InstallState;
  /** The page ↵ pushes from a result; absent on that page itself. */
  readonly details?: ReactElement;
  readonly onTogglePreview?: () => void;
  readonly onRefresh: () => void;
}) {
  // Tinycast binds no implicit ⌘↵ to a second action, so the shortcut is stated where install isn't first.
  const install = (
    <InstallAction
      listing={listing}
      state={state}
      shortcut={details ? { modifiers: ["cmd"], key: "return" } : undefined}
      onInstalled={onRefresh}
    />
  );
  return (
    <ActionPanel title={listing.title}>
      <ActionPanel.Section>
        {details ? <Action.Push title="Show Details" icon={Icon.Document} target={details} /> : null}
        {install}
        {state._tag === "NotInstalled" ? null : <OpenCommandActions manifest={state.manifest} />}
        {onTogglePreview ? (
          <Action
            title="Toggle Preview"
            icon={Icon.AppWindowSidebarRight}
            shortcut={{ modifiers: ["cmd"], key: "y" }}
            onAction={onTogglePreview}
          />
        ) : null}
      </ActionPanel.Section>
      <ActionPanel.Section>
        <Action.Push
          title="Show Changelog"
          icon={Icon.BulletPoints}
          shortcut={{ modifiers: ["cmd", "shift"], key: "l" }}
          target={<Changelog listing={listing} />}
        />
        <Action.OpenInBrowser
          title="Open in Raycast Store"
          url={listing.storeUrl}
          shortcut={{ modifiers: ["cmd"], key: "o" }}
        />
        {listing.sourceUrl ? (
          <Action.OpenInBrowser
            title="View Source Code"
            icon={Icon.Code}
            url={listing.sourceUrl}
            shortcut={{ modifiers: ["cmd", "shift"], key: "o" }}
          />
        ) : null}
      </ActionPanel.Section>
      <ActionPanel.Section>
        <Action.CopyToClipboard
          title="Copy Store Link"
          content={listing.storeUrl}
          shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
        />
        <Action
          title="Refresh"
          icon={Icon.ArrowClockwise}
          shortcut={{ modifiers: ["cmd"], key: "r" }}
          onAction={onRefresh}
        />
      </ActionPanel.Section>
    </ActionPanel>
  );
}
