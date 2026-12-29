import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/** Without this, `text-heading` reads as an unknown text COLOUR and is dropped
 *  the moment a real one (`text-muted-foreground`) follows it. */
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["tab", "data", "lead", "heading", "title"] } },
});

/** Merge class names, resolving Tailwind conflicts (last wins). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
