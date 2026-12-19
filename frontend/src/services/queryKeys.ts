export const queryKeys = {
  me: ["me"] as const,
  history: ["history"] as const,
  moxfieldDecks: ["moxfield-decks"] as const,
  /** Without `fmt` it matches every format's status, for invalidation */
  moxfieldIndex: (userName: string, fmt?: string) =>
    fmt
      ? (["moxfield-index", userName.toLowerCase(), fmt] as const)
      : (["moxfield-index", userName.toLowerCase()] as const),
  myIndex: ["my-index"] as const,
  moxfieldRefresh: (userName: string) =>
    ["moxfield-refresh", userName.toLowerCase()] as const,
};
