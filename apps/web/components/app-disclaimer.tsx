import { PageShell } from "@sage/ui";

/**
 * The one-line "not advice" notice under every page of the app. The full text
 * lives in docs/DISCLAIMER.md; this is the part a user must see without going
 * looking for it, worded to match that file.
 */
export function AppDisclaimer() {
  return (
    <PageShell>
      <p className="mt-10 text-xs text-muted-foreground">
        Sage is a record-keeping tool, not financial, investment or tax advice. Figures can be
        delayed or wrong; check them against your broker before acting on them.{" "}
        <a
          href="https://github.com/bjarkeef/sage/blob/main/docs/DISCLAIMER.md"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          Disclaimer
        </a>
      </p>
    </PageShell>
  );
}
