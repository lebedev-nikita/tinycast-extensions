import { readFileSync } from "node:fs";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { RaycastStore } from "../src/store/RaycastStore.ts";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

/** Answers each URL from a table, and records what was asked. */
const fakeHttp = (routes: Record<string, { status?: number; body: string }>, requested: Array<string> = []) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) => {
      requested.push(url.toString());
      const route = routes[`${url.origin}${url.pathname}`];
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(route?.body ?? "not found", { status: route ? (route.status ?? 200) : 404 }),
        ),
      );
    }),
  );

const storeWith = (routes: Parameters<typeof fakeHttp>[0], requested?: Array<string>) =>
  RaycastStore.layerWithoutHttp.pipe(Layer.provide(fakeHttp(routes, requested)));

describe("RaycastStore", () => {
  it.effect("searches macOS listings and keeps only installable ones", () => {
    const requested: Array<string> = [];
    return Effect.gen(function* () {
      const store = yield* RaycastStore;
      const results = yield* store.search("github");
      assert.deepStrictEqual(
        results.listings.map((listing) => listing.name),
        ["github", "github-repository-search", "github-copilot"],
      );
      assert.strictEqual(results.total, 64);
      const [github] = results.listings;
      assert.strictEqual(github?.storeUrl, "https://www.raycast.com/raycast/github");
      assert.strictEqual(github?.commands?.[0]?.disabledByDefault, true);
      const url = new URL(requested[0] ?? "");
      assert.strictEqual(url.searchParams.get("q"), "github");
      assert.strictEqual(url.searchParams.get("platform"), "macOS");
    }).pipe(
      Effect.provide(
        storeWith(
          { "https://www.raycast.com/frontend_api/extensions/search": { body: fixture("search.json") } },
          requested,
        ),
      ),
    );
  });

  it.effect("reads screenshots and the changelog from a lookup", () =>
    Effect.gen(function* () {
      const store = yield* RaycastStore;
      const extension = yield* store.extension({ handle: "raycast", name: "github" });
      assert.strictEqual(extension.metadata?.length, 2);
      assert.strictEqual(extension.changelog?.versions?.[0]?.title, "Consistent GitHub Icon Size");
    }).pipe(
      Effect.provide(
        storeWith({
          "https://www.raycast.com/api/v1/extensions/raycast/github": { body: fixture("extension.json") },
        }),
      ),
    ),
  );

  it.effect("fails with a readable error when the store is down", () =>
    Effect.gen(function* () {
      const store = yield* RaycastStore;
      const error = yield* Effect.flip(store.search("github"));
      assert.strictEqual(error._tag, "StoreRequestError");
      assert.strictEqual(error.message, "The Raycast Store search failed");
    }).pipe(
      Effect.provide(
        storeWith({ "https://www.raycast.com/frontend_api/extensions/search": { status: 403, body: "{}" } }),
      ),
    ),
  );

  it.effect("loads a README from raw GitHub with its images resolved", () => {
    const requested: Array<string> = [];
    return Effect.gen(function* () {
      const store = yield* RaycastStore;
      const readme = yield* store.readme(
        "https://github.com/raycast/extensions/tree/abc/extensions/github/README.md",
      );
      assert.deepStrictEqual(
        readme,
        Option.some(
          "# GitHub\n\n![Screenshot](https://raw.githubusercontent.com/raycast/extensions/abc/extensions/github/media/one.png)",
        ),
      );
      assert.deepStrictEqual(requested, [
        "https://raw.githubusercontent.com/raycast/extensions/abc/extensions/github/README.md",
      ]);
    }).pipe(
      Effect.provide(
        storeWith(
          {
            "https://raw.githubusercontent.com/raycast/extensions/abc/extensions/github/README.md": {
              body: '# GitHub\n\n<p align="center"><img src="./media/one.png" alt="Screenshot"></p>\n',
            },
          },
          requested,
        ),
      ),
    );
  });

  it.effect("treats a missing README as absent, not as a failure", () =>
    Effect.gen(function* () {
      const store = yield* RaycastStore;
      const readme = yield* store.readme(
        "https://github.com/raycast/extensions/tree/abc/extensions/x/README.md",
      );
      assert.isTrue(Option.isNone(readme));
    }).pipe(Effect.provide(storeWith({}))),
  );

  it.effect("downloads a listing's bundle as bytes", () =>
    Effect.gen(function* () {
      const store = yield* RaycastStore;
      const extension = yield* store.extension({ handle: "raycast", name: "github" });
      const bytes = yield* store.bundle({
        ...extension,
        downloadUrl: "https://extensions.raycast-releases.com/abc",
      });
      assert.deepStrictEqual([...bytes], [80, 75, 3, 4]);
      const error = yield* Effect.flip(store.bundle({ ...extension, downloadUrl: null }));
      assert.strictEqual(error.message, "The Raycast Store has no download for GitHub");
    }).pipe(
      Effect.provide(
        storeWith({
          "https://www.raycast.com/api/v1/extensions/raycast/github": { body: fixture("extension.json") },
          "https://extensions.raycast-releases.com/abc": { body: "PK\u0003\u0004" },
        }),
      ),
    ),
  );
});
