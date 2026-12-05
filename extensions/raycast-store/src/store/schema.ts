import { Schema } from "effect";

/**
 * The Raycast Store's API is unofficial: every field the extension does not
 * strictly need is optional, so a new or missing field never empties a page.
 */
const OptionalString = Schema.optional(Schema.NullOr(Schema.String));

const StorePerson = Schema.Struct({
  name: Schema.String,
  handle: Schema.String,
  avatar: OptionalString,
});
export type StorePerson = typeof StorePerson.Type;

const StoreCommand = Schema.Struct({
  name: Schema.String,
  title: Schema.String,
  subtitle: OptionalString,
  description: OptionalString,
  mode: OptionalString,
  disabledByDefault: Schema.optional(Schema.Boolean),
}).pipe(Schema.encodeKeys({ disabledByDefault: "disabled_by_default" }));
export type StoreCommand = typeof StoreCommand.Type;

const StoreTool = Schema.Struct({
  name: Schema.String,
  title: Schema.String,
  description: OptionalString,
});
export type StoreTool = typeof StoreTool.Type;

const listingFields = {
  id: Schema.String,
  name: Schema.String,
  title: Schema.String,
  description: Schema.optional(Schema.NullOr(Schema.String)),
  author: StorePerson,
  owner: Schema.optional(Schema.NullOr(StorePerson)),
  status: Schema.optional(Schema.NullOr(Schema.String)),
  storeUrl: Schema.String,
  downloadCount: Schema.optional(Schema.NullOr(Schema.Number)),
  commitSha: Schema.optional(Schema.NullOr(Schema.String)),
  categories: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))),
  platforms: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))),
  icons: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        light: OptionalString,
        dark: OptionalString,
      }),
    ),
  ),
  commands: Schema.optional(Schema.NullOr(Schema.Array(StoreCommand))),
  tools: Schema.optional(Schema.NullOr(Schema.Array(StoreTool))),
  createdAt: Schema.optional(Schema.NullOr(Schema.Number)),
  updatedAt: Schema.optional(Schema.NullOr(Schema.Number)),
  sourceUrl: OptionalString,
  readmeUrl: OptionalString,
  /** Signed and short-lived: fetch a fresh one from the lookup right before downloading. */
  downloadUrl: OptionalString,
  isNew: Schema.optional(Schema.NullOr(Schema.Boolean)),
};

const listingKeys = {
  storeUrl: "store_url",
  downloadCount: "download_count",
  commitSha: "commit_sha",
  createdAt: "created_at",
  updatedAt: "updated_at",
  sourceUrl: "source_url",
  readmeUrl: "readme_url",
  downloadUrl: "download_url",
  isNew: "is_new",
} as const;

/** One extension as the store's search and listing endpoints describe it. */
export const StoreListing = Schema.Struct(listingFields).pipe(Schema.encodeKeys(listingKeys));
export type StoreListing = typeof StoreListing.Type;

const ChangelogVersion = Schema.Struct({
  title: Schema.String,
  date: OptionalString,
  markdown: OptionalString,
});
export type ChangelogVersion = typeof ChangelogVersion.Type;

/** The single-extension lookup adds screenshots and the changelog to a listing. */
export const StoreExtension = Schema.Struct({
  ...listingFields,
  metadata: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))),
  changelog: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        versions: Schema.optional(Schema.NullOr(Schema.Array(ChangelogVersion))),
      }),
    ),
  ),
}).pipe(Schema.encodeKeys(listingKeys));
export type StoreExtension = typeof StoreExtension.Type;

/** Pages are decoded entry by entry, so one odd listing is dropped rather than failing them all. */
export const SearchPage = Schema.Struct({
  data: Schema.Array(Schema.Unknown),
  totalResults: Schema.optional(Schema.NullOr(Schema.Number)),
}).pipe(Schema.encodeKeys({ totalResults: "total_results" }));

export const ListingPage = Schema.Struct({
  data: Schema.Array(Schema.Unknown),
});
