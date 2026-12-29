import * as React from "react";
import { cn } from "../../lib/utils";

export interface SectionHeaderProps {
  title: string;
  /** Right-aligned muted meta (counts, links, chips). */
  meta?: React.ReactNode;
  className?: string;
}

/** Page-section heading: same voice as a card title. */
export function SectionHeader({ title, meta, className }: SectionHeaderProps) {
  return (
    <div className={cn("mb-4 flex items-baseline justify-between gap-4", className)}>
      <h2 className="font-display text-heading font-medium tracking-[-0.008em]">{title}</h2>
      {meta != null && <div className="text-xs text-muted-foreground">{meta}</div>}
    </div>
  );
}
