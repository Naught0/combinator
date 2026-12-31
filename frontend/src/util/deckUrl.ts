const deckSite =
  /^(?:https?:\/\/)?(?:[\w-]+\.)*(moxfield|archidekt|mtggoldfish)\.com(?:[/?#:]|$)/i;

const siteIcons: Record<string, string> = {
  moxfield: "/moxfield-icon.png",
  archidekt: "/archidekt-icon.png",
  mtggoldfish: "/mtggoldfish-icon.png",
};

/** The icon of the deck site a link points to, if it's one we support. */
export const deckUrlIcon = (url: string): string | undefined => {
  const site = deckSite.exec(url.trim())?.[1];
  return site && siteIcons[site.toLowerCase()];
};
