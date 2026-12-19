export const cardNameToImageSrc = (cardName: string): string => {
  return `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(cardName)}&format=image&version=normal`;
};

const TEMPLATE_PAGE_LIMIT = 2;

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
    const res: Response = await fetch(url);
    if (!res.ok) break;
    const json: { data: { name: string }[]; has_more: boolean; next_page?: string } =
      await res.json();
    names.push(...json.data.map((c) => c.name));
    url = json.has_more ? json.next_page : undefined;
  }
  return names;
};
