import { useCallback, useMemo, useState } from "react";
import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import {
  getTemplateCardNames,
  getTemplateDeckMatches,
  type TemplateCards,
} from "../services/scryfall";
import { isIllegalInFormat } from "../DeckFormat";

export const useFilteredCombos = ({
  deckData,
  combos,
  format,
  showIllegal = false,
  expandTemplates = false,
}: {
  deckData: DeckData;
  combos: AlmostIncluded[];
  format?: string | null;
  showIllegal?: boolean;
  expandTemplates?: boolean;
}) => {
  const [filter, setFilter] = useState("");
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
      // A slot with no query can't be checked; if it's the short one, none of
      // the checkable slots come up short and nothing is expanded.
      const checkable = slots.filter((r) => r.template?.scryfallQuery);
      const counts = checkable.map(
        (r) => deckMatches.get(r.template!.scryfallQuery)?.length,
      );
      if (counts.some((n) => n === undefined)) return undefined;
      const short = checkable.filter((r, i) => counts[i]! < r.quantity);
      return short.length === 1 ? short[0].template : undefined;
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
        const data = results[i]?.data;
        cards.set(q, data?.names ?? []);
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
    const f = filter.toLowerCase();
    if (!f) return legalCombos;
    return legalCombos.filter((c) => {
      const inMeta = [c.description, c.otherPrerequisites].some((s) =>
        s.toLowerCase().includes(f),
      );
      const inCards = c.uses.some((u) =>
        u.card?.name.toLowerCase().includes(f),
      );
      const inProduces = c.produces.some((p) =>
        p.feature.name?.toLowerCase().includes(f),
      );
      const q = templateOf(c)?.scryfallQuery;
      const inTemplate =
        !!q &&
        (templateCards.get(q) ?? []).some((n) => n.toLowerCase().includes(f));

      return inMeta || inCards || inProduces || inTemplate;
    });
  }, [filter, legalCombos, templateOf, templateCards]);

  const groupedByMissing = useMemo(() => {
    if (!deckData?.cards || !filteredCombos) return;

    const deckCards = deckData.cards.map((c) => c.name);
    const comboCards = filteredCombos.flatMap((c) =>
      c.uses.map((u) => u.card?.name).filter((u) => !!u),
    );
    const missingCards = comboCards.filter((c) => !deckCards.includes(c ?? ""));
    const grouped: Record<string, AlmostIncluded[]> = {};
    for (const card of missingCards) {
      if (!card) continue;
      grouped[card] = filteredCombos.filter((combo) =>
        combo.uses.map((c) => c.card?.name).includes(card),
      );
    }
    for (const combo of filteredCombos) {
      const q = templateOf(combo)?.scryfallQuery;
      if (!q) continue;
      for (const name of templateCards.get(q) ?? []) {
        if (deckNames.has(name)) continue;
        (grouped[name] ??= []).push(combo);
      }
    }
    return grouped;
  }, [filteredCombos, deckData, deckNames, templateOf, templateCards]);

  return {
    filteredCombos,
    groupedByMissing,
    templateTruncatedAt,
    setFilter,
    filter,
  };
};
