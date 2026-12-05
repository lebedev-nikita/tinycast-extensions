import { describe, expect, it } from "@effect/vitest";
import { changelogMarkdown, detailMarkdown, stripLeadingTitle } from "../src/store/markdown.ts";
import type { StoreExtension, StoreListing } from "../src/store/schema.ts";

const listing: StoreListing = {
  id: "1",
  name: "github",
  title: "GitHub",
  description: "Work with issues and pull requests.",
  author: { name: "Thomas", handle: "thomaslombart" },
  storeUrl: "https://www.raycast.com/raycast/github",
  commands: [
    { name: "my-issues", title: "My Issues", description: "List your issues.", mode: "view" },
    { name: "notifications", title: "Notifications", mode: "menu-bar", disabledByDefault: true },
  ],
};

describe("stripLeadingTitle", () => {
  it("drops a heading that repeats the title", () => {
    expect(stripLeadingTitle("# GitHub\n\nIntro", "GitHub")).toBe("Intro");
    expect(stripLeadingTitle("# Git Hub!\nIntro", "GitHub")).toBe("Intro");
  });

  it("keeps a heading that says something else", () => {
    expect(stripLeadingTitle("# Setup\n\nIntro", "GitHub")).toBe("# Setup\n\nIntro");
  });
});

describe("detailMarkdown", () => {
  it("puts the summary, screenshots, commands and README in order", () => {
    const extension: StoreExtension = { ...listing, metadata: ["https://files.raycast.com/one"] };
    expect(detailMarkdown(listing, extension, "# GitHub\n\nREADME body")).toBe(
      [
        "# GitHub",
        "",
        "Work with issues and pull requests.",
        "",
        "![Screenshot 1](https://files.raycast.com/one?raycast-height=220)",
        "",
        "## Commands",
        "",
        "- **My Issues** — List your issues.",
        "- **Notifications** _(Menu bar, off by default)_",
        "",
        "---",
        "",
        "README body",
      ].join("\n"),
    );
  });

  it("shows what the listing knows while the rest loads", () => {
    expect(detailMarkdown({ ...listing, commands: [] }, undefined, undefined)).toBe(
      "# GitHub\n\nWork with issues and pull requests.",
    );
  });
});

describe("changelogMarkdown", () => {
  it("lists versions newest first, as the store sends them", () => {
    expect(
      changelogMarkdown("GitHub", [
        { title: "Fix", date: "2026-11-21", markdown: "- Fixed it." },
        { title: "Initial Version", date: null },
      ]),
    ).toBe("# GitHub Changelog\n\n## Fix · 2026-11-21\n\n- Fixed it.\n\n## Initial Version");
  });

  it("says so when there is none", () => {
    expect(changelogMarkdown("GitHub", [])).toBe("# GitHub\n\nThis extension has no changelog.");
  });
});
