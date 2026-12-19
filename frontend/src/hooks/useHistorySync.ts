import { useEffect, useRef } from "react";
import { useAtom } from "jotai";
import {
  deckUrlHistoryAtom,
  MAX_ENTRIES,
  usernameHistoryAtom,
} from "./useInputHistory";
import { useMe } from "./useMe";
import { getHistory, putHistory } from "../services/history";

export function useHistorySync() {
  const { data: me } = useMe();
  const [usernames, setUsernames] = useAtom(usernameHistoryAtom);
  const [urls, setUrls] = useAtom(deckUrlHistoryAtom);
  const userId = me?.id;
  const previousUser = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (previousUser.current !== undefined && userId !== previousUser.current) {
      setUsernames([]);
      setUrls([]);
    }
    previousUser.current = userId;
    if (userId === undefined) return;
    let cancelled = false;
    (async () => {
      const server = await getHistory();
      if (cancelled) return;
      const merge = (
        kind: "user" | "url",
        local: string[],
        set: (v: string[]) => void,
      ) => {
        const remote = server
          .filter((e) => e.kind === kind)
          .map((e) => e.value);
        set([...new Set([...remote, ...local])].slice(0, MAX_ENTRIES));
        local
          .filter((v) => !remote.includes(v))
          .forEach((value) => putHistory({ kind, value }).catch(() => {}));
      };
      merge("user", usernames, setUsernames);
      merge("url", urls, setUrls);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
    // run only when the logged-in user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
}
