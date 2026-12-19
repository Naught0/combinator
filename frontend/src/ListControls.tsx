import { atomWithStorage } from "jotai/utils";
import { useAtom } from "jotai";
import { Layout, LayoutSelect } from "./LayoutSelect";
import { Switch } from "./components/ui/switch";
import { Label } from "./components/ui/label";
import { useAlwaysExpandSteps } from "./hooks/useStepsExpanded";

export const expandAllAtom = atomWithStorage<boolean>("expandAll", false);
export const showImagesAtom = atomWithStorage<boolean>("showImages", true);
export const showIllegalAtom = atomWithStorage<boolean>("showIllegal", false);
export const layoutAtom = atomWithStorage<Layout>("layout", Layout.GRID);

function useExpandAll() {
  const [expandAll, setExpandAll] = useAtom(expandAllAtom);
  return { expandAll, setExpandAll };
}

function useShowImages() {
  const [showImages, setShowImages] = useAtom(showImagesAtom);
  return { showImages, setShowImages };
}

function useLayout() {
  const [layout, setLayout] = useAtom(layoutAtom);
  return { layout, setLayout };
}

function ToggleRow({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <Label htmlFor={id} className="cursor-pointer text-sm text-zinc-300">
        {label}
      </Label>
    </div>
  );
}

export function ListControls() {
  const { expandAll, setExpandAll } = useExpandAll();
  const { showImages, setShowImages } = useShowImages();
  const { alwaysExpandSteps, setAlwaysExpandSteps } = useAlwaysExpandSteps();
  const { layout, setLayout } = useLayout();

  // A fragment, so the controls wrap one by one in the parent row
  return (
    <>
      <LayoutSelect layout={layout} setLayout={setLayout} />
      {layout === Layout.LIST && (
        <ToggleRow
          id="alwaysExpandSteps"
          label="Expand steps"
          checked={alwaysExpandSteps}
          onChange={setAlwaysExpandSteps}
        />
      )}
      {layout === Layout.GRID && (
        <>
          <ToggleRow
            id="expandAll"
            label="Expand steps"
            checked={expandAll}
            onChange={setExpandAll}
          />
          <ToggleRow
            id="showImages"
            label="Card images"
            checked={showImages}
            onChange={setShowImages}
          />
        </>
      )}
    </>
  );
}

export { useExpandAll, useShowImages, useLayout };
