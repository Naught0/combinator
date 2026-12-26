/** Turns a combo and its animation into one snapshot of the board per move */
import { START_ZONES } from "./startZones";

export const ZONES = [
  "battlefield",
  "stack",
  "exile",
  "hand",
  "library",
  "graveyard",
  "opponent hand",
  "opponent library",
  "opponent graveyard",
] as const;
export type Zone = (typeof ZONES)[number];

/** Zones whose cards are face down */
export const HIDDEN_ZONES: Zone[] = [
  "library",
  "opponent library",
  "opponent hand",
];

export interface BoardCard {
  name: string;
  type?: string;
  image?: string;
  oracleText?: string;
  /** Text of a stand-in for a prerequisite that names no card */
  text?: string;
  /** The card this one is tucked under */
  under?: string;
  isToken?: boolean;
  /** Set on an ability waiting on the stack */
  ability?: "trigger" | "activated";
  source?: string;
}

export interface FloatingMana {
  symbol: string;
  from?: string;
  sourceId?: string;
  only?: string;
}

/** What a card is doing in a frame, and the word it is labelled with */
export interface Acting {
  card?: string;
  verb: AnimationVerb;
  label?: string;
}

export interface State {
  cards: Record<string, BoardCard>;
  /** Card ids by zone, top card last */
  zones: Record<Zone, string[]>;
  mana: FloatingMana[];
  tapped: string[];
  life: Partial<Record<Player, number>>;
  counters: Record<string, Record<string, number>>;
  storm: number;
  /** Library cards everyone saw go in */
  known: Record<string, "visible" | "shuffled">;
  phases: { name: string; added?: boolean }[];
  phaseAt: number;
}

export interface Frame extends State {
  /** Index of the written step, -1 in the starting position */
  step: number;
  /** Round of a loop, 0 outside one */
  round: number;
  /** Frames that play from one press share a number */
  move: number;
  auto: boolean;
  acting: Acting[];
  caption: string;
  newPhases: number;
}

/** A move the board doesn't allow, such as casting a card from the wrong zone */
export class UnplayableError extends Error {}

const STARTING_LIFE = 40;
const GENERIC = "generic";

/** Default zones of the verbs that move cards */
const MOVES: Partial<
  Record<AnimationVerb, { from?: AnimationZone; to?: AnimationZone }>
> = {
  move: {},
  cast: { from: "hand", to: "stack" },
  resolve: { from: "stack" },
  draw: { from: "library", to: "hand" },
  mill: { from: "library", to: "graveyard" },
  discard: { from: "hand", to: "graveyard" },
  sacrifice: { from: "battlefield", to: "graveyard" },
  exile: { to: "exile" },
  return: { from: "graveyard" },
  dies: { from: "battlefield", to: "graveyard" },
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const zoneName = (zone: Zone) =>
  zone.startsWith("opponent ")
    ? `Opponent's ${capitalize(zone.slice(9))}`
    : capitalize(zone);

const phaseName = (name: string) =>
  `${name} ${/main$|^combat$/.test(name) ? "phase" : "step"}`;

const zoneOf = (zone: AnimationZone, who?: Player): Zone =>
  who === "opponent" &&
  (zone === "hand" || zone === "library" || zone === "graveyard")
    ? `opponent ${zone}`
    : zone;

const parseSymbols = (cost = "") =>
  [...cost.matchAll(/\{(.*?)\}/g)].map((m) => m[1]);

const isNumber = (s: string) => /^\d+$/.test(s);

/** Mana symbols to draw, with all generic mana as one number */
export const manaSymbols = (mana: FloatingMana[]) => {
  const generic = mana.filter((m) => m.symbol === GENERIC).length;
  return [
    ...(generic ? [`{${generic}}`] : []),
    ...mana.filter((m) => m.symbol !== GENERIC).map((m) => `{${m.symbol}}`),
  ];
};

const makeMana = (
  cost: string,
  source?: Omit<FloatingMana, "symbol">,
): FloatingMana[] =>
  parseSymbols(cost)
    .flatMap((s) => (isNumber(s) ? Array<string>(+s).fill(GENERIC) : [s]))
    .map((symbol) => ({ symbol, ...source }));

const findZone = (state: State, id: string) => {
  const zone = ZONES.find((z) => state.zones[z].includes(id));
  if (!zone) throw new UnplayableError(`Card "${id}" is not on the board`);
  return zone;
};

const takeCard = (state: State, id: string) => {
  const zone = findZone(state, id);
  state.zones[zone] = state.zones[zone].filter((c) => c !== id);
};

const changeLife = (state: State, who: Player, by: number) => {
  state.life[who] = (state.life[who] ?? STARTING_LIFE) + by;
};

function payCosts(state: State, { pay, payLife, use = [] }: AnimationAction) {
  const spend = (canPay: (m: FloatingMana) => boolean) => {
    const isNamed = (m: FloatingMana) =>
      !!m.sourceId && use.includes(m.sourceId);
    const usable = state.mana.filter(
      (m) => (!m.only || isNamed(m)) && canPay(m),
    );
    // Named sources first, then generic, then colorless, then the oldest
    const spent =
      usable.find(isNamed) ??
      usable.find((m) => m.symbol === GENERIC) ??
      usable.find((m) => m.symbol === "C") ??
      usable[0];
    if (!spent) throw new UnplayableError(`Cannot pay ${pay}`);
    state.mana.splice(state.mana.indexOf(spent), 1);
  };
  const cost = parseSymbols(pay);
  for (const s of cost.filter((s) => !isNumber(s))) {
    spend((m) => m.symbol === s);
  }
  for (const s of cost.filter(isNumber)) {
    for (let i = 0; i < +s; i++) spend(() => true);
  }
  if (payLife) changeLife(state, "you", -payLife);
}

export function canPay(state: State, action: AnimationAction) {
  try {
    payCosts(
      { ...state, mana: [...state.mana], life: { ...state.life } },
      action,
    );
    return true;
  } catch (error) {
    if (error instanceof UnplayableError) return false;
    throw error;
  }
}

const costText = ({ pay, payLife }: AnimationAction) => {
  const costs = [pay !== "{0}" && pay, payLife && `${payLife} life`].filter(
    Boolean,
  );
  return costs.length ? `, paying ${costs.join(" and ")}` : "";
};

const tapCard = (state: State, id: string) => {
  if (findZone(state, id) !== "battlefield" || state.tapped.includes(id)) {
    throw new UnplayableError(`Card "${id}" cannot be tapped`);
  }
  state.tapped.push(id);
};

/** An ability without an id is a mana ability, which doesn't use the stack */
function stackAbility(state: State, action: AnimationAction) {
  if (!action.as || !action.card) return;
  const source = state.cards[action.card];
  const { ability } = action;
  state.cards[action.as] = {
    name: source.name,
    image: source.image,
    text:
      typeof ability === "number"
        ? (source.oracleText?.split("\n")[ability] ?? source.oracleText)
        : ability,
    ability: action.do === "trigger" ? "trigger" : "activated",
    source: action.card,
  };
  state.zones.stack.push(action.as);
}

function moveCards(state: State, action: AnimationAction): string {
  const { do: verb, card, who } = action;
  const defaults = MOVES[verb] ?? {};

  if (card && verb === "resolve" && !action.to) {
    takeCard(state, card);
    payCosts(state, action);
    return `The ${state.cards[card].name.replace(/^(The|Any) /, "")} ability resolves${costText(action)}`;
  }
  // A sacrificed card is already in the graveyard when it dies
  if (card && verb === "dies" && state.zones.graveyard.includes(card)) {
    return `${state.cards[card].name} dies`;
  }

  const home = defaults.from && zoneOf(defaults.from, who);
  const from = action.from
    ? zoneOf(action.from, who)
    : (home ?? findZone(state, card ?? ""));
  const target = action.to ?? defaults.to;
  if (!target) throw new UnplayableError(`"${verb}" needs a zone to move to`);
  const to = zoneOf(target, who);

  if (card && !state.zones[from].includes(card)) {
    throw new UnplayableError(`Card "${card}" is not in ${from}`);
  }
  let moving = card ? [card] : [];
  if (!card) {
    const pool = state.zones[from].filter((c) => !action.except?.includes(c));
    const count = action.count === "all" ? pool.length : (action.count ?? 1);
    if (action.count !== "all" && pool.length < count) {
      throw new UnplayableError(`Cannot ${verb} ${count} from ${from}`);
    }
    moving = pool.slice(pool.length - count);
  }

  payCosts(state, action);
  state.zones[from] = state.zones[from].filter((c) => !moving.includes(c));
  const pile = state.zones[to];
  const { position = "top" } = action;
  const fromTop =
    position === "top" ? 1 : position === "bottom" ? pile.length + 1 : position;
  pile.splice(Math.max(0, pile.length - fromTop + 1), 0, ...moving);
  state.tapped = state.tapped.filter((c) => !moving.includes(c));
  if (action.tapped) state.tapped.push(...moving);
  if (to !== "exile") {
    for (const id of moving) delete state.cards[id].under;
  }
  if (verb === "cast") state.storm++;

  const what = card
    ? state.cards[card].name
    : `${moving.length} card${moving.length === 1 ? "" : "s"}`;
  const the = (zone: Zone) =>
    zone.startsWith("opponent ")
      ? `the opponent's ${zone.slice(9)}`
      : zone === "exile" || zone === "hand"
        ? zone
        : `the ${zone}`;
  if (verb === "dies") return `${what} ${moving.length === 1 ? "dies" : "die"}`;
  if (verb === "resolve") {
    return to === "battlefield"
      ? `${what} resolves and enters the battlefield`
      : `${what} resolves and goes to ${to === "exile" ? to : `the ${to}`}`;
  }
  const tail =
    verb === "move" || verb === "return"
      ? ` to ${the(to)}`
      : action.from && from !== home
        ? ` from ${the(from)}`
        : "";
  const start = who ? `Opponent ${verb}s` : capitalize(verb);
  return `${start} ${what}${tail}${costText(action)}`;
}

/** Changes the state and returns a caption for what happened */
function perform(state: State, action: AnimationAction): string {
  const { card = "" } = action;
  const name = state.cards[card]?.name;

  switch (action.do) {
    case "create": {
      const original = action.of ? state.cards[action.of] : undefined;
      const to = action.to ?? "battlefield";
      state.cards[card] = {
        name: action.name ?? original?.name ?? card,
        type: action.type ?? original?.type ?? "Token",
        image: original?.image,
        isToken: !!original && to === "battlefield",
        under: action.under,
      };
      state.zones[to].push(card);
      if (action.tapped) state.tapped.push(card);
      return `${original ? "Copy" : "Create"} ${state.cards[card].name}`;
    }
    case "remove":
      takeCard(state, card);
      return `${name} leaves`;
    case "mana":
      state.mana.push(
        ...makeMana(String(action.add), {
          from: name,
          sourceId: card,
          only: action.only,
        }),
      );
      return `Add ${action.add}${action.only ? `. ${action.only}` : ""}`;
    case "life": {
      const { who = "you", by = 0 } = action;
      changeLife(state, who, by);
      const verb = by < 0 ? "lose" : "gain";
      return `${capitalize(who)} ${verb}${who === "you" ? "" : "s"} ${Math.abs(by)} life`;
    }
    case "activate":
      payCosts(state, action);
      if (action.tap) tapCard(state, card);
      stackAbility(state, action);
      return `Activate ${name}${costText(action)}`;
    case "trigger": {
      stackAbility(state, action);
      if (!action.storm) return `${name} triggers`;
      const n = state.storm - 1;
      return `Storm: ${n} spell${n === 1 ? " was" : "s were"} cast before it, so it makes ${n} ${n === 1 ? "copy" : "copies"}`;
    }
    case "tap":
      tapCard(state, card);
      return `Tap ${name}`;
    case "untap":
      payCosts(state, action);
      state.tapped = state.tapped.filter((c) => c !== card);
      return `Untap ${name}${costText(action)}`;
    case "shuffle": {
      // Known cards go under the filler, so an unnamed draw takes filler
      const { library } = state.zones;
      const known = library.filter((c) => state.known[c]);
      for (const id of known) state.known[id] = "shuffled";
      state.zones.library = [
        ...known,
        ...library.filter((c) => !state.known[c]),
      ];
      return "Shuffle the library";
    }
    case "counter": {
      const { kind = "", add = 1 } = action;
      const counters = (state.counters[card] ??= {});
      counters[kind] = (counters[kind] ?? 0) + +add;
      if (!counters[kind]) delete counters[kind];
      return `Put ${+add === 1 ? "a" : add} ${kind} counter${+add === 1 ? "" : "s"} on ${name}`;
    }
    case "phase":
      state.phaseAt++;
      return `The ${state.phases[state.phaseAt].added ? "additional " : ""}${phaseName(action.name ?? "")} begins`;
    case "addPhases": {
      const added = action.names ?? [];
      state.phases.splice(
        state.phaseAt + 1,
        0,
        ...added.map((name) => ({ name, added: true })),
      );
      return `Add an additional ${added.map(phaseName).join(" and ")}`;
    }
    case "note":
      return "";
    default:
      return moveCards(state, action);
  }
}

/** Plays one action, and drops the counters of cards that left */
export function play(state: State, action: AnimationAction): string {
  const happened = perform(state, action);
  for (const id of Object.keys(state.counters)) {
    if (!state.zones.battlefield.includes(id)) delete state.counters[id];
  }
  return happened;
}

const LABELS: Partial<Record<AnimationVerb, string>> = {
  mana: "Add mana",
  counter: "Counter",
  remove: undefined,
  phase: undefined,
  addPhases: undefined,
  move: undefined,
};

function labelFor(action: AnimationAction) {
  if (action.do === "life") {
    const { by = 0 } = action;
    return `${by > 0 ? "+" : "−"}${Math.abs(by)} life`;
  }
  if (action.do === "note") {
    // A caption about a replacement effect labels its card
    const { note = "" } = action;
    if (/^Dredge \d/.test(note)) return "Dredge";
    if (/^Target /.test(note)) return "Target";
    const word = / (doubles|replaces) /.exec(note)?.[1];
    return word && capitalize(word);
  }
  return action.do in LABELS ? LABELS[action.do] : capitalize(action.do);
}

/** "Sacrifice Food; sacrifice Food" reads as "Sacrifice Food ×2" */
function joinCaptions(captions: string[]) {
  const counts = new Map<string, { text: string; count: number }>();
  for (const text of captions.filter(Boolean)) {
    const entry = counts.get(text.toLowerCase());
    if (entry) entry.count++;
    else counts.set(text.toLowerCase(), { text, count: 1 });
  }
  return [...counts.values()]
    .map(({ text, count }) => (count > 1 ? `${text} ×${count}` : text))
    .join("; ");
}

export function startingState(
  combo: AlmostIncluded,
  animation: ComboAnimation,
  deckCards: DeckCard[],
): State {
  const state: State = {
    cards: {},
    zones: Object.fromEntries(
      ZONES.map((z) => [z, [] as string[]]),
    ) as State["zones"],
    mana: makeMana(combo.manaNeeded),
    tapped: [],
    life: { ...animation.life },
    counters: {},
    storm: 0,
    known: {},
    phases: (animation.phases ?? []).map((name) => ({ name })),
    phaseAt: animation.phase
      ? (animation.phases ?? []).indexOf(animation.phase)
      : -1,
  };

  const objects: (AnimationObject & Partial<BoardCard>)[] = [
    ...combo.uses.flatMap(({ card, zoneLocations }) => {
      if (!card) return [];
      const id = String(card.id);
      const deckCard = deckCards.find((c) => c.name === card.name);
      return {
        id,
        name: card.name,
        type: deckCard?.type || undefined,
        image: deckCard?.image,
        oracleText: deckCard?.oracle_text,
        zone: START_ZONES[zoneLocations[0]],
        ...animation.cards?.[id],
      };
    }),
    ...(animation.objects ?? []),
  ];
  for (const object of objects) {
    const { id, zone, count, owner, tapped, counters, ...card } = object;
    const ids = count
      ? Array.from({ length: count }, (_, i) => `${id}-${i + 1}`)
      : [id];
    for (const cardId of ids) {
      state.cards[cardId] = { ...card };
      state.zones[zoneOf(zone, owner)].push(cardId);
      if (tapped) state.tapped.push(cardId);
      if (counters) state.counters[cardId] = { ...counters };
    }
  }
  return state;
}

export function buildFrames(
  combo: AlmostIncluded,
  animation: ComboAnimation,
  deckCards: DeckCard[],
): Frame[] {
  const state = startingState(combo, animation, deckCards);
  const conditions = new Map(animation.conditions?.map((c) => [c.id, c.text]));
  const frames: Frame[] = [];

  const snapshot = (
    step: number,
    round: number,
    caption: string,
    acting: Acting[] = [],
    auto = false,
  ) => {
    const last = frames.at(-1);
    frames.push({
      ...structuredClone(state),
      step,
      round,
      caption,
      acting,
      auto,
      move: last ? last.move + (auto ? 0 : 1) : 0,
      newPhases: 0,
    });
  };

  const playStep = (index: number, round: number) => {
    const step = animation.steps[index];
    if ("repeat" in step) {
      const { from, times, note } = step.repeat;
      snapshot(index, 0, note ?? "");
      for (let n = 2; n <= times; n++) {
        for (let i = from - 1; i < index; i++) playStep(i, n);
      }
      return;
    }

    let captions: string[] = [];
    for (const raw of step) {
      if (raw.round && raw.round !== (round || 1)) continue;
      // Tokens that stay from one round to the next need an id for each round
      const inRound = (id?: string) => id?.replace("{round}", `${round || 1}`);
      const action = { ...raw, card: inRound(raw.card), as: inRound(raw.as) };

      const before = frames[frames.length - 1];
      const caption = action.note && !action.storm ? action.note : "";
      const happened = play(state, action);
      const { library } = state.zones;
      for (const id of Object.keys(state.known)) {
        if (!library.includes(id)) delete state.known[id];
      }
      for (const id of library) {
        const was = ZONES.find((z) => before.zones[z].includes(id));
        if (was && !HIDDEN_ZONES.includes(was)) state.known[id] = "visible";
      }

      const { card } = action;
      const ability = card ? before.cards[card] : undefined;
      const moved = ZONES.flatMap((z) =>
        state.zones[z].filter((id) => !before.zones[z].includes(id)),
      ).pop();
      const acting: Acting = {
        card:
          (ability?.ability && ability.source) ??
          card ??
          moved ??
          (action.do === "shuffle" ? library.at(-1) : undefined),
        verb: action.do,
        label: labelFor(action),
      };
      const text = caption || happened;

      if (!action.with) {
        captions = [text];
        snapshot(index, round, text, [acting], action.auto);
        frames[frames.length - 1].newPhases = action.names?.length ?? 0;
        continue;
      }
      // Such as discarding an empty hand
      if (!acting.card) continue;
      captions.push(
        Object.values(state.cards).some((c) => text.startsWith(c.name))
          ? text
          : text.charAt(0).toLowerCase() + text.slice(1),
      );
      Object.assign(before, structuredClone(state), {
        acting: [...before.acting, acting],
        caption: joinCaptions(captions),
      });
    }
  };

  // Labels act like cards in captions but are in no zone
  for (const [id, name] of conditions) state.cards[id] = { name };
  snapshot(-1, 0, "");
  for (let i = 0; i < animation.steps.length; i++) playStep(i, 0);

  // A life total that changes at any point is shown from the start
  const players = frames.flatMap((f) => Object.keys(f.life)) as Player[];
  for (const frame of frames) {
    for (const who of players) frame.life[who] ??= STARTING_LIFE;
  }
  return frames;
}
