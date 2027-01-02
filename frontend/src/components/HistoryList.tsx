import { useState } from "react";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { useHistory } from "../hooks/useInputHistory";
import type { HistoryEntry, HistoryKind } from "../services/history";
import { Button } from "./ui/button";

dayjs.extend(relativeTime);

// The server keeps 50 per kind; show the latest few and scroll the rest
const COLLAPSED_COUNT = 10;

export function HistoryList({
  title,
  kind,
  empty,
  render,
}: {
  title: string;
  kind: HistoryKind;
  empty: string;
  render: (e: HistoryEntry) => React.ReactNode;
}) {
  const { entries, remove, clear } = useHistory(kind);
  const [expanded, setExpanded] = useState(false);
  const hidden = entries.length - COLLAPSED_COUNT;
  const shown = expanded ? entries : entries.slice(0, COLLAPSED_COUNT);

  return (
    <section className="rounded-lg border border-zinc-700 bg-zinc-800 p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        {entries.length > 0 && (
          <Button variant="ghost" size="sm" onClick={clear}>
            Clear
          </Button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-zinc-400">{empty}</p>
      ) : (
        <ul
          className={`flex flex-col divide-y divide-zinc-700 ${expanded ? "max-h-96 overflow-y-auto pr-1" : ""}`}
        >
          {shown.map((e) => (
            <li key={e.value} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-grow">{render(e)}</div>
              <span className="shrink-0 text-xs text-zinc-400">
                {dayjs(e.visited_at).fromNow()}
              </span>
              <button
                aria-label={`Remove ${e.title ?? e.value}`}
                className="shrink-0 rounded px-2 text-zinc-400 hover:bg-zinc-700 hover:text-white"
                onClick={() => remove(e.value)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show less" : `Show all ${entries.length}`}
        </Button>
      )}
    </section>
  );
}
