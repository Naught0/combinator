type AnimationZone =
  | "hand"
  | "battlefield"
  | "graveyard"
  | "exile"
  | "library"
  | "stack";

type Player = "you" | "opponent";

type AnimationVerb =
  | "activate"
  | "addPhases"
  | "cast"
  | "counter"
  | "create"
  | "dies"
  | "discard"
  | "draw"
  | "exile"
  | "life"
  | "mana"
  | "mill"
  | "move"
  | "note"
  | "phase"
  | "remove"
  | "resolve"
  | "return"
  | "sacrifice"
  | "shuffle"
  | "tap"
  | "trigger"
  | "untap";

/** One discrete move. Cards of the combo go by their Commander Spellbook card id. */
interface AnimationAction {
  do: AnimationVerb;
  card?: string;
  /** Id of the ability this puts on the stack. Without it, a mana ability. */
  as?: string;
  /** The card a new object copies */
  of?: string;
  from?: AnimationZone;
  to?: AnimationZone;
  count?: number | "all";
  except?: string[];
  /** Plays together with the action before it */
  with?: boolean;
  /** Follows from the action before it, such as an ability resolving */
  auto?: boolean;
  /** Plays only in this round of a loop */
  round?: number;
  pay?: string;
  payLife?: number;
  /** Mana this makes or, for counters, how many */
  add?: string | number;
  /** Restriction on the mana this makes */
  only?: string;
  /** Sources whose mana is spent first */
  use?: string[];
  tap?: boolean;
  tapped?: boolean;
  who?: Player;
  by?: number;
  name?: string;
  /** Type line of a new object */
  type?: string;
  names?: string[];
  kind?: string;
  under?: string;
  storm?: boolean;
  /** Library position: top (default), bottom, or a number from the top */
  position?: "top" | "bottom" | number;
  note?: string;
  /** The ability's text: a line number of the card's oracle text, or the words */
  ability?: number | string;
}

interface AnimationRepeat {
  repeat: { from: number; times: number; note?: string };
}

/** A starting object that isn't one of the combo's cards, such as a token */
interface AnimationObject {
  id: string;
  name: string;
  zone: AnimationZone;
  type?: string;
  count?: number;
  /** Stands for a prerequisite that names no card; the text says what it does */
  text?: string;
  under?: string;
  owner?: "opponent";
  tapped?: boolean;
  counters?: Record<string, number>;
}

/** What Commander Spellbook can't supply about a combo. See ComboAnimation/data */
interface ComboAnimation {
  /** One entry per written step */
  steps: (AnimationAction[] | AnimationRepeat)[];
  objects?: AnimationObject[];
  /** Starting details of the combo's own cards */
  cards?: Record<
    string,
    Partial<Pick<AnimationObject, "zone" | "tapped" | "counters" | "under">>
  >;
  /** Prerequisites too vague for a card, shown as labels */
  conditions?: { id: string; text: string }[];
  life?: Partial<Record<Player, number>>;
  handLimit?: number;
  phases?: string[];
  phase?: string;
  /** Prerequisites to highlight that aren't cards, such as "life:you" */
  highlight?: string[];
}
