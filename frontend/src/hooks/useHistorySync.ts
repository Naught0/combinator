import { useEffect, useRef } from "react";
import { useStore } from "jotai";
import { useQueryClient } from "@tanstack/react-query";
import {
  historyAtoms,
  MAX_ENTRIES,
  type LocalHistoryKind,
} from "./useInputHistory";
import { useMe } from "./useMe";
import { getHistory, putHistory } from "../services/history";
import { queryKeys } from "../services/queryKeys";

const kinds = Object.keys(historyAtoms) as LocalHistoryKind[];

/** On login: push local-only entries to the server once, then make the server
 * list authoritative for the local mirrors. */
export function useHistorySync() {
  const { data: me } = useMe();
  const store = useStore();
  const queryClient = useQueryClient();
  const userId = me?.id;
  const previousUser = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (previousUser.current !== undefined && userId !== previousUser.current) {
      kinds.forEach((k) => store.set(historyAtoms[k], []));
    }
    previousUser.current = userId;
    if (userId === undefined) return;
    let cancelled = false;
    (async () => {
      let server = await getHistory();
      if (cancelled) return;
      let pushed = false;
      for (const kind of kinds) {
        const remote = new Set(
          server.filter((e) => e.kind === kind).map((e) => e.value),
        );
        // local lists are newest-first; PUT oldest first so newest ends up latest
        const localOnly = store
          .get(historyAtoms[kind])
          .filter((v) => !remote.has(v))
          .reverse();
        for (const value of localOnly) {
          await putHistory({ kind, value });
          pushed = true;
          if (cancelled) return;
        }
      }
      if (pushed) server = await getHistory();
      if (cancelled) return;
      for (const kind of kinds) {
        store.set(
          historyAtoms[kind],
          server
            .filter((e) => e.kind === kind)
            .map((e) => e.value)
            .slice(0, MAX_ENTRIES),
        );
      }
      queryClient.setQueryData(queryKeys.history, server);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
    // run only when the logged-in user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
}
