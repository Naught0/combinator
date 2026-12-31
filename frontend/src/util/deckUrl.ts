const deckSite =
  /^(?:https?:\/\/)?(?:[\w-]+\.)*(moxfield|archidekt|mtggoldfish)\.com(?:[/?#:]|$)/i;

/** The deck site a link points to, if it's one we support. */
export const deckUrlSource = (url: string) =>
  deckSite.exec(url.trim())?.[1].toLowerCase() as DeckSource | undefined;
