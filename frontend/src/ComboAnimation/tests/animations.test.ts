import { describe, expect, test } from "vitest";
import { findAnimation } from "../animations";
import { animations, combos, getCombo, titles } from "./combos";

describe("finding a combo's animation", () => {
  test("every animation file has a combo to test it with", () => {
    expect([...animations.keys()].sort()).toEqual(
      combos.map((c) => c.id).sort(),
    );
  });

  test.each(titles)("%s has one", async (_, id) => {
    const { combo, animation } = getCombo(id);
    expect(await findAnimation(combo)?.()).toEqual(animation);
  });

  test("a combo without a file has none", () => {
    expect(findAnimation({ ...combos[0], id: "1-2" })).toBeUndefined();
  });

  test.each(["description", "otherPrerequisites", "manaNeeded"] as const)(
    "a combo whose %s was reworded has none",
    (field) => {
      const combo = { ...combos[0], [field]: `${combos[0][field]} Reworded.` };
      expect(findAnimation(combo)).toBeUndefined();
    },
  );
});
