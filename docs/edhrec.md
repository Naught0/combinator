# EDHREC data: plan and intent

Adds an "EDHREC" tab to Commander decks. It isn't a copy of EDHREC: it uses their data
to say something about *this* deck that neither site shows alone, mostly about its
combos, and links to them for the rest.

## Permission

EDHREC has no official API. Their [terms](https://edhrec.com/terms) (read
2026-12-23) forbid scripts that "generate automated searches, requests, or
queries to the Site", and republishing the site's content without permission.
`robots.txt` allows these pages, but robots rules don't override the terms.

We chose to turn it on in production anyway (2027-01-01), as it credits EDHREC and
sends people there. No OK from them is recorded here. `compose.yml` sets `EDHREC_ENABLED=1` there;
the code's own default outside dev is still off. Set `EDHREC_USER_AGENT` in the
server's `.env` to something that names the site and a contact, as the default is
generic.

`EDHREC_ENABLED=0` turns it off anywhere, at once: no requests, no tab.

Worth asking them for in the same message: a salt score export, and whether
article text may be given to a language model.

## What is available

Seen in one sample of each page, 2026-12-23. `json.edhrec.com/pages/...` is what
their own site loads; it is undocumented and can change without notice.

| Source | Holds | Used |
| --- | --- | --- |
| `commanders/{slug}.json` | rank, deck count, salt, themes, average type split, mana curve, bracket and budget counts, rank by month, similar commanders, combos, articles, about 270 cards with deck count, synergy, lift and trend | yes |
| `top/salt.json` | 100 cards a page, saltiest first; 321 pages cover every card | first 5 pages |
| `edhrec.com/articles/feed` (RSS) | the 10 newest articles; the text marks each card by exact name | yes |
| `cards/{slug}.json` | one card's stats, similar cards, articles about it | articles only, for a deck's two biggest combo pieces |
| average decks, tags, precons, sets | not looked at | later, maybe |

Libraries: `pyedhrec` (0.0.2, February 2024) covers cards and commanders but not
salt, articles or the feed, and its cache is in memory only. We need three URLs and
a persistent shared cache, so we call them ourselves with `requests`.

**Salt** comes from an annual survey where players rate how salty a card makes
them, 0 to 4. The score is the average.

**Synergy** is how much more often a card is played with this commander than in
other decks that could run it. **Lift** is the same idea as a ratio.

## Being a good guest

1. Nothing is fetched until someone opens the tab. No timers, no crawling.
2. Every answer is stored in the cache database and shared by all visitors.
   A stored copy is always served first, however old; a refresh runs behind it.
3. Minimum age before asking again: commander 7 days, salt and cards 30 days, feed 12 hours,
   a page that doesn't exist 7 days.
4. One request at a time, at least 3 seconds apart, never in parallel.
5. At most 300 requests a day in total, counted in the database so restarts don't
   reset it.
6. `ETag` / `Last-Modified` are sent back, so an unchanged page costs them almost
   nothing.
7. A refusal (429, 403 or 5xx) or a timeout stops **all** EDHREC requests for an
   hour. Nothing is retried in a loop.
8. We never go through a deck card by card. At most two of its cards are looked up.
9. Card pictures come from Scryfall's image CDN, not from EDHREC.
10. Credit and traffic go back: every section links to EDHREC, and articles are a
    title, author, excerpt and link. The text of an article is read once to find card
    names and is not stored.

## How it fits together

- `server/app/sources/edhrec/client.py`: the only code that talks to EDHREC. All of
  the rules above live here.
- `server/app/sources/edhrec/parse.py`: turns their responses into our shapes.
  Pure functions, so a change on their side is fixed and tested in one place.
- `server/app/edhrec.py`: storage, refreshing, and the per-deck answer.
- `POST /api/edhrec/deck` takes card names, up to two commanders and up to two
  key cards to find articles about. It waits on
  EDHREC only for a commander nobody has looked up before. Salt and articles load
  in the background and are listed in `pending` until they arrive.
- `GET /api/edhrec/status` says whether to show the tab.

Tables, in the cache database: `edhrec_pages` (parsed commander pages, and when each
thing was last fetched), `edhrec_salt`, `edhrec_articles`, `edhrec_article_cards`,
`edhrec_state` (the daily count and any pause).

## The tab

1. **Commander**: art, the deck's combo counts, rank, and the commander's own salt. A
   picker when the commander isn't known.
2. **Combo core**: the cards the deck's combos depend on, and what losing the top one
   costs. **Your deck's salt**: its saltiest cards.
3. **Cards to consider**: ones that complete combos, with what those combos do and
   whether they're usual for this commander, or simply the best fit. Combo cards go by how
   many combos they complete, most first, then by how played they are with this
   commander; best fits go by how played they are. Six at most, then a link to Add 1 or EDHREC. Pasted decks get an Add button.
4. **Your own touch**: cards other decks with this commander don't usually run, split
   by whether a combo explains them. **Card types**: next to the average deck.
5. **Articles from EDHREC**: four at most, each labelled as theirs and tied to the
   commander, a key combo piece, or a card named in the title. Hidden when none fit; a
   passing mention of a deck's card isn't enough.

"Usual" means the card is on the commander's EDHREC page, which lists its 270 or so most
played cards.

## Later: a small deck assistant

Not built. This is what the data above is meant to make easy.

**Do the thinking in code, let the model talk.** Small models are bad at counting and
at remembering cards, and good at phrasing. Rank, filter and total on the server, and
give the model a short list of facts it only has to choose from.

**One compact context per deck**, built from what the endpoint already returns. Text
lines cost far fewer tokens than JSON:

```
DECK Miirym, Sentinel Wyrm | GUR | bracket 3 | 14 combos
SALT Cyclonic Rift 2.7, Rhystic Study 2.6
MISSING name | % of decks | synergy | salt | combos it completes
Dragon Tempest | 80 | +65 | - | 0
Terror of the Peaks | 59 | +45 | 1.4 | 2
COMBO Astral Dragon + Cursed Mirror => infinite ETB
```

About 40 suggestions, 10 salty cards and 10 combos should fit in roughly 1,500
tokens. The full oracle text of 100 cards would not, so send it only for cards the
question names.

**Slices worth precomputing**: suggestions that complete a combo; high synergy with
low salt ("strong but friendly"); salty cards with a less salty stand-in of the same
type; cards trending up; cards in the deck that few others play.

**`[[Card Name]]` in replies.** Ask for every card in double brackets, then swap each
for the existing `HoverableCard`. Check each name against the names in the context
first, and show an unknown one as plain text: that catches invented cards. While
streaming, hold back text after an unclosed `[[`.

**Brevity**: ask for two sentences at most, and also cap the output tokens. Small
models ignore length instructions.

**Where it runs**

| Option | For | Against |
| --- | --- | --- |
| Browser built-in model | free, private, no server | few browsers and devices, large first download, small context, weakest answers |
| Small hosted model | works everywhere, better answers | costs per message, so needs login and a limit |

Start with the hosted one behind login, with the context builder kept separate from
the model call so the browser one can be tried as an upgrade. Check current browser
support and model prices when building it.

**Articles**: don't put EDHREC's writing into a model without their OK. Titles, links
and which cards an article mentions are enough for "there's an article on this".

**Order**: context builder with tests, then `[[card]]` rendering, then a handful of
fixed questions ("what should I cut?") before open chat. Fixed questions are cheaper,
cacheable by deck hash, and show whether the context is good enough.
