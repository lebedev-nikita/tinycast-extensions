import { beforeAll, describe, expect, it, vi } from "@effect/vitest";
import type { StoreExtension, StoreListing } from "../src/store/schema.ts";
import type { InstalledIndex, InstallState } from "../src/tinycast/installed.ts";
import { findAll, raycastApi, render, titles } from "./support/raycast.ts";

const hooks = {
  extension: undefined as StoreExtension | undefined,
  readme: undefined as string | undefined,
  loading: false,
};

vi.doMock("@raycast/api", () => raycastApi);
vi.doMock("@raycast/utils", () => ({ showFailureToast: async () => undefined }));
vi.doMock("../src/ui/hooks.ts", () => ({
  useStoreExtension: () => ({ data: hooks.extension, isLoading: hooks.loading, revalidate: () => {} }),
  useReadme: () => ({ data: hooks.readme, isLoading: hooks.loading, revalidate: () => {} }),
}));

let ui: {
  ListingItem: typeof import("../src/ui/ListingItem.tsx").ListingItem;
  ListingActions: typeof import("../src/ui/ListingActions.tsx").ListingActions;
  ListingMetadata: typeof import("../src/ui/ListingMetadata.tsx").ListingMetadata;
  StoreResults: typeof import("../src/ui/StoreResults.tsx").StoreResults;
  ExtensionDetail: typeof import("../src/ui/ExtensionDetail.tsx").ExtensionDetail;
  Changelog: typeof import("../src/ui/Changelog.tsx").Changelog;
};

beforeAll(async () => {
  ui = {
    ...(await import("../src/ui/ListingItem.tsx")),
    ...(await import("../src/ui/ListingActions.tsx")),
    ...(await import("../src/ui/ListingMetadata.tsx")),
    ...(await import("../src/ui/StoreResults.tsx")),
    ...(await import("../src/ui/ExtensionDetail.tsx")),
    ...(await import("../src/ui/Changelog.tsx")),
  };
});

const listing: StoreListing = {
  id: "1",
  name: "github",
  title: "GitHub",
  description: "Work with issues and pull requests.",
  author: { name: "Thomas", handle: "thomaslombart", avatar: "https://files.raycast.com/thomas" },
  owner: { name: "Raycast", handle: "raycast" },
  storeUrl: "https://www.raycast.com/raycast/github",
  sourceUrl: "https://github.com/raycast/extensions/tree/abc/extensions/github/",
  downloadCount: 229_375,
  categories: ["Developer Tools"],
  icons: { light: "https://files.raycast.com/light", dark: null },
  commands: [{ name: "my-issues", title: "My Issues", mode: "view" }],
  commitSha: "new",
};

const manifest = {
  name: "github",
  owner: "raycast",
  commands: [
    { name: "my-issues", title: "My Issues", mode: "view" },
    { name: "unread", title: "Unread Notifications", mode: "menu-bar" },
    { name: "create-issue", title: "Create Issue", mode: "view" },
  ],
};

const notInstalled: InstallState = { _tag: "NotInstalled" };
const installed: InstallState = { _tag: "Installed", manifest };
const noop = () => {};

const item = (state: InstallState, showingPreview = false) =>
  render(
    <ui.ListingItem
      listing={listing}
      state={state}
      showingPreview={showingPreview}
      onTogglePreview={noop}
      onRefresh={noop}
    />,
  )[0]!;

describe("ListingItem", () => {
  it("shows popularity and the author when nothing is installed", () => {
    const row = item(notInstalled);
    expect(row.props["title"]).toBe("GitHub");
    expect(row.props["subtitle"]).toBe("Work with issues and pull requests.");
    expect(row.props["icon"]).toEqual({
      source: { light: "https://files.raycast.com/light", dark: "https://files.raycast.com/light" },
    });
    expect(row.props["accessories"]).toEqual([
      { text: "229.4K", icon: "icon:Download", tooltip: "229,375 installs" },
      { icon: { source: "https://files.raycast.com/thomas", mask: "circle" }, tooltip: "by Thomas" },
    ]);
    expect(row.props["detail"]).toBeUndefined();
  });

  it("tags what Tinycast already has", () => {
    expect((item(installed).props["accessories"] as Array<unknown>)[0]).toEqual({
      tag: { value: "Installed", color: "color:Green" },
      tooltip: "Installed",
    });
    const update = item({ _tag: "UpdateAvailable", manifest });
    expect((update.props["accessories"] as Array<unknown>)[0]).toEqual({
      tag: { value: "Update", color: "color:Orange" },
      tooltip: "Update available",
    });
  });

  it("moves the summary into the preview pane", () => {
    const row = item(installed, true);
    expect(row.props["subtitle"]).toBeUndefined();
    expect(row.props["accessories"]).toHaveLength(1);
    const [detail] = findAll([row], "List.Item.Detail");
    expect(detail?.props["markdown"]).toContain("# GitHub");
  });
});

describe("ListingActions", () => {
  const actions = (state: InstallState, inList: boolean) =>
    render(
      <ui.ListingActions
        listing={listing}
        state={state}
        details={inList ? <ui.Changelog listing={listing} /> : undefined}
        onTogglePreview={inList ? noop : undefined}
        onRefresh={noop}
      />,
    );

  it("reads first and installs on ⌘↵ in the results", () => {
    const panel = actions(notInstalled, true);
    const first = findAll(panel, "ActionPanel.Section")[0]!;
    expect(titles(first.children)).toEqual(["Show Details", "Install in Tinycast", "Toggle Preview"]);
    expect(first.children[1]?.props["shortcut"]).toEqual({ modifiers: ["cmd"], key: "return" });
  });

  it("installs first on the details page", () => {
    const first = findAll(actions(notInstalled, false), "ActionPanel.Section")[0]!;
    expect(titles(first.children)).toEqual(["Install in Tinycast"]);
    expect(first.children[0]?.props["shortcut"]).toBeUndefined();
  });

  it("offers to open an installed extension's commands, but not its menu-bar ones", () => {
    const panel = actions(installed, false);
    expect(titles(findAll(panel, "Action").slice(0, 1))).toEqual(["Reinstall in Tinycast"]);
    const [submenu] = findAll(panel, "ActionPanel.Submenu");
    expect(titles(submenu!.children)).toEqual(["My Issues", "Create Issue"]);
  });

  it("names the only command instead of a submenu", () => {
    const single = {
      _tag: "UpdateAvailable",
      manifest: { name: "github", commands: [manifest.commands[0]!] },
    } as const;
    const panel = actions(single, false);
    expect(titles(findAll(panel, "Action").slice(0, 2))).toEqual(["Update in Tinycast", "Open My Issues"]);
    expect(findAll(panel, "ActionPanel.Submenu")).toHaveLength(0);
  });

  it("links to the store and the source, and copies the store link", () => {
    const panel = actions(notInstalled, true);
    expect(findAll(panel, "Action.OpenInBrowser").map((action) => action.props["url"])).toEqual([
      "https://www.raycast.com/raycast/github",
      "https://github.com/raycast/extensions/tree/abc/extensions/github/",
    ]);
    expect(findAll(panel, "Action.CopyToClipboard").map((action) => action.props["content"])).toEqual([
      "https://www.raycast.com/raycast/github",
    ]);
  });
});

describe("ListingMetadata", () => {
  const metadata = (value: StoreListing, state: InstallState) =>
    render(<ui.ListingMetadata kit={raycastApi.Detail.Metadata as never} listing={value} state={state} />);

  it("credits the publisher only when it isn't the author", () => {
    const labels = (value: StoreListing) =>
      titles(findAll(metadata(value, notInstalled), "Detail.Metadata.Label"));
    expect(labels(listing)).toEqual(["Author", "Publisher", "Installs", "Commands"]);
    expect(labels({ ...listing, owner: listing.author, downloadCount: null })).toEqual([
      "Author",
      "Commands",
    ]);
  });

  it("states the install, categories and links", () => {
    const tree = metadata({ ...listing, sourceUrl: null, updatedAt: 1_796_131_055 }, installed);
    const tags = findAll(tree, "Detail.Metadata.TagList.Item").map((tag) => tag.props["text"]);
    expect(tags).toEqual(["Installed", "Developer Tools"]);
    expect(titles(findAll(tree, "Detail.Metadata.Link"))).toEqual(["Raycast Store"]);
    expect(titles(findAll(tree, "Detail.Metadata.Label"))).toContain("Updated");
  });
});

describe("StoreResults", () => {
  const index: InstalledIndex = { manifests: [manifest], commits: { github: "old" } };
  const results = (
    query: string,
    isLoading: boolean,
    listings: Array<StoreListing>,
    total = listings.length,
  ) =>
    render(
      <ui.StoreResults
        query={query}
        isLoading={isLoading}
        results={{ listings, total }}
        installed={index}
        showingPreview={false}
        onTogglePreview={noop}
        onRefresh={noop}
      />,
    );

  it("calls an empty query's listings popular", () => {
    const [empty, section] = results("", false, [listing]);
    expect(empty?.props["title"]).toBe("No extensions");
    expect(section?.props).toMatchObject({ title: "Popular", subtitle: "1" });
  });

  it("says how many results the store has beyond the ones shown", () => {
    const [, section] = results("git", false, [listing], 117);
    expect(section?.props).toMatchObject({ title: "Results", subtitle: "1 of 117" });
    const [row] = findAll([section], "List.Item");
    expect((row!.props["accessories"] as Array<{ tag?: { value: string } }>)[0]?.tag?.value).toBe("Update");
  });

  it("tells a search with no matches from one still loading", () => {
    expect(results("zzz", false, [])[0]?.props["title"]).toBe("Nothing matches “zzz”");
    expect(results("zzz", true, [])[0]?.props["title"]).toBe("Searching the Raycast Store…");
  });
});

describe("ExtensionDetail and Changelog", () => {
  it("fills the page in as the lookup and README arrive", () => {
    hooks.extension = undefined;
    hooks.readme = undefined;
    const before = render(<ui.ExtensionDetail listing={listing} state={notInstalled} onRefresh={noop} />)[0]!;
    expect(before.props["markdown"]).not.toContain("README body");

    hooks.extension = { ...listing, metadata: ["https://files.raycast.com/shot"], downloadCount: 1 };
    hooks.readme = "README body";
    const after = render(<ui.ExtensionDetail listing={listing} state={notInstalled} onRefresh={noop} />)[0]!;
    expect(after.props["markdown"]).toContain(
      "![Screenshot 1](https://files.raycast.com/shot?raycast-height=220)",
    );
    expect(after.props["markdown"]).toContain("README body");
    const installs = findAll([after], "Detail.Metadata.Label").find(
      (label) => label.props["title"] === "Installs",
    );
    expect(installs?.props["text"]).toBe("1");
  });

  it("shows the changelog once the lookup answers", () => {
    hooks.loading = true;
    hooks.extension = undefined;
    expect(render(<ui.Changelog listing={listing} />)[0]?.props["markdown"]).toBe("");
    hooks.loading = false;
    hooks.extension = {
      ...listing,
      changelog: { versions: [{ title: "Fix", date: "2026-11-21", markdown: "- Fixed." }] },
    };
    expect(render(<ui.Changelog listing={listing} />)[0]?.props["markdown"]).toBe(
      "# GitHub Changelog\n\n## Fix · 2026-11-21\n\n- Fixed.",
    );
  });
});
