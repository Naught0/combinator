import { useLayoutEffect, useRef } from "react";
import { useNavigationType } from "react-router";

/** Goes on the tab bar. A link further down one tab can open another, which
 * would leave you partway down it, so bring the bar back into view if it's
 * scrolled off the top. Back/forward (POP) is left to the browser's own
 * scroll restoration. */
export function useRevealOnTabChange(tab: string) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(tab);
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    if (shown.current === tab) return;
    shown.current = tab;
    const bar = ref.current;
    if (bar && navigationType !== "POP" && bar.getBoundingClientRect().top < 0)
      bar.scrollIntoView({ block: "start" });
  }, [tab, navigationType]);

  return ref;
}
