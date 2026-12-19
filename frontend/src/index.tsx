import "@fontsource-variable/ibm-plex-sans";
import "@fontsource-variable/josefin-sans";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "mana-font";
import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import { App } from "./App";
import reportWebVitals from "./reportWebVitals";
import { DeckCombos } from "./routes/DeckCombos";
import { MoxfieldUser } from "./routes/MoxfieldUser";
import { RedirectDeck } from "./routes/RedirectDeck";
import { Search } from "./Search";
import "./style/index.css";
import { UserDeckCombos } from "./routes/UserDeckCombos";
import { Error } from "./Error";
import { PasteCombos } from "./routes/PasteCombos";
import { Account } from "./routes/Account";

// In-memory only: nothing survives a reload, so a refresh always gets fresh data
const STALE_TIME_MS = 5 * 60 * 1000;
const GC_TIME_MS = 30 * 60 * 1000;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: STALE_TIME_MS,
      retry: false,
      gcTime: GC_TIME_MS,
      refetchOnWindowFocus: false,
    },
  },
});

const elem = document.getElementById("root");
if (elem) {
  const root = createRoot(elem);
  root.render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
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
              <Route path="/paste/:deckId" element={<PasteCombos />} />
              <Route path="/deck/*" element={<RedirectDeck />} />
              <Route path="*" element={<Error />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </React.StrictMode>,
  );
}

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
