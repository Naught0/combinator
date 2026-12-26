import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getCardData } from "@/services";
import { PlayAnimationButton } from "..";
import { cards, getCombo } from "./combos";

vi.mock("@/services", () => ({ getCardData: vi.fn() }));

const BLOOD_BOND = "690-3966";
const TITLE = "Exquisite Blood + Sanguine Bond";
/** One for each frame after the start, and one for the results */
const PRESSES = getCombo(BLOOD_BOND).frames.length;
const popUp = () => screen.queryByRole("dialog", { name: TITLE });
const onOuterClose = vi.fn();
const onOuterKeyDown = vi.fn();

function setup(combo: AlmostIncluded, deck = cards) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {/* Stands for the combo dialog, which can also hold the button */}
      <dialog
        open
        aria-label="Combo"
        onClose={onOuterClose}
        onKeyDown={onOuterKeyDown}
      >
        <PlayAnimationButton combo={combo} cards={deck} />
      </dialog>
    </QueryClientProvider>,
  );
}

async function open(deck = cards) {
  setup(getCombo(BLOOD_BOND).combo, deck);
  fireEvent.click(screen.getByRole("button", { name: "Play animation" }));
  await screen.findByRole("button", { name: "Start" });
  return screen.getByRole("dialog", { name: TITLE });
}

const next = () =>
  fireEvent.click(screen.getByRole("button", { name: /^(Start|Next)$/ }));
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getAllByRole("button", { name })[0]);
/** Whether a text is in view, not only holding its place in the panel */
const shown = (text: string) =>
  screen.queryAllByText(text).some((el) => !el.closest("[aria-hidden]"));
const stepTo = (move: string) => {
  for (let i = 0; i < 100 && !screen.queryByText(move); i++) next();
  expect(screen.getByText(move)).toBeTruthy();
};

beforeEach(() => {
  // What jsdom leaves out
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  Element.prototype.animate = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private onResize: () => void) {}
      observe() {
        this.onResize();
      }
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1118);
  vi.mocked(getCardData).mockResolvedValue({ cards: [] });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("the button", () => {
  test("is missing for a combo the board has no zone for", () => {
    const { combo } = getCombo(BLOOD_BOND);
    const uses = combo.uses.map((u) => ({
      ...u,
      zoneLocations: ["C" as const],
    }));
    setup({ ...combo, uses });
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("opens the pop-up with the deck's own card images", async () => {
    const dialog = await open();
    expect(within(dialog).getByRole("heading", { name: TITLE })).toBeTruthy();
    const image = within(dialog).getByRole("img", { name: "Sanguine Bond" });
    expect(image.getAttribute("src")).toBe(
      cards.find((c) => c.name === "Sanguine Bond")?.image,
    );
    expect(getCardData).not.toHaveBeenCalled();
  });

  test("looks up only the cards the deck lacks", async () => {
    vi.mocked(getCardData).mockResolvedValue({
      cards: cards
        .filter((c) => c.name === "Sanguine Bond")
        .map((c) => ({ ...c, image: "/found.webp" })),
    });
    // The combo dialog passes a missing card on with no type or text
    const deck = cards.map((c) =>
      c.name === "Sanguine Bond" ? { ...c, type: "", oracle_text: "" } : c,
    );
    const dialog = await open(deck);
    expect(getCardData).toHaveBeenCalledExactlyOnceWith(["Sanguine Bond"]);
    const image = within(dialog).getByRole("img", { name: "Sanguine Bond" });
    expect(image.getAttribute("src")).toBe("/found.webp");
  });
});

describe("the pop-up", () => {
  test("steps through the combo and back", async () => {
    await open();
    expect(screen.getByText(`0 of ${PRESSES}`)).toBeTruthy();
    next();
    expect(screen.getByText(`1 of ${PRESSES}`)).toBeTruthy();
    expect(screen.getByText("You gain 1 life")).toBeTruthy();
    next();
    expect(screen.getByRole("button", { name: /^Stack, 1/ })).toBeTruthy();
    press("Back");
    expect(screen.getByText(`1 of ${PRESSES}`)).toBeTruthy();
    press("Restart");
    expect(screen.getByText(`0 of ${PRESSES}`)).toBeTruthy();
  });

  test("opens on the prerequisites and results", async () => {
    await open();
    const texts = [
      "Exquisite Blood + Sanguine Bond on the battlefield",
      "Infinite lifegain triggers",
    ];
    expect(texts.map(shown)).toEqual([true, true]);
    next();
    expect(texts.map(shown)).toEqual([false, false]);
  });

  test("ends on the results, after the last step", async () => {
    await open();
    stepTo(`${PRESSES - 1} of ${PRESSES}`);
    expect(shown("Infinite lifegain triggers")).toBe(false);
    stepTo(`${PRESSES} of ${PRESSES}`);
    expect(shown("Infinite lifegain triggers")).toBe(true);
    press("Back");
    expect(shown("Infinite lifegain triggers")).toBe(false);
  });

  test("lists a zone's cards when it is clicked", async () => {
    await open();
    press(/^Battlefield/);
    expect(
      screen.getByRole("dialog", { name: "Battlefield (2)" }),
    ).toBeTruthy();
  });

  test("closes without closing or steering the dialog around it", async () => {
    const dialog = await open();
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(onOuterKeyDown).not.toHaveBeenCalled();
    fireEvent(dialog, new Event("close"));
    await waitFor(() => expect(popUp()).toBeNull());
    expect(onOuterClose).not.toHaveBeenCalled();
  });

  test("closing a zone leaves the pop-up open", async () => {
    await open();
    press(/^Battlefield/);
    const zone = screen.getByRole("dialog", { name: "Battlefield (2)" });
    fireEvent(zone, new Event("close"));
    expect(screen.queryByRole("dialog", { name: /Battlefield/ })).toBeNull();
    expect(popUp()).toBeTruthy();
  });

  test("closes on a click outside, not inside", async () => {
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("heading"));
    expect(popUp()).toBeTruthy();
    fireEvent.click(dialog);
    expect(popUp()).toBeNull();
  });
});
