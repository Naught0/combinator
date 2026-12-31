import { useState, useEffect, useMemo, lazy, Suspense } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import MoxfieldSearch from "./MoxfieldSearch";
import { PasteDeckUrl } from "./PasteDeckUrl";
import { SearchTypeSelector } from "./SearchTypeSelector";
import { SearchType } from "./searchType";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faInfoCircle } from "@fortawesome/free-solid-svg-icons";
import { faBookmark } from "@fortawesome/free-regular-svg-icons";
import { Textarea } from "./components/ui/textarea";
import { Field } from "./Field";
import { Form } from "./Form";
import { getCardData } from "./services";
import { TabContainer } from "./TabContainer";
import { Loading } from "./Loading";
import { parseCardList } from "./util/cardList";
import { ActionButton } from "./components/ui/action-button";
import { Favorites } from "./components/Favorites";
import { MyDecksLink } from "./components/MyDecksLink";
import { useMe } from "./hooks/useMe";
import { getLoginUrl } from "./services/auth";

// Only needed once a pasted list has results, so they load on demand
const ComboTabs = lazy(() =>
  import("./ComboTabs").then((m) => ({ default: m.ComboTabs })),
);
const SaveListDialog = lazy(() =>
  import("./components/DeckDialog").then((m) => ({
    default: m.SaveListDialog,
  })),
);
const DeckInfo = lazy(() =>
  import("./DeckInfo").then((m) => ({ default: m.DeckInfo })),
);

async function generateDeckIdHash(cards: string[]) {
  const hashBuffer = await crypto.subtle.digest(
    "sha-1",
    new TextEncoder().encode(cards.join("\n")),
  );
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return hashHex;
}

function getMessage(type: SearchType) {
  switch (type) {
    case SearchType.MOXFIELD_USER:
      return "Enter your Moxfield username to browse your decks & see what combos are inside";
    case SearchType.DECK:
      return "Paste a deck url to see its combos";
    case SearchType.PASTE:
      return "Paste a list of cards to see possible combos";
    default:
      return "uh... i'd probably just refresh if i was you";
  }
}

export function Search() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchType =
    (searchParams.get("type") as SearchType) || SearchType.MOXFIELD_USER;

  const [pastedList, setPastedList] = useState(
    localStorage.getItem("pastedList") ?? "",
  );
  const [enabled, setEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const { data: me } = useMe();
  const [deckHash, setDeckHash] = useState("");
  const [debouncedList] = useDebounce(pastedList, 500);

  useEffect(
    function persistList() {
      localStorage.setItem("pastedList", pastedList);
    },
    [debouncedList],
  );

  const { data, isLoading, isError, isSuccess } = useQuery({
    queryKey: ["pasted-list", deckHash],
    queryFn: async () => getCardData(parseCardList(pastedList)),
    enabled,
  });

  useEffect(
    function disableQuery() {
      if (enabled) setEnabled(false);
    },
    [isError, isSuccess],
  );

  useEffect(
    function calculateHash() {
      if (!debouncedList) return;

      (async () => {
        const hash = await generateDeckIdHash(parseCardList(debouncedList));
        setDeckHash(hash);
      })();
    },
    [debouncedList],
  );

  const deckData = useMemo<DeckData>(() => {
    return {
      id: deckHash,
      source: "paste" as DeckSource,
      cards: data?.cards ?? [],
    };
  }, [data?.cards, deckHash]);

  const saveSearchType = (type: SearchType) => {
    setSearchParams({ type });
  };

  const hasResults =
    searchType === SearchType.PASTE && deckData.cards.length > 0;

  return (
    <div className="relative mx-auto flex w-full flex-col items-center">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 -z-0 h-72 w-full max-w-3xl -translate-x-1/2 rounded-full bg-matisse-600/20 blur-3xl"
      />
      {!hasResults && (
        <header className="relative mb-8 flex max-w-xl flex-col items-center gap-3 text-center">
          <p className="text-base text-zinc-300 sm:text-lg">
            Pull in your Moxfield decks, a deck link, or a raw card list to dig
            up the combos it plays &ndash; and ones it could
          </p>
        </header>
      )}
      <div className="relative flex w-full max-w-[636px] flex-col gap-4">
        <SearchTypeSelector
          searchType={searchType}
          setSearchType={saveSearchType}
        />
        <div className="flex w-full flex-col gap-3 rounded-2xl border border-zinc-700 bg-zinc-800/80 p-6 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/5 sm:p-8">
          <div className="flex w-full flex-col gap-3">
            {searchType === SearchType.MOXFIELD_USER && <MoxfieldSearch />}
            {searchType === SearchType.DECK && <PasteDeckUrl />}
            {searchType === SearchType.PASTE && (
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  setEnabled(true);
                }}
                disabled={!pastedList}
                loading={isLoading}
              >
                <Field>
                  <Textarea
                    placeholder={
                      "Allowed formats:\n1x Lightning Bolt\n1 Lightning Bolt\nLightning Bolt"
                    }
                    onChange={(e) => {
                      setPastedList(e.target.value);
                    }}
                    value={pastedList || ""}
                    className="h-36 max-h-[512px] min-h-36 w-full rounded p-2"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        e.currentTarget.form?.dispatchEvent(
                          new Event("submit", {
                            bubbles: true,
                            cancelable: true,
                          }),
                        );
                      }
                    }}
                  />
                </Field>
              </Form>
            )}
          </div>
          <div className="mt-2 h-px w-full bg-zinc-700" />
          <article className="inline-flex items-center gap-2 text-sm text-zinc-400">
            <FontAwesomeIcon icon={faInfoCircle} />
            {getMessage(searchType)}
          </article>
        </div>
        {!hasResults && <Favorites />}
        {!hasResults && <MyDecksLink />}
      </div>

      {searchType === SearchType.PASTE &&
        deckData?.cards &&
        deckData.cards.length > 0 && (
          <div className="mt-6 w-full">
            <Suspense fallback={<Loading size="lg" />}>
              <TabContainer>
                {deckData.meta && <DeckInfo meta={deckData.meta} />}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="font-serif text-2xl font-black md:text-3xl">
                      Your card list
                    </h1>
                    <p className="text-sm text-zinc-400">
                      {deckData.cards.length} unique card
                      {deckData.cards.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  {me !== undefined && (
                    <ActionButton
                      tone="save"
                      icon={faBookmark}
                      onClick={() =>
                        me
                          ? setSaving(true)
                          : window.location.assign(getLoginUrl())
                      }
                    >
                      {me ? "Save deck" : "Log in to save"}
                    </ActionButton>
                  )}
                </div>
                <SaveListDialog
                  list={pastedList}
                  open={saving}
                  onClose={() => setSaving(false)}
                  onSaved={({ id }) => navigate(`/my-decks/${id}`)}
                />
                <ComboTabs deckData={deckData} />
              </TabContainer>
            </Suspense>
          </div>
        )}
    </div>
  );
}
