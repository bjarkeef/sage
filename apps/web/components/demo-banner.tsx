import { Callout } from "@sage/ui";

/**
 * Shown on every page of the public demo. Says the two things a visitor must
 * not get wrong: whose money this is (nobody's) and what happens to their
 * changes (nothing). Rendered by the app shell only when the API reports
 * DEMO_MODE.
 */
export function DemoBanner() {
  return (
    <Callout>
      You&rsquo;re in the Sage demo. The portfolio belongs to an investor we made up, and the demo
      is read-only, so nothing you change is saved.{" "}
      <a href="https://github.com/bjarkeef/sage" className="text-primary underline">
        Run your own Sage
      </a>
    </Callout>
  );
}
