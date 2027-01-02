export const cardNameToImageSrc = (
  cardName: string,
  version: "normal" | "art_crop" | "art" = "normal",
): string => {
  return `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(cardName)}&format=image&version=${version}`;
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

export type TemplateCards = { names: string[]; truncated: boolean };

/** Card names matching a Commander Spellbook "any card like X" template slot.
 * `colors` restricts to the deck's color identity (w/u/b/r/g); with none given
 * no identity clause is added. Capped at TEMPLATE_PAGE_LIMIT pages, most
 * popular first, and `truncated` says whether the cap cut results off. */
export const getTemplateCardNames = async (
  scryfallQuery: string,
  colors: string[] = [],
): Promise<TemplateCards> => {
  const id = colors.length ? ` id<=${colors.join("")}` : "";
  let url: string | undefined =
    `https://api.scryfall.com/cards/search?unique=cards&order=edhrec&q=${encodeURIComponent(
      `(${scryfallQuery})${id}`,
    )}`;
  const names: string[] = [];
  for (let page = 0; url && page < TEMPLATE_PAGE_LIMIT; page++) {
    const next: string = url;
    const res = await spaced(() => fetch(next));
    if (res.status === 404) return { names, truncated: false };
    if (!res.ok) throw new Error(`Scryfall search failed: ${res.status}`);
    const json: {
      data: { name: string }[];
      has_more: boolean;
      next_page?: string;
    } = await res.json();
    names.push(...json.data.map((c) => c.name));
    url = json.has_more ? json.next_page : undefined;
  }
  return { names, truncated: !!url };
};

// Scryfall silently truncates queries past ~1024 characters.
const QUERY_CHAR_LIMIT = 1000;

/** Which of `deckNames` match a template's Scryfall query. Names go into the
 * query in chunks that fit Scryfall's length limit, so the answer is exact
 * rather than read off a capped, popularity-sorted result list. */
export const getTemplateDeckMatches = async (
  scryfallQuery: string,
  deckNames: string[],
): Promise<string[]> => {
  const base = `(${scryfallQuery}) ()`.length;
  const chunks: string[][] = [];
  let chunk: string[] = [];
  let len = base;
  for (const name of deckNames) {
    if (name.includes('"')) continue;
    const add = name.length + 7; // !"name" plus " or "
    if (chunk.length && len + add > QUERY_CHAR_LIMIT) {
      chunks.push(chunk);
      chunk = [];
      len = base;
    }
    chunk.push(name);
    len += add;
  }
  if (chunk.length) chunks.push(chunk);

  const matches: string[] = [];
  for (const names of chunks) {
    const q = `(${scryfallQuery}) (${names.map((n) => `!"${n}"`).join(" or ")})`;
    const url = `https://api.scryfall.com/cards/search?unique=cards&q=${encodeURIComponent(q)}`;
    const res = await spaced(() => fetch(url));
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`Scryfall search failed: ${res.status}`);
    const json: { data: { name: string }[] } = await res.json();
    matches.push(...json.data.map((c) => c.name));
  }
  return matches;
};

/** Card names containing what's been typed so far, best matches first. */
export const autocompleteCardNames = async (
  text: string,
): Promise<string[]> => {
  const res = await spaced(() =>
    fetch(
      `https://api.scryfall.com/cards/autocomplete?q=${encodeURIComponent(text)}`,
    ),
  );
  if (!res.ok) throw new Error(`Scryfall autocomplete failed: ${res.status}`);
  const json: { data: string[] } = await res.json();
  return json.data;
};
