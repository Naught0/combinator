import { ComboContainer } from "@/ComboContainer";
import { Error } from "@/Error";
import { PropsWithChildren } from "react";
import { useParams } from "react-router";

export function UserDeckCombos() {
  let { source, userId, deckId } = useParams();

  if (!userId) return <Error message={"User not found"} />;
  if (!deckId) return <Error message={"Deck not found"} />;
  if (!source) return <Error message={"Source not found"} />;

  return (
    <Container>
      <ComboContainer
        deckId={deckId}
        source={source as DeckSource}
        ownerLink={
          source === "moxfield"
            ? { to: `/user/moxfield/${userId}`, label: `${userId}'s decks` }
            : undefined
        }
      />
    </Container>
  );
}

function Container({ children }: PropsWithChildren) {
  return <article className="flex flex-1 flex-col gap-3">{children}</article>;
}
