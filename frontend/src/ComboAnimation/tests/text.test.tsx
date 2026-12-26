import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { prerequisiteIds, prerequisiteTexts } from "../prerequisites";
import { Words } from "../words";
import { getCombo } from "./combos";

describe("prerequisites", () => {
  test("list the starting cards, then the written ones", () => {
    const { combo, animation, frames } = getCombo("690-3966");
    expect(prerequisiteTexts(frames[0], combo)).toEqual([
      "Exquisite Blood + Sanguine Bond on the battlefield",
      "You have a way to gain life",
    ]);
    expect(prerequisiteIds(frames[0], animation)).toEqual(
      new Set(["3966", "690", "condition-1"]),
    );
  });

  test("include the mana needed, but not the library", () => {
    const { combo, animation, frames } = getCombo("742-1295");
    expect(prerequisiteTexts(frames[0], combo)).toContain(
      "{U}{U}{B} available",
    );
    expect(prerequisiteIds(frames[0], animation)).toEqual(
      new Set(["742", "1295", "mana"]),
    );
  });
});

describe("step text", () => {
  const show = (text: string, ...verbs: AnimationVerb[]) =>
    render(<Words acting={verbs.map((verb) => ({ verb }))}>{text}</Words>)
      .container;

  test("draws mana symbols and keeps the punctuation around them", () => {
    const text = show("Pay {2}{B/P}, {T}: add {C}.");
    expect(text.textContent).toBe("Pay , : add .");
    const icons = [...text.querySelectorAll("[role=img]")];
    expect(icons.map((i) => i.getAttribute("aria-label"))).toEqual([
      "2 mana",
      "black or Phyrexian mana",
      "tap",
      "colorless mana",
    ]);
  });

  test("marks the words for what is happening", () => {
    const text = show(
      "Activate Altar by sacrificing Gravecrawler, adding {B}.",
      "activate",
      "sacrifice",
      "mana",
    );
    const marks = [...text.querySelectorAll("mark")].map((m) => m.textContent);
    expect(marks).toEqual(["Activate", "sacrificing", "adding"]);
  });

  test("marks nothing when nothing happens", () => {
    expect(show("Sacrifice it.").querySelector("mark")).toBeNull();
  });
});
