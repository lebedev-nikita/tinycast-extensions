<img src="assets/icon.svg" width="64" height="64" alt="">

# tinycast-extensions

Extensions for [Tinycast](https://github.com/abue-ammar/tinycast), the open-source Raycast
alternative. Each one is a regular Raycast extension built with `ray build`, so it also loads in
Raycast.

## Raycast Store

<img src="extensions/raycast-store/assets/icon.png" width="48" height="48" alt="">

Search the Raycast Store from the Tinycast palette. You no longer need to go through Settings ›
Extensions › Search.

- **Raycast Store**: an empty query lists the store's popular extensions, and typing searches the
  whole store, macOS listings only. Rows show installs and the author, and tag extensions Tinycast
  already has as **Installed** or **Update**.
- **⌘Y** shows a preview pane with the description, commands and store metadata.
- **↵** opens the full page: screenshots, commands, README, links, and the changelog (**⌘⇧L**).
- **⌘↵** installs, reinstalls or updates the extension in Tinycast. A command of an installed
  extension opens from the Actions panel (⌘K).

### How installing works

The extension installs the store's prebuilt bundle itself and copies exactly what Tinycast's
installer copies: the manifest, the built commands, `assets/` and `node_modules/`. It then switches
Settings to Extensions, because that pane is the only thing that makes Tinycast rescan its
extensions.

It doesn't use Tinycast's store-install link (`tinycast://extensions/<handle>/<name>?source=webstore`),
because Tinycast (0.19 and earlier) answers it by opening Settings › Extensions without the install
panel.

Tinycast doesn't track a bundle installed this way, so its Settings show no updates for it. This
extension remembers the commit itself and offers **Update** on the row.

The store API is the unofficial one the raycast.com site uses, and it can change without notice.

## Install into Tinycast

Requires [Bun](https://bun.sh), [Vite+](https://viteplus.dev) (`vp`), [Just](https://just.systems)
and `jq`.

```sh
just install-tinycast            # builds extensions/raycast-store and installs it into Tinycast
```

The recipe copies the build into Tinycast's extensions folder, the way **Add from folder** does,
and opens Settings › Extensions so Tinycast picks it up. To install by hand, run `just build` and
add `extensions/raycast-store/dist` with Settings › Extensions › Add from folder.

## Development

```sh
just setup    # install dependencies
just check    # format, lint and type-check
just test     # unit tests
just fallow   # unused code, duplication, complexity
just ci       # all of the above, then the build
```
