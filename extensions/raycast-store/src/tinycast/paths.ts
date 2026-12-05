import { basename, dirname } from "node:path";
import { Option } from "effect";

/**
 * Where Tinycast keeps its state, derived from this extension's own support directory:
 * `<Application Support>/<bundle id>/extension-support/<name>`. A Debug build has its own bundle id
 * and URL scheme, so both come from the same path and never cross channels.
 */
interface TinycastPaths {
  readonly root: string;
  readonly scheme: string;
}

export const tinycastPaths = (supportPath: string): Option.Option<TinycastPaths> => {
  const supportRoot = dirname(supportPath);
  if (basename(supportRoot) !== "extension-support") return Option.none();
  const root = dirname(supportRoot);
  return Option.some({ root, scheme: basename(root).endsWith(".dev") ? "tinycast-dev" : "tinycast" });
};
