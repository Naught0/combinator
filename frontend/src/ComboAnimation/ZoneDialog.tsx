import { CardFace } from "./CardFace";
import { HIDDEN_ZONES, zoneName, type Frame, type Zone } from "./frames";
import { Modal } from "./Modal";
import { abilityName, libraryPosition, Words } from "./words";

/** Every card in a zone, top card first */
export function ZoneDialog({
  zone,
  frame,
  onClose,
}: {
  zone: Zone;
  frame: Frame;
  onClose: () => void;
}) {
  const ids = frame.zones[zone];
  const isHidden = HIDDEN_ZONES.includes(zone);
  const visible = ids.filter(
    (id) => !isHidden || frame.known[id] === "visible",
  );
  const faceDown = ids.length - visible.length;
  const shuffled = ids
    .filter((id) => frame.known[id] === "shuffled")
    .map((id) => frame.cards[id].name);

  return (
    <Modal
      title={`${zoneName(zone)} (${ids.length})`}
      onClose={onClose}
      className="max-w-3xl"
    >
      <div className="grid grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-4">
        {visible.toReversed().map((id) => {
          const card = frame.cards[id];
          return (
            <div key={id} className="flex flex-col gap-1 text-sm">
              {card.ability ? (
                <>
                  <strong>
                    {abilityName(card.ability)} of {card.name}
                  </strong>
                  <p>
                    <Words>{card.text ?? ""}</Words>
                  </p>
                </>
              ) : (
                <CardFace card={card} />
              )}
              {isHidden && libraryPosition(frame, id)}
            </div>
          );
        })}
        {!ids.length && <p className="col-span-full">No cards.</p>}
        {faceDown > 0 && (
          <p className="col-span-full">
            {faceDown} card{faceDown === 1 ? " is" : "s are"} face down
            {shuffled.length > 0 &&
              `, including ${shuffled.join(", ")}, shuffled in`}
            .
          </p>
        )}
      </div>
    </Modal>
  );
}
