import { Cause, Effect, Exit, Layer, ManagedRuntime } from "effect";
import { RaycastStore } from "./store/RaycastStore.ts";
import { Tinycast } from "./tinycast/Tinycast.ts";

/** One runtime per command launch; React hooks reach Effect only through `run`. */
const runtime = ManagedRuntime.make(Layer.mergeAll(RaycastStore.layer, Tinycast.layer));

type Services = RaycastStore | Tinycast;

/**
 * Resolves with the effect's value, and rejects with its typed error rather than a wrapper, so
 * `@raycast/utils` toasts show the error's own message. Aborting the signal interrupts the fiber.
 */
export const run = async <A, E extends Error>(
  effect: Effect.Effect<A, E, Services>,
  signal?: AbortSignal,
): Promise<A> => {
  const exit = await runtime.runPromiseExit(effect, { signal });
  if (Exit.isSuccess(exit)) return exit.value;
  throw Cause.squash(exit.cause);
};
