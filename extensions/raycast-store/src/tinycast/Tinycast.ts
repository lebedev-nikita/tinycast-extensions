import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { environment, launchCommand, LaunchType } from "@raycast/api";
import { Context, Effect, Layer, Option, Schema } from "effect";
import {
  emptyIndex,
  indexInstalled,
  InstalledManifest,
  OwnInstalls,
  TinycastVersions,
  type InstalledExtension,
  type InstalledIndex,
} from "./installed.ts";
import { execute, installBundle, modifiedMs, TinycastError } from "./installer.ts";
import { tinycastPaths } from "./paths.ts";

const decodeManifest = Schema.decodeUnknownOption(Schema.fromJsonString(InstalledManifest));
const decodeVersions = Schema.decodeUnknownOption(Schema.fromJsonString(TinycastVersions));
const decodeOwnInstalls = Schema.decodeUnknownOption(Schema.fromJsonString(OwnInstalls));

const ownInstallsFile = join(environment.supportPath, "installs.json");

const readText = (path: string) => Effect.tryPromise(() => readFile(path, "utf8")).pipe(Effect.option);

const readOwnInstalls = readText(ownInstallsFile).pipe(
  Effect.map(Option.flatMap(decodeOwnInstalls)),
  Effect.map(Option.getOrElse((): OwnInstalls => ({}))),
);

/**
 * Through LaunchServices, not `open()`: Tinycast keeps an extension's own `tinycast://` links
 * in-process, where only command links run and every other one merely reopens the palette.
 */
const openUrl = (url: string) => execute("/usr/bin/open", [url], `Couldn't open ${url}`).pipe(Effect.asVoid);

export class Tinycast extends Context.Service<
  Tinycast,
  {
    /** Extensions installed in this Tinycast; empty when the command runs anywhere else. */
    readonly installed: Effect.Effect<InstalledIndex>;
    /** Installs a store bundle into Tinycast's extensions folder and remembers its commit. */
    install(
      archive: Uint8Array,
      commitSha: string | null | undefined,
    ): Effect.Effect<InstalledManifest, TinycastError>;
    /** Tinycast rescans its extensions when Settings › Extensions appears; nothing else asks it to. */
    readonly rescan: Effect.Effect<void, TinycastError>;
    runCommand(manifest: InstalledManifest, commandName: string): Effect.Effect<void, TinycastError>;
  }
>()("raycast-store/tinycast/Tinycast") {
  static readonly layer = Layer.sync(Tinycast, () => {
    const paths = tinycastPaths(environment.supportPath);
    // Installing needs the paths, so the scheme only falls back where nothing gets installed.
    const scheme = Option.match(paths, { onNone: () => "tinycast", onSome: (found) => found.scheme });

    const installed = Effect.gen(function* () {
      if (Option.isNone(paths)) return emptyIndex;
      const extensionsDirectory = join(paths.value.root, "extensions");
      const entries = yield* Effect.tryPromise(() => readdir(extensionsDirectory)).pipe(
        Effect.orElseSucceed((): ReadonlyArray<string> => []),
      );
      const found = yield* Effect.forEach(
        entries,
        (entry) => {
          const packageJson = join(extensionsDirectory, entry, "package.json");
          return Effect.all({
            manifest: readText(packageJson).pipe(Effect.map(Option.flatMap(decodeManifest))),
            packageModifiedMs: modifiedMs(packageJson).pipe(Effect.map(Option.getOrUndefined)),
          });
        },
        { concurrency: 8 },
      );
      const versions = yield* readText(join(paths.value.root, "extension-versions.json")).pipe(
        Effect.map(Option.flatMap(decodeVersions)),
        Effect.map(Option.getOrElse(() => ({}))),
      );
      const extensions: Array<InstalledExtension> = found.flatMap(({ manifest, packageModifiedMs }) =>
        Option.isSome(manifest) ? [{ manifest: manifest.value, packageModifiedMs }] : [],
      );
      return indexInstalled(extensions, versions, yield* readOwnInstalls);
    }).pipe(Effect.withSpan("Tinycast.installed"));

    const install = Effect.fn("Tinycast.install")(function* (
      archive: Uint8Array,
      commitSha: string | null | undefined,
    ) {
      if (Option.isNone(paths)) {
        return yield* new TinycastError({
          message: "Run this command in Tinycast to install extensions",
          cause: null,
        });
      }
      const { manifest, packageJson } = yield* installBundle(join(paths.value.root, "extensions"), archive);
      const packageModifiedMs = yield* modifiedMs(packageJson);
      if (commitSha && Option.isSome(packageModifiedMs)) {
        const own = yield* readOwnInstalls;
        const next: OwnInstalls = {
          ...own,
          [manifest.name]: { commitSha, packageModifiedMs: packageModifiedMs.value },
        };
        // Losing this only costs the "Update" badge, so a failed write never fails the install.
        yield* Effect.tryPromise(async () => {
          await mkdir(dirname(ownInstallsFile), { recursive: true });
          await writeFile(ownInstallsFile, JSON.stringify(next));
        }).pipe(Effect.ignore);
      }
      return manifest;
    });

    // Away and back, so the pane appears again even when Settings already shows it.
    const rescan = Effect.gen(function* () {
      yield* openUrl(`${scheme}://settings/general`);
      yield* Effect.sleep("400 millis");
      yield* openUrl(`${scheme}://settings/extensions`);
    }).pipe(Effect.withSpan("Tinycast.rescan"));

    const runCommand = Effect.fn("Tinycast.runCommand")(function* (
      manifest: InstalledManifest,
      commandName: string,
    ) {
      yield* Effect.tryPromise({
        try: () =>
          launchCommand({
            name: commandName,
            extensionName: manifest.name,
            ownerOrAuthorName: manifest.owner ?? manifest.author ?? "",
            type: LaunchType.UserInitiated,
          }),
        catch: (cause) => new TinycastError({ message: `Couldn't run ${commandName}`, cause }),
      });
    });

    return Tinycast.of({ installed, install, rescan, runCommand });
  });
}
