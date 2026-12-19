import { useCallback, useMemo, useState } from "react";
import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import { getTemplateCardNames, type TemplateCards } from "../services/scryfall";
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
  // matching a Scryfall query) rather than one named card.
  const deckNames = useMemo(
    () => new Set(deckData?.cards.map((c) => c.name) ?? []),
    [deckData],
  );
  const templateOf = useCallback(
    (combo: AlmostIncluded) =>
      combo.uses.every((u) => !u.card || deckNames.has(u.card.name))
        ? combo.requires.find((r) => r.template?.scryfallQuery)?.template
        : undefined,
    [deckNames],
  );
  const queries = useMemo(
    () =>
      expandTemplates
        ? [
            ...new Set(
              legalCombos
                .map((c) => templateOf(c)?.scryfallQuery)
                .filter((q): q is string => !!q),
            ),
          ]
        : [],
    [legalCombos, expandTemplates, templateOf],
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
