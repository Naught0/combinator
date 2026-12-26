import { START_ZONES } from "./startZones";
import {
  canPay,
  play,
  startingState,
  UnplayableError,
  ZONES,
  type State,
} from "./frames";
import {
  fits,
  isArtifactToken,
  nameReader,
  NUMBER,
  singular,
  splitSentences,
  toIndex,
  toNumber,
  typeFor,
} from "./wording";

/**
 * Writes a combo's animation from its steps.
 *
 * Each sentence is read as actions, and each action is played on the board as
 * it is read. That is how "the Treasure" or "it" finds its card, and how a
 * misreading shows: the next move isn't possible. Loops are read twice, the
 * second time from where the first round ended.
 *
 * Every word of a step has to be understood for it to play. If one isn't, the
 * combo is shown without its loop, and that step only as text.
 */

/** Wording the rules below don't cover */
export class UnclearError extends Error {}

const unclear = (what: string): never => {
  throw new UnclearError(what);
};

const LIBRARY_SIZE = 30;
const MOST_OBJECTS = 10;
const MOST_STARTS = 8;

const ITEM = "(?:#[\\w-]+#|itself|it)";
const ITEMS = `${ITEM}(?:(?:, and |, | and )${ITEM})*`;
const MANA = "(?:\\{[^}]+\\})+";
const END = "(?=$|,| and | from | to | onto | on | with | under | by | tapped)";
/** Cards by name or pronoun, or a phrase such as "the two Treasures" */
const THING = `(?:${ITEMS}|them|themselves|(?:(?:the|that|all|each|any)(?: ${NUMBER})?|(?:up to )?${NUMBER}) [A-Za-z' /+\\d-]+?(?: with (?:persist|undying))?)${END}`;

const OPPONENT =
  "(?:each|an|target|that|the) opponent|that player|each other player";

type Zones = keyof State["zones"];

interface Context {
  source?: string;
  /** What "it" can stand for, the likeliest first */
  it: string[];
  who: Player;
}

interface Step {
  sentences: string[];
  text: string;
}

/** One symbol for each mana, as a source that makes one at a time adds it */
const manaUnits = (mana = "") =>
  (mana.match(/\{[^}]+\}/g) ?? []).flatMap((s) =>
    /\d/.test(s) ? Array<string>(+s.slice(1, -1)).fill("{1}") : [s],
  );

const manaText = (units: string[]) => {
  const generic = units.filter((u) => u === "{1}").length;
  return (
    (generic ? `{${generic}}` : "") + units.filter((u) => u !== "{1}").join("")
  );
};

/** Rewrites the ways of saying the same thing to the one the rules know */
const simplify = (sentence: string) =>
  sentence
    .replace(/\} \{/g, "}{")
    .replace(/,? due to #[\w-]+#(?=$|,| and )/g, "")
    .replace(/, which is reduced by #[\w-]+#/g, "")
    .replace(
      / (?:and|plus) commander(?:'s)? tax(?:,? if (?:applicable|necessary|needed))?/g,
      "",
    )
    .replace(/(?: either)? from your hand or (?:from )?the command zone/g, "")
    .replace(
      / to your hand from your graveyard/g,
      " from your graveyard to your hand",
    )
    .replace(
      / (?:to|onto) the battlefield from your (graveyard|hand)/g,
      " from your $1 to the battlefield",
    )
    .replace(/, (?:with the copy|the copy|again) targeting /g, ", targeting ")
    .replace(/, choosing not to [^,]*/g, "")
    .replace(/ due to you not having [^,]*$/, "")
    .replace(/ without a [\w+/-]+ counter on it(?=$|,)/g, "")
    .replace(/(#[\w-]+#) (adds) /g, "$1 triggers, adding ")
    .replace(
      /^(#[\w-]+# enters(?: the battlefield)?), (causing you to win)/,
      "When $1, it triggers, $2",
    )
    .replace(
      /^(#[\w-]+# (?:dies|enters)(?: the battlefield)?), triggering (?:itself|its ability)/,
      "When $1, it triggers",
    )
    .replace(
      /^When (.+), it triggers and (#[\w-]+#)$/,
      "When $1, it and $2 trigger",
    )
    .replace(
      /^(#[\w-]+# (?:dies|enters)(?: the battlefield)?), triggering (#[\w-]+#)$/,
      "When $1, $2 triggers",
    );

/** Words that say outright what happens to a card */
const KEYWORDS = new RegExp(
  `(?<subject>#[\\w-]+#) (?<happens>dies?|enters?|triggers?)\\b|` +
    `\\b(?<verb>sacrific(?:e|ing)|discard(?:ing)?|exil(?:e|ing)|blink(?:ing)?|untap(?:ping)?|tap(?:ping)?|return(?:ing)?|put(?:ting)?|cast(?:ing)?|play|activate|resolve(?: the| an?| each| all| both)?) (?<object>${ITEMS}|your hand|${THING})(?=(?<rest>[^,]*))`,
  "gi",
);

const isMana = (text: string) =>
  new RegExp(
    `^adding (?:(?:at least )?${MANA}|${NUMBER} mana of any (?:one )?color)$`,
  ).test(text);

class Writer {
  private state!: State;
  private actions: AnimationAction[] = [];
  private steps: Step[];
  private at = 0;
  /** The combo's own cards. A phrase such as "a creature" never means these. */
  private own: Set<string>;
  /** Abilities on the stack */
  private pending = new Map<string, { source: string; it: string[] }>();
  private entered = new Set<string>();
  private died = new Set<string>();
  private exiledAfter = new Set<string>();
  private boughtBack = new Set<string>();
  /** Tokens on the battlefield, and those that left it */
  private tokens = new Set<string>();
  private tokenOf = new Map<string, string>();
  private leaving: string[] = [];
  private gone: string[] = [];
  /** Objects that aren't the combo's cards, the last one mentioned first */
  private mentioned: string[] = [];
  private hasMadeMana = false;
  /** What was on the stack when each step began */
  private stackAt: string[][] = [];
  /** Copies of spells, and the card each one copies */
  private copies = new Map<string, string>();
  private animation: ComboAnimation = { steps: [] };

  constructor(
    private combo: AlmostIncluded,
    private deckCards: DeckCard[],
    /** Which of the zones a card can start in to use, by card id */
    private startZones: Record<string, string> = {},
    /** Shows steps that can't be read or played as text, instead of giving up */
    private isPartial = false,
  ) {
    const cards = combo.uses.map(({ card, quantity, zoneLocations }) => {
      if (!card || (!isPartial && (quantity ?? 1) > 1))
        return unclear("several of one card");
      const start = startZones[card.id] ?? zoneLocations[0];
      if (!(start in START_ZONES)) return unclear(`starts in zone ${start}`);
      return {
        id: String(card.id),
        name: card.name,
        typeLine: deckCards.find((c) => c.name === card.name)?.type,
      };
    });
    this.own = new Set(cards.map((c) => c.id));
    const templates = (combo.requires ?? []).map((r, i) => ({
      id: `template-${i + 1}`,
      name: r.template?.name ?? "",
    }));
    const read = nameReader([...cards, ...templates]);
    this.steps = combo.description
      .split("\n")
      .filter((s) => s.trim())
      .map((line) => {
        const sentences = splitSentences(read(line.trim())).map(simplify);
        return { text: sentences.join(". "), sentences };
      });
    this.setUp(read);
  }

  /** Puts what the prerequisites ask for on the board */
  private setUp(read: (text: string) => string) {
    const { combo, isPartial } = this;
    const objects: AnimationObject[] = [];
    const conditions: { id: string; text: string }[] = [];
    const cards: NonNullable<ComboAnimation["cards"]> = {};

    (combo.requires ?? []).forEach((r, i) => {
      const zone = START_ZONES[r.zoneLocations[0]];
      const count = r.quantity ?? 1;
      if (!r.template || !zone || (!isPartial && count > 1)) {
        if (isPartial) return;
        return unclear("template");
      }
      objects.push({
        id: `template-${i + 1}`,
        name: r.template.name,
        type: typeFor(r.template.name),
        zone,
        ...(/\btapped/.test(r.battlefieldCardState ?? "") && { tapped: true }),
      });
    });
    for (const [id, zone] of Object.entries(this.startZones)) {
      cards[id] = { zone: START_ZONES[zone] };
    }
    for (const { card, battlefieldCardState } of combo.uses) {
      if (card && /^tapped|\bis tapped/i.test(battlefieldCardState ?? "")) {
        cards[card.id] = { ...cards[card.id], tapped: true };
      }
      if (card) this.addCounters(cards, String(card.id), battlefieldCardState);
    }

    for (const line of combo.otherPrerequisites.split("\n")) {
      for (const text of splitSentences(read(line.trim()))) {
        const have = new RegExp(
          `^You (?:control|have) (?:at least )?(${NUMBER}(?: (?:or more|additional|other|untapped))*) (.+)$`,
        ).exec(text);
        const sources = new RegExp(
          `^(?:You control (?:up to |at least )?(?:${NUMBER} )?)?([\\w -]+?)(?: you control)?(?: that)? can (?:collectively )?tap to produce at least (${MANA})$`,
        ).exec(text);
        if (sources) {
          const [, phrase, mana] = sources;
          const count = manaUnits(mana).length;
          const type = typeFor(phrase);
          if (count <= MOST_OBJECTS && type) {
            objects.push({
              id: `source-${objects.length + 1}`,
              name: singular(phrase.charAt(0).toUpperCase() + phrase.slice(1)),
              type,
              zone: "battlefield",
              ...(count > 1 && { count }),
            });
          }
        } else if (have) this.addObjects(objects, have[1], have[2]);
        if (/^You have a way to |^You are able to /.test(text)) {
          conditions.push({ id: `condition-${conditions.length + 1}`, text });
        }
        const [, id, state] =
          /^#(\w+)# (?:has|enters with|with) (.*)$/.exec(text) ?? [];
        if (id && this.own.has(id)) this.addCounters(cards, id, state);
        const under =
          /^#(\w+)# is (?:exiled|imprinted) (?:by|with|on|under) #(\w+)#/.exec(
            text,
          );
        if (under && this.startsIn(under[1], "E")) {
          cards[under[1]] = { ...cards[under[1]], under: under[2] };
        }
      }
    }

    const text = combo.description;
    const library = { name: "Library card", zone: "library" } as const;
    const opponentMills = /(opponent|player)\b[^.]*\bmill/i.test(text);
    if (
      /\bdraw|your (?:entire )?library/i.test(text) ||
      (/\bmill/i.test(text) && !opponentMills)
    ) {
      objects.push({ id: "library", ...library, count: LIBRARY_SIZE });
    }
    if (opponentMills) {
      objects.push({
        id: "opponent-library",
        ...library,
        count: LIBRARY_SIZE,
        owner: "opponent",
      });
    }
    // The steps rarely say so, but a card's text can: "cards exiled with it"
    const exiled = combo.uses.filter(
      ({ card }) => card && this.startsIn(String(card.id), "E"),
    );
    const exilers = combo.uses.filter(({ card }) =>
      /\bexiled (?:card|with)\b/.test(
        this.deckCards.find((c) => c.name === card?.name)?.oracle_text ?? "",
      ),
    );
    const [exiler] = exilers;
    for (const { card } of exiled) {
      if (!card || !exiler?.card || exilers.length > 1 || exiler.card === card)
        continue;
      cards[card.id] = { under: String(exiler.card.id), ...cards[card.id] };
    }
    if (objects.length) this.animation.objects = objects;
    if (conditions.length) this.animation.conditions = conditions;
    if (Object.keys(cards).length) this.animation.cards = cards;
    this.state = startingState(combo, this.animation, this.deckCards);
    for (const { id, text } of conditions)
      this.state.cards[id] = { name: text };
    for (const id of this.state.zones.battlefield) {
      if (/^Token\b/.test(this.state.cards[id].type ?? "")) this.tokens.add(id);
    }
  }

  private startsIn = (id: string, zone: string) =>
    this.combo.uses.some(
      (u) =>
        String(u.card?.id) === id &&
        (this.startZones[id] ?? u.zoneLocations[0]) === zone,
    );

  private addCounters(
    cards: NonNullable<ComboAnimation["cards"]>,
    id: string,
    state = "",
  ) {
    const [, number, kind] =
      new RegExp(
        `^(?:with )?(?:at least )?(${NUMBER}) (?:or more )?([\\w+/-]+) counters? on it`,
      ).exec(state) ?? [];
    const count = number && toNumber(number);
    if (count) cards[id] = { ...cards[id], counters: { [kind]: count } };
  }

  private addObjects(objects: AnimationObject[], number: string, what: string) {
    const count = toNumber(number.split(" ")[0]) ?? 1;
    const inZone = /^(?:(.+) )?cards? in (?:your )?(hand|graveyard)$/.exec(
      what,
    );
    const permanent = /^([\w' -]+?)( tokens?)?(?: (?:with|that|on) .*)?$/.exec(
      what,
    );
    const phrase = singular((inZone ? inZone[1] : permanent?.[1]) ?? "");
    const isToken = !!permanent?.[2] || isArtifactToken(phrase);
    const type = typeFor(phrase, isToken && !inZone);
    // Such as "You have 2 or more life". A later step fails if it was needed.
    if (count > MOST_OBJECTS || (!inZone && !type) || /^number of/.test(phrase))
      return;
    const id = `other-${objects.length + 1}`;
    objects.push({
      id,
      name: isArtifactToken(phrase)
        ? phrase
        : `Any ${/other|additional/.test(number) ? "other " : ""}${phrase || "card"}`,
      ...(type && { type }),
      zone: (inZone?.[2] ?? "battlefield") as AnimationZone,
      ...(count > 1 && { count }),
    });
  }

  /** Every step in order, once. What can't be read only points out its cards. */
  private writePartial() {
    for (this.at = 0; this.at < this.steps.length; this.at++) {
      const { text } = this.steps[this.at];
      if (/^Repeat\b/i.test(text)) {
        const repeat = { from: 1, times: 1, note: "The loop starts over" };
        this.animation.steps.push({ repeat });
        continue;
      }
      const before = this.save();
      try {
        this.animation.steps.push(this.readStep());
      } catch (error) {
        if (!isExpected(error)) throw error;
        Object.assign(this, before);
        // Reading can put back an earlier animation, so it comes before the push
        const actions = this.readKeywords(text);
        this.animation.steps.push(actions);
      }
    }
    return this.animation;
  }

  /** A copy of everything a step can change */
  private save() {
    const { state, pending, entered, died, exiledAfter, boughtBack } = this;
    const { tokens, tokenOf, gone, mentioned, hasMadeMana, copies } = this;
    const { animation } = this;
    return structuredClone({
      ...{ state, pending, entered, died, exiledAfter, boughtBack },
      ...{ tokens, tokenOf, gone, mentioned, hasMadeMana, copies },
      animation,
      leaving: [],
    });
  }

  /**
   * Plays the moves a step names outright, such as "sacrificing Gravecrawler",
   * when the sentence around them can't be read. The other cards it names are
   * marked.
   */
  private readKeywords(text: string): AnimationAction[] {
    this.actions = [];
    for (const sentence of splitSentences(text)) {
      // What might not happen, or happens in place of something else
      if (/\b(?:if|unless|instead|cannot|can't|not|would)\b/i.test(sentence)) {
        continue;
      }
      let last = "";
      for (const match of sentence.matchAll(KEYWORDS)) {
        const before = this.save();
        const count = this.actions.length;
        const named = sentence.slice(0, match.index).match(/#[\w-]+#/g);
        last = named?.at(-1) ?? last;
        try {
          this.keyword(match.groups ?? {}, last, sentence);
          this.clearTokens();
        } catch (error) {
          if (!isExpected(error)) throw error;
          Object.assign(this, before);
          this.actions.length = count;
        }
      }
    }
    const acting = new Set(this.actions.map((a) => a.card));
    const ids = new Set([...text.matchAll(/#([\w-]+)#/g)].map((m) => m[1]));
    for (const card of ids) {
      if (acting.has(card) || !this.zoneOf(card)) continue;
      this.actions.push({
        do: "note",
        card,
        ...(this.actions.length && { with: true }),
      });
    }
    return this.actions.length ? this.actions : [{ do: "note" }];
  }

  private keyword(
    {
      subject,
      happens,
      verb = "",
      object = "",
      rest = "",
    }: Partial<Record<string, string>>,
    last: string,
    sentence: string,
  ) {
    const context: Context = {
      it: last ? [last.slice(1, -1)] : [],
      who: "you",
    };
    if (subject && happens) {
      const [id] = this.namedIn(subject);
      if (/^dies?$/.test(happens)) {
        if (this.isOn(id, "battlefield")) this.move([id], { do: "dies" });
        else this.emit({ do: "dies", card: id });
      } else if (/^enters?$/.test(happens)) {
        if (this.state.zones.stack.at(-1) === id) this.resolveSpell(id);
        else this.catchUp(id, "battlefield");
      } else this.emit({ do: "trigger", card: id, auto: true });
      return;
    }

    const names = /^(?:it|itself)$/.test(object) ? last : object;
    const ids = this.namedIn(names);
    const word = verb.toLowerCase();
    const from =
      /^ from (?:your |the )?(?:top of your )?(hand|graveyard|exile|library|battlefield)/.exec(
        rest,
      )?.[1] as AnimationZone | undefined;
    if (/^sacrific/.test(word)) {
      const found = ids.length
        ? names.replace(/ (?:and|or) (?!#).*/, "")
        : object;
      const cards = this.find(found, "battlefield", context);
      return this.move(cards, { do: "sacrifice" });
    }
    if (/^discard/.test(word)) {
      if (/^your hand$/.test(object)) {
        if (!this.state.zones.hand.length) return;
        return this.emit({ do: "discard", count: "all", auto: true });
      }
      return this.move(
        this.find(ids.length ? names : object, "hand", context),
        { do: "discard" },
      );
    }
    if (!ids.length) return;
    if (/^exil/.test(word)) {
      const there = ids.filter((id) => !this.isOn(id, "exile"));
      return this.move(there, { do: "exile" });
    }
    if (/^blink/.test(word)) {
      const cards = this.find(names, "battlefield", context);
      this.move(cards, { do: "exile" });
      return this.move(cards, {
        do: "return",
        from: "exile",
        to: "battlefield",
      });
    }
    if (/^untap/.test(word)) {
      for (const card of ids.filter((id) => this.state.tapped.includes(id))) {
        this.emit({ do: "untap", card, auto: true });
      }
      return;
    }
    if (/^tap/.test(word)) {
      for (const card of ids) this.emit({ do: "tap", card, auto: true });
      return;
    }
    if (/^(?:return|put)/.test(word)) {
      const to =
        /(?:^| )(?:to|onto|on|into) (?:the |your |its owner's |their owner's )?(?:(?:top|bottom) of (?:your |its owner's )?)?(battlefield|hand|library|graveyard)\b/.exec(
          rest,
        )?.[1];
      if (!to) return;
      if (from)
        for (const id of ids) if (!this.isOn(id, from)) this.catchUp(id, from);
      const moving = ids.filter((id) => !this.isOn(id, to as Zones));
      const action = to === "library" ? "move" : "return";
      return this.move(moving, {
        do: action,
        ...(moving[0] && { from: this.boardZone(moving[0]) }),
        to: to as AnimationZone,
        ...(/bottom of/.test(rest) && { position: "bottom" as const }),
      });
    }
    if (/^cast|^play/.test(word)) {
      const [card] = ids;
      const start = from ?? "hand";
      if (!this.isOn(card, start)) this.catchUp(card, start);
      if (/^play/.test(word)) {
        const note = `Play ${this.state.cards[card].name}`;
        return this.move([card], { do: "move", to: "battlefield", note });
      }
      this.emit({ do: "cast", card, from: start, auto: true });
      if (/buyback/.test(sentence)) this.boughtBack.add(card);
      return this.resolveSpell(card);
    }
    if (/^activate/.test(word)) {
      this.emit({ do: "activate", card: ids[0], auto: true });
      return;
    }
    // Resolve
    const top = this.state.zones.stack.findLast(
      (id) => this.pending.get(id)?.source === ids[0],
    );
    if (top) {
      this.pending.delete(top);
      this.emit({ do: "resolve", card: top, auto: true });
    } else if (this.isOn(ids[0], "stack")) this.resolveSpell(ids[0]);
  }

  private namedIn = (text: string) =>
    [...text.matchAll(/#([\w-]+)#/g)].map((m) => m[1]);

  /** The zone a card of yours is in, the way actions name it */
  private boardZone = (id: string) => this.zoneOf(id) as AnimationZone;

  write(): ComboAnimation {
    if (!this.steps.length) unclear("no steps");
    if (this.isPartial) return this.writePartial();
    let hasLoop = false;
    for (this.at = 0; this.at < this.steps.length; this.at++) {
      const { text, sentences } = this.steps[this.at];
      if (!/^Repeat\b/i.test(text)) {
        this.animation.steps.push(this.readStep());
        continue;
      }
      if (hasLoop || !this.at || sentences.length > 1) {
        unclear(`loop: ${text}`);
      }
      hasLoop = true;
      this.loop(text);
    }
    return this.animation;
  }

  private loop(text: string) {
    const end = this.at;
    const match =
      /^Repeat(?: from step (\d+))?(?:,? (?:(each|every|next|on) .*|(?:any|as|until|indefinitely|infinitely|the process|this process)\b.*))?$/i.exec(
        text,
      );
    if (!match) return unclear(`loop: ${text}`);
    const from = +(match[1] ?? 1);
    if (from < 1 || from > end) unclear(`loop: ${text}`);
    if (match[2]) {
      // The turn moves on in between, which the board doesn't play
      const note = `Repeats ${match[2]}${text.split(match[2])[1]}`;
      this.animation.steps.push({ repeat: { from, times: 1, note } });
      return;
    }

    const repeat = { from, times: 2, note: "" };
    this.animation.steps.push({ repeat });

    const before = this.position();
    for (this.at = from - 1; this.at < end; this.at++) {
      const first = this.animation.steps[this.at] as AnimationAction[];
      const second = this.readStep();
      if (JSON.stringify(first) !== JSON.stringify(second)) {
        this.animation.steps[this.at] = [
          ...first.map((a) => ({ ...a, round: 1 })),
          ...second.map((a) => ({ ...a, round: 2 })),
        ];
      }
    }
    this.at = end;

    // A loop that ends up somewhere else each time isn't one
    const after = this.position();
    if (after.cards !== before.cards) unclear("loop doesn't come back around");
    if (after.mana < before.mana || after.tokens < before.tokens) {
      unclear("loop runs out");
    }
    repeat.note = this.limit(before, after);
  }

  /** How often a loop can repeat, from what a round of it uses up */
  private limit(
    before: ReturnType<Writer["position"]>,
    after: ReturnType<Writer["position"]>,
  ) {
    if (after.library < before.library) {
      return "Repeats until your library is empty";
    }
    if (after.life < before.life) {
      return "Repeats as long as you have the life for it";
    }
    if (after.opponentLife < before.opponentLife) {
      return "Repeats until your opponent has no life left";
    }
    return this.combo.produces.some((p) => /^Infinite/.test(p.feature.name))
      ? "Repeats without limit"
      : "Repeats as many times as possible";
  }

  private position() {
    const { zones, tapped, mana, life } = this.state;
    const cards = ZONES.flatMap((zone) =>
      zones[zone]
        .filter((id) => !this.tokens.has(id) && !/library-\d/.test(id))
        .map((id) => `${zone}:${id}:${tapped.includes(id)}`),
    );
    return {
      cards: cards.sort().join(),
      mana: mana.length,
      tokens: this.tokens.size,
      library: zones.library.length,
      life: life.you ?? 0,
      opponentLife: life.opponent ?? 0,
    };
  }

  // Playing actions

  private emit(action: AnimationAction) {
    if (!this.actions.length) {
      delete action.with;
      delete action.auto;
    }
    if (this.isPartial && action.pay && !canPay(this.state, action)) {
      // The mana could come from a step that is only shown as text
      delete action.pay;
    }
    play(this.state, action);
    this.actions.push(action);
  }

  private zoneOf = (id: string) =>
    ZONES.find((z) => this.state.zones[z].includes(id));

  private isOn = (id: string, zone: Zones) =>
    this.state.zones[zone].includes(id);

  /** Moves cards, and notes what that means for the steps after it */
  private move(
    ids: string[],
    action: Omit<AnimationAction, "card">,
    timing: "with" | "auto" = "auto",
  ) {
    ids.forEach((card, i) => {
      const from = this.zoneOf(card);
      this.emit({
        ...action,
        card,
        ...(i || timing === "with" ? { with: true } : { auto: true }),
      });
      const to = this.zoneOf(card);
      this.entered.delete(card);
      this.died.delete(card);
      if (to === "battlefield") this.entered.add(card);
      if (from !== "battlefield" || to === from) return;
      if (to === "graveyard") this.died.add(card);
      if (this.tokens.has(card)) this.leaving.push(card);
    });
  }

  /** A token that left the battlefield is gone */
  private clearTokens() {
    this.leaving.forEach((card, i) => {
      this.emit({
        do: "remove",
        card,
        ...(i ? { with: true } : { auto: true }),
      });
      this.tokens.delete(card);
      this.gone.unshift(card);
    });
    this.leaving = [];
  }

  private freeId(base: string) {
    const isTaken = (id: string) =>
      !!this.zoneOf(id) || (id in this.state.cards && this.own.has(id));
    if (!isTaken(base)) return base;
    let n = 2;
    while (isTaken(`${base}-${n}`)) n++;
    return `${base}-${n}`;
  }

  private createToken(card: string, action: Partial<AnimationAction>) {
    this.emit({ do: "create", card, to: "battlefield", auto: true, ...action });
    this.tokens.add(card);
    this.entered.add(card);
    this.gone = this.gone.filter((id) => id !== card);
    this.mention([card]);
  }

  private mention(ids: string[]) {
    const others = ids.filter((id) => !this.own.has(id));
    this.mentioned = [
      ...others,
      ...this.mentioned.filter((id) => !others.includes(id)),
    ];
  }

  /**
   * Puts a card where the text says it is by now, after a step that is only
   * shown as text left it behind
   */
  private catchUp(card: string, zone: Zones) {
    if (!this.isPartial || !this.own.has(card)) return;
    if (zone === "stack" || zone.startsWith("opponent")) return;
    const { name } = this.state.cards[card];
    if (this.isOn(card, zone)) {
      if (!this.state.tapped.includes(card)) return;
      this.emit({
        do: "untap",
        card,
        note: `${name} is untapped by now`,
        auto: true,
      });
      return;
    }
    const where =
      zone === "battlefield"
        ? "on the battlefield"
        : zone === "exile"
          ? "in exile"
          : `in your ${zone}`;
    this.move([card], {
      do: "move",
      to: zone as AnimationZone,
      note: `${name} is ${where} by now`,
    });
  }

  // Finding cards

  /**
   * Cards a partial animation turns out to need, such as "a creature" to
   * sacrifice. They are added to what the combo starts with.
   */
  private standIns(noun: string, count: number, zone: Zones) {
    const type = typeFor(noun);
    const isKnown =
      zone === "hand" ? !noun || type : zone === "battlefield" && type;
    if (!this.isPartial || !isKnown || count > MOST_OBJECTS) return;
    if (/token/.test(noun) || type?.startsWith("Artifact —")) return;
    // Not "permanent cast in step 2", which is a card the text spoke of before
    if (
      noun &&
      !/(?:creature|artifact|enchantment|land|permanent|planeswalker|instant|sorcery|spell|card)s?$/i.test(
        noun,
      )
    )
      return;
    // It would have been in the hand when that was discarded
    const played = [...this.animation.steps.flat(), ...this.actions];
    if (
      zone === "hand" &&
      played.some((a) => "do" in a && a.do === "discard" && !a.card)
    )
      return;
    const objects = (this.animation.objects ??= []);
    return Array.from({ length: count }, () => {
      const id = `other-${objects.length + 1}`;
      const name = `Any ${noun ? singular(noun) : "card"}`;
      objects.push({ id, name, type, zone: zone as AnimationZone });
      this.state.cards[id] = { name, type };
      this.state.zones[zone].push(id);
      return id;
    });
  }

  private fits = (phrase: string, id: string) =>
    fits(phrase, {
      ...this.state.cards[id],
      isToken: this.tokens.has(id) || this.gone.includes(id),
    });

  /** The cards a phrase stands for, all of them in the given zone */
  private find(
    phrase: string,
    zone: Zones,
    context: Context,
    canUse?: (id: string) => boolean,
    plural?: number,
  ): string[] {
    const canBe = canUse ?? (() => true);
    const usable = (id: string) => this.isOn(id, zone) && canBe(id);
    if (/^(them|themselves)$/.test(phrase)) {
      const ids = context.it.filter((id) => id !== context.source);
      const all = ids.length > 1 ? ids : context.it;
      return all.length > 1 && all.every(usable)
        ? all
        : unclear(`"them" in ${zone}`);
    }
    if (new RegExp(`^${ITEMS}$`).test(phrase)) {
      return phrase.split(/, and |, | and /).map((item) => {
        if (item.startsWith("#")) {
          const id = item.slice(1, -1);
          if (!usable(id)) this.catchUp(id, zone);
          return usable(id) ? id : unclear(`${item} is not in ${zone}`);
        }
        const ids = [...new Set(context.it)].filter(usable);
        return ids.length === 1 ? ids[0] : unclear(`"it" in ${zone}`);
      });
    }

    const match = new RegExp(
      `^(the|that|all|each|any|up to)?(?: ?(${NUMBER}))? (.+)$`,
    ).exec(phrase);
    if (!match) return unclear(`"${phrase}"`);
    const [, definite, number] = match;
    const noun = match[3]
      .replace(/ you control$/, "")
      .replace(
        /\b(?:other|additional|untapped|mana-producing|\d+\/\d+|cards?)(?: |$)/g,
        "",
      )
      .trim();
    if (/ (?:you|your|that|of|each|its) /.test(` ${noun} `)) {
      return unclear(`"${phrase}"`);
    }
    const inZone = this.state.zones[zone].filter(
      (id) => canBe(id) && (!noun || this.fits(noun, id)),
    );
    if (/^(all|each|up to)$/.test(definite)) {
      const ids =
        definite === "up to" || plural
          ? inZone.filter((id) => !this.own.has(id))
          : inZone;
      return ids.length && (!number || definite === "up to")
        ? ids
        : unclear(`"${phrase}"`);
    }
    const count = number ? toNumber(number) : (plural ?? 1);
    const isPlural = noun !== singular(noun);
    if (!count || (isPlural && !number && !plural)) {
      return unclear(`how many "${phrase}"`);
    }
    const pool = inZone.filter((id) => !this.own.has(id));
    const recent = this.mentioned.filter((id) => pool.includes(id));
    const ordered = [
      ...(definite ? recent : []),
      // Tokens the combo makes before cards it needs to have
      ...pool.filter((id) => this.tokens.has(id)),
      ...pool,
    ];
    const ids = [...new Set(ordered)].slice(0, count);
    const lacking = count - ids.length;
    if (lacking > 0) {
      const extra = canUse ? undefined : this.standIns(noun, lacking, zone);
      if (!extra) return unclear(`no "${phrase}" in ${zone}`);
      ids.push(...extra);
    }
    this.mention(ids);
    return ids;
  }

  // Reading steps

  private sentence = 0;

  /** What the text says after the current sentence, up to a round later */
  private get ahead() {
    const after = this.steps.slice(this.at + 1);
    const end = after.findIndex((s) => /^Repeat\b/.test(s.text));
    const from = +(/from step (\d+)/.exec(after[end]?.text ?? "")?.[1] ?? 1);
    const again =
      end < 0
        ? []
        : [
            ...after.slice(0, end + 1),
            ...this.steps.slice(from - 1, this.at + 1),
            ...after.slice(end + 1),
          ];
    return [
      ...this.steps[this.at].sentences.slice(this.sentence + 1),
      ...(end < 0 ? after : again).flatMap((s) => s.sentences),
    ];
  }

  private readStep(): AnimationAction[] {
    this.actions = [];
    this.stackAt[this.at] ??= [...this.state.zones.stack];
    const { sentences } = this.steps[this.at];
    sentences.forEach((sentence, i) => {
      this.sentence = i;
      this.readSentence(sentence);
      this.clearTokens();
      this.resolveSpells(sentences[i + 1] ?? this.steps[this.at + 1]?.text);
    });
    if (!this.actions.length) unclear("nothing happens");
    return this.actions;
  }

  private readSentence(sentence: string) {
    const text = sentence
      .replace(
        /^(?:Holding priority|In response|With [^,]* on the stack), (\w)/,
        (_, c) => c.toUpperCase(),
      )
      .replace(/^Then,? (\w)/, (_, c) => c.toUpperCase());
    if (/^Activate /.test(text)) return this.activate(text);
    if (/^Cast /.test(text)) return this.cast(text);
    if (/^Play /.test(text)) return this.playLand(text);
    if (/^Resolve /.test(text)) return this.resolve(text);
    if (/ triggers?(?: again| once| twice| \w+ times)?(?:,|$)/.test(text)) {
      return this.trigger(text);
    }
    if (/^(?:Declare|Attack with) /.test(text)) return this.attack(text);
    if (/^(?:Gain|Draw|Cause|Mill|Lose)\b/.test(text)) {
      const condition = this.animation.conditions?.find(({ text: t }) =>
        /^Gain|gain life/.test(text)
          ? /gain life/.test(t)
          : /lose life/.test(text) && /lose life/.test(t),
      );
      const effect = text.charAt(0).toLowerCase() + text.slice(1);
      return this.effects(effect.replace(/^cause /, "causing "), {
        source: condition?.id,
        it: [],
        who: "you",
      });
    }
    unclear(`sentence: ${text}`);
  }

  private abilityLine(
    source: string,
    kind: "trigger" | "activated",
    ordinal?: string,
  ) {
    const lines = this.state.cards[source]?.oracleText?.split("\n") ?? [];
    const isKind =
      kind === "trigger" ? /^(?:[^.—]* — )?(?:When|Whenever|At) / : /^[^.("]*:/;
    const fitting = [...lines.keys()].filter((i) => isKind.test(lines[i]));
    if (ordinal) return fitting[toIndex(ordinal, fitting.length)];
    return fitting.length === 1 ? fitting[0] : undefined;
  }

  /** Which later sentence says when this ability or spell resolves, or -1 */
  private resolvesLater(id: string, kind: "trigger" | "ability" | "spell") {
    // "The X ability" can be a trigger too
    const word = {
      trigger: "trigger|ability",
      ability: "ability",
      spell: "spell",
    };
    const optional = kind === "spell" ? "?" : "";
    const pattern = new RegExp(
      `^Resolve (?:the )?#${id}#(?:'s?)?(?: \\w+)??(?: (?:${word[kind]}))${optional}(?=$|,| from step)`,
    );
    return this.ahead.findIndex((s) => pattern.test(s));
  }

  private addAbility(
    kind: "trigger" | "activated",
    source: string,
    it: string[],
    action: AnimationAction,
    ordinal?: string,
    using = source,
  ) {
    const as = this.freeId(`${source}-${kind}`);
    const line = this.abilityLine(using, kind, ordinal);
    const ability =
      using === source || line === undefined
        ? line
        : this.state.cards[using].oracleText?.split("\n")[line];
    this.emit({ ...action, as, ...(ability !== undefined && { ability }) });
    this.pending.set(as, { source, it });
    return as;
  }

  private resolveAbility(
    as: string,
    effects: string | undefined,
    it: string[],
    auto = false,
  ) {
    const pending = this.pending.get(as);
    if (!pending) return unclear("no ability to resolve");
    this.pending.delete(as);
    // "Causing you to pay {1} to create" is paid as it resolves
    const pay = new RegExp(
      `^(?:causing you to pay|paying) (${MANA}) (?:to|and) `,
    ).exec(effects ?? "");
    this.emit({
      do: "resolve",
      card: as,
      ...(pay && { pay: pay[1] }),
      ...(auto && { auto }),
    });
    if (effects) {
      this.effects(effects.slice(pay?.[0].length ?? 0), {
        source: pending.source,
        it,
        who: "you",
      });
    }
  }

  private activate(text: string) {
    const match = new RegExp(
      `^Activate (${ITEM}|(?:(?:the|that|all|any|up to) )?(?:${NUMBER} )?[\\w' -]+?)(?: using #([\\w-]+)#)?(?:'s? (?:(\\w+) )?(?:activated )?ability)?(?: by (.*))?$`,
    ).exec(text);
    if (!match) return unclear(`activation: ${text}`);
    const [, subject, using, ordinal, rest = ""] = match;
    if (ordinal && toIndex(ordinal, 1) < 0) unclear(`ability: ${ordinal}`);

    const context: Context = { it: [], who: "you" };
    const added = new RegExp(
      `(?:^|, |and )adding (?:at least )?(${MANA})$`,
    ).exec(rest)?.[1];
    const units = manaUnits(added);
    const willTap = /^tapping/.test(rest);
    const isReady = (id: string) => !willTap || !this.state.tapped.includes(id);

    let sources: string[];
    if (subject.startsWith("#")) {
      const id = subject.slice(1, -1);
      const wanted = /from your graveyard/.test(rest)
        ? "graveyard"
        : /^(?:.*and )?discarding/.test(rest)
          ? "hand"
          : "battlefield";
      if (!this.isOn(id, wanted) || !isReady(id)) this.catchUp(id, wanted);
      const zone = this.zoneOf(id);
      const isUsable =
        zone === "battlefield" ||
        (zone === "graveyard" && /from your graveyard/.test(rest)) ||
        (zone === "hand" && /^(?:.*and )?discarding/.test(rest));
      if (!isUsable) return unclear(`${subject} is in ${zone}`);
      sources = [id];
    } else {
      const phrase = /^(the|that|an?|another|\w+) /.test(subject)
        ? subject
        : unclear(subject);
      sources = this.find(
        phrase,
        "battlefield",
        context,
        isReady,
        units.length,
      );
    }

    if (sources.length > 1) {
      // Several Treasures and the like, each making a part of the mana
      const cost =
        /^(tapping(?: and sacrificing)?) them, adding (?:at least )?/.exec(
          rest,
        );
      if (!cost || units.length !== sources.length) {
        return unclear(`activation: ${text}`);
      }
      if (using) unclear("borrowed abilities");
      sources.forEach((source, i) =>
        this.activateOne(source, `${cost[1]} it, adding ${units[i]}`, i > 0),
      );
      return;
    }
    this.activateOne(sources[0], rest, false, ordinal, using);
  }

  private activateOne(
    source: string,
    text: string,
    auto: boolean,
    ordinal?: string,
    using = source,
  ) {
    const context: Context = { source, it: [source], who: "you" };
    const action: AnimationAction = {
      do: "activate",
      card: source,
      ...(auto && { auto }),
    };
    const costs: (() => void)[] = [];
    let rest = text;
    const take = (pattern: string) => {
      const match = new RegExp(`^${pattern}(?=$|,| and )`).exec(rest);
      if (match) rest = rest.slice(match[0].length);
      return match;
    };
    const sacrifice = (phrase: string) =>
      costs.push(() => {
        const ids = this.find(phrase, "battlefield", context);
        this.move(ids, { do: "sacrifice" }, "with");
        context.it.push(...ids);
      });
    for (;;) {
      let m: RegExpExecArray | null;
      if ((m = take(`(?:paying )?(${MANA})`))) {
        action.pay = `${action.pay ?? ""}${m[1]}`;
      } else if ((m = take("(?:paying )?(\\d+) life"))) {
        action.payLife = +m[1];
      } else if (
        (m = take(`tapping( and sacrificing)? (?:it|itself|#${source}#)`))
      ) {
        action.tap = true;
        if (m[1]) sacrifice(`#${source}#`);
      } else if ((m = take("untapping it"))) {
        costs.push(() => {
          if (!this.state.tapped.includes(source)) unclear("already untapped");
          this.emit({ do: "untap", card: source, with: true });
        });
      } else if (
        (m = take(`putting (${NUMBER}) ([\\w+/-]+) counters? on it`))
      ) {
        const [, number, kind] = m;
        costs.push(() => this.putCounters([source], number, kind, "with"));
      } else if (
        (m = take(`removing (${NUMBER}) ([\\w+/-]+) counters? from it`))
      ) {
        const [, number, kind] = m;
        costs.push(() => this.removeCounters(source, number, kind));
      } else if ((m = take(`sacrificing (${THING})`))) {
        sacrifice(m[1]);
      } else if ((m = take(`discarding (${THING})`))) {
        const phrase = m[1];
        costs.push(() => {
          const ids = this.find(phrase, "hand", context);
          this.move(ids, { do: "discard" }, "with");
          context.it.push(...ids);
        });
      } else if ((m = take(`exiling (${THING}) from your (hand|graveyard)`))) {
        const [, phrase, from] = m;
        costs.push(() =>
          this.move(
            this.find(phrase, from as Zones, context),
            { do: "exile", from: from as AnimationZone },
            "with",
          ),
        );
      } else break;
      // After a comma alone it is what the ability does: "paying {3}, untapping it"
      const next =
        /^(?:,? and |, (?=[^,]*,? and (?:paying|tapping|sacrificing|discarding)))(?=(?:paying|tapping|untapping|sacrificing|discarding|\{|\d+ life))/.exec(
          rest,
        );
      if (!next) break;
      rest = rest.slice(next[0].length);
    }
    if (text && rest === text && !/^adding|^\w+ing /.test(rest)) {
      unclear(`cost: ${rest}`);
    }
    const effects = rest.replace(/^,? ?(?:and )?/, "");

    // An ability whose effect the text leaves out only shows its cost. One
    // whose effect comes now isn't the one that resolves in a later step.
    const isTold = !!effects && !/^targeting [^,]*$/.test(effects);
    const waits = !isTold && this.resolvesLater(source, "ability") >= 0;
    const usesStack = waits || (!!effects && !isMana(effects));
    // It can't pay for itself with a tapped or missing source
    const as = usesStack
      ? this.addAbility("activated", source, context.it, action, ordinal, using)
      : void this.emit(action);
    for (const pay of costs) pay();
    if (!as) {
      if (effects) this.effects(effects, context, "with");
      this.clearTokens();
      return;
    }
    this.clearTokens();
    if (!effects) return;
    if (waits) {
      // Its targets can be named before it resolves
      return;
    }
    this.resolveAbility(as, effects, context.it);
  }

  private cast(text: string) {
    const match = new RegExp(
      `^Cast #([\\w-]+)#(?: with (?:kicker|(buyback)))?(?: (?:from (your graveyard|exile|your hand|the top of your library)))?(?: (?:for|using) its (\\w+) (?:cost|ability))?(?: (?:by paying (?:(its mana cost)|(${MANA})|(\\d+) life|(${MANA}) and (\\d+) life)|(without paying its mana cost)))?(?:, (.*))?$`,
    ).exec(text);
    if (!match) return unclear(`spell: ${text}`);
    const [
      ,
      card,
      buyback,
      zone,
      special,
      printed,
      mana,
      life,
      mana2,
      life2,
      ,
      effects,
    ] = match;
    const from = (zone?.replace(/^your |^the top of your /, "") ??
      "hand") as AnimationZone;
    if (!this.isOn(card, from)) this.catchUp(card, from);
    if (from === "library" && this.state.zones.library.at(-1) !== card) {
      unclear(`#${card}# is not on top of the library`);
    }
    if (special && !/^(flashback|escape|warp|evoke)$/.test(special)) {
      unclear(`cast for ${special}`);
    }
    if (special === "escape" || special === "evoke") unclear(special);

    let pay = mana ?? mana2;
    if (printed && this.state.mana.length && !this.isPartial) {
      // What the combo needs from the start is all there to be spent, so this
      // is what the costs written out later leave of it
      if (this.hasMadeMana) unclear("mana cost isn't written out");
      const left = this.state.mana.map((m) =>
        m.symbol === "generic" ? "{1}" : `{${m.symbol}}`,
      );
      for (const sentence of this.ahead) {
        if (/^Repeat|adding|its mana cost/.test(sentence)) break;
        const later = new RegExp(`paying (${MANA})`).exec(sentence)?.[1];
        for (const unit of manaUnits(later).sort().reverse()) {
          const i = left.indexOf(unit);
          if (i < 0) unclear("mana cost isn't written out");
          left.splice(i, 1);
        }
      }
      pay = manaText(left);
    }
    const payLife = life ?? life2;
    this.emit({
      do: "cast",
      card,
      from,
      ...(pay && { pay }),
      ...(payLife && { payLife: +payLife }),
    });
    this.died.delete(card);
    if (buyback) this.boughtBack.add(card);
    const isPermanent = this.isPermanent(card);
    if (from === "graveyard" && !isPermanent) {
      if (special !== "flashback") unclear("instant from graveyard");
      this.exiledAfter.add(card);
    }
    if (!effects) return;
    const context: Context = { source: card, it: [card], who: "you" };
    if (!/^targeting [^,]*$/.test(effects)) this.resolveSpell(card);
    this.effects(effects, context);
  }

  private isPermanent(id: string) {
    const type = this.state.cards[id].type?.split(" // ")[0];
    if (!type) return unclear(`no type for #${id}#`);
    return !/Instant|Sorcery/.test(type);
  }

  private resolveSpell(card: string) {
    if (this.state.zones.stack.at(-1) !== card) {
      unclear(`#${card}# is not on top of the stack`);
    }
    if (this.copies.has(card)) {
      if (this.isPermanent(card)) unclear("copy of a permanent spell");
      this.emit({ do: "resolve", card, to: "graveyard" });
      this.emit({ do: "remove", card, auto: true });
      this.copies.delete(card);
      return;
    }
    const to = this.isPermanent(card)
      ? "battlefield"
      : this.exiledAfter.has(card)
        ? "exile"
        : this.boughtBack.has(card)
          ? "hand"
          : "graveyard";
    this.exiledAfter.delete(card);
    this.boughtBack.delete(card);
    this.emit({ do: "resolve", card, to });
    if (to === "battlefield") this.entered.add(card);
  }

  /** Resolves the spells the text takes for granted before the next sentence */
  private resolveSpells(following = "") {
    let next = following;
    const loop = /^Repeat(?: from step (\d+))?/.exec(following);
    if (loop) {
      // A spell the loop started with stays for the next round
      const from = +(loop[1] ?? 1) - 1;
      next = this.steps[from]?.sentences[0] ?? "";
      if (this.stackAt[from]?.includes(this.state.zones.stack.at(-1) ?? ""))
        return;
    }
    if (/^(?:Holding priority|In response|With .* on the stack)/.test(next)) {
      return;
    }
    for (;;) {
      const card = this.state.zones.stack.at(-1);
      if (!card || !(this.own.has(card) || this.copies.has(card))) return;
      // A copy waits for the step that says what it does
      if (
        this.copies.has(card) &&
        this.ahead.some((s) => /^Resolve [^,]*\bcopy\b/.test(s))
      ) {
        return;
      }
      if (this.resolvesLater(this.copies.get(card) ?? card, "spell") >= 0)
        return;
      if (
        new RegExp(`^(?:When|As|Once) [^,]*#${card}#[^,]* enters?\\b`).test(
          next,
        )
      )
        return;
      // Triggers on casting it go first
      const trigger = /^#([\w-]+)#(?: and #[\w-]+#)? triggers?\b/.exec(
        next,
      )?.[1];
      const reads = trigger && this.state.cards[trigger]?.oracleText;
      if (reads && /Whenever you cast/.test(reads)) return;
      if (/^When(?:ever)? (?:you cast|#[\w-]+# is cast)/.test(next)) return;
      this.resolveSpell(card);
    }
  }

  private attack(text: string) {
    const match = new RegExp(
      `^(?:Declare (${ITEMS}|[\\w' /-]+?) as (?:an )?attackers?|Attack with (${THING}))$`,
    ).exec(text);
    if (!match) return unclear(`attack: ${text}`);
    const ids = this.find(match[1] ?? match[2], "battlefield", {
      it: [],
      who: "you",
    });
    ids.forEach((card, i) => {
      const { name, oracleText = "" } = this.state.cards[card];
      const staysUntapped = /\bvigilance\b/i.test(oracleText);
      this.emit({
        do: staysUntapped ? "note" : "tap",
        card,
        note: `${name} attacks`,
        ...(i && { with: true }),
      });
    });
  }

  private playLand(text: string) {
    const match =
      /^Play #([\w-]+)#(?: (either from your hand or from your graveyard|from (?:your graveyard|exile|your hand|the top of your library)))?(?:, (.*))?$/.exec(
        text,
      );
    if (!match) return unclear(`play: ${text}`);
    const [, card, zone, effects] = match;
    if (
      this.isPermanent(card) &&
      !/Land/.test(this.state.cards[card].type ?? "")
    ) {
      unclear(`#${card}# is not a land`);
    }
    const from = (
      zone?.startsWith("either")
        ? this.zoneOf(card)
        : (/graveyard|exile|library/.exec(zone ?? "")?.[0] ?? "hand")
    ) as AnimationZone;
    if (!this.isOn(card, from)) this.catchUp(card, from);
    if (from === "library" && this.state.zones.library.at(-1) !== card) {
      unclear(`#${card}# is not on top of the library`);
    }
    const note = `Play ${this.state.cards[card].name}`;
    this.move([card], { do: "move", from, to: "battlefield", note });
    if (effects)
      this.effects(effects, { source: card, it: [card], who: "you" });
  }

  /** Checks that what a trigger waits for has happened */
  private event(text: string): string[] {
    const context: Context = { it: [], who: "you" };
    if (/^At the beginning of /.test(text)) return [];
    let m = new RegExp(
      `^(${ITEMS}|(?:the|that|a) [\\w' /-]+?) (?:dies?|is put into (?:your|the) graveyard from the battlefield)$`,
    ).exec(text);
    if (m) {
      if (!m[1].startsWith("#")) {
        const noun = m[1].replace(/^\w+ /, "");
        const last = [...this.gone, ...this.died].find(
          (id) => !this.own.has(id) && this.fits(noun, id),
        );
        if (!last) return unclear(`no "${m[1]}" died`);
        return this.died.has(last) ? [last] : [];
      }
      const ids = this.find(m[1], "graveyard", context, (id) =>
        this.died.has(id),
      );
      ids.forEach((card, i) =>
        this.emit({ do: "dies", card, ...(i && { with: true }) }),
      );
      return ids;
    }
    m = new RegExp(
      `^(${ITEMS}|(?:the|that|a) [\\w' /-]+?) enters?(?: the battlefield)?(?: under your control)?$`,
    ).exec(text);
    if (m) {
      const only = /^#([\w-]+)#$/.exec(m[1])?.[1];
      if (only && this.state.zones.stack.at(-1) === only) {
        this.resolveSpell(only);
      }
      const ids = this.find(m[1], "battlefield", context, (id) =>
        this.entered.has(id),
      );
      // The text can call a token by the name of the card it copies
      const recent = [...this.entered];
      return ids.map(
        (id) =>
          recent.findLast(
            (other) => other === id || this.tokenOf.get(other) === id,
          ) ?? id,
      );
    }
    m =
      /^#([\w-]+)# (leaves the battlefield|is sacrificed|is exiled|becomes untapped|untaps|is untapped|becomes tapped)$/.exec(
        text,
      );
    if (m) {
      const [, id, what] = m;
      const isTapped = this.state.tapped.includes(id);
      const isThere = this.isOn(id, "battlefield");
      const isTrue = /untap/.test(what)
        ? isThere && !isTapped
        : /tapped/.test(what)
          ? isTapped
          : !isThere;
      return isTrue ? [id] : unclear(`event: ${text}`);
    }
    if (
      /^(?:you|an opponent|that player) (?:gains?|loses?|draws?) (?:\d+ |a )?(?:life|card)$/.test(
        text,
      )
    ) {
      return [];
    }
    return unclear(`event: ${text}`);
  }

  /** The cards an event is about. A partial animation takes its word for it. */
  private eventIn(text: string) {
    const actions = this.actions.length;
    try {
      return this.event(text);
    } catch (error) {
      if (!this.isPartial || !isExpected(error)) throw error;
      if (this.actions.length > actions) throw error;
      const ids = [...text.matchAll(/#([\w-]+)#/g)].map((m) => m[1]);
      for (const id of ids) {
        const zone = /\bdies?\b/.test(text) ? "graveyard" : "battlefield";
        if (/\b(?:dies?|enters?)\b/.test(text)) this.catchUp(id, zone);
      }
      return ids;
    }
  }

  private trigger(text: string) {
    const match =
      /^(?:(?:When |Whenever |Once |After |(?=At the beginning))(.+?), )?(.+?) triggers?(?: (once|again|twice|\w+ times))?(?:, (.*))?$/.exec(
        text,
      );
    if (!match) return unclear(`trigger: ${text}`);
    const [, event, subject, often = "", effects] = match;
    const happened = event ? this.eventIn(event) : [];
    const isAll = /^(?:they|both|their abilities|they each|they both)$/;
    const named = isAll.test(subject)
      ? happened.map((id) => `#${id}#`).join(" and ")
      : subject;
    const subjects = named.split(/, and |, | and /).map((name) => {
      const m =
        /^(?:(#([\w-]+)#)|it|its)(?:(?:'s?)? (?:(\w+) )?(?:triggered )?ability)?$/.exec(
          name,
        );
      return m ? { id: m[2], ordinal: m[3] } : unclear(`trigger of ${name}`);
    });

    const triggers = subjects.map(({ id, ordinal }) => {
      const source =
        id ?? (happened.length === 1 ? happened[0] : unclear("whose trigger"));
      const zone = this.zoneOf(source);
      const isAble =
        zone === "battlefield" ||
        happened.includes(source) ||
        this.died.has(source) ||
        (zone === "graveyard" && /from your graveyard/.test(effects ?? ""));
      if (!isAble) unclear(`#${source}# triggers in ${zone}`);
      return {
        source,
        // Persist and undying have a line of their own, without "When"
        ordinal: ordinal && toIndex(ordinal, 1) >= 0 ? ordinal : undefined,
        resolves: this.resolvesLater(source, "trigger"),
      };
    });

    if (effects && !/^targeting [^,]*$/.test(effects)) {
      const [{ source, ordinal }] = triggers;
      if (triggers.length > 1) unclear("effect of several triggers");
      if (this.isResolvedNext(source)) {
        unclear("effect stated before it resolves");
      }
      const it = [...happened, source];
      const times =
        often === "twice" ? 2 : (toNumber(often.split(" ")[0]) ?? 1);
      if (times < 1 || times > MOST_OBJECTS) unclear(`triggers ${often}`);
      // The numbers in the text are for all of the triggers together
      const each =
        times === 1
          ? effects
          : effects.replace(new RegExp(`\\b${NUMBER}\\b`, "g"), (word) => {
              const n = (toNumber(word) ?? 0) / times;
              return Number.isInteger(n) && n
                ? `${n}`
                : unclear(`${word} for ${times} triggers`);
            });
      const abilities = Array.from({ length: times }, (_, i) =>
        this.addAbility(
          "trigger",
          source,
          it,
          {
            do: "trigger",
            card: source,
            ...(i ? { with: true } : { auto: true }),
          },
          ordinal,
        ),
      );
      abilities.reverse().forEach((as, i) => {
        this.resolveAbility(as, each, it, i > 0);
        this.clearTokens();
      });
      return;
    }

    if (often && !/^(once|again)$/.test(often)) unclear(`triggers ${often}`);
    // The first to resolve goes on the stack last
    const waiting = triggers
      .filter((t) => t.resolves >= 0)
      .sort((a, b) => b.resolves - a.resolves);
    const silent = triggers.filter((t) => t.resolves < 0);
    let isFirst = true;
    const timing = () => {
      const flag = isFirst ? { auto: true } : { with: true };
      isFirst = false;
      return flag;
    };
    for (const { source } of silent) {
      this.emit({ do: "trigger", card: source, ...timing() });
    }
    for (const { source, ordinal } of waiting) {
      this.addAbility(
        "trigger",
        source,
        [...happened, source],
        { do: "trigger", card: source, ...timing() },
        ordinal,
      );
    }
    if (effects) this.pointAt(effects);
  }

  /** Whether the next mention of a card is its ability resolving */
  private isResolvedNext(id: string) {
    const next = this.ahead.find((s) => s.includes(`#${id}#`)) ?? "";
    return new RegExp(`^Resolve (?:the )?#${id}#(?:'s)? trigger`).test(next);
  }

  private resolve(text: string) {
    const match =
      /^Resolve (?:the )?#([\w-]+)#(?:'s?)?(?: (?:\w+ )??(trigger|ability|spell))?(?: from step \d+)?(?:, (.*))?$/.exec(
        text,
      );
    const top = this.state.zones.stack.at(-1) ?? "";
    const copy =
      /^Resolve (?:the |a )?(?:copy of (?:the )?#([\w-]+)#|#([\w-]+)# copy)(?:, (.*))?$/.exec(
        text,
      );
    if (copy) {
      const id = copy[1] ?? copy[2];
      if (this.copies.get(top) !== id) unclear(`no copy of #${id}#`);
      this.resolveSpell(top);
      if (copy[3]) {
        this.effects(copy[3], { source: id, it: [id], who: "you" });
      }
      return;
    }
    if (!match) return unclear(`resolution: ${text}`);
    const [, id, kind, effects] = match;
    if (this.copies.get(top) === id && kind !== "trigger") {
      this.resolveSpell(top);
      if (effects) this.effects(effects, { source: id, it: [id], who: "you" });
      return;
    }
    if (top === id && (!kind || kind === "spell")) {
      this.resolveSpell(id);
      if (effects) this.effects(effects, { source: id, it: [id], who: "you" });
      return;
    }
    const pending = this.pending.get(top);
    if (pending?.source !== id) {
      if (this.isPartial && effects && kind !== "spell") {
        // Its trigger was in a step that is only shown as text
        return this.effects(effects, { source: id, it: [id], who: "you" });
      }
      return unclear(`#${id}#'s ability is not on top of the stack`);
    }
    // "It" is the card the sentence names, if it can be
    const others = pending.it.filter((other) => other !== id);
    const wantsGraveyard = / it from your graveyard/.test(effects ?? "");
    const isWhere = this.isOn(id, wantsGraveyard ? "graveyard" : "battlefield");
    this.resolveAbility(top, effects, isWhere ? [id] : others);
  }

  // Reading effects

  private effects(
    text: string,
    context: Context,
    timing: "with" | "auto" = "auto",
  ) {
    let rest = text;
    while (rest) {
      const subject = new RegExp(
        `^(?:causing |having )?(you|${OPPONENT}) to `,
      ).exec(rest);
      if (subject) {
        context.who = subject[1] === "you" ? "you" : "opponent";
        rest = rest.slice(subject[0].length);
      }
      const length = this.effect(rest, context, timing);
      if (!length) return unclear(`effect: ${rest}`);
      this.clearTokens();
      rest = rest.slice(length);
      const next = /^(?:,? and (?:then |thus )?|, then |, )/.exec(rest);
      if (rest && !next) return unclear(`effect ends in: ${rest}`);
      rest = rest.slice(next?.[0].length);
    }
  }

  /** Plays the effect a text starts with and returns the length of its words */
  private effect(text: string, context: Context, timing: "with" | "auto") {
    const { source, who } = context;
    const flag = timing === "with" ? { with: true } : { auto: true };
    const opponent = who === "opponent" ? { who } : {};
    let m = null as RegExpExecArray | null;
    const is = (pattern: string) =>
      (m = new RegExp(`^${pattern}(?=$|,| and )`).exec(text));

    if (is(`add(?:ing)? (?:at least )?(${MANA})`) && m) {
      if (/\{[XYZ]\}/.test(m[1])) return unclear("X mana");
      this.emit({ do: "mana", card: source, add: m[1], ...flag });
      this.hasMadeMana = true;
      return m[0].length;
    }
    if (is(`add(?:ing)? (${NUMBER}) mana of any (?:one )?color`) && m) {
      const add = this.usefulColor().repeat(toNumber(m[1]) ?? 0);
      this.emit({ do: "mana", card: source, add, ...flag });
      this.hasMadeMana = true;
      return m[0].length;
    }
    if (is(`untap(?:ping)? (${THING})`) && m) {
      const ids = this.find(m[1], "battlefield", context);
      const tapped = ids.filter((id) => this.state.tapped.includes(id));
      if (!tapped.length) {
        const { name } = this.state.cards[ids[0]];
        const note = `${ids.length > 1 ? "Everything" : name} is already untapped`;
        this.emit({ do: "note", card: ids[0], note, ...flag });
      }
      tapped.forEach((card, i) =>
        this.emit({ do: "untap", card, ...(i ? { with: true } : flag) }),
      );
      return m[0].length;
    }
    if (is(`(gain|lose|losing|gaining)(?: you)? (\\d+) life`) && m) {
      const by = +m[2] * (/^gain/.test(m[1]) ? 1 : -1);
      this.emit({ do: "life", card: source, who, by, ...flag });
      return m[0].length;
    }
    if (is(`(gain|lose|losing|gaining) life`) && m && !context.it.length) {
      const by = /^gain/.test(m[1]) ? 1 : -1;
      this.emit({ do: "life", card: source, who, by, ...flag });
      return m[0].length;
    }
    if (
      is(
        `(?:deal(?:ing)?) (\\d+) damage to (you|any target|${OPPONENT}|target player)`,
      ) &&
      m
    ) {
      const target = m[2] === "you" ? "you" : "opponent";
      this.emit({ do: "life", card: source, who: target, by: -m[1], ...flag });
      return m[0].length;
    }
    if (is(`(draw|mill)(?:ing)? (${NUMBER}) cards?`) && m) {
      const count = toNumber(m[2]);
      if (!count || (m[1] === "draw" && who === "opponent")) {
        return unclear(m[0]);
      }
      this.emit({
        do: m[1] as AnimationVerb,
        count,
        ...opponent,
        ...flag,
      });
      return m[0].length;
    }
    if (is("(?:win|winning) the game") && m) {
      this.emit({
        do: "note",
        card: source,
        note: "You win the game",
        ...flag,
      });
      return m[0].length;
    }
    const named = /^naming (?:#([\w-]+)#|[^,]+?)(?=$|,| and )/.exec(text);
    if (named) {
      const name = named[1]
        ? this.state.cards[named[1]].name
        : named[0].slice(7);
      this.emit({ do: "note", card: source, note: `Names ${name}`, ...flag });
      return named[0].length;
    }
    const target = /^targeting [^,]*?(?=$|,| and [a-z]+ing )/.exec(text);
    if (target) {
      this.pointAt(target[0], timing);
      return target[0].length;
    }
    if (
      is(`mill(?:ing)? their (?:entire )?library`) &&
      m &&
      who === "opponent"
    ) {
      this.emit({ do: "mill", count: "all", who, ...flag });
      return m[0].length;
    }
    if (who === "opponent") return;
    if (is(`exil(?:e|ing) your (?:entire )?library`) && m) {
      this.emit({ do: "exile", from: "library", count: "all", ...flag });
      return m[0].length;
    }
    if (
      is(
        `cast(?:ing)? a copy of #([\\w-]+)# without paying (?:it's|its) mana cost`,
      ) &&
      m
    ) {
      const of = m[1];
      if (this.isPermanent(of) || !this.isOn(of, "exile")) return;
      const card = this.freeId(`${of}-copy`);
      const under = this.state.cards[of].under;
      this.emit({
        do: "create",
        card,
        of,
        to: "exile",
        ...(under && { under }),
        ...flag,
      });
      this.emit({ do: "cast", card, from: "exile", auto: true });
      this.copies.set(card, of);
      return m[0].length;
    }
    if (
      is(
        `(?:copying|creating a copy of|copy|create a copy of) (?:the )?(?:#([\\w-]+)#|it)(?: spell)?`,
      ) &&
      m
    ) {
      const of = m[1] ?? unclear("copy of it");
      if (!this.isOn(of, "stack") || this.isPermanent(of)) return;
      const card = this.freeId(`${of}-copy`);
      this.emit({ do: "create", card, of, to: "stack", ...flag });
      this.copies.set(card, of);
      return m[0].length;
    }
    if (
      is(`attach(?:ing)? #([\\w-]+)# to (?:it|(?:the |a )?[\\w' #-]+?)`) &&
      m
    ) {
      const [, card] = m;
      if (!this.isOn(card, "battlefield")) return unclear("attaches nothing");
      const note = `${this.state.cards[card].name} is attached`;
      this.emit({ do: "note", card, note, ...flag });
      return m[0].length;
    }
    const boost = new RegExp(
      `^(?:giving|give) (${THING}) ([+-]\\d+/[+-]\\d+|haste|flying|trample|indestructible)(?: until end of turn)?(?=$|,| and )`,
    ).exec(text);
    if (boost) {
      const [card] = this.find(boost[1], "battlefield", context);
      const note = `${this.state.cards[card].name} gets ${boost[2]} until end of turn`;
      this.emit({ do: "note", card, note, ...flag });
      return boost[0].length;
    }

    if (is(`sacrific(?:e|ing) (${THING})`) && m) {
      const ids = this.find(m[1], "battlefield", context);
      this.move(ids, { do: "sacrifice" }, timing);
      context.it.push(...ids);
      return m[0].length;
    }
    if (is(`discard(?:ing)? (${THING})`) && m) {
      this.move(this.find(m[1], "hand", context), { do: "discard" }, timing);
      return m[0].length;
    }
    if (is(`blink(?:ing)? (${THING})`) && m) {
      const ids = this.find(m[1], "battlefield", context);
      if (ids.some((id) => this.tokens.has(id))) return unclear("blinks token");
      this.move(ids, { do: "exile", from: "battlefield" }, timing);
      this.move(ids, { do: "return", from: "exile", to: "battlefield" });
      return m[0].length;
    }
    if (is(`exil(?:e|ing) (${THING})(?: from (?:your |the )?(\\w+))?`) && m) {
      const from = (m[2] ?? "battlefield") as AnimationZone;
      if (!/^(battlefield|graveyard|hand)$/.test(from)) return;
      this.move(this.find(m[1], from, context), { do: "exile", from }, timing);
      return m[0].length;
    }
    return (
      this.returnEffect(text, context, timing) ??
      this.counterEffect(text, context, timing) ??
      this.createEffect(text, context)
    );
  }

  /** Marks the cards a text says are targeted */
  private pointAt(text: string, timing: "with" | "auto" = "with") {
    for (const [, card] of text.matchAll(/#([\w-]+)#/g)) {
      if (!this.zoneOf(card)) continue;
      const note = `Target ${this.state.cards[card].name}`;
      const flag = timing === "with" ? { with: true } : { auto: true };
      this.emit({ do: "note", card, note, ...flag });
    }
  }

  /** The color to choose for mana of any color: one the combo pays for next */
  private usefulColor() {
    const costs = this.ahead.flatMap(
      (s) => new RegExp(`paying (${MANA})`).exec(s)?.[1] ?? [],
    );
    const color = /\{[WUBRG]\}/.exec(costs.join(""))?.[0];
    return (
      color ?? `{${/[WUBRG]/.exec(this.combo.identity ?? "")?.[0] ?? "W"}}`
    );
  }

  private putCounters(
    ids: string[],
    number: string,
    kind: string,
    timing: "with" | "auto",
  ) {
    const add = toNumber(number);
    if (!add) return unclear(`${number} counters`);
    ids.forEach((card, i) => {
      const flag = i || timing === "with" ? { with: true } : { auto: true };
      this.emit({ do: "counter", card, kind, add, ...flag });
      // +1/+1 and -1/-1 counters remove each other
      const other = { "+1/+1": "-1/-1", "-1/-1": "+1/+1" }[kind] ?? "";
      const counters = this.state.counters[card] ?? {};
      const both = Math.min(counters[kind] ?? 0, counters[other] ?? 0);
      if (!both) return;
      const note = "The +1/+1 and -1/-1 counters remove each other";
      for (const k of [kind, other]) {
        this.emit({
          do: "counter",
          card,
          kind: k,
          add: -both,
          note,
          with: true,
        });
      }
    });
  }

  private removeCounters(card: string, number: string, kind: string) {
    const count = toNumber(number) ?? 0;
    if (!count || (this.state.counters[card]?.[kind] ?? 0) < count) {
      unclear(`no ${kind} counters to remove`);
    }
    const note = `Remove ${count === 1 ? "a" : count} ${kind} counter${count === 1 ? "" : "s"} from ${this.state.cards[card].name}`;
    this.emit({ do: "counter", card, kind, add: -count, note, with: true });
  }

  private counterEffect(
    text: string,
    context: Context,
    timing: "with" | "auto",
  ) {
    const m = new RegExp(
      `^put(?:ting)? (${NUMBER}) ([\\w+/-]+) counters? on (${THING})(?=$|,| and )`,
    ).exec(text);
    if (!m) return;
    const ids = this.find(m[3], "battlefield", context);
    this.putCounters(ids, m[1], m[2], timing);
    return m[0].length;
  }

  private returnEffect(
    text: string,
    context: Context,
    timing: "with" | "auto",
  ) {
    const m = new RegExp(
      `^(return|put)(?:t?ing)? (${THING})(?: back)?(?: from (?:your |the )?(battlefield|graveyard|hand|exile))? (?:to|onto|into|on) (the battlefield|your hand|its owner's hand|(?:the )?(top|bottom) of (?:your|its owner's) library|your graveyard)( tapped)?(?: under (?:your|its owner's) control)?( tapped)?(?: with (${NUMBER}) ([\\w+/-]+) counters? on it)?(?=$|,| and )`,
    ).exec(text);
    if (!m) return;
    const [, , phrase, zone, dest, end, tapped, tapped2, number, kind] = m;
    const to = (/battlefield|hand|library|graveyard/.exec(dest)?.[0] ??
      "") as AnimationZone;
    const from = (zone ??
      (to === "battlefield" ? "graveyard" : "battlefield")) as AnimationZone;
    // "Putting" can leave out where from. The card has to be there all the same.
    const ids = this.find(phrase, from, context);
    this.move(
      ids,
      {
        do: from === "library" || to === "library" ? "move" : "return",
        from,
        to,
        ...(end === "bottom" && { position: "bottom" as const }),
        ...((tapped || tapped2) && { tapped: true }),
      },
      timing,
    );
    if (number) this.putCounters(ids, number, kind, "with");
    return m[0].length;
  }

  private createEffect(text: string, context: Context) {
    const copy = new RegExp(
      `^creat(?:e|ing) a (tapped )?(?:nonlegendary )?token (?:copy of|that's a copy of) (${THING})(?: that isn't legendary| with haste| that has haste)*(?=$|,| and )`,
    ).exec(text);
    if (copy) {
      const [of] = [copy[2]].flatMap((phrase) =>
        this.find(phrase, "battlefield", context),
      );
      this.createToken(this.freeId(`${of}-token`), {
        of,
        ...(copy[1] && { tapped: true }),
      });
      this.tokenOf.set(this.mentioned[0], of);
      return copy[0].length;
    }

    const verb = /^creat(?:e|ing) /.exec(text);
    if (!verb) return;
    let length = verb[0].length;
    const token = new RegExp(
      `^(${NUMBER}) (tapped )?(?:tapped and attacking )?((?:[\\w'/-]+ ){1,8}?)(?:tokens?|(?=and ${NUMBER} (?:[\\w'/-]+ ){1,8}?tokens?))(?: with (?:[a-z]+(?: and )?){1,2})?(?=$|,| ?and )`,
    );
    const plain = new RegExp(`^(${NUMBER}) tokens?(?=$|,| and )`).exec(
      text.slice(length),
    );
    if (plain) {
      const count = toNumber(plain[1]) ?? 0;
      if (!count || count > MOST_OBJECTS) return unclear(plain[0]);
      for (let i = 0; i < count; i++) {
        const more = i ? { auto: undefined, with: true } : {};
        this.createToken(this.freeId("token"), {
          name: "Token",
          type: "Token",
          ...more,
        });
      }
      return length + plain[0].length;
    }
    for (let isFirst = true; ; isFirst = false) {
      const m = token.exec(text.slice(length));
      if (!m) return isFirst ? undefined : length - this.lastJoin;
      const count = toNumber(m[1]);
      if (!count || count > MOST_OBJECTS) return unclear(m[0]);
      const phrase = m[3].trim().replace(/^\d+\/\d+ /, "");
      if (/\d|X\/X/.test(phrase)) return unclear(m[0]);
      const type = typeFor(phrase, true);
      if (!type) return unclear(`token: ${phrase}`);
      const name =
        phrase
          .split(" ")
          .filter((w) => /^[A-Z]/.test(w))
          .join(" ") || "Creature";
      if (/ and /.test(` ${phrase} `)) return unclear(m[0]);
      for (let i = 0; i < count; i++) {
        const id = this.freeId(name.toLowerCase().replace(/\W+/g, "-"));
        this.createToken(id, {
          name,
          type: isArtifactToken(name) ? `Token Artifact — ${name}` : type,
          ...(m[2] && { tapped: true }),
          ...((i || !isFirst) && { auto: undefined, with: true }),
        });
      }
      length += m[0].length;
      const join = /^(?:, and |, | and |and )/.exec(text.slice(length));
      if (!join) return length;
      this.lastJoin = join[0].length;
      length += this.lastJoin;
    }
  }
  private lastJoin = 0;
}

const isExpected = (error: unknown) =>
  error instanceof UnclearError || error instanceof UnplayableError;

/** The animation, or an error that says what stood in the way */
export function writeAnimation(
  combo: AlmostIncluded,
  cards: DeckCard[],
): ComboAnimation {
  // A card listed in several zones can start in any of them. The steps only
  // work out from one.
  let starts: Record<string, string>[] = [{}];
  for (const { card, zoneLocations } of combo.uses) {
    if (!card || zoneLocations.length < 2) continue;
    starts = starts.flatMap((start) =>
      zoneLocations
        .filter((zone) => zone in START_ZONES)
        .map((zone, i) => (i ? { ...start, [card.id]: zone } : start)),
    );
  }
  let first: unknown;
  for (const start of starts.slice(0, MOST_STARTS)) {
    try {
      return new Writer(combo, cards, start).write();
    } catch (error) {
      if (!isExpected(error)) throw error;
      first ??= error;
    }
  }
  if (first) throw first;
  return unclear("no zone to start in");
}

/**
 * A combo's animation. If any of its steps can't be read or played, it goes
 * through the steps once and shows those as text.
 */
export function generateAnimation(
  combo: AlmostIncluded,
  cards: DeckCard[],
): ComboAnimation {
  try {
    return writeAnimation(combo, cards);
  } catch (error) {
    if (!isExpected(error)) throw error;
    return new Writer(combo, cards, {}, true).write();
  }
}
