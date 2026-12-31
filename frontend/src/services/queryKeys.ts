export const queryKeys = {
  me: ["me"] as const,
  history: ["history"] as const,
  moxfieldDecks: ["moxfield-decks"] as const,
  /** Without `fmt` it matches every format's status, for invalidation */
  moxfieldIndex: (userName: string, fmt?: string) =>
    fmt
      ? (["moxfield-index", userName.toLowerCase(), fmt] as const)
      : (["moxfield-index", userName.toLowerCase()] as const),
  savedUsers: ["saved-users"] as const,
  savedDecks: ["saved-decks"] as const,
  savedDeckLists: ["saved-decks", "list"] as const,
  savedDeckList: (params: Record<string, string>) =>
    ["saved-decks", "list", params] as const,
  savedDeck: (id: string) => ["saved-decks", "deck", id] as const,
  savedDeckLookup: (source: string, deckId: string) =>
    ["saved-decks", "lookup", source, deckId] as const,
  edhrecStatus: ["edhrec", "status"] as const,
  edhrecDeck: (
    deck: string,
    cards: string,
    commanders: string[],
    focus: string[],
  ) => ["edhrec", "deck", deck, cards, commanders, focus] as const,
  myIndex: ["my-index"] as const,
  moxfieldRefresh: (userName: string) =>
    ["moxfield-refresh", userName.toLowerCase()] as const,
};
