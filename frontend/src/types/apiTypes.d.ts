interface DeckMeta {
  name: string;
  author: string;
  url?: string;
  format?: string | null;
  bracket?: number | null;
  colors: string[];
  /** Missing when the deck's source doesn't say */
  commanders?: string[] | null;
}

type CardsWithImages = Record<string, string>;

interface DeckCard {
  id: string;
  name: string;
  image: string;
  oracle_text: string;
  type: string;
  game_changer?: boolean;
}

type DeckSource = "moxfield" | "archidekt" | "mtggoldfish" | "paste";
interface DeckData {
  id: string;
  source: DeckSource;
  meta?: DeckMeta;
  cards: DeckCard[];
  hash?: string | null;
  sig?: string | null;
  cached_at?: string;
}

interface CardResponse {
  cards: DeckCard[];
}

type CardType =
  | "artifact"
  | "battle"
  | "conspiracy"
  | "creature"
  | "enchantment"
  | "instant"
  | "land"
  | "phenomenon"
  | "plane"
  | "planeswalker"
  | "scheme"
  | "sorcery"
  | "tribal"
  | "vanguard";
