import { useState } from "react";
import { List, type LaunchProps } from "@raycast/api";
import { useCachedState } from "@raycast/utils";
import { useInstalled, useStoreSearch } from "./ui/hooks.ts";
import { StoreResults } from "./ui/StoreResults.tsx";

export default function SearchStore(props: LaunchProps) {
  const [searchText, setSearchText] = useState(props.fallbackText ?? "");
  const [showingPreview, setShowingPreview] = useCachedState("show-preview", false);
  const query = searchText.trim();
  const results = useStoreSearch(query);
  const installed = useInstalled();

  return (
    <List
      isLoading={results.isLoading}
      isShowingDetail={showingPreview && results.data.listings.length > 0}
      searchBarPlaceholder="Search Raycast Store…"
      onSearchTextChange={setSearchText}
      throttle
    >
      <StoreResults
        query={query}
        isLoading={results.isLoading}
        results={results.data}
        installed={installed.data}
        showingPreview={showingPreview}
        onTogglePreview={() => setShowingPreview((showing) => !showing)}
        onRefresh={() => {
          results.revalidate();
          installed.revalidate();
        }}
      />
    </List>
  );
}
