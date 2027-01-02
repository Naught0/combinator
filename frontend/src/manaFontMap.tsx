import { ReactNode } from "react";

function getPairs(a: unknown[]) {
  let i, j;
  const result = [];
  for (i = 0; i < a.length; i++) {
    for (j = i; j < a.length; j++) {
      result.push([a[i], a[j]]);
    }
  }
  return result;
}

const symbols = [
  ...[...Array(21).keys()].map((n) => n.toString()),
  "100",
  "c",
  "w",
  "u",
  "b",
  "r",
  "g",
];
const COLOR_NAMES: Record<string, string> = {
  c: "colorless",
  w: "white",
  u: "blue",
  b: "black",
  r: "red",
  g: "green",
};
/** Spoken form of a mana symbol: "{C}" → "colorless mana",
 * "{2/W}" → "2 or white mana" */
const manaSymbolText = (symbol: string) =>
  symbol
    .replace(/[{}]/g, "")
    .toLowerCase()
    .split("/")
    .map((part) => COLOR_NAMES[part] ?? part)
    .join(" or ") + " mana";

const ManaIcon = ({
  className,
  symbol,
}: {
  className: string;
  symbol: string;
}) => (
  <i className={className} role="img" aria-label={manaSymbolText(symbol)}></i>
);

const iconClassName = "-mt-1 mx-0.5 ms ms-shadow ms-cost ms-";
export const manaFontMap = getPairs(symbols)
  .filter(([l, r]) => l !== r)
  .map(([l, r]) => ({ dataName: `{${l}/${r}}`, partialClassName: `${l}${r}` }))
  // https://stackoverflow.com/a/44325124/7770440
  .reduce(
    (obj: { [k: string]: (key: string) => ReactNode }, item) => (
      (obj[item.dataName] = (key: string) => (
        <ManaIcon
          className={`${iconClassName}${item.partialClassName}`}
          symbol={item.dataName}
          key={key}
        />
      )),
      obj
    ),
    {},
  );

for (const s of symbols) {
  manaFontMap[`{${s}}`] = (key: string) => (
    <ManaIcon className={`${iconClassName}${s}`} symbol={`{${s}}`} key={key} />
  );
}

export const replaceManaSymbols = (s: string) => {
  return s
    .replaceAll("}{", "} {")
    .split(" ")
    .map((word, idx) => {
      const toCompare = word.toLowerCase().replaceAll(/[.,:]/g, "");
      if (word && Object.hasOwn(manaFontMap, toCompare)) {
        return manaFontMap[toCompare](`${toCompare}-${idx}`);
      }
      return ` ${word} `;
    });
};

/** Plain-text form for labels, where icons can't go: mana symbols spelled out */
export const manaSymbolsToText = (s: string) =>
  s.replace(/\{[^}]+\}/g, (symbol) =>
    Object.hasOwn(manaFontMap, symbol.toLowerCase())
      ? manaSymbolText(symbol)
      : symbol,
  );
