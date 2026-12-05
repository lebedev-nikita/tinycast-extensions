import { Effect } from "effect";
import { listingKey } from "./store/listing.ts";
import { RaycastStore } from "./store/RaycastStore.ts";
import type { StoreListing } from "./store/schema.ts";
import { Tinycast } from "./tinycast/Tinycast.ts";

/**
 * Installs the store's prebuilt bundle into Tinycast and returns the installed title. The listing's
 * download link is signed and short-lived, so a fresh lookup supplies it, along with the commit the
 * install records.
 */
export const installListing = Effect.fn("installListing")(function* (listing: StoreListing) {
  const tinycast = yield* Tinycast;
  const store = yield* RaycastStore;
  const extension = yield* store.extension(listingKey(listing));
  const archive = yield* store.bundle(extension);
  const manifest = yield* tinycast.install(archive, extension.commitSha);
  yield* tinycast.rescan;
  return manifest.title ?? extension.title;
});
