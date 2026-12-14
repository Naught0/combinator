import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { SegmentedControl } from "./components/ui/segmented-control";
import { faBorderAll, faList } from "@fortawesome/free-solid-svg-icons";

export enum Layout {
  GRID = "grid",
  LIST = "list",
}

export function LayoutSelect({
  layout,
  setLayout,
}: {
  layout: Layout;
  setLayout: (layout: Layout) => void;
}) {
  return (
    <SegmentedControl
      size="sm"
      className="w-fit"
      value={layout}
      onChange={setLayout}
      items={[
        {
          value: Layout.GRID,
          label: (
            <>
              <FontAwesomeIcon icon={faBorderAll} /> Grid
            </>
          ),
        },
        {
          value: Layout.LIST,
          label: (
            <>
              <FontAwesomeIcon icon={faList} /> List
            </>
          ),
        },
      ]}
    />
  );
}
