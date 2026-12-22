import { atomWithStorage } from "jotai/utils";
import { useAtom } from "jotai";
import { Layout } from "../layout";

export const expandAllAtom = atomWithStorage<boolean>("expandAll", false);
export const showImagesAtom = atomWithStorage<boolean>("showImages", true);
/** Card thumbnails in the list layout: off by default, to keep it compact */
export const showListImagesAtom = atomWithStorage<boolean>(
  "showListImages",
  false,
);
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

function useShowListImages() {
  const [showListImages, setShowListImages] = useAtom(showListImagesAtom);
  return { showListImages, setShowListImages };
}

function useLayout() {
  const [layout, setLayout] = useAtom(layoutAtom);
  return { layout, setLayout };
}

export { useExpandAll, useShowImages, useShowListImages, useLayout };
