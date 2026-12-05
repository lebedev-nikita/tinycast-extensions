import { Icon, Image, List } from "@raycast/api";
import { authorName, formatDownloads, formatDownloadsFull, iconSource } from "../store/listing.ts";
import { previewMarkdown } from "../store/markdown.ts";
import type { StoreListing } from "../store/schema.ts";
import type { InstallState } from "../tinycast/installed.ts";
import { ExtensionDetail } from "./ExtensionDetail.tsx";
import { ListingActions } from "./ListingActions.tsx";
import { installTag, ListingMetadata } from "./ListingMetadata.tsx";

const stateAccessory = (state: InstallState): List.Item.Accessory | undefined => {
  if (state._tag === "NotInstalled") return undefined;
  const tag = installTag(state);
  return {
    tag: { value: state._tag === "Installed" ? "Installed" : "Update", color: tag.color },
    tooltip: tag.text,
  };
};

export function ListingItem({
  listing,
  state,
  showingPreview,
  onTogglePreview,
  onRefresh,
}: {
  readonly listing: StoreListing;
  readonly state: InstallState;
  readonly showingPreview: boolean;
  readonly onTogglePreview: () => void;
  readonly onRefresh: () => void;
}) {
  const icon = iconSource(listing);
  const downloads = formatDownloads(listing.downloadCount);
  const author = listing.author;
  const accessories: Array<List.Item.Accessory> = [];
  const installed = stateAccessory(state);
  if (installed) accessories.push(installed);
  // The preview pane already says who made it and how popular it is; the row keeps its title room.
  if (!showingPreview) {
    if (downloads) {
      accessories.push({
        text: downloads,
        icon: Icon.Download,
        tooltip: `${formatDownloadsFull(listing.downloadCount)} installs`,
      });
    }
    accessories.push({
      icon: author.avatar ? { source: author.avatar, mask: Image.Mask.Circle } : Icon.PersonCircle,
      tooltip: `by ${authorName(listing)}`,
    });
  }
  return (
    <List.Item
      id={listing.id}
      icon={icon ? { source: icon } : Icon.Box}
      title={listing.title}
      subtitle={showingPreview ? undefined : (listing.description ?? undefined)}
      accessories={accessories}
      detail={
        showingPreview ? (
          <List.Item.Detail
            markdown={previewMarkdown(listing)}
            metadata={<ListingMetadata kit={List.Item.Detail.Metadata} listing={listing} state={state} />}
          />
        ) : undefined
      }
      actions={
        <ListingActions
          listing={listing}
          state={state}
          details={<ExtensionDetail listing={listing} state={state} onRefresh={onRefresh} />}
          onTogglePreview={onTogglePreview}
          onRefresh={onRefresh}
        />
      }
    />
  );
}
