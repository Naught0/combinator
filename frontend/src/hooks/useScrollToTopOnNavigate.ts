import { useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router";

/** Start each new page at the top. Back/forward (POP) is left to the
 * browser's own scroll restoration, and query-string changes (filters,
 * tabs) keep the scroll where it is. */
export function useScrollToTopOnNavigate() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    if (navigationType !== "POP") window.scrollTo(0, 0);
  }, [pathname, navigationType]);
}
