# Caching: intent and current state

This file is the source of truth for how caching is supposed to work. If the
code and this file disagree, one of them is a bug.

## Intent

- **Two layers: the database, then the browser.** The server database is the
  shared copy, so a different browser or a logged out visitor never starts
  cold. On top of that, the browser keeps the React Query cache in IndexedDB,
  so revisiting a deck in the same browser paints instantly with no request at
  all. Never localStorage: it is synchronous and small.
- **Everything is public, so everything is cached for everyone.** No private
  decks are ever shown. A deck, its combos and a user's deck list are cached
  whether or not the person loading them is logged in.
- **Logged in users get their whole collection stored**: the deck list, every
  deck, and every deck's combo results, all in the database.
- **Stale first, always.** Serve what we already have immediately. Then check
  in the background and update in place. Never make someone wait on Moxfield,
  Scryfall or Commander Spellbook when we have an older answer.
- **Rechecks happen when someone views the deck, never on a timer.** There is no
  background job re-verifying old decks or combos. Viewing a deck shows the stored
  copy at once, then checks in the background whether the deck or its combos
  changed, with a spinner on the deck and a notice if something was updated.
  It is the old live-fetch behaviour, with the stored copy shown first.
- **Update piecemeal.** Only refetch a deck when its Moxfield `updated` time
  changed. Only recompute combos when the deck's cards changed or the combo
  results themselves are updated. Everything else stays as stored.
- **Show that an update is happening.** The deck shows a spinner while a
  background refresh runs, and a notification when an update was found.

## Current state (what the code does today)

Tables live in the cache database (`CACHE_DB_PATH`, `server/app/db.py`):

| Table | Holds |
| --- | --- |
| `deck_cache` | a fetched deck (meta + cards), stored on every server fetch (deck page, scan, change check); least recently used eviction at 30k rows |
| `deck_snapshots` | combos for a card list, keyed by its hash, stored as Commander Spellbook returned them and shaped like `POST /api/combo` when served. **Never deleted**: always ready to serve, replaced in place when a recheck finds new results |
| `deck_meta` | per deck: owner, Moxfield updated time, card hash, combo and game changer counts. The combo count is of those legal in the deck's format, like the deck page's; `deck_snapshots` counts them all and how many each format bans (`illegal_json`) |
| `user_refresh` | when we last cheaply checked a user's decks for changes |
| `deck_index_jobs` | the background scan of a user's decks |
| `user_decks` | a user's deck list entries as Moxfield returned them (the catalog), filled by the scan and by the change check |
| `user_list_cache` | each Moxfield deck list response, keyed by its query, served first |
| `user_catalog` | set when a scan stored a user's complete list, so the catalog is trusted from then on |
| `edhrec_*` | EDHREC commander pages, salt scores and article links, shared by everyone. See [edhrec.md](edhrec.md) |

- `GET /api/deck/{source}/{id}/cached` serves a stored deck. The deck page shows
  it first with an "Updating" spinner while the live request runs.
- `GET /api/deck/{source}/{id}/link-preview` is what a shared deck link shows
  (name, author, format, bracket, combo count, art). Only the Cloudflare function
  in `frontend/functions/deck` calls it, to fill in the page's tags. Stored data
  only: it never fetches a deck and doesn't count as a use for eviction.
- `POST /api/user/moxfield/{user}/refresh` is the cheap change check: one search
  request, stopping at the first deck we already know is current.
- The scan (`deck_index_jobs`) only runs when a logged in user asks for it. A
  deck counts as done only with both its combos and a stored copy, so decks
  scanned before scans stored them show as pending and a rescan fills them in.
- Combo sorting reads the whole stored catalog from `user_decks` plus counts from
  `deck_meta` once a scan has stored the complete list (`user_catalog`), including while a later scan runs, with no Moxfield request and no 100 deck
  cap. A title/card search or bracket range still goes to Moxfield.
- (Before a scan finishes, combo sorting falls back to the first 100 decks from Moxfield.)
- Bracket sorting and filtering are done by Moxfield (`sortType=deckBracket`,
  `minBracket`/`maxBracket` on v2 search). Single decks come from Moxfield v3
  (`/v3/decks/all/{id}`), the only deck endpoint with brackets. There is no v3 search.

## Gaps against the intent

1. ~~User deck lists go to Moxfield on every request.~~ Fixed: `POST /api/user`
   answers from `user_list_cache` first (marked `cachedAt`); the page then asks
   `?live=1`, which fetches from Moxfield, stores it and swaps it in with an
   "Updating" spinner. The "user exists" check skips Moxfield for known users.
2. ~~Combo snapshots expire.~~ Fixed: there is no cleanup of combo data at all.
3. ~~The user page waits on the list request.~~ Fixed by 1.
4. Viewing a deck does not yet recompute combos to see whether the combo
   results themselves changed (only deck changes are noticed).
5. ~~The React Query cache is in memory, so a reload shows loading states.~~
   Fixed: see "Browser cache" below.
6. A deck never seen in this browser still waits on two requests in a row: the
   stored deck, then its stored combos.

## Saved decks and people

"Saved" is the one private thing. It lives in the main database, not the cache,
and only its owner can read it: decks in `saved_decks`, people as `saved_user`
rows in `user_history`.

- A linked deck keeps a summary (name, format, art, card names for search) as of
  the last save or resync. Opening it goes to the normal deck page, which is live.
- A pasted list keeps its text and cards. It never goes into `deck_cache` or
  `deck_meta`.
- Changing cards on the deck page (`PATCH`) looks up only the cards being added.
- Combo counts come from `deck_snapshots` by card hash, worked out in the
  background after a save, or when the deck page asks for its combos. A snapshot holds cards and combos, never who saved them.
- The browser doesn't save these answers (`saved-decks` isn't in
  `PERSISTED_KEYS`) and drops them on logout.

## Browser cache

`frontend/src/services/queryPersist.ts` saves the React Query cache to
IndexedDB (via `idb-keyval`) and restores it on load.

- Saved: `deck-data`, `combo-data`, `template-cards`, `moxfield-decks`. All of it
  is public. Not saved: login state, scan progress and change checks, which must
  come from the server each time.
- Saved copies are kept 7 days (`PERSIST_MAX_AGE_MS`). `gcTime` matches, or
  unused queries would drop out of the save.
- A restored query older than `staleTime` (5 min) shows at once and refetches in
  the background, with the usual "Updating" spinner and change toast.
- Bump `CACHE_VERSION` when a saved response shape changes, so old saves are
  thrown out instead of misread.

## Scan scope

A scan covers every deck (`scope=all`) or only Commander decks
(`scope=commander`, listed from Moxfield with `fmt=commander`). The scope is kept
on the job, so a resumed scan keeps it, and on `user_catalog`. A Commander-only
catalog answers combo sorts filtered to Commander; other filters go to Moxfield
until a full scan. A Commander-only scan never removes the user's other decks
from the catalog, and a full catalog is never narrowed back to Commander.

## Scan limits

- One running scan per logged-in user. That is the only standing limit.
- Off by default, kept as hooks in case we need them: `INDEX_MAX_RUNNING_JOBS`
  (server-wide cap, 0 = none), `INDEX_LOCK_SECONDS` (cooldown before the same
  Moxfield user can be rescanned), `INDEX_SECONDS_BETWEEN_DECKS` (sleep per deck).
- Moxfield requests from scans and change checks share one bucket,
  `MOXFIELD_BULK_MAX_RPS` (default 2/s), as a backstop. Computing combos is the
  real pace of a scan, about what a regular user could do by hand.

## Dev notes

- The dev cache DB lives on the `cache-data` Docker volume at `/data`. SQLite
  WAL does not work on the macOS bind mount, so keep it off `./server`.
- A restart (deploy, crash, `--reload` on a saved file) cuts off a running scan.
  On startup the server resumes any scan still marked running; decks already
  done are skipped. This relies on the server being a single process.
