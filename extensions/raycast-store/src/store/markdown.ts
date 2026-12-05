import type { ChangelogVersion, StoreCommand, StoreExtension, StoreListing, StoreTool } from "./schema.ts";

const modeLabels: Record<string, string> = {
  "no-view": "Runs without a window",
  "menu-bar": "Menu bar",
};

const escapeInline = (text: string) => text.replace(/([\\`*_[\]<>|])/g, "\\$1");

const oneLine = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

const commandLine = (command: StoreCommand): string => {
  const notes = [
    command.mode ? modeLabels[command.mode] : undefined,
    command.disabledByDefault ? "off by default" : undefined,
  ]
    .filter((note) => note !== undefined)
    .join(", ");
  const description = oneLine(command.description);
  return [
    `- **${escapeInline(command.title)}**`,
    description ? ` — ${escapeInline(description)}` : "",
    notes ? ` _(${notes})_` : "",
  ].join("");
};

const toolLine = (tool: StoreTool): string => {
  const description = oneLine(tool.description);
  return `- **${escapeInline(tool.title)}**${description ? ` — ${escapeInline(description)}` : ""}`;
};

const commandsSection = (commands: ReadonlyArray<StoreCommand> | null | undefined): string =>
  commands && commands.length > 0 ? [`## Commands`, "", ...commands.map(commandLine)].join("\n") : "";

const toolsSection = (tools: ReadonlyArray<StoreTool> | null | undefined): string =>
  tools && tools.length > 0
    ? [`## AI Tools`, "", "_Tinycast doesn't run AI tools yet._", "", ...tools.map(toolLine)].join("\n")
    : "";

const heading = (listing: StoreListing): string =>
  [`# ${escapeInline(listing.title)}`, "", oneLine(listing.description)].join("\n");

const joinSections = (sections: ReadonlyArray<string>) =>
  sections.filter((section) => section.trim().length > 0).join("\n\n");

/** The side pane next to a result: what it is and what it adds, without a network round trip. */
export const previewMarkdown = (listing: StoreListing): string =>
  joinSections([heading(listing), commandsSection(listing.commands)]);

/** Drops the README's own title when it only repeats the extension's name. */
export const stripLeadingTitle = (readme: string, title: string): string => {
  const match = /^\s*#\s+(.+?)\s*#*\s*(?:\n|$)/.exec(readme);
  if (!match?.[1]) return readme;
  const normalise = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  return normalise(match[1]) === normalise(title) ? readme.slice(match[0].length).trimStart() : readme;
};

/** Screenshots are 2000 × 1250; drawn at this height they fit the detail pane two-up readable. */
const SCREENSHOT_HEIGHT = 220;

const screenshot = (url: string, index: number) =>
  `![Screenshot ${index + 1}](${url}?raycast-height=${SCREENSHOT_HEIGHT})`;

/** The full page: header, screenshots, commands, then the README with its title folded away. */
export const detailMarkdown = (
  listing: StoreListing,
  extension: StoreExtension | undefined,
  readme: string | undefined,
): string => {
  const source = extension ?? listing;
  const screenshots = extension?.metadata ?? [];
  return joinSections([
    heading(source),
    screenshots.map(screenshot).join("\n\n"),
    commandsSection(source.commands),
    toolsSection(source.tools),
    readme ? ["---", "", stripLeadingTitle(readme, source.title)].join("\n") : "",
  ]);
};

const versionSection = (version: ChangelogVersion): string => {
  const date = oneLine(version.date);
  return joinSections([
    `## ${escapeInline(version.title)}${date ? ` · ${date}` : ""}`,
    (version.markdown ?? "").trim(),
  ]);
};

export const changelogMarkdown = (title: string, versions: ReadonlyArray<ChangelogVersion>): string =>
  versions.length === 0
    ? `# ${escapeInline(title)}\n\nThis extension has no changelog.`
    : joinSections([`# ${escapeInline(title)} Changelog`, ...versions.map(versionSection)]);
