import { useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { getTemplateCardNames } from "../services/scryfall";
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
  const filteredCombos = useMemo(() => {
    const f = filter.toLowerCase();
    return combos.filter((c) => {
      if (!showIllegal && isIllegalInFormat(c, format)) return false;
      const inMeta = [c.description, c.otherPrerequisites].some((s) =>
        s.toLowerCase().includes(f),
      );
      const inCards = c.uses.some((u) =>
        u.card?.name.toLowerCase().includes(f),
      );
      const inProduces = c.produces.some((p) =>
        p.feature.name?.toLowerCase().includes(f),
      );

      return inMeta || inCards || inProduces;
    });
  }, [filter, combos, format, showIllegal]);

  // Add-1 combos whose missing slot is a "catch all" template (any card
  // matching a Scryfall query) rather than one named card.
  const deckNames = useMemo(
    () => new Set(deckData?.cards.map((c) => c.name) ?? []),
    [deckData],
  );
  const templateOf = (combo: AlmostIncluded) =>
    combo.uses.every((u) => !u.card || deckNames.has(u.card.name))
      ? combo.requires.find((r) => r.template?.scryfallQuery)?.template
      : undefined;
  const queries = useMemo(
    () =>
      expandTemplates
        ? [
            ...new Set(
              filteredCombos
                .map((c) => templateOf(c)?.scryfallQuery)
                .filter((q): q is string => !!q),
            ),
          ]
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filteredCombos, expandTemplates, deckNames],
  );
  const colors = deckData?.meta?.colors;
  const templateResults = useQueries({
    queries: queries.map((q) => ({
      queryKey: ["template-cards", q, colors?.join("") ?? ""],
      queryFn: () => getTemplateCardNames(q, colors),
      staleTime: Infinity,
      retry: 2,
      retryDelay: 1000,
    })),
  });
  const templateCards = useMemo(() => {
    const m = new Map<string, string[]>();
    queries.forEach((q, i) => m.set(q, templateResults[i]?.data ?? []));
    return m;
  }, [queries, templateResults]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredCombos, deckData, templateCards]);

  return { filteredCombos, groupedByMissing, setFilter, filter };
};
