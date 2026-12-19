export const queryKeys = {
  me: ["me"] as const,
  history: ["history"] as const,
  moxfieldDecks: ["moxfield-decks"] as const,
  moxfieldIndex: (userName: string) =>
    ["moxfield-index", userName.toLowerCase()] as const,
  myIndex: ["my-index"] as const,
  moxfieldRefresh: (userName: string) =>
    ["moxfield-refresh", userName.toLowerCase()] as const,
};
