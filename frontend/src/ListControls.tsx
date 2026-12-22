import { LayoutSelect } from "./LayoutSelect";
import { Layout } from "./layout";
import {
  useExpandAll,
  useLayout,
  useShowImages,
  useShowListImages,
} from "./hooks/useListControls";
import { Switch } from "./components/ui/switch";
import { Label } from "./components/ui/label";
import { useAlwaysExpandSteps } from "./hooks/useStepsExpanded";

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
  const { showListImages, setShowListImages } = useShowListImages();
  const { layout, setLayout } = useLayout();

  // A fragment, so the controls wrap one by one in the parent row
  return (
    <>
      <LayoutSelect layout={layout} setLayout={setLayout} />
      {layout === Layout.LIST && (
        <>
          <ToggleRow
            id="alwaysExpandSteps"
            label="Expand steps"
            checked={alwaysExpandSteps}
            onChange={setAlwaysExpandSteps}
          />
          <ToggleRow
            id="showListImages"
            label="Card images"
            checked={showListImages}
            onChange={setShowListImages}
          />
        </>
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
