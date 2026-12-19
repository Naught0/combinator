export const cardNameToImageSrc = (cardName: string): string => {
  return `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(cardName)}&format=image&version=normal`;
};

const TEMPLATE_PAGE_LIMIT = 2;
const SCRYFALL_SPACING_MS = 120;

let queue: Promise<unknown> = Promise.resolve();
const spaced = <T>(fn: () => Promise<T>): Promise<T> => {
  const run = queue.then(fn);
  queue = run
    .catch(() => undefined)
    .then(() => new Promise((r) => setTimeout(r, SCRYFALL_SPACING_MS)));
  return run;
};

/** Card names matching a Commander Spellbook "any card like X" template slot.
 * `colors` restricts to the deck's color identity (w/u/b/r/g). */
export const getTemplateCardNames = async (
  scryfallQuery: string,
  colors: string[] = [],
): Promise<string[]> => {
  const id = colors.length ? ` id<=${colors.join("")}` : " id<=c";
  let url: string | undefined =
    `https://api.scryfall.com/cards/search?unique=cards&q=${encodeURIComponent(
      `(${scryfallQuery})${id}`,
    )}`;
  const names: string[] = [];
  for (let page = 0; url && page < TEMPLATE_PAGE_LIMIT; page++) {
    const next: string = url;
    const res = await spaced(() => fetch(next));
    if (res.status === 404) break;
    if (!res.ok) throw new Error(`Scryfall search failed: ${res.status}`);
    const json: {
      data: { name: string }[];
      has_more: boolean;
      next_page?: string;
    } = await res.json();
    names.push(...json.data.map((c) => c.name));
    url = json.has_more ? json.next_page : undefined;
  }
  return names;
};
