import { FC } from "react";
import { DeckTile } from "./components/DeckTile";
import { isCommanderFormat } from "./DeckFormat";
import { formats } from "./util/moxfield";

interface Props {
  deck: Deck;
}

const formatName = (format: string) =>
  format === "none"
    ? null
    : (formats.find((f) => f.value === format)?.display ?? format);

/** A deck from a Moxfield user's list. */
export const Deck: FC<Props> = ({ deck }) => (
  <DeckTile
    to={`/user/moxfield/${deck.authors[0].userName}/deck/${deck.publicId}`}
    name={deck.name}
    backgroundImage={
      deck.mainCardId &&
      `https://assets.moxfield.net/cards/card-${deck.mainCardId}-art_crop.webp`
    }
    details={[
      formatName(deck.format),
      `${deck.mainboardCount} cards`,
      new Date(deck.lastUpdatedAtUtc).toLocaleDateString(undefined, {
        month: "short",
        year: "numeric",
      }),
    ]}
    comboCount={deck.combo_count}
    bracket={
      isCommanderFormat(deck.format) ? deck.bracket || deck.autoBracket : null
    }
    illegal={!deck.isLegal}
  />
);
