import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { defaultShouldDehydrateQuery, type Query } from "@tanstack/react-query";
import type { PersistQueryClientOptions } from "@tanstack/react-query-persist-client";
import { del, get, set } from "idb-keyval";

/** How long a saved answer stays usable. Queries must live this long in memory too. */
export const PERSIST_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// Bump when a saved response shape changes so old saves are dropped, not misread
const CACHE_VERSION = "1";

// Public data worth showing instantly on the next visit. Login state and scan
// progress are left out: those must come from the server each time.
const PERSISTED_KEYS = new Set([
  "deck-data",
  "combo-data",
  "template-cards",
  "moxfield-decks",
]);

const shouldDehydrateQuery = (query: Query) =>
  defaultShouldDehydrateQuery(query) &&
  PERSISTED_KEYS.has(String(query.queryKey[0]));

// IndexedDB, not localStorage: it is async, so a large cache never blocks the page
const persister = createAsyncStoragePersister({
  storage: {
    getItem: (key) => get<string>(key).then((v) => v ?? null),
    setItem: (key, value) => set(key, value),
    removeItem: (key) => del(key),
  },
  key: "combinator-query-cache",
});

export const persistOptions: Omit<PersistQueryClientOptions, "queryClient"> = {
  persister,
  maxAge: PERSIST_MAX_AGE_MS,
  buster: CACHE_VERSION,
  dehydrateOptions: { shouldDehydrateQuery },
};
