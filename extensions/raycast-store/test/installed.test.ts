import { describe, expect, it } from "@effect/vitest";
import type { StoreListing } from "../src/store/schema.ts";
import { indexInstalled, installState, type InstalledIndex } from "../src/tinycast/installed.ts";
import { tinycastPaths } from "../src/tinycast/paths.ts";
import { Option } from "effect";

const github: StoreListing = {
  id: "1",
  name: "github",
  title: "GitHub",
  author: { name: "Thomas", handle: "thomaslombart" },
  owner: { name: "Raycast", handle: "raycast" },
  storeUrl: "https://www.raycast.com/raycast/github",
  commitSha: "new",
};

const index = (manifest: InstalledIndex["manifests"][number], commit?: string): InstalledIndex => ({
  manifests: [manifest],
  commits: commit ? { [manifest.name]: commit } : {},
});

describe("installState", () => {
  it("is not installed when no manifest matches", () => {
    expect(installState({ manifests: [], commits: {} }, github)._tag).toBe("NotInstalled");
  });

  it("matches by name and the publishing handle", () => {
    expect(
      installState(index({ name: "github", owner: "raycast", author: "thomaslombart" }), github)._tag,
    ).toBe("Installed");
    expect(installState(index({ name: "github", author: "someone-else" }), github)._tag).toBe("NotInstalled");
    expect(installState(index({ name: "GitHub" }), github)._tag).toBe("Installed");
  });

  it("offers an update only when both commits are known and differ", () => {
    const manifest = { name: "github", owner: "raycast" };
    expect(installState(index(manifest, "old"), github)._tag).toBe("UpdateAvailable");
    expect(installState(index(manifest, "new"), github)._tag).toBe("Installed");
    expect(installState(index(manifest), github)._tag).toBe("Installed");
  });
});

describe("indexInstalled", () => {
  const github = { manifest: { name: "github" }, packageModifiedMs: 100 };

  it("takes Tinycast's commit for its own installs", () => {
    expect(indexInstalled([github], { github: { commitSHA: "tinycast" } }, {}).commits).toEqual({
      github: "tinycast",
    });
  });

  it("prefers our record while the folder is still the one we installed", () => {
    const own = { github: { commitSha: "ours", packageModifiedMs: 100 } };
    expect(indexInstalled([github], { github: { commitSHA: "tinycast" } }, own).commits).toEqual({
      github: "ours",
    });
  });

  it("ignores our record once something else replaced the folder", () => {
    const own = { github: { commitSha: "ours", packageModifiedMs: 50 } };
    expect(indexInstalled([github], { github: { commitSHA: "tinycast" } }, own).commits).toEqual({
      github: "tinycast",
    });
    expect(indexInstalled([github], {}, own).commits).toEqual({});
  });
});

describe("tinycastPaths", () => {
  const support = "/Users/me/Library/Application Support";

  it("finds Tinycast's folder and the channel's scheme", () => {
    expect(tinycastPaths(`${support}/com.abueammar.tinycast/extension-support/raycast-store`)).toEqual(
      Option.some({ root: `${support}/com.abueammar.tinycast`, scheme: "tinycast" }),
    );
    expect(tinycastPaths(`${support}/com.abueammar.tinycast.dev/extension-support/raycast-store`)).toEqual(
      Option.some({ root: `${support}/com.abueammar.tinycast.dev`, scheme: "tinycast-dev" }),
    );
  });

  it("is none outside Tinycast", () => {
    expect(tinycastPaths(`${support}/com.raycast.macos/extensions/raycast-store`)).toEqual(Option.none());
  });
});
