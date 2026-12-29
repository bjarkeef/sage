import * as React from "react";
import { cn } from "../../lib/utils";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Dense surfaces (bento tiles) — 24px padding instead of 32px. */
  compact?: boolean;
}

/** A solid sheet on the ground. No border and no shadow: the colour step from
 *  `--background` to `--surface-card` is the edge. If two cards are hard to tell
 *  apart, add space between them, not a line. */
export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, compact, ...props }, ref) => (
    <div
      ref={ref}
      data-card=""
      className={cn(
        "rounded-card bg-surface-card text-card-foreground",
        compact ? "p-6" : "p-6 sm:p-8",
        className,
      )}
      {...props}
    />
  ),
);
Card.displayName = "Card";

export interface CardTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {
  /** Right-aligned muted meta (counts, totals, chips). */
  meta?: React.ReactNode;
  /** The heading level. h2 where cards sit straight under the page's title. */
  as?: "h2" | "h3";
}

export function CardTitle({
  meta,
  as: Heading = "h3",
  className,
  children,
  ...props
}: CardTitleProps) {
  return (
    <div
      className={cn(
        "mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1",
        className,
      )}
    >
      <Heading className="font-display text-heading font-medium tracking-[-0.008em]" {...props}>
        {children}
      </Heading>
      {meta != null && <div className="text-xs text-muted-foreground">{meta}</div>}
    </div>
  );
}
