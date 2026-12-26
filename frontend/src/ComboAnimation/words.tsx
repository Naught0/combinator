import { Fragment } from "react";
import { replaceManaSymbols } from "@/manaFontMap";
import type { Acting, Frame } from "./frames";

/** How each move is worded in the written steps */
const WORDS: Partial<Record<AnimationVerb, string>> = {
  activate: "activat\\w*",
  addPhases: "(?:additional )?(?:\\w+ main |combat )?phases?|cleanup step",
  cast: "cast\\w*",
  counter: "put(?:s|ting)?|[+-]\\d+/[+-]\\d+ counters?",
  create: "creat(?:e|es|ed|ing)|copy",
  dies: "dies?|dying",
  discard: "discard\\w*",
  draw: "draw\\w*",
  exile: "exil\\w*",
  life: "(?:gain|los)(?:e|es|s|ing)? (?:\\d+ )?life",
  mana: "add(?:s|ing)?",
  mill: "mill\\w*",
  phase: "(?:\\w+ main |combat )?phases?|cleanup step",
  resolve: "resolv\\w*",
  return: "return\\w*",
  sacrifice: "sacrific\\w*",
  shuffle: "shuffl\\w*",
  tap: "tap(?:s|ped|ping)?",
  trigger: "trigger\\w*",
  untap: "untap\\w*",
};

/** Text with mana symbols, and the words for what is happening now marked */
export function Words({
  children,
  acting = [],
}: {
  children: string;
  acting?: Acting[];
}) {
  const words = acting.map((a) => WORDS[a.verb]).filter(Boolean);
  if (!words.length) return replaceManaSymbols(children);

  const pattern = new RegExp(
    `((?<![\\w+-])(?:${words.join("|")})(?!\\w))`,
    "gi",
  );
  return children.split(pattern).map((part, i) =>
    i % 2 ? (
      <mark
        key={i}
        className="rounded bg-hit-pink-400 px-0.5 text-hit-pink-950"
      >
        {part}
      </mark>
    ) : (
      <Fragment key={i}>{replaceManaSymbols(part)}</Fragment>
    ),
  );
}

export const abilityName = (ability: "trigger" | "activated") =>
  ability === "trigger" ? "Triggered ability" : "Activated ability";

/** Where a known card sits in the library */
export function libraryPosition({ zones: { library } }: Frame, id: string) {
  const n = library.length - library.indexOf(id);
  if (n === 1) return "Top card";
  if (n === library.length) return "Bottom card";
  const isTeen = n % 100 > 10 && n % 100 < 14;
  const suffix = isTeen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix} from top`;
}
