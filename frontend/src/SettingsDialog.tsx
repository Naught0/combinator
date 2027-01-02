import { useEffect, useRef } from "react";
import { useAtom } from "jotai";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGear, faXmark } from "@fortawesome/free-solid-svg-icons";
import { Label } from "./components/ui/label";
import { Slider } from "./components/ui/slider";
import { Switch } from "./components/ui/switch";
import { LayoutSelect } from "./LayoutSelect";
import { Layout } from "./layout";
import {
  expandAllAtom,
  layoutAtom,
  showIllegalAtom,
  showImagesAtom,
  showListImagesAtom,
} from "./hooks/useListControls";
import { alwaysExpandStepsAtom } from "./hooks/useStepsExpanded";
import {
  deckUrlHistoryAtom,
  useInputHistory,
  usernameHistoryAtom,
} from "./hooks/useInputHistory";
import { cardNameToImageSrc } from "./services/scryfall";
import {
  DEFAULT_PREVIEW_POSITION,
  DEFAULT_PREVIEW_SIZE,
  MAX_PREVIEW_SIZE,
  MIN_PREVIEW_SIZE,
  PREVIEW_POSITIONS,
  cardPreviewSizeAtom,
  hoverPreviewsAtom,
  previewPositionAtom,
  type PreviewPosition,
} from "./settings";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-serif text-sm font-bold uppercase tracking-wide text-zinc-400">
        {title}
      </h3>
      {children}
    </section>
  );
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={id} className="flex cursor-pointer flex-col gap-1">
        <span className="text-base text-zinc-100">{label}</span>
        {description && (
          <span className="text-xs font-normal text-zinc-400">
            {description}
          </span>
        )}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** A little screen with a spot to pick for each position */
function PositionPicker({
  value,
  onChange,
}: {
  value: PreviewPosition;
  onChange: (position: PreviewPosition) => void;
}) {
  return (
    <fieldset className="flex items-center justify-between gap-4">
      <legend className="sr-only">Preview position</legend>
      <div aria-hidden className="flex flex-col gap-1">
        <span className="text-base">Preview position</span>
        <span className="text-sm capitalize text-zinc-400">
          {value.replace("-", " ")}
        </span>
        <span className="text-xs text-zinc-400">
          For a mouse; a tap fills the screen
        </span>
      </div>
      <div className="grid shrink-0 grid-cols-3 gap-1 rounded-lg border border-zinc-700 bg-zinc-950/60 p-1">
        {PREVIEW_POSITIONS.map((position) => (
          <label
            key={position}
            title={position.replace("-", " ")}
            className="group relative flex h-9 w-11 cursor-pointer items-center justify-center rounded hover:bg-zinc-700/60 has-[:checked]:bg-matisse-600 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-zinc-300"
          >
            <input
              type="radio"
              name="previewPosition"
              value={position}
              aria-label={position.replace("-", " ")}
              checked={value === position}
              onChange={() => onChange(position)}
              className="sr-only"
            />
            <span className="h-5 w-3.5 rounded-sm bg-zinc-600 group-has-[:checked]:bg-zinc-50" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SettingsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [previewSize, setPreviewSize] = useAtom(cardPreviewSizeAtom);
  const [hoverPreviews, setHoverPreviews] = useAtom(hoverPreviewsAtom);
  const [previewPosition, setPreviewPosition] = useAtom(previewPositionAtom);
  const [layout, setLayout] = useAtom(layoutAtom);
  const [showImages, setShowImages] = useAtom(showImagesAtom);
  const [showListImages, setShowListImages] = useAtom(showListImagesAtom);
  const [expandAll, setExpandAll] = useAtom(expandAllAtom);
  const [alwaysExpandSteps, setAlwaysExpandSteps] = useAtom(
    alwaysExpandStepsAtom,
  );
  const [showIllegal, setShowIllegal] = useAtom(showIllegalAtom);
  const usernames = useInputHistory(usernameHistoryAtom);
  const deckUrls = useInputHistory(deckUrlHistoryAtom);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const reset = () => {
    setPreviewSize(DEFAULT_PREVIEW_SIZE);
    setHoverPreviews(true);
    setPreviewPosition(DEFAULT_PREVIEW_POSITION);
    setLayout(Layout.GRID);
    setShowImages(true);
    setShowListImages(false);
    setExpandAll(false);
    setAlwaysExpandSteps(false);
    setShowIllegal(false);
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="settings-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-900 p-0 text-zinc-100 shadow-2xl shadow-black/60 backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="settings-title"
            className="flex items-center gap-2 font-serif text-2xl font-black"
          >
            <FontAwesomeIcon icon={faGear} className="text-zinc-400" />
            Settings
          </h2>
          <button
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            onClick={onClose}
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        <Section title="Card previews">
          <ToggleRow
            id="settingsHoverPreviews"
            label="Preview on hover"
            description="When off, click or tap a card to preview it"
            checked={hoverPreviews}
            onChange={setHoverPreviews}
          />
          <PositionPicker
            value={previewPosition}
            onChange={setPreviewPosition}
          />
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="previewSize" className="text-base">
                Preview size
              </Label>
              <span className="text-sm text-zinc-400">{previewSize}px</span>
            </div>
            <Slider
              id="previewSize"
              min={MIN_PREVIEW_SIZE}
              max={MAX_PREVIEW_SIZE}
              step={8}
              value={previewSize}
              onChange={(e) => setPreviewSize(Number(e.target.value))}
            />
          </div>
          <img
            src={cardNameToImageSrc("Sol Ring")}
            alt="Card preview at the selected size"
            className="mx-auto max-w-full rounded-2xl shadow-lg shadow-black/50"
            style={{ width: previewSize }}
          />
        </Section>

        <Section title="Combo lists">
          <div className="flex items-center justify-between gap-4">
            <span className="text-base">Default layout</span>
            <LayoutSelect layout={layout} setLayout={setLayout} />
          </div>
          <ToggleRow
            id="settingsShowImages"
            label="Card images"
            description="Show card art in the grid layout"
            checked={showImages}
            onChange={setShowImages}
          />
          <ToggleRow
            id="settingsShowListImages"
            label="Card images in list"
            description="Show small card previews in the list layout"
            checked={showListImages}
            onChange={setShowListImages}
          />
          <ToggleRow
            id="settingsExpandAll"
            label="Expand steps in grid"
            checked={expandAll}
            onChange={setExpandAll}
          />
          <ToggleRow
            id="settingsExpandSteps"
            label="Expand steps in list"
            checked={alwaysExpandSteps}
            onChange={setAlwaysExpandSteps}
          />
          <ToggleRow
            id="settingsShowIllegal"
            label="Show illegal Add 1 combos"
            description="Include combos not legal in your deck's format"
            checked={showIllegal}
            onChange={setShowIllegal}
          />
        </Section>

        <Section title="Search history">
          {[
            { label: "Usernames", history: usernames },
            { label: "Deck URLs", history: deckUrls },
          ].map(({ label, history }) => (
            <div
              key={label}
              className="flex items-center justify-between gap-4"
            >
              <span className="text-base">
                {label}{" "}
                <span className="text-sm text-zinc-400">
                  ({history.items.length})
                </span>
              </span>
              <button
                disabled={history.items.length === 0}
                className="text-sm text-zinc-400 underline underline-offset-4 hover:text-zinc-200 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-40 disabled:hover:text-zinc-400"
                onClick={history.clear}
              >
                Clear
              </button>
            </div>
          ))}
        </Section>

        <button
          className="w-fit text-sm text-zinc-400 underline underline-offset-4 hover:text-zinc-200"
          onClick={reset}
        >
          Reset to defaults
        </button>
      </div>
    </dialog>
  );
}
