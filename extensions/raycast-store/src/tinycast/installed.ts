import { Option, Schema } from "effect";
import type { StoreListing } from "../store/schema.ts";
import { listingKey } from "../store/listing.ts";

/** The fields of a `package.json` that identify an extension, its commands and its platforms. */
export const InstalledManifest = Schema.Struct({
  name: Schema.String,
  title: Schema.optional(Schema.String),
  author: Schema.optional(Schema.String),
  owner: Schema.optional(Schema.String),
  platforms: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))),
  commands: Schema.optional(
    Schema.Array(
      Schema.Struct({
        name: Schema.String,
        title: Schema.optional(Schema.String),
        mode: Schema.optional(Schema.String),
      }),
    ),
  ),
});
export type InstalledManifest = typeof InstalledManifest.Type;

/** `extension-versions.json`: the store commit Tinycast installed, per manifest name. */
export const TinycastVersions = Schema.Record(
  Schema.String,
  Schema.Struct({ commitSHA: Schema.optional(Schema.NullOr(Schema.String)) }),
);

/**
 * What this extension installed itself, per manifest name. `packageModifiedMs` is the installed
 * `package.json`'s modification time: once Tinycast or anything else replaces the folder, the time
 * no longer matches and the record stops speaking for it.
 */
export const OwnInstalls = Schema.Record(
  Schema.String,
  Schema.Struct({ commitSha: Schema.String, packageModifiedMs: Schema.Number }),
);
export type OwnInstalls = typeof OwnInstalls.Type;

export interface InstalledExtension {
  readonly manifest: InstalledManifest;
  readonly packageModifiedMs: number | undefined;
}

export interface InstalledIndex {
  readonly manifests: ReadonlyArray<InstalledManifest>;
  /** The store commit each installed extension came from, when anything recorded one. */
  readonly commits: Readonly<Record<string, string>>;
}

export const emptyIndex: InstalledIndex = { manifests: [], commits: {} };

/** Our own record wins while it still describes the folder on disk; Tinycast's otherwise. */
export const indexInstalled = (
  installed: ReadonlyArray<InstalledExtension>,
  tinycastVersions: typeof TinycastVersions.Type,
  ownInstalls: OwnInstalls,
): InstalledIndex => {
  const commits: Record<string, string> = {};
  for (const { manifest, packageModifiedMs } of installed) {
    const own = ownInstalls[manifest.name];
    const commit =
      own && own.packageModifiedMs === packageModifiedMs
        ? own.commitSha
        : tinycastVersions[manifest.name]?.commitSHA;
    if (commit) commits[manifest.name] = commit;
  }
  return { manifests: installed.map(({ manifest }) => manifest), commits };
};

export type InstallState =
  | { readonly _tag: "NotInstalled" }
  | { readonly _tag: "Installed"; readonly manifest: InstalledManifest }
  | { readonly _tag: "UpdateAvailable"; readonly manifest: InstalledManifest };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Tinycast keys installs by manifest name, and two store extensions can share one. The publishing
 * handle (`owner`, else `author`) tells them apart whenever the manifest names it.
 */
const findInstalled = (index: InstalledIndex, listing: StoreListing): Option.Option<InstalledManifest> => {
  const key = listingKey(listing);
  return Option.fromUndefinedOr(
    index.manifests.find((manifest) => {
      if (!same(manifest.name, key.name)) return false;
      const handle = manifest.owner ?? manifest.author;
      return handle === undefined || same(handle, key.handle);
    }),
  );
};

/** An update is only claimed when both commits are known: a folder install records none. */
export const installState = (index: InstalledIndex, listing: StoreListing): InstallState => {
  const installed = findInstalled(index, listing);
  if (Option.isNone(installed)) return { _tag: "NotInstalled" };
  const manifest = installed.value;
  const installedCommit = index.commits[manifest.name];
  if (installedCommit && listing.commitSha && installedCommit !== listing.commitSha) {
    return { _tag: "UpdateAvailable", manifest };
  }
  return { _tag: "Installed", manifest };
};

/** Tinycast's rule: a manifest without platforms predates them and is a macOS one. */
export const manifestSupportsMacOS = (manifest: InstalledManifest): boolean =>
  !manifest.platforms || manifest.platforms.some((platform) => same(platform, "macOS"));

/** Tinycast's folder name for an extension: npm-style scopes flattened to one path segment. */
export const installFolderName = (manifestName: string): string => manifestName.replaceAll("/", "-");
