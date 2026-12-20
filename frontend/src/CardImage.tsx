/** Invisible card name laid over the card's title bar so browser find
 * (cmd/ctrl+F) matches it and scrolls to the card. The parent must be
 * positioned. */
export const FindableCardName = ({ name }: { name: string }) => (
  <span
    aria-hidden
    className="pointer-events-none absolute inset-x-0 top-[4%] truncate px-[8%] text-sm text-transparent"
  >
    {name}
  </span>
);

export const CardImage = (props: { cardImage: string; cardName: string }) => {
  return (
    <div className="relative !rounded-2xl bg-transparent">
      <img
        src={props.cardImage}
        alt={props.cardName}
        className="w-full rounded-2xl"
        loading="lazy"
      />
      <FindableCardName name={props.cardName} />
    </div>
  );
};
