import { sortDirIconMap } from "../util/sort";
import { deckFilters, type DeckFilter } from "./deckFilters";
import { SelectItem } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { defaultFormValues } from "@/UserDeckFilterForm";
import { SyncInput } from "@/sync-to-url/SyncInput";
import { SyncSelect } from "@/sync-to-url/SyncSelect";
import { useSearchParams } from "react-router";
import { useMe } from "@/hooks/useMe";
import { applyParams } from "../hooks/useRemoveDefaultParams";

// Commander Brackets, as named by Wizards of the Coast
const bracketOptions = [
  { value: "any", label: "Any" },
  { value: "1", label: "1 - Exhibition" },
  { value: "2", label: "2 - Core" },
  { value: "3", label: "3 - Upgraded" },
  { value: "4", label: "4 - Optimized" },
  { value: "5", label: "5 - cEDH" },
];

// Phones get shorter controls with less padding; sm and up keep the defaults
const compact = "h-8 px-2 sm:h-10 sm:px-3";

function Field({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1 sm:gap-1.5", className)}>
      {children}
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <Label className="text-xs font-bold uppercase tracking-wide text-zinc-400">
      {children}
    </Label>
  );
}

export const UserDeckFilters = ({
  formats,
  sorts = deckFilters,
  showLegality = true,
}: {
  formats: { value: string; display: string }[];
  sorts?: DeckFilter[];
  /** Whether these decks know if they're legal, so illegal ones can be hidden */
  showLegality?: boolean;
}) => {
  const [params, setParams] = useSearchParams();
  const { data: me } = useMe();
  const sortDirection =
    params.get("sortDirection") ?? defaultFormValues.sortDirection;

  return (
    <div className="flex w-full flex-row flex-wrap items-end gap-2 sm:gap-4 sm:rounded-2xl sm:border sm:border-zinc-700 sm:bg-zinc-800/80 sm:p-4 sm:ring-1 sm:ring-inset sm:ring-white/5 md:max-w-screen-md">
      {/* Own row below md; the min width only applies once it shares one */}
      <Field className="min-w-0 flex-1 basis-full md:min-w-60 md:basis-0">
        <FieldLabel>Search</FieldLabel>
        <div className="relative w-full">
          <SyncInput
            className={cn(compact, "pr-8 sm:pr-8")}
            name="filter"
            placeholder="Search by title or card name"
            debounceMs={500}
          />
        </div>
      </Field>
      <Field>
        <FieldLabel>Format</FieldLabel>
        <SyncSelect
          className={compact}
          name="fmt"
          defaultValue={defaultFormValues.fmt}
        >
          {formats.map(({ value, display }) => (
            <SelectItem key={value} value={value}>
              {display}
            </SelectItem>
          ))}
        </SyncSelect>
      </Field>
      <Field>
        <FieldLabel>Bracket</FieldLabel>
        <SyncSelect
          className={compact}
          name="bracket"
          defaultValue={defaultFormValues.bracket}
        >
          {bracketOptions.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SyncSelect>
      </Field>
      {showLegality && (
        <Field>
          <FieldLabel>Show illegal</FieldLabel>
          <SyncSelect
            className={compact}
            name={"showIllegal"}
            defaultValue={defaultFormValues.showIllegal ? "Yes" : "No"}
          >
            {["Yes", "No"].map((v) => (
              <SelectItem key={v} value={v}>
                {v}
              </SelectItem>
            ))}
          </SyncSelect>
        </Field>
      )}
      <Field>
        <FieldLabel>Sort by</FieldLabel>
        <div className="inline-flex">
          <SyncSelect
            className={cn(compact, "rounded-r-none border-r-0")}
            name="sortType"
            defaultValue={defaultFormValues.sortType}
          >
            {sorts.map((f) => (
              <SelectItem
                key={f.key}
                value={f.key}
                disabled={!me && f.requiresLogin}
              >
                {f.display}
                {!me && !!f.requiresLogin && (
                  <>
                    * <span className="text-xs">(Account required)</span>
                  </>
                )}
              </SelectItem>
            ))}
          </SyncSelect>

          <Button
            className="h-8 w-8 rounded-l-none sm:h-10 sm:w-10"
            variant="outline"
            size="icon"
            onClick={(e) => {
              e.preventDefault();
              setParams((prev) =>
                applyParams(prev, {
                  sortDirection:
                    sortDirection === "ascending" ? "descending" : "ascending",
                }),
              );
            }}
          >
            <span>{sortDirIconMap.get(sortDirection)}</span>
          </Button>
        </div>
      </Field>
      <Field>
        <FieldLabel>Per page</FieldLabel>
        <SyncSelect
          className={compact}
          name="pageSize"
          defaultValue={defaultFormValues.pageSize.toString()}
        >
          {["6", "12", "24", "46"].map((num) => (
            <SelectItem key={num} value={num}>
              {num}
            </SelectItem>
          ))}
        </SyncSelect>
      </Field>
    </div>
  );
};
