import { Context, Effect, Layer, Option, Schedule, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { isInstallable, rawGitHubUrl, resolveReadme, simplifyHtml, type ListingKey } from "./listing.ts";
import { ListingPage, SearchPage, StoreExtension, StoreListing } from "./schema.ts";

class StoreRequestError extends Schema.TaggedError<StoreRequestError>()("StoreRequestError", {
  message: Schema.String,
  cause: Schema.Defect(),
}) {}

export interface SearchResults {
  readonly listings: ReadonlyArray<StoreListing>;
  /** The store's own count, which includes listings this Mac cannot install. */
  readonly total: number;
}

/** The store answers at most this many results to a search, and this many popular listings. */
const SEARCH_PAGE_SIZE = 50;
const POPULAR_PAGE_SIZE = 100;

export class RaycastStore extends Context.Service<
  RaycastStore,
  {
    /** Ranked the way raycast.com ranks them, macOS listings only. */
    search(query: string): Effect.Effect<SearchResults, StoreRequestError>;
    /** The store's front page order, for an empty query. */
    readonly popular: Effect.Effect<ReadonlyArray<StoreListing>, StoreRequestError>;
    /** Adds screenshots and the changelog to what a listing already says. */
    extension(key: ListingKey): Effect.Effect<StoreExtension, StoreRequestError>;
    /** The README, with images resolved and HTML reduced to what markdown draws; `None` if absent. */
    readme(readmeUrl: string): Effect.Effect<Option.Option<string>, StoreRequestError>;
    /** The prebuilt zip the store serves for a lookup's listing, exactly what Raycast installs. */
    bundle(extension: StoreExtension): Effect.Effect<Uint8Array, StoreRequestError>;
  }
>()("raycast-store/store/RaycastStore") {
  /** Needs an `HttpClient`; tests provide their own. */
  static readonly layerWithoutHttp = Layer.effect(
    RaycastStore,
    Effect.gen(function* () {
      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.retryTransient({ schedule: Schedule.exponential("200 millis"), times: 2 }),
      );
      const store = client.pipe(
        HttpClient.filterStatusOk,
        HttpClient.mapRequest(HttpClientRequest.prependUrl("https://www.raycast.com")),
        HttpClient.mapRequest(HttpClientRequest.acceptJson),
      );

      const failWith = (message: string) => (cause: unknown) => new StoreRequestError({ message, cause });

      /** Entry by entry, so one listing in a shape this version doesn't know is skipped, not fatal. */
      const decodeListings = (entries: ReadonlyArray<unknown>) =>
        entries.flatMap((entry) => {
          const listing = Schema.decodeUnknownOption(StoreListing)(entry);
          return Option.isSome(listing) && isInstallable(listing.value) ? [listing.value] : [];
        });

      const search = Effect.fn("RaycastStore.search")(function* (query: string) {
        const page = yield* store
          .get("/frontend_api/extensions/search", {
            // `platform` is case-sensitive: any other spelling returns only platform-less listings.
            urlParams: { q: query, page: "1", per_page: String(SEARCH_PAGE_SIZE), platform: "macOS" },
          })
          .pipe(
            Effect.flatMap(HttpClientResponse.schemaBodyJson(SearchPage)),
            Effect.mapError(failWith("The Raycast Store search failed")),
          );
        return { listings: decodeListings(page.data), total: page.totalResults ?? page.data.length };
      });

      const popular = store
        .get("/api/v1/store_listings", {
          urlParams: { page: "1", per_page: String(POPULAR_PAGE_SIZE) },
        })
        .pipe(
          Effect.flatMap(HttpClientResponse.schemaBodyJson(ListingPage)),
          Effect.map((page) => decodeListings(page.data)),
          Effect.mapError(failWith("Couldn't load popular extensions")),
          Effect.withSpan("RaycastStore.popular"),
        );

      const extension = Effect.fn("RaycastStore.extension")(function* (key: ListingKey) {
        return yield* store
          .get(`/api/v1/extensions/${encodeURIComponent(key.handle)}/${encodeURIComponent(key.name)}`)
          .pipe(
            Effect.flatMap(HttpClientResponse.schemaBodyJson(StoreExtension)),
            Effect.mapError(failWith(`Couldn't load ${key.handle}/${key.name}`)),
          );
      });

      const readme = Effect.fn("RaycastStore.readme")(function* (readmeUrl: string) {
        const raw = rawGitHubUrl(readmeUrl);
        if (raw === undefined) return Option.none<string>();
        const response = yield* client
          .pipe(HttpClient.filterStatus((status) => (status >= 200 && status < 300) || status === 404))
          .get(raw)
          .pipe(Effect.mapError(failWith("Couldn't load the README")));
        if (response.status === 404) return Option.none<string>();
        const markdown = yield* response.text.pipe(Effect.mapError(failWith("Couldn't read the README")));
        return Option.some(simplifyHtml(resolveReadme(markdown, raw)));
      });

      const bundle = Effect.fn("RaycastStore.bundle")(function* (extension: StoreExtension) {
        if (!extension.downloadUrl) {
          return yield* new StoreRequestError({
            message: `The Raycast Store has no download for ${extension.title}`,
            cause: null,
          });
        }
        const response = yield* client
          .pipe(HttpClient.filterStatusOk)
          .get(extension.downloadUrl)
          .pipe(Effect.mapError(failWith(`Couldn't download ${extension.title}`)));
        const bytes = yield* response.arrayBuffer.pipe(
          Effect.mapError(failWith(`Couldn't download ${extension.title}`)),
        );
        return new Uint8Array(bytes);
      });

      return RaycastStore.of({ search, popular, extension, readme, bundle });
    }),
  );

  static readonly layer = RaycastStore.layerWithoutHttp.pipe(Layer.provide(FetchHttpClient.layer));
}
