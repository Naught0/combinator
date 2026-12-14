import { FC } from "react";
import { SegmentedControl } from "./components/ui/segmented-control";
import { MoxfieldLogo } from "./components/MoxfieldLogo";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLink, faList } from "@fortawesome/free-solid-svg-icons";

export enum SearchType {
  DECK = "DECK",
  PASTE = "PASTE",
  MOXFIELD_USER = "MOXFIELD_USER",
}
interface Props {
  searchType: SearchType;
  setSearchType: (type: SearchType) => void;
}

export const SearchTypeSelector: FC<Props> = ({
  searchType,
  setSearchType,
}) => {
  return (
    <SegmentedControl
      className="mx-auto max-w-full flex-col rounded-3xl sm:flex-row sm:rounded-full"
      value={searchType}
      onChange={setSearchType}
      items={[
        {
          value: SearchType.MOXFIELD_USER,
          label: (
            <>
              <MoxfieldLogo className="rounded-full bg-white/20" />
              <span>Moxfield User</span>
            </>
          ),
        },
        {
          value: SearchType.DECK,
          label: (
            <>
              <FontAwesomeIcon icon={faLink} />
              Deck URL
            </>
          ),
        },
        {
          value: SearchType.PASTE,
          label: (
            <>
              <FontAwesomeIcon icon={faList} />
              Card List
            </>
          ),
        },
      ]}
    />
  );
};
