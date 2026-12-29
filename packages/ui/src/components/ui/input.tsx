import * as React from "react";
import { cn } from "../../lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

/** The look of a text field, for the native controls that have no primitive of
 *  their own: `<select>` and `<textarea>`. Filled, not outlined. 16px text on
 *  every screen, because Safari zooms the page in on a focused field whose text
 *  is smaller. */
export const fieldClass =
  "h-12 w-full rounded-control bg-muted px-4 text-base transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => (
    <input ref={ref} type={type} className={cn(fieldClass, "flex", className)} {...props} />
  ),
);
Input.displayName = "Input";
