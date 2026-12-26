import { describe, expect, test } from "vitest";
import { loadAnimation } from "../animations";
import { cards, combos, files, getCombo, titles } from "./combos";

const WITH_FILE = "1368-3518-4856";

describe("loading a combo's animation", () => {
  test("every animation file has a combo to test it with", () => {
    const ids = combos.map((c) => c.id);
    for (const id of files.keys()) expect(ids).toContain(id);
  });

  test.each(titles)("%s has one", async (_, id) => {
    const { combo, animation } = getCombo(id);
    expect(await loadAnimation(combo, cards)).toEqual(animation);
  });

  test.each(["description", "otherPrerequisites", "manaNeeded"] as const)(
    "a file isn't used once the combo's %s was reworded",
    async (field) => {
      const { combo, animation } = getCombo(WITH_FILE);
      const reworded = { ...combo, [field]: `${combo[field]} Reworded.` };
      expect(await loadAnimation(reworded, cards)).not.toEqual(animation);
    },
  );
});
