# Agent notes

Raycast-format extensions whose target is Tinycast. Tinycast runs Raycast bundles in its own
JavaScriptCore runtime, not in Raycast and not in Node. When behaviour is in doubt, check Tinycast's
source ([abue-ammar/tinycast](https://github.com/abue-ammar/tinycast)): `docs/features/extensions.md`
and `Scripts/raycast-runtime/`. The Raycast docs are not the reference here.

- Tinycast has no implicit ⌘↵ for a list item's second action, so give that action a shortcut.
- An extension's `open("tinycast://…")` or `open("raycast://…")` stays inside Tinycast, where only
  command links run. Anything else, such as a Settings link, has to go through `/usr/bin/open`.
- Tinycast rescans installed extensions only at launch and when Settings › Extensions appears.
- `ray develop` and `ray build` without `-e dist` install into Raycast. Build with the package's
  `build` script (`just build`).
- Command entry files stay at `src/<command-name>.tsx`, because Raycast requires that layout.
- `test/support/raycast.ts` stands in for `@raycast/api` so components render in Vitest. Extend it
  when a component uses a new API member.

# Learning more about Effect

This repository uses the Effect Typescript library.

Before writing any Effect code, first read `extensions/raycast-store/node_modules/effect/AGENTS.md`
**completely**, and follow the links in the file when required.

If you need to learn more about particular Effect apis and concepts that the
guide doesn't cover, search through the source code in `extensions/raycast-store/node_modules/effect/src`.
