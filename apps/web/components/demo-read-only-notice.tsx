"use client";
import * as React from "react";
import { useToast } from "@sage/ui";
import { clientApiBase } from "../lib/api";

/** The code the API's demo guard answers every refused write with. */
const DEMO_READ_ONLY = "demo_read_only";

/**
 * On the read-only demo every save fails, by design. Each form still shows its
 * own error, but "Could not save" reads as a bug; this says why, once per
 * refused write, wherever it happened.
 *
 * It watches `fetch` itself rather than each call site: the app's writes are a
 * mix of mutations and plain calls, the demo refuses all of them the same way,
 * and a form added later should not have to remember to opt in. The watcher
 * exists only while this component is mounted, and the app shell mounts it only
 * in demo mode, so an ordinary instance never runs it.
 */
export function DemoReadOnlyNotice() {
  const { toast } = useToast();

  React.useEffect(() => {
    // Taken by descriptor so the very same function goes back on unmount.
    const descriptor = Object.getOwnPropertyDescriptor(window, "fetch");
    const original = descriptor?.value as typeof fetch | undefined;
    if (!descriptor || !original) return;
    const api = clientApiBase();
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const res = await original(...args);
      const url = args[0] instanceof Request ? args[0].url : String(args[0]);
      if (res.status === 403 && url.startsWith(api)) {
        void res
          .clone()
          .json()
          .then((body: unknown) => {
            if ((body as { error?: unknown } | null)?.error === DEMO_READ_ONLY) {
              toast({
                title: "The demo is read-only",
                description: "Nothing here is saved. Run your own Sage to make changes.",
              });
            }
          })
          .catch(() => {});
      }
      return res;
    };
    return () => {
      Object.defineProperty(window, "fetch", descriptor);
    };
  }, [toast]);

  return null;
}
