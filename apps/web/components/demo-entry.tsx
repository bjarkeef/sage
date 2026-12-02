"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@sage/ui";
import { enterDemo } from "../lib/api";
import { AuthShell } from "./auth-shell";

/**
 * The public demo's front door, in place of the sign-in form.
 *
 * One button and no password: every visitor shares the demo's account, and the
 * server refuses anything that would change it. The copy says up front that
 * the portfolio is invented and that nothing is saved, so nobody mistakes it
 * for a real person's book or wonders where their edits went.
 *
 * It also carries the demo's privacy notice. Entering sets cookies and the
 * server briefly holds the visitor's address, so this is said before the
 * button, not on a page nobody opens. Every sentence describes what demo mode
 * and deploy/demo actually do; change one and change the other.
 */
export function DemoEntry({ operator = null }: { operator?: string | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = React.useState("");
  const [entering, setEntering] = React.useState(false);

  async function handleEnter() {
    setError("");
    setEntering(true);
    try {
      await enterDemo();
    } catch (err) {
      setEntering(false);
      setError(err instanceof Error ? err.message : "Could not open the demo.");
      return;
    }
    queryClient.clear();
    router.push("/");
    router.refresh();
  }

  return (
    <AuthShell
      title="The Sage demo"
      subtitle="A live instance with an invented portfolio."
      footer={
        <p>
          Want your own? Sage is open source and runs on your own machine.{" "}
          <a href="https://github.com/bjarkeef/sage" className="text-primary underline">
            Get Sage on GitHub
          </a>
        </p>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          The holdings belong to Demo, an investor we made up. Prices and dividends are real and
          update daily. Look around as much as you like: the demo is read-only, so nothing you try
          is saved, and it is rebuilt every night. Nothing in it is financial advice.
        </p>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Privacy</summary>
          <div className="mt-2 space-y-2">
            <p>
              Entering sets two cookies, both needed to sign you in to the shared account. Neither
              holds anything about you, and your browser deletes both when it closes.
            </p>
            <p>
              The demo stores no IP address or browser details with the session, keeps no access
              log, and leaves addresses out of its error logs. To limit request rates, your address
              is held in memory for about a minute, then dropped. There is no analytics, and nothing
              is loaded from any other site.
            </p>
            {operator && <p>This demo is run by {operator}.</p>}
          </div>
        </details>
        {error && (
          <p role="alert" className="text-sm text-loss">
            {error}
          </p>
        )}
        <Button
          type="button"
          className="w-full"
          disabled={entering}
          onClick={() => void handleEnter()}
        >
          {entering ? "Opening…" : "Explore the demo"}
        </Button>
      </div>
    </AuthShell>
  );
}
