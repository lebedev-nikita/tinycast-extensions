import { Detail } from "@raycast/api";
import { listingKey } from "../store/listing.ts";
import { detailMarkdown } from "../store/markdown.ts";
import type { StoreListing } from "../store/schema.ts";
import type { InstallState } from "../tinycast/installed.ts";
import { useReadme, useStoreExtension } from "./hooks.ts";
import { ListingActions } from "./ListingActions.tsx";
import { ListingMetadata } from "./ListingMetadata.tsx";

/** The store page: screenshots and changelog come from a lookup, the README from GitHub. */
export function ExtensionDetail({
  listing,
  state,
  onRefresh,
}: {
  readonly listing: StoreListing;
  readonly state: InstallState;
  readonly onRefresh: () => void;
}) {
  const extension = useStoreExtension(listingKey(listing));
  const readme = useReadme(listing.readmeUrl);
  const current = extension.data ?? listing;
  return (
    <Detail
      navigationTitle={listing.title}
      isLoading={extension.isLoading || readme.isLoading}
      markdown={detailMarkdown(listing, extension.data, readme.data)}
      metadata={<ListingMetadata kit={Detail.Metadata} listing={current} state={state} />}
      actions={
        <ListingActions
          listing={current}
          state={state}
          onRefresh={() => {
            extension.revalidate();
            readme.revalidate();
            onRefresh();
          }}
        />
      }
    />
  );
}
