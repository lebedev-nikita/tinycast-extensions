import { describe, expect, it } from "@effect/vitest";
import {
  formatDownloads,
  listingKey,
  rawGitHubUrl,
  resolveReadme,
  simplifyHtml,
  supportsMacOS,
} from "../src/store/listing.ts";
import type { StoreListing } from "../src/store/schema.ts";

const listing = (overrides: Partial<StoreListing> = {}): StoreListing => ({
  id: "1",
  name: "github",
  title: "GitHub",
  author: { name: "Thomas", handle: "thomaslombart" },
  owner: { name: "Raycast", handle: "raycast" },
  storeUrl: "https://www.raycast.com/raycast/github",
  ...overrides,
});

describe("listingKey", () => {
  it("takes the handle from the store page, which names the owner", () => {
    expect(listingKey(listing())).toEqual({ handle: "raycast", name: "github" });
  });

  it("falls back to the owner, then the author, when the URL says nothing", () => {
    expect(listingKey(listing({ storeUrl: "not a url" }))).toEqual({ handle: "raycast", name: "github" });
    expect(listingKey(listing({ storeUrl: "", owner: null }))).toEqual({
      handle: "thomaslombart",
      name: "github",
    });
  });
});

describe("supportsMacOS", () => {
  it("counts listings without platforms as macOS ones", () => {
    expect(supportsMacOS(listing({ platforms: null }))).toBe(true);
    expect(supportsMacOS(listing({ platforms: [] }))).toBe(true);
    expect(supportsMacOS(listing({ platforms: ["Windows", "macOS"] }))).toBe(true);
    expect(supportsMacOS(listing({ platforms: ["Windows"] }))).toBe(false);
  });
});

describe("rawGitHubUrl", () => {
  it("turns tree and blob links into raw file URLs", () => {
    expect(rawGitHubUrl("https://github.com/raycast/extensions/tree/abc/extensions/github/README.md")).toBe(
      "https://raw.githubusercontent.com/raycast/extensions/abc/extensions/github/README.md",
    );
    expect(rawGitHubUrl("https://example.com/README.md")).toBeUndefined();
  });
});

describe("resolveReadme", () => {
  const base = "https://raw.githubusercontent.com/raycast/extensions/abc/extensions/github/README.md";

  it("resolves relative images and links against the README", () => {
    expect(resolveReadme("![a](media/one.png) [b](./docs.md) [c](#usage)", base)).toBe(
      "![a](https://raw.githubusercontent.com/raycast/extensions/abc/extensions/github/media/one.png) " +
        "[b](https://raw.githubusercontent.com/raycast/extensions/abc/extensions/github/docs.md) [c](#usage)",
    );
    expect(resolveReadme('<img src="assets/x.png" width="40">', base)).toBe(
      '<img src="https://raw.githubusercontent.com/raycast/extensions/abc/extensions/github/assets/x.png" width="40">',
    );
  });

  it("leaves absolute URLs alone", () => {
    const markdown = "![a](https://example.com/a.png) [b](mailto:x@example.com)";
    expect(resolveReadme(markdown, base)).toBe(markdown);
  });
});

describe("simplifyHtml", () => {
  it("turns img tags into markdown images and drops layout tags", () => {
    expect(simplifyHtml('<p align="center">\n  <img src="a.png" alt="Logo" width="64">\n</p>\n\nText')).toBe(
      "![Logo](a.png)\n\nText",
    );
  });

  it("never touches code fences", () => {
    const markdown = '```html\n<p><img src="a.png"></p>\n```';
    expect(simplifyHtml(markdown)).toBe(markdown);
  });
});

describe("formatDownloads", () => {
  it("abbreviates large counts", () => {
    expect(formatDownloads(229_375)).toBe("229.4K");
    expect(formatDownloads(999)).toBe("999");
    expect(formatDownloads(undefined)).toBeUndefined();
  });
});
