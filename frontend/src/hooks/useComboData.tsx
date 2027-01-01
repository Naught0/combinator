import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import {
  getTemplateCardNames,
  getTemplateDeckMatches,
  type TemplateCards,
} from "../services/scryfall";
import { isIllegalInFormat } from "../DeckFormat";
import { withCards } from "./useCardFilter";

/** An Add-1 group: the one card to add, or a template slot ("Haste Enabler")
 * that names a kind of card when it can't be expanded into real ones. */
export type MissingGroup = {
  name: string;
  isTemplate: boolean;
  combos: AlmostIncluded[];
  /** Combo id → the template slot this group's card fills, so that slot
   * isn't also shown as a piece the deck already has. */
  missingSlots: Map<string, number>;
};

export const useFilteredCombos = ({
  deckData,
  combos,
  format,
  showIllegal = false,
  expandTemplates = false,
  withCardNames,
}: {
  deckData: DeckData;
  combos: AlmostIncluded[];
  format?: string | null;
  showIllegal?: boolean;
  expandTemplates?: boolean;
  /** Only combos that use every one of these cards */
  withCardNames: string[];
}) => {
  const [filter, setFilter] = useState("");
  // The input shows each keystroke at once; re-filtering and re-rendering
  // every combo waits until React has time, so typing stays smooth on slow
  // devices
  const deferredFilter = useDeferredValue(filter);
  const legalCombos = useMemo(
    () =>
      showIllegal
        ? combos
        : combos.filter((c) => !isIllegalInFormat(c, format)),
    [combos, format, showIllegal],
  );

  // Add-1 combos whose missing slot is a "catch all" template (any card
  // matching a Scryfall query) rather than one named card. Spellbook counts
  // each template as a piece, so with every named card in the deck exactly
  // one template is short. With several templates, ask Scryfall which deck
  // cards fill each one to find the one that's short.
  const deckNames = useMemo(
    () => new Set(deckData?.cards.map((c) => c.name) ?? []),
    [deckData],
  );
  const templateSlots = useCallback(
    (combo: AlmostIncluded) =>
      expandTemplates &&
      combo.uses.every((u) => !u.card || deckNames.has(u.card.name))
        ? combo.requires.filter((r) => r.template)
        : [],
    [deckNames, expandTemplates],
  );
  const deckMatchQueries = useMemo(
    () => [
      ...new Set(
        legalCombos
          .map(templateSlots)
          .filter((slots) => slots.length > 1)
          .flatMap((slots) => slots.map((r) => r.template?.scryfallQuery))
          .filter((q): q is string => !!q),
      ),
    ],
    [legalCombos, templateSlots],
  );
  const deckNameList = useMemo(() => [...deckNames].sort(), [deckNames]);
  const deckNamesKey = deckNameList.join("\n");
  const combineDeckMatches = useCallback(
    (results: UseQueryResult<string[]>[]) => {
      const matches = new Map<string, string[]>();
      deckMatchQueries.forEach((q, i) => {
        const data = results[i]?.data;
        if (data) matches.set(q, data);
      });
      return matches;
    },
    [deckMatchQueries],
  );
  const deckMatches = useQueries({
    queries: deckMatchQueries.map((q) => ({
      queryKey: ["template-deck-matches", q, deckNamesKey],
      queryFn: () => getTemplateDeckMatches(q, deckNameList),
      staleTime: Infinity,
      retry: 2,
      retryDelay: 1000,
    })),
    combine: combineDeckMatches,
  });
  const templateOf = useCallback(
    (combo: AlmostIncluded) => {
      const slots = templateSlots(combo);
      if (slots.length === 1) return slots[0].template;
      if (slots.length === 0) return undefined;
      // A slot with no query can't be checked: it's the short one when every
      // checkable slot is filled and it's the only unchecked one.
      const checkable = slots.filter((r) => r.template?.scryfallQuery);
      const unchecked = slots.filter((r) => !r.template?.scryfallQuery);
      const counts = checkable.map(
        (r) => deckMatches.get(r.template!.scryfallQuery)?.length,
      );
      if (counts.some((n) => n === undefined)) return undefined;
      const short = checkable.filter((r, i) => counts[i]! < r.quantity);
      if (short.length === 1) return short[0].template;
      if (short.length === 0 && unchecked.length === 1)
        return unchecked[0].template;
      return undefined;
    },
    [templateSlots, deckMatches],
  );
  const queries = useMemo(
    () => [
      ...new Set(
        legalCombos
          .map((c) => templateOf(c)?.scryfallQuery)
          .filter((q): q is string => !!q),
      ),
    ],
    [legalCombos, templateOf],
  );
  const colors = deckData?.meta?.colors;
  const colorKey = colors?.join("") ?? "";
  const combine = useCallback(
    (results: UseQueryResult<TemplateCards>[]) => {
      const cards = new Map<string, string[]>();
      let truncatedAt: number | undefined;
      queries.forEach((q, i) => {
        const result = results[i];
        const data = result?.data;
        // Left unset while loading; a failed search counts as no matches
        if (data) cards.set(q, data.names);
        else if (result?.isError) cards.set(q, []);
        if (data?.truncated) truncatedAt = data.names.length;
      });
      return { cards, truncatedAt };
    },
    [queries],
  );
  const { cards: templateCards, truncatedAt: templateTruncatedAt } = useQueries(
    {
      queries: queries.map((q) => ({
        queryKey: ["template-cards", q, colorKey],
        queryFn: () => getTemplateCardNames(q, colors),
        staleTime: Infinity,
        retry: 2,
        retryDelay: 1000,
      })),
      combine,
    },
  );

  const filteredCombos = useMemo(() => {
    const f = deferredFilter.toLowerCase();
    const candidates = withCards(legalCombos, withCardNames);
    if (!f) return candidates;
    return candidates.filter((c) => {
      const inMeta = [c.description, c.otherPrerequisites].some((s) =>
        s?.toLowerCase().includes(f),
      );
      const inCards = c.uses.some((u) =>
        u.card?.name.toLowerCase().includes(f),
      );
      const inProduces = c.produces.some((p) =>
        p.feature.name?.toLowerCase().includes(f),
      );
      const template = templateOf(c);
      const q = template?.scryfallQuery;
      const inTemplate =
        !!template?.name.toLowerCase().includes(f) ||
        (!!q &&
          (templateCards.get(q) ?? []).some((n) =>
            n.toLowerCase().includes(f),
          ));

      return inMeta || inCards || inProduces || inTemplate;
    });
  }, [deferredFilter, legalCombos, withCardNames, templateOf, templateCards]);

  const groupedByMissing = useMemo(() => {
    if (!deckData?.cards || !filteredCombos) return;

    type Group = {
      combos: AlmostIncluded[];
      missingSlots: Map<string, number>;
    };
    const cardGroups = new Map<string, Group>();
    const templateGroups = new Map<string, Group>();
    const add = (
      groups: Map<string, Group>,
      name: string,
      c: AlmostIncluded,
      slot?: Template,
    ) => {
      let group = groups.get(name);
      if (!group) {
        group = { combos: [], missingSlots: new Map() };
        groups.set(name, group);
      }
      group.combos.push(c);
      if (slot) group.missingSlots.set(c.id, slot.id);
    };
    for (const combo of filteredCombos) {
      for (const u of combo.uses) {
        if (u.card && !deckNames.has(u.card.name))
          add(cardGroups, u.card.name, combo);
      }
      const template = templateOf(combo);
      if (!template) continue;
      const q = template.scryfallQuery;
      const names = q ? templateCards.get(q) : [];
      if (!names) continue; // still loading
      const toAdd = names.filter((n) => !deckNames.has(n));
      if (toAdd.length === 0)
        add(templateGroups, template.name, combo, template);
      for (const name of toAdd) add(cardGroups, name, combo, template);
    }
    const toGroups = (groups: Map<string, Group>, isTemplate: boolean) =>
      [...groups].map(
        ([name, group]): MissingGroup => ({ name, isTemplate, ...group }),
      );
    return [...toGroups(cardGroups, false), ...toGroups(templateGroups, true)];
  }, [filteredCombos, deckData, deckNames, templateOf, templateCards]);

  return {
    filteredCombos,
    groupedByMissing,
    templateTruncatedAt,
    setFilter,
    filter,
  };
};
