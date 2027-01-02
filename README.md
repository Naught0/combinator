<div align="center">

<img src="frontend/public/logo.svg" alt="" width="110" />

# MTG Combinator

Infinite combos, finite brain cells.

**[mtgcombinator.com](https://mtgcombinator.com)**

</div>

![The home page, asking for a Moxfield username, a deck link or a card list](docs/screenshots/home.webp)

Returns all the combos in your Magic: The Gathering deck. Takes a Moxfield, Archidekt or
MTGGoldfish link, or a pasted card list.

![A deck's combos, with the cards in each one fanned out](docs/screenshots/combos.webp)

- **Add 1**: combos you're one card away from
- Browse a Moxfield user's decks, sort by combo count (needs login)
- Save decks and people (needs login)
- Brackets, game changers, EDHREC suggestions and salt scores for Commander decks

![The EDHREC tab, with the deck's key combo cards, its salt and cards to consider](docs/screenshots/edhrec.webp)

## Running it locally

Needs Docker.

`server/.env`:

```sh
ENV=dev
MOXFIELD_USER_AGENT="..."
```

Moxfield decks need a user agent approved by Moxfield.

`frontend/.env`:

```sh
VITE_API_URL=http://localhost:8000
```

Run it:

```sh
docker compose -f compose.dev.yml up --build
```

Site: `localhost:3000`, API: `localhost:8000`. Discord login needs more variables, see
[`.example-env`](.example-env).

Server tests:

```sh
cd server
uv run pytest
```

Built with FastAPI and React. More in [docs/caching.md](docs/caching.md),
[docs/edhrec.md](docs/edhrec.md) and [TODO.md](TODO.md).

## Depends on

- Combos: [Commander Spellbook](https://commanderspellbook.com)
- Cards: [Scryfall](https://scryfall.com)
- Decks: [Moxfield](https://moxfield.com), [Archidekt](https://archidekt.com), [MTGGoldfish](https://www.mtggoldfish.com)
- Suggestions, salt scores, articles: [EDHREC](https://edhrec.com)

## AI disclosure

I built this by hand years ago. I had lots of feature ideas but no motivation to work on
it for a long time. Now I use several open weight models and Claude to build new features.
