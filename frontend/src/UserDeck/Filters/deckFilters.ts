interface DeckFilter {
  key: "created" | "updated" | "name" | "bracket" | "combos" | "power";
  display: string;
  requiresLogin?: boolean;
  /** sorting needs the server-side deck index (see IndexBanner) */
  requiresIndex?: boolean;
}
export const deckFilters: DeckFilter[] = [
  { key: "created", display: "Created at" },
  { key: "updated", display: "Updated at" },
  { key: "name", display: "Deck name" },
  { key: "bracket", display: "Bracket", requiresIndex: true },
  {
    key: "combos",
    display: "Combos",
    requiresLogin: true,
    requiresIndex: true,
  },
  {
    key: "power",
    display: "Power (bracket + game changers)",
    requiresLogin: true,
    requiresIndex: true,
  },
];

export const findDeckFilter = (key: string | null) =>
  deckFilters.find((f) => f.key === key);
