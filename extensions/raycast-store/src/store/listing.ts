import type { StoreListing } from "./schema.ts";

/** The `<handle>/<name>` pair the store, its lookup API and Tinycast's install link all use. */
export interface ListingKey {
  readonly handle: string;
  readonly name: string;
}

/**
 * The store page's path is the canonical `<handle>/<name>`: the owner's handle for organisation
 * extensions and the author's otherwise, which is what the lookup endpoint expects.
 */
export const listingKey = (listing: StoreListing): ListingKey => {
  const segments = pathSegments(listing.storeUrl);
  const [handle, name] = segments.length >= 2 ? segments.slice(-2) : [];
  return {
    handle: handle ?? listing.owner?.handle ?? listing.author.handle,
    name: name ?? listing.name,
  };
};

const pathSegments = (url: string): ReadonlyArray<string> => {
  try {
    return new URL(url).pathname.split("/").filter((segment) => segment.length > 0);
  } catch {
    return [];
  }
};

/** Older listings declare no platforms and predate Windows support, so they are macOS ones. */
export const supportsMacOS = (listing: StoreListing): boolean =>
  !listing.platforms || listing.platforms.length === 0 || listing.platforms.includes("macOS");

/** A de-listed extension is still searchable but can no longer be downloaded. */
export const isInstallable = (listing: StoreListing): boolean =>
  supportsMacOS(listing) && (listing.status == null || listing.status === "active");

export const iconSource = (
  listing: StoreListing,
): { readonly light: string; readonly dark: string } | undefined => {
  const light = listing.icons?.light ?? listing.icons?.dark;
  const dark = listing.icons?.dark ?? listing.icons?.light;
  return light && dark ? { light, dark } : undefined;
};

/** The person to credit: the author, since an owner is usually the organisation publishing it. */
export const authorName = (listing: StoreListing): string => listing.author.name || listing.author.handle;

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en");

export const formatDownloads = (count: number | null | undefined): string | undefined =>
  count == null ? undefined : compact.format(count);

export const formatDownloadsFull = (count: number | null | undefined): string | undefined =>
  count == null ? undefined : full.format(count);

const dateFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric" });

/** The store reports Unix seconds. */
export const formatTimestamp = (seconds: number | null | undefined): string | undefined =>
  seconds == null || seconds <= 0 ? undefined : dateFormat.format(new Date(seconds * 1000));

/** `https://github.com/<o>/<r>/tree/<sha>/<path>/README.md` → its raw.githubusercontent.com twin. */
export const rawGitHubUrl = (url: string): string | undefined => {
  const match = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:tree|blob|raw)\/(.+)$/.exec(url);
  if (!match) return undefined;
  const [, owner, repository, rest] = match;
  return `https://raw.githubusercontent.com/${owner}/${repository}/${rest}`;
};

const absoluteReference = /^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i;

/**
 * README files reference their screenshots relative to the extension folder; the detail view
 * renders them from a different origin, so every relative path is resolved against the README.
 */
export const resolveReadme = (markdown: string, readmeUrl: string): string => {
  const resolve = (reference: string): string => {
    if (absoluteReference.test(reference)) return reference;
    try {
      return new URL(reference.replace(/^\/+/, ""), readmeUrl).toString();
    } catch {
      return reference;
    }
  };
  return markdown
    .replace(/(!?\[[^\]]*\]\()\s*<?([^)\s>]+)>?((?:\s+"[^"]*")?\s*\))/g, (_, open, target, close) => {
      return `${open}${resolve(target)}${close}`;
    })
    .replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])(.*?)\2/gi, (_, open, quote, target) => {
      return `${open}${quote}${resolve(target)}${quote}`;
    });
};

const layoutTags = /<\/?(?:p|div|center|picture|source|span|br|hr|a|details|summary|sup|sub)\b[^>]*>/gi;

/**
 * Raycast's markdown renderer, and Tinycast's, draw HTML as text. Outside code fences, `<img>`
 * becomes a markdown image so README logos and screenshots still show, and the layout tags that
 * only centre or wrap them are dropped.
 */
export const simplifyHtml = (markdown: string): string =>
  markdown
    .split(/(^```[\s\S]*?^```)/m)
    .map((part, index) => (index % 2 === 1 ? part : simplifyHtmlOutsideCode(part)))
    .join("")
    .trim();

const simplifyHtmlOutsideCode = (markdown: string): string =>
  markdown
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const src = /\bsrc\s*=\s*(["'])(.*?)\1/i.exec(tag)?.[2];
      if (!src) return "";
      const alt = /\balt\s*=\s*(["'])(.*?)\1/i.exec(tag)?.[2] ?? "";
      return `\n\n![${alt}](${src})\n\n`;
    })
    .replace(layoutTags, "")
    .replace(/^[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n");
