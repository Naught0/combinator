import { useId, useState, type FormEvent } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBookmark, faLink, faList } from "@fortawesome/free-solid-svg-icons";
import { useSavedDeck, useSaveDeck } from "@/hooks/useSavedDecks";
import { errorDetail } from "@/services/api";
import type { SaveResult } from "@/services/savedDecks";
import { savedDeckFormats } from "@/util/savedDecks";
import { Loading } from "@/Loading";
import { Dialog } from "./Dialog";
import { ActionButton } from "./ui/action-button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { SegmentedControl } from "./ui/segmented-control";
import { Textarea } from "./ui/textarea";

type Draft = { name: string; list: string; format: string };

const selectClass =
  "h-10 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300";

function SaveRow({
  error,
  pending,
  disabled,
  label,
}: {
  error: unknown;
  pending: boolean;
  disabled: boolean;
  label: string;
}) {
  return (
    <>
      {!!error && (
        <p role="alert" className="text-sm text-red-300">
          {errorDetail(error, "Couldn't save the deck, try again")}
        </p>
      )}
      <ActionButton
        type="submit"
        tone="primary"
        icon={faBookmark}
        className="w-full sm:w-fit sm:self-end"
        loading={pending}
        disabled={disabled}
      >
        {label}
      </ActionButton>
    </>
  );
}

function LinkForm({ onSaved }: { onSaved: () => void }) {
  const [url, setUrl] = useState("");
  const save = useSaveDeck();
  const id = useId();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ url: url.trim() }, { onSuccess: onSaved });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>Deck link</Label>
        <Input
          id={id}
          autoFocus
          inputMode="url"
          maxLength={500}
          placeholder="Moxfield, Archidekt or MTGGoldfish"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </div>
      <SaveRow
        error={save.error}
        pending={save.isPending}
        disabled={!url.trim()}
        label="Save deck"
      />
    </form>
  );
}

function ListForm({
  id,
  initial,
  onSaved,
}: {
  id?: string;
  initial?: Partial<Draft>;
  onSaved: (saved: SaveResult) => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    name: "",
    list: "",
    format: "",
    ...initial,
  });
  const save = useSaveDeck(id);
  const fieldId = useId();
  const set = (change: Partial<Draft>) => setDraft({ ...draft, ...change });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        name: draft.name.trim(),
        list: draft.list,
        format: draft.format || null,
      },
      { onSuccess: onSaved },
    );
  };
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${fieldId}-name`}>Name</Label>
        <Input
          id={`${fieldId}-name`}
          autoFocus
          maxLength={200}
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${fieldId}-format`}>Format</Label>
        {/* A native select: the styled one opens underneath a modal dialog */}
        <select
          id={`${fieldId}-format`}
          className={selectClass}
          value={draft.format}
          onChange={(e) => set({ format: e.target.value })}
        >
          <option value="">No format</option>
          {savedDeckFormats.map((f) => (
            <option key={f.value} value={f.value}>
              {f.display}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${fieldId}-list`}>Cards</Label>
        <Textarea
          id={`${fieldId}-list`}
          className="h-56 max-h-[50dvh] min-h-36"
          maxLength={60_000}
          placeholder={"Commander\n1 Krenko, Mob Boss\n\nDeck\n1 Sol Ring"}
          value={draft.list}
          onChange={(e) => set({ list: e.target.value })}
        />
      </div>
      <SaveRow
        error={save.error}
        pending={save.isPending}
        disabled={!draft.name.trim() || !draft.list.trim()}
        label={id ? "Save changes" : "Save deck"}
      />
    </form>
  );
}

function AddDeck({ onSaved }: { onSaved: () => void }) {
  const [kind, setKind] = useState<"link" | "list">("link");
  return (
    <>
      <SegmentedControl
        size="sm"
        value={kind}
        onChange={setKind}
        items={[
          {
            value: "link",
            label: (
              <>
                <FontAwesomeIcon icon={faLink} /> Link
              </>
            ),
          },
          {
            value: "list",
            label: (
              <>
                <FontAwesomeIcon icon={faList} /> Card list
              </>
            ),
          },
        ]}
      />
      {kind === "link" ? (
        <LinkForm onSaved={onSaved} />
      ) : (
        <ListForm onSaved={onSaved} />
      )}
    </>
  );
}

function EditDeck({ id, onSaved }: { id: string; onSaved: () => void }) {
  const { data: deck, isError } = useSavedDeck(id);
  if (isError)
    return <p className="text-sm text-red-300">Couldn&apos;t load the deck</p>;
  if (!deck) return <Loading size="lg" />;
  return (
    <ListForm
      id={id}
      initial={{
        name: deck.name,
        list: deck.list ?? "",
        format: deck.format ?? "",
      }}
      onSaved={onSaved}
    />
  );
}

/** Add a deck by link or list. */
export function AddDeckDialog(props: { open: boolean; onClose: () => void }) {
  return (
    <Dialog {...props} title="Add a deck">
      <AddDeck onSaved={props.onClose} />
    </Dialog>
  );
}

/** Name and save a list that's already been pasted somewhere else. */
export function SaveListDialog({
  list,
  onSaved,
  ...props
}: {
  list: string;
  open: boolean;
  onClose: () => void;
  onSaved: (saved: SaveResult) => void;
}) {
  return (
    <Dialog {...props} title="Save to My Decks">
      <ListForm initial={{ list }} onSaved={onSaved} />
    </Dialog>
  );
}

/** Edit the pasted deck with this id; closed while there is none. */
export function EditDeckDialog({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={id !== null} onClose={onClose} title="Edit deck">
      {id !== null && <EditDeck id={id} onSaved={onClose} />}
    </Dialog>
  );
}
