import { Action, ActionPanel, Detail } from "@raycast/api";
import { listingKey } from "../store/listing.ts";
import { changelogMarkdown } from "../store/markdown.ts";
import type { StoreListing } from "../store/schema.ts";
import { useStoreExtension } from "./hooks.ts";

export function Changelog({ listing }: { readonly listing: StoreListing }) {
  const { data, isLoading } = useStoreExtension(listingKey(listing));
  const versions = data?.changelog?.versions ?? [];
  return (
    <Detail
      navigationTitle={`${listing.title} Changelog`}
      isLoading={isLoading}
      markdown={data || !isLoading ? changelogMarkdown(listing.title, versions) : ""}
      actions={
        <ActionPanel>
          <Action.OpenInBrowser title="Open in Raycast Store" url={listing.storeUrl} />
        </ActionPanel>
      }
    />
  );
}
