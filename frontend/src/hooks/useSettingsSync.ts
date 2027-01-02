import { useEffect } from "react";
import { useStore, type WritableAtom } from "jotai";
import { toast } from "sonner";
import {
  getSettings,
  patchSettings,
  type SavedSettings,
} from "../services/settings";
import {
  cardPreviewSizeAtom,
  hoverPreviewsAtom,
  previewPositionAtom,
} from "../settings";
import {
  expandAllAtom,
  layoutAtom,
  showIllegalAtom,
  showImagesAtom,
  showListImagesAtom,
} from "./useListControls";
import { alwaysExpandStepsAtom } from "./useStepsExpanded";
import { useMe } from "./useMe";

// Long enough to send a slider drag as one change
const SAVE_DELAY_MS = 300;

// By localStorage key, which is also the name the server knows it by: a new
// setting needs adding here and to the server's Settings model
const settingAtoms = {
  cardPreviewSize: cardPreviewSizeAtom,
  hoverPreviews: hoverPreviewsAtom,
  previewPosition: previewPositionAtom,
  layout: layoutAtom,
  showImages: showImagesAtom,
  showListImages: showListImagesAtom,
  expandAll: expandAllAtom,
  alwaysExpandSteps: alwaysExpandStepsAtom,
  showIllegal: showIllegalAtom,
};
const settings = Object.entries(settingAtoms) as unknown as [
  string,
  WritableAtom<unknown, [unknown], void>,
][];

/** While logged in, settings live on the account as well as in the browser. On
 * load the account's win, and ones it doesn't have yet are taken from this
 * browser. After that, each change is saved to it. */
export function useSettingsSync() {
  const { data: me } = useMe();
  const store = useStore();
  const userId = me?.id;

  useEffect(() => {
    if (userId === undefined) return;
    let cancelled = false;
    let loaded = false;
    let timer: number | undefined;
    // Saves go one at a time, so an older one can't land last
    let saving = Promise.resolve();
    // Each setting as last seen, to tell a real change from a load
    const known: SavedSettings = {};
    let unsaved: SavedSettings = {};

    const save = () => {
      saving = saving.then(async () => {
        const changes = unsaved;
        if (Object.keys(changes).length === 0) return;
        unsaved = {};
        try {
          await patchSettings(changes);
        } catch {
          // Goes along with the next change
          unsaved = { ...changes, ...unsaved };
          if (!cancelled)
            toast.error("Couldn't save settings to your account", {
              id: "settings-sync",
            });
        }
      });
    };
    const saveSoon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(save, SAVE_DELAY_MS);
    };

    let watching = false;
    const unsubscribes = settings.map(([key, settingAtom]) =>
      store.sub(settingAtom, () => {
        const value = store.get(settingAtom);
        if (!watching || value === known[key]) return;
        known[key] = value;
        unsaved[key] = value;
        // Until the account's settings are in, changes only wait
        if (loaded) saveSoon();
      }),
    );
    // Subscribing loads the stored values, so read them only now
    for (const [key, settingAtom] of settings)
      known[key] = store.get(settingAtom);
    watching = true;

    getSettings()
      .then((account) => {
        if (cancelled) return;
        for (const [key, settingAtom] of settings) {
          if (key in unsaved) continue; // changed here while loading
          if (key in account) {
            known[key] = account[key];
            store.set(settingAtom, account[key]);
          } else if (localStorage.getItem(key) !== null) {
            unsaved[key] = known[key];
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        loaded = true;
        if (!cancelled && Object.keys(unsaved).length > 0) saveSoon();
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [userId, store]);
}
