import "@fontsource-variable/ibm-plex-sans";
import "@fontsource-variable/josefin-sans";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { PERSIST_MAX_AGE_MS, persistOptions } from "./services/queryPersist";
import "mana-font";
import React, { lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import { App } from "./App";
import reportWebVitals from "./reportWebVitals";
import { RedirectDeck } from "./routes/RedirectDeck";
import { Search } from "./Search";
import "./style/index.css";
import { Error } from "./Error";

// Each page loads its own chunk on first visit; the home page ships with the app
const DeckCombos = lazy(() =>
  import("./routes/DeckCombos").then((m) => ({ default: m.DeckCombos })),
);
const UserDeckCombos = lazy(() =>
  import("./routes/UserDeckCombos").then((m) => ({
    default: m.UserDeckCombos,
  })),
);
const MoxfieldUser = lazy(() =>
  import("./routes/MoxfieldUser").then((m) => ({ default: m.MoxfieldUser })),
);
const PasteCombos = lazy(() =>
  import("./routes/PasteCombos").then((m) => ({ default: m.PasteCombos })),
);
const Account = lazy(() =>
  import("./routes/Account").then((m) => ({ default: m.Account })),
);

const MyDecks = lazy(() =>
  import("./routes/MyDecks").then((m) => ({ default: m.MyDecks })),
);
const SavedDeck = lazy(() =>
  import("./routes/SavedDeck").then((m) => ({ default: m.SavedDeck })),
);

// Saved answers show at once on the next visit; anything older than this
// is refetched in the background while the saved copy stays on screen
const STALE_TIME_MS = 5 * 60 * 1000;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: STALE_TIME_MS,
      retry: false,
      // as long as the saved copy, or unused queries drop out of the save
      gcTime: PERSIST_MAX_AGE_MS,
      refetchOnWindowFocus: false,
    },
  },
});

const elem = document.getElementById("root");
if (elem) {
  const root = createRoot(elem);
  root.render(
    <React.StrictMode>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={persistOptions}
      >
        <BrowserRouter>
          <Routes>
            <Route element={<App />}>
              <Route path="/" element={<Search />} />
              <Route
                path="/user/moxfield/:userName"
                element={<MoxfieldUser />}
              />
              <Route
                path="/user/:source/:userId/deck/:deckId"
                element={<UserDeckCombos />}
              />
              <Route path="/deck/:source/:deckId" element={<DeckCombos />} />
              <Route path="/account" element={<Account />} />
              <Route path="/my-decks" element={<MyDecks />} />
              <Route path="/my-decks/:id" element={<SavedDeck />} />
              <Route path="/paste/:deckId" element={<PasteCombos />} />
              <Route path="/deck/*" element={<RedirectDeck />} />
              <Route path="*" element={<Error />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </PersistQueryClientProvider>
    </React.StrictMode>,
  );
}

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
