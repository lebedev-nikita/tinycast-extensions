import { Action, ActionPanel, Icon, List } from "@raycast/api";
import type { SearchResults } from "../store/RaycastStore.ts";
import { installState, type InstalledIndex } from "../tinycast/installed.ts";
import { ListingItem } from "./ListingItem.tsx";

const resultsSubtitle = (shown: number, total: number) =>
  total > shown ? `${shown} of ${total.toLocaleString("en")}` : String(shown);

function EmptyResults({ query, isLoading }: { readonly query: string; readonly isLoading: boolean }) {
  if (isLoading) return <List.EmptyView icon={Icon.MagnifyingGlass} title="Searching the Raycast Store…" />;
  return (
    <List.EmptyView
      icon={Icon.MagnifyingGlass}
      title={query ? `Nothing matches “${query}”` : "No extensions"}
      description="Try another name, or what the extension should do."
      actions={
        <ActionPanel>
          <Action.OpenInBrowser title="Open Raycast Store" url="https://www.raycast.com/store" />
        </ActionPanel>
      }
    />
  );
}

/** The popular listings for an empty query, the store's ranking for any other. */
export function StoreResults({
  query,
  isLoading,
  results,
  installed,
  showingPreview,
  onTogglePreview,
  onRefresh,
}: {
  readonly query: string;
  readonly isLoading: boolean;
  readonly results: SearchResults;
  readonly installed: InstalledIndex;
  readonly showingPreview: boolean;
  readonly onTogglePreview: () => void;
  readonly onRefresh: () => void;
}) {
  return (
    <>
      <EmptyResults query={query} isLoading={isLoading} />
      <List.Section
        title={query ? "Results" : "Popular"}
        subtitle={resultsSubtitle(results.listings.length, results.total)}
      >
        {results.listings.map((listing) => (
          <ListingItem
            key={listing.id}
            listing={listing}
            state={installState(installed, listing)}
            showingPreview={showingPreview}
            onTogglePreview={onTogglePreview}
            onRefresh={onRefresh}
          />
        ))}
      </List.Section>
    </>
  );
}
