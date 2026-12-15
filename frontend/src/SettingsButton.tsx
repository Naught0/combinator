import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGear } from "@fortawesome/free-solid-svg-icons";
import { SettingsDialog } from "./SettingsDialog";

export function SettingsButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        aria-label="Open settings"
        title="Settings"
        className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 text-xl text-zinc-300 transition-colors hover:border-zinc-500 hover:bg-zinc-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
        onClick={() => setOpen(true)}
      >
        <FontAwesomeIcon icon={faGear} />
      </button>
      <SettingsDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
