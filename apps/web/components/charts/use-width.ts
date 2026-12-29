"use client";

import * as React from "react";

/** The element's width in CSS pixels, so a chart is drawn at its real size and
 *  its text stays the size it says. `fallback` stands in until the first
 *  measurement, and wherever there is no layout to measure (tests). */
export function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = React.useRef<T>(null);
  const [width, setWidth] = React.useState<number | null>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || fallback);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fallback]);
  return { ref, width };
}
