import { isValidElement, type ReactNode } from "react";

/**
 * A stand-in for `@raycast/api`'s components: each one is a named host that `render` keeps, the way
 * Raycast's and Tinycast's reconcilers receive them, while the extension's own components unfold.
 */
const host = <T extends object>(name: string, members?: T) =>
  Object.assign(() => null, { hostName: name }, members ?? ({} as T));

const DetailMetadata = host("Detail.Metadata", {
  Label: host("Detail.Metadata.Label"),
  Link: host("Detail.Metadata.Link"),
  Separator: host("Detail.Metadata.Separator"),
  TagList: host("Detail.Metadata.TagList", { Item: host("Detail.Metadata.TagList.Item") }),
});

const named = (prefix: string) =>
  new Proxy({}, { get: (_target, key) => (typeof key === "string" ? `${prefix}:${key}` : undefined) });

export const raycastApi = {
  List: host("List", {
    Item: host("List.Item", { Detail: host("List.Item.Detail", { Metadata: DetailMetadata }) }),
    Section: host("List.Section"),
    EmptyView: host("List.EmptyView"),
  }),
  Detail: host("Detail", { Metadata: DetailMetadata }),
  Action: host("Action", {
    Push: host("Action.Push"),
    OpenInBrowser: host("Action.OpenInBrowser"),
    CopyToClipboard: host("Action.CopyToClipboard"),
  }),
  ActionPanel: host("ActionPanel", {
    Section: host("ActionPanel.Section"),
    Submenu: host("ActionPanel.Submenu"),
  }),
  Icon: named("icon"),
  Color: named("color"),
  Image: { Mask: { Circle: "circle" } },
  Toast: { Style: { Animated: "animated", Success: "success", Failure: "failure" } },
  LaunchType: { UserInitiated: "userInitiated", Background: "background" },
  environment: { supportPath: "/tmp/raycast-store-test/extension-support/raycast-store" },
  showToast: async () => ({}),
  launchCommand: async () => undefined,
};

interface Rendered {
  readonly type: string;
  readonly props: Record<string, unknown>;
  readonly children: ReadonlyArray<Rendered>;
}

const elementProps = new Set(["actions", "detail", "metadata"]);

/** Unfolds the extension's components into the host tree, element-valued props included. */
export const render = (node: ReactNode): ReadonlyArray<Rendered> => {
  if (Array.isArray(node)) return node.flatMap(render);
  if (!isValidElement(node)) return [];
  const { type } = node;
  const props = node.props as Record<string, unknown> & { children?: ReactNode };
  if (typeof type === "function" && "hostName" in type) {
    const kept: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) {
      if (key === "children") continue;
      kept[key] = elementProps.has(key) && isValidElement(value) ? render(value)[0] : value;
    }
    return [{ type: String(type.hostName), props: kept, children: render(props.children) }];
  }
  if (typeof type === "function") return render((type as (props: object) => ReactNode)(props));
  return render(props.children);
};

/** Every node of `type` under `nodes`, element-valued props included, in render order. */
export const findAll = (nodes: ReadonlyArray<Rendered | undefined>, type: string): Array<Rendered> =>
  nodes.flatMap((node) => {
    if (!node) return [];
    const nested = [
      ...node.children,
      ...[...elementProps].map((key) => node.props[key] as Rendered | undefined),
    ];
    return [...(node.type === type ? [node] : []), ...findAll(nested, type)];
  });

export const titles = (nodes: ReadonlyArray<Rendered>) => nodes.map((node) => node.props["title"]);
