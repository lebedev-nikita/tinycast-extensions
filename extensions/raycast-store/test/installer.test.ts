import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, assert, beforeEach, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { installBundle } from "../src/tinycast/installer.ts";

let scratch: string;

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "raycast-store-test-"));
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** Zips a folder the way the store serves bundles: wrapped in a directory of its own. */
const storeZip = (files: Record<string, string>, manifest: object) => {
  const folder = join(scratch, "source", "extension");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), JSON.stringify(manifest));
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(join(folder, path, ".."), { recursive: true });
    writeFileSync(join(folder, path), contents);
  }
  const zip = join(scratch, "bundle.zip");
  execFileSync("/usr/bin/ditto", ["-c", "-k", "--keepParent", folder, zip]);
  return new Uint8Array(readFileSync(zip));
};

const manifest = {
  name: "color-casket",
  title: "Color Casket",
  commands: [
    { name: "pick-color", title: "Pick Color", mode: "no-view" },
    { name: "render-color", title: "Render Color", mode: "view" },
    { name: "unbuilt", title: "Unbuilt", mode: "view" },
  ],
};

describe("installBundle", () => {
  it.effect("keeps the manifest, built commands, assets and node_modules, and nothing else", () =>
    Effect.gen(function* () {
      const archive = storeZip(
        {
          "pick-color.js": "module.exports = 1;",
          "pick-color.js.map": "{}",
          "render-color.js": "module.exports = 2;",
          "assets/icon.png": "png",
          "assets/helper": "#!/bin/sh",
          "node_modules/dep/index.js": "module.exports = 3;",
          "README.md": "# Color Casket",
        },
        manifest,
      );
      const extensions = join(scratch, "extensions");
      const result = yield* installBundle(extensions, archive);
      assert.strictEqual(result.manifest.name, "color-casket");
      const installed = join(extensions, "color-casket");
      assert.deepStrictEqual(readdirSync(installed).sort(), [
        "assets",
        "node_modules",
        "package.json",
        "pick-color.js",
        "render-color.js",
      ]);
      assert.isTrue(existsSync(join(installed, "node_modules", "dep", "index.js")));
      assert.strictEqual(result.packageJson, join(installed, "package.json"));
    }),
  );

  it.effect("replaces an earlier install and leaves no temporary folder behind", () =>
    Effect.gen(function* () {
      const extensions = join(scratch, "extensions");
      mkdirSync(join(extensions, "color-casket"), { recursive: true });
      writeFileSync(join(extensions, "color-casket", "stale.js"), "");
      const before = readdirSync(tmpdir()).filter(
        (name) => name.startsWith("raycast-store-") && !name.includes("test"),
      );
      yield* installBundle(extensions, storeZip({ "pick-color.js": "" }, manifest));
      assert.isFalse(existsSync(join(extensions, "color-casket", "stale.js")));
      assert.isTrue(statSync(join(extensions, "color-casket", "pick-color.js")).isFile());
      const after = readdirSync(tmpdir()).filter(
        (name) => name.startsWith("raycast-store-") && !name.includes("test"),
      );
      assert.deepStrictEqual(after, before);
    }),
  );

  it.effect("refuses an extension that doesn't run on macOS", () =>
    Effect.gen(function* () {
      const archive = storeZip({ "pick-color.js": "" }, { ...manifest, platforms: ["Windows"] });
      const error = yield* Effect.flip(installBundle(join(scratch, "extensions"), archive));
      assert.strictEqual(error.message, "Color Casket doesn't support macOS");
      assert.isFalse(existsSync(join(scratch, "extensions", "color-casket")));
    }),
  );

  it.effect("refuses a bundle without built commands", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(installBundle(join(scratch, "extensions"), storeZip({}, manifest)));
      assert.strictEqual(error.message, "Color Casket has no built commands");
    }),
  );

  it.effect("refuses something that isn't an extension", () =>
    Effect.gen(function* () {
      const folder = join(scratch, "junk");
      mkdirSync(folder);
      writeFileSync(join(folder, "notes.txt"), "");
      const zip = join(scratch, "junk.zip");
      execFileSync("/usr/bin/ditto", ["-c", "-k", "--keepParent", folder, zip]);
      const error = yield* Effect.flip(
        installBundle(join(scratch, "extensions"), new Uint8Array(readFileSync(zip))),
      );
      assert.strictEqual(error.message, "The download isn't a Raycast extension");
    }),
  );
});
