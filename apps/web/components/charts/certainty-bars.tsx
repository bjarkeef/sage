"use client";

import type { CSSProperties } from "react";

/** How every dividend mark in the app says how sure it is: paid is solid,
 *  declared is lighter, estimated is an outline. The estimated fill is nearly
 *  the card's own colour, so it is only ever drawn together with its line. */
export type Cert = "paid" | "confirmed" | "estimated";

export const CERTAINTY_FILL: Record<Cert, string> = {
  paid: "var(--certainty-paid)",
  confirmed: "var(--certainty-confirmed)",
  estimated: "var(--certainty-estimated)",
};

export const CERTAINTY_LINE = "var(--certainty-estimated-line)";

/** For marks drawn as HTML boxes. The line is an inset shadow so it takes no
 *  room and a stack of segments still adds up to the height it was given. */
export const CERTAINTY_STYLE: Record<Cert, CSSProperties> = {
  paid: { background: CERTAINTY_FILL.paid },
  confirmed: { background: CERTAINTY_FILL.confirmed },
  estimated: {
    background: CERTAINTY_FILL.estimated,
    boxShadow: `inset 0 0 0 1.5px ${CERTAINTY_LINE}`,
  },
};

export const CERTAINTY_LABEL: Record<Cert, string> = {
  paid: "Paid",
  confirmed: "Declared",
  estimated: "Estimated",
};

export function CertaintySwatch({ cert }: { cert: Cert }) {
  return (
    <i
      aria-hidden
      className="inline-block h-[11px] w-[11px] flex-none"
      style={{ borderRadius: 3, ...CERTAINTY_STYLE[cert] }}
    />
  );
}

export function CertaintyLegend({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground ${className}`}
    >
      {(["paid", "confirmed", "estimated"] as const).map((cert) => (
        <span key={cert} className="inline-flex items-center gap-2">
          <CertaintySwatch cert={cert} />
          {CERTAINTY_LABEL[cert]}
        </span>
      ))}
    </div>
  );
}

/** The legend under the Recharts bar charts, with the note on `~` dates. */
export function CertaintyBarsLegend() {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
      <CertaintyLegend />
      <span>~ estimated date</span>
    </div>
  );
}
