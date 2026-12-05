import { useRef } from "react";
import { useCachedPromise } from "@raycast/utils";
import { Effect, Option } from "effect";
import { run } from "../runtime.ts";
import type { ListingKey } from "../store/listing.ts";
import { RaycastStore, type SearchResults } from "../store/RaycastStore.ts";
import type { StoreExtension } from "../store/schema.ts";
import { emptyIndex } from "../tinycast/installed.ts";
import { Tinycast } from "../tinycast/Tinycast.ts";

const noResults: SearchResults = { listings: [], total: 0 };

/** Store search for a query, the popular listings for an empty one. A newer query aborts the last. */
export const useStoreSearch = (query: string) => {
  const abortable = useRef<AbortController | null>(null);
  return useCachedPromise(
    (text: string) =>
      run(
        RaycastStore.use((store) =>
          text.length > 0
            ? store.search(text)
            : store.popular.pipe(Effect.map((listings) => ({ listings, total: listings.length }))),
        ),
        abortable.current?.signal,
      ),
    [query.trim()],
    {
      abortable,
      keepPreviousData: true,
      initialData: noResults,
      failureToastOptions: { title: "Couldn't reach the Raycast Store" },
    },
  );
};

export const useInstalled = () =>
  useCachedPromise(() => run(Tinycast.use((tinycast) => tinycast.installed)), [], {
    initialData: emptyIndex,
  });

export const useStoreExtension = (key: ListingKey) =>
  useCachedPromise(
    (handle: string, name: string): Promise<StoreExtension> =>
      run(RaycastStore.use((store) => store.extension({ handle, name }))),
    [key.handle, key.name],
    { failureToastOptions: { title: "Couldn't load the extension's details" } },
  );

/** `undefined` until it arrives, and while the extension has no README. */
export const useReadme = (readmeUrl: string | null | undefined) =>
  useCachedPromise(
    (url: string) =>
      run(RaycastStore.use((store) => store.readme(url).pipe(Effect.map(Option.getOrUndefined)))),
    [readmeUrl ?? ""],
    { execute: Boolean(readmeUrl), failureToastOptions: { title: "Couldn't load the README" } },
  );
