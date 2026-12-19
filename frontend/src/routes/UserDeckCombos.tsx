import { ComboContainer } from "@/ComboContainer";
import { Error } from "@/Error";
import { PropsWithChildren } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router";

export function UserDeckCombos() {
  let { source, userId, deckId } = useParams();
  const [searchParams] = useSearchParams();
  const tab = searchParams.get("tab") || "combos";

  if (!userId) return <Error message={"User not found"} />;
  if (!deckId) return <Error message={"Deck not found"} />;
  if (!source) return <Error message={"Source not found"} />;

  if (!tab) {
    return <Navigate to={`/user/${source}/${userId}/deck/${deckId}?tab=combos`} replace />;
  }

  return (
    <Container>
      {source === "moxfield" && (
        <Link to={`/user/moxfield/${userId}`} className="w-fit text-base">
          {userId}'s decks
        </Link>
      )}
      <ComboContainer deckId={deckId} source={source as DeckSource} />
    </Container>
  );
}

function Container({ children }: PropsWithChildren) {
  return <article className="flex flex-1 flex-col gap-3">{children}</article>;
}
