import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Option, Schema } from "effect";
import { installFolderName, InstalledManifest, manifestSupportsMacOS } from "./installed.ts";

export class TinycastError extends Schema.TaggedError<TinycastError>()("TinycastError", {
  message: Schema.String,
  cause: Schema.Defect(),
}) {}

const attempt = <A>(message: string, run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: (cause) => new TinycastError({ message, cause }) });

export const execute = (file: string, args: ReadonlyArray<string>, message: string) =>
  Effect.callback<string, TinycastError>((resume) => {
    execFile(file, [...args], (error, stdout, stderr) => {
      resume(
        error
          ? Effect.fail(new TinycastError({ message, cause: String(stderr) || error }))
          : Effect.succeed(String(stdout)),
      );
    });
  });

export const modifiedMs = (path: string) =>
  Effect.tryPromise(() => stat(path)).pipe(
    Effect.map((stats) => stats.mtimeMs),
    Effect.option,
  );

const exists = (path: string) => modifiedMs(path).pipe(Effect.map(Option.isSome));

const decodeManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(InstalledManifest));

/** The store's zip wraps the extension in a folder; a local build may not. Accept either. */
const manifestRoot = Effect.fnUntraced(function* (expanded: string) {
  if (yield* exists(join(expanded, "package.json"))) return expanded;
  const children = yield* attempt("Couldn't read the download", () => readdir(expanded));
  for (const child of children.filter((name) => !name.startsWith(".") && name !== "__MACOSX")) {
    if (yield* exists(join(expanded, child, "package.json"))) return join(expanded, child);
  }
  return yield* new TinycastError({ message: "The download isn't a Raycast extension", cause: null });
});

/**
 * Installs a store bundle the way Tinycast's own installer does (`ExtensionCatalog.install`): only
 * the manifest, the built commands, `assets/` and bundled `node_modules/` are kept, staged outside
 * Tinycast's folder and moved in at once, so a scan never sees half an extension. Preferences and
 * storage live elsewhere, so a reinstall keeps them.
 */
export const installBundle = Effect.fn("installBundle")(function* (
  extensionsDirectory: string,
  archive: Uint8Array,
) {
  return yield* Effect.acquireUseRelease(
    attempt("Couldn't create a temporary folder", () => mkdtemp(join(tmpdir(), "raycast-store-"))),
    (workspace) =>
      Effect.gen(function* () {
        const zip = join(workspace, "extension.zip");
        yield* attempt("Couldn't save the download", () => writeFile(zip, archive));
        const expanded = join(workspace, "expanded");
        // `ditto` ships with macOS and unpacks the store's zips; Tinycast uses it too.
        yield* execute("/usr/bin/ditto", ["-x", "-k", zip, expanded], "Couldn't unpack the download");
        const root = yield* manifestRoot(expanded);
        const manifest = yield* attempt("The extension has no readable package.json", () =>
          readFile(join(root, "package.json"), "utf8"),
        ).pipe(
          Effect.flatMap(decodeManifest),
          Effect.mapError(
            (cause) => new TinycastError({ message: "The extension's package.json is invalid", cause }),
          ),
        );
        const title = manifest.title ?? manifest.name;
        if (!manifestSupportsMacOS(manifest)) {
          return yield* new TinycastError({ message: `${title} doesn't support macOS`, cause: null });
        }
        const built = yield* Effect.filter(manifest.commands ?? [], (command) =>
          exists(join(root, `${command.name}.js`)),
        );
        if (built.length === 0) {
          return yield* new TinycastError({ message: `${title} has no built commands`, cause: null });
        }

        const staged = join(workspace, "staged");
        yield* attempt("Couldn't prepare the install", () => mkdir(staged));
        for (const file of ["package.json", ...built.map((command) => `${command.name}.js`)]) {
          yield* attempt(`Couldn't copy ${file}`, () => copyFile(join(root, file), join(staged, file)));
        }
        for (const folder of ["assets", "node_modules"]) {
          if (yield* exists(join(root, folder))) {
            yield* execute(
              "/usr/bin/ditto",
              [join(root, folder), join(staged, folder)],
              `Couldn't copy ${folder}`,
            );
          }
        }

        const destination = join(extensionsDirectory, installFolderName(manifest.name));
        yield* attempt("Couldn't create Tinycast's extensions folder", () =>
          mkdir(extensionsDirectory, { recursive: true }),
        );
        yield* attempt("Couldn't replace the installed copy", () =>
          rm(destination, { recursive: true, force: true }),
        );
        // A rename is instant; a temporary folder on another volume falls back to a copy.
        yield* attempt("", () => rename(staged, destination)).pipe(
          Effect.catch(() =>
            execute("/usr/bin/ditto", [staged, destination], "Couldn't move the extension into place"),
          ),
        );
        return { manifest, packageJson: join(destination, "package.json") };
      }),
    (workspace) =>
      Effect.promise(() => rm(workspace, { recursive: true, force: true }).catch(() => undefined)),
  );
});
