<div align="center">

<img src="frontend/public/logo.svg" alt="" width="110" />

# MTG Combinator

Infinite combos, finite brain cells.

**[mtgcombinator.com](https://mtgcombinator.com)**

</div>

<!-- Uncomment once these files are in docs/screenshots

![A deck's combos](docs/screenshots/combos.png)

| Add 1 | Combo details | On a phone |
| :---: | :---: | :---: |
| ![Combos that are one card away](docs/screenshots/add-one.png) | ![A combo's cards and steps](docs/screenshots/combo.png) | ![The combo list on a phone](docs/screenshots/phone.png) |

-->

Give it a Magic deck and it shows you every combo in there, including the ones you
didn't mean to build. Paste a link from Moxfield, Archidekt or MTGGoldfish, or just
paste the card list.

It also does a few other things:

- **Add 1** lists the combos you're a single card away from.
- Look up a Moxfield user to browse their decks. Log in with Discord and you can sort
  them by number of combos.
- Logging in also lets you save decks and people, and keeps your settings and history
  on every device.
- Commander decks get their bracket, their game changers, and an EDHREC tab with salt
  scores and cards to consider.

## Running it locally

You need Docker. Put this in `server/.env`:

```sh
ENV=dev
MOXFIELD_USER_AGENT="..."
```

Moxfield only answers user agents it has approved, so ask them for one if you want
Moxfield decks. The other sites work without it.

Then put this in `frontend/.env`:

```sh
VITE_API_URL=http://localhost:8000
```

And start it:

```sh
docker compose -f compose.dev.yml up --build
```

The site is at `localhost:3000` and the API is at `localhost:8000`. Discord login needs
a few more variables, all listed in [`.example-env`](.example-env). Leave the Turso ones
empty and accounts go in a local SQLite file.

Server tests:

```sh
cd server
uv run pytest
```

The server is FastAPI and the frontend is React. [docs/caching.md](docs/caching.md)
covers how decks and combos are stored, [docs/edhrec.md](docs/edhrec.md) covers the
EDHREC tab, and [TODO.md](TODO.md) has what's left to do.

## Thanks

The combos come from [Commander Spellbook](https://commanderspellbook.com), which does
the actual hard part. Card data and images are from [Scryfall](https://scryfall.com).
Decks come from [Moxfield](https://moxfield.com), [Archidekt](https://archidekt.com) and
[MTGGoldfish](https://www.mtggoldfish.com), and the salt is from
[EDHREC](https://edhrec.com).
