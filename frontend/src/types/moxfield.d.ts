interface CreatedByUser {
  userName: string;
  badges: string[];
}

interface Author {
  userName: string;
  badges: string[];
}

interface Deck {
  id: string;
  name: string;
  hasPrimer: boolean;
  format: Format;
  areCommentsEnabled: boolean;
  visibility: string;
  publicUrl: string;
  publicId: string;
  likeCount: number;
  viewCount: number;
  commentCount: number;
  isLegal: boolean;
  authorsCanEdit: boolean;
  isShared: boolean;
  mainCardId: string | null;
  mainCardIdIsCardFace: boolean;
  createdByUser: CreatedByUser;
  authors: Author[];
  createdAtUtc: Date;
  lastUpdatedAtUtc: Date;
  mainboardCount: number;
  sideboardCount: number;
  maybeboardCount: number;
  hubNames: string[];
  bracket?: number | null;
  autoBracket?: number | null;
  combo_count?: number | null;
  game_changer_count?: number | null;
}

interface MoxfieldDecksResults {
  /** set when the server answered from its stored copy */
  cachedAt?: string;
  considered?: number;
  totalAvailable?: number;
  pageNumber: number;
  pageSize: number;
  totalResults: number;
  totalPages: number;
  data: Deck[];
}

type Format =
  | "any"
  | "alchemy"
  | "archon"
  | "highlanderAustralian"
  | "historicBrawl"
  | "highlanderCanadian"
  | "centurion"
  | "commander"
  | "conquest"
  | "dandan"
  | "duelCommander"
  | "highlanderEuropean"
  | "explorer"
  | "gladiator"
  | "highlanderGauntlet"
  | "historic"
  | "legacy"
  | "leviathan"
  | "modern"
  | "oathbreaker"
  | "oldSchool"
  | "pauper"
  | "pauperEdh"
  | "pennyDreadful"
  | "pioneer"
  | "predh"
  | "premodern"
  | "primordial"
  | "duelCommanderRussian"
  | "standard"
  | "brawl"
  | "timeless"
  | "tinyLeaders"
  | "vintage"
  | "none";
