import { Color, type Detail, Icon, Image } from "@raycast/api";
import { authorName, formatDownloadsFull, formatTimestamp } from "../store/listing.ts";
import type { StoreListing, StorePerson } from "../store/schema.ts";
import type { InstallState } from "../tinycast/installed.ts";

const avatar = (person: StorePerson): Image.ImageLike =>
  person.avatar ? { source: person.avatar, mask: Image.Mask.Circle } : Icon.PersonCircle;

const stateTag: Record<InstallState["_tag"], { readonly text: string; readonly color: Color }> = {
  NotInstalled: { text: "Not installed", color: Color.SecondaryText },
  Installed: { text: "Installed", color: Color.Green },
  UpdateAvailable: { text: "Update available", color: Color.Orange },
};

export const installTag = (state: InstallState) => stateTag[state._tag];

/**
 * The same sidebar in a result's preview pane and on the details page. Raycast gives each its own
 * component (`List.Item.Detail.Metadata`, `Detail.Metadata`) with one type, so the caller says which.
 */
export function ListingMetadata({
  kit: Metadata,
  listing,
  state,
}: {
  readonly kit: typeof Detail.Metadata;
  readonly listing: StoreListing;
  readonly state: InstallState;
}) {
  const owner = listing.owner && listing.owner.handle !== listing.author.handle ? listing.owner : undefined;
  const installs = formatDownloadsFull(listing.downloadCount);
  const updated = formatTimestamp(listing.updatedAt);
  const published = formatTimestamp(listing.createdAt);
  const commands = listing.commands?.length ?? 0;
  const tag = installTag(state);
  return (
    <Metadata>
      <Metadata.TagList title="Tinycast">
        <Metadata.TagList.Item text={tag.text} color={tag.color} />
      </Metadata.TagList>
      <Metadata.Label title="Author" text={authorName(listing)} icon={avatar(listing.author)} />
      {owner ? <Metadata.Label title="Publisher" text={owner.name} icon={avatar(owner)} /> : null}
      {installs ? <Metadata.Label title="Installs" text={installs} icon={Icon.Download} /> : null}
      <Metadata.Label title="Commands" text={String(commands)} icon={Icon.List} />
      {listing.categories && listing.categories.length > 0 ? (
        <Metadata.TagList title="Categories">
          {listing.categories.map((category) => (
            <Metadata.TagList.Item key={category} text={category} />
          ))}
        </Metadata.TagList>
      ) : null}
      {listing.platforms && listing.platforms.length > 0 ? (
        <Metadata.TagList title="Platforms">
          {listing.platforms.map((platform) => (
            <Metadata.TagList.Item key={platform} text={platform} />
          ))}
        </Metadata.TagList>
      ) : null}
      {updated ? <Metadata.Label title="Updated" text={updated} icon={Icon.Clock} /> : null}
      {published ? <Metadata.Label title="Published" text={published} icon={Icon.Calendar} /> : null}
      <Metadata.Separator />
      <Metadata.Link title="Raycast Store" target={listing.storeUrl} text="Open Store Page" />
      {listing.sourceUrl ? (
        <Metadata.Link title="Source Code" target={listing.sourceUrl} text="View on GitHub" />
      ) : null}
    </Metadata>
  );
}
