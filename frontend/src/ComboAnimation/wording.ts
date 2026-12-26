/** The vocabulary Commander Spellbook writes its steps and prerequisites in */

const NUMBERS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];

/** Reads "a", "three" or "3". Anything else, such as "X", has no number. */
export function toNumber(word: string) {
  if (/^(an?|another|the|that|one)$/i.test(word)) return 1;
  if (/^\d+$/.test(word)) return +word;
  const n = NUMBERS.indexOf(word.toLowerCase());
  return n < 0 ? undefined : n;
}

export const NUMBER = `(?:an?|another|\\d+|${NUMBERS.slice(1).join("|")})`;

const ORDINALS = ["first", "second", "third", "fourth", "fifth"];

/** Index of "second" in a list of a given length */
export const toIndex = (ordinal: string, length: number) =>
  ordinal === "last" || ordinal === "final"
    ? length - 1
    : ORDINALS.indexOf(ordinal);

const ARTIFACT_TOKENS = /^(Treasure|Food|Clue|Blood|Gold|Map|Powerstone|Junk)$/;
const LANDS = /^(Plains|Island|Swamp|Mountain|Forest|Desert|Gate|Cave)$/;
const CARD_TYPES =
  /^(artifact|battle|creature|enchantment|land|permanent|planeswalker)$/i;

export const isArtifactToken = (name: string) => ARTIFACT_TOKENS.test(name);

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const singular = (noun: string) =>
  /^(Plains|.*ss)$/.test(noun)
    ? noun
    : noun
        .replace(/^Elves$/, "Elf")
        .replace(/^(.*)wolves$/, "$1wolf")
        .replace(/ies$/, noun === "Zombies" ? "ie" : "y")
        .replace(/s$/, "");

/** A type line for a noun phrase such as "nontoken Zombie" or "artifact creature" */
export function typeFor(phrase: string, isToken = false) {
  const words = phrase.split(" ").map(singular);
  const types = words.filter((w) => CARD_TYPES.test(w)).map(capitalize);
  const subtypes = words.filter(
    (w) => /^[A-Z]/.test(w) && !CARD_TYPES.test(w) && !/^Non/.test(w),
  );
  if (!types.length && subtypes.length) {
    types.push(
      isArtifactToken(subtypes[0])
        ? "Artifact"
        : LANDS.test(subtypes[0])
          ? "Land"
          : "Creature",
    );
  }
  if (!types.length) return;
  return [
    [...(isToken ? ["Token"] : []), ...types].join(" "),
    ...(subtypes.length ? [subtypes.join(" ")] : []),
  ].join(" — ");
}

/** Whether an object with this type line fits a noun phrase */
export function fits(
  phrase: string,
  {
    name,
    type = "",
    isToken,
  }: { name: string; type?: string; isToken: boolean },
) {
  const typeWords = `${type} ${name}`.toLowerCase().split(/[^\w'-]+/);
  return phrase.split(" ").every((raw) => {
    const word = singular(raw).toLowerCase();
    if (word === "token") return isToken;
    if (word === "nontoken") return !isToken;
    if (word === "permanent" || word === "with") return true;
    const not = /^non-?(.+)$/.exec(word);
    return not ? !typeWords.includes(not[1]) : typeWords.includes(word);
  });
}

/** A card's names in the text: whole, by face, and a legend's short name */
function aliases(name: string, typeLine = "") {
  const all = new Set([name, ...name.split(" // ")]);
  for (const face of [...all]) {
    const short = face.split(",")[0];
    all.add(short);
    all.add(short.replace(/^The /, ""));
    if (!/Legendary/.test(typeLine)) continue;
    const first = short.split(/ (?:of|the|and|from) |[ -]/)[0];
    // "The" and the like, and words the rules use too, name no one
    if (first.length > 2 && !/^(The|Food|Treasure|Commander)$/.test(first)) {
      all.add(first);
    }
  }
  return [...all].filter((a) => a.length > 2);
}

export interface Named {
  id: string;
  name: string;
  typeLine?: string;
}

/** Replaces every card name with #id#. A short name two cards share is left. */
export function nameReader(cards: Named[]) {
  const ids = new Map<string, string | undefined>();
  for (const { id, name, typeLine } of cards) {
    for (const alias of aliases(name, typeLine)) {
      ids.set(alias, ids.has(alias) && ids.get(alias) !== id ? undefined : id);
    }
  }
  for (const { id, name } of cards) ids.set(name, id);
  const names = [...ids]
    .filter(([, id]) => id)
    .map(([alias]) => alias)
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(?<![\\w#])(${names
      .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|")})(?![\\w#])`,
    "g",
  );
  return (text: string) =>
    text.replace(/’/g, "'").replace(pattern, (n) => `#${ids.get(n)}#`);
}

export const splitSentences = (line: string) =>
  line
    .split(/\.(?:\s+|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
