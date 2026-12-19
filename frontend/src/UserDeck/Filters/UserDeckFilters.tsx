import { sortDirIconMap } from "../util/sort";
import { deckFilters } from "./deckFilters";
import { SelectItem } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { defaultFormValues } from "@/UserDeckFilterForm";
import { SyncInput } from "@/sync-to-url/SyncInput";
import { SyncSelect } from "@/sync-to-url/SyncSelect";
import { useSearchParams } from "react-router";
import { useMe } from "@/hooks/useMe";
import { removeDefaultParams } from "../hooks/useRemoveDefaultParams";

// Commander Brackets, as named by Wizards of the Coast
const bracketOptions = [
  { value: "any", label: "Any" },
  { value: "1", label: "1 - Exhibition" },
  { value: "2", label: "2 - Core" },
  { value: "3", label: "3 - Upgraded" },
  { value: "4", label: "4 - Optimized" },
  { value: "5", label: "5 - cEDH" },
];

function Field({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>{children}</div>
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
}: {
  formats: { value: Format; display: string }[];
}) => {
  const [params, setParams] = useSearchParams();
  const { data: me } = useMe();
  const sortDirection =
    params.get("sortDirection") ?? defaultFormValues.sortDirection;

  return (
    <div className="flex w-full flex-row flex-wrap items-end gap-3 rounded-2xl border border-zinc-700 bg-zinc-800/80 p-3 ring-1 ring-inset ring-white/5 sm:gap-4 sm:p-4">
      {/* Own row below md; the min width only applies once it shares one */}
      <Field className="min-w-0 flex-1 basis-full md:min-w-60 md:basis-0">
        <FieldLabel>Search</FieldLabel>
        <div className="relative w-full">
          <SyncInput
            name="filter"
            placeholder="Search by title or card name"
            debounceMs={500}
          />
        </div>
      </Field>
      <Field>
        <FieldLabel>Format</FieldLabel>
        <SyncSelect name="fmt" defaultValue={defaultFormValues.fmt}>
          {formats.map(({ value, display }) => (
            <SelectItem key={value} value={value}>
              {display}
            </SelectItem>
          ))}
        </SyncSelect>
      </Field>
      <Field>
        <FieldLabel>Bracket</FieldLabel>
        <SyncSelect name="bracket" defaultValue={defaultFormValues.bracket}>
          {bracketOptions.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SyncSelect>
      </Field>
      <Field>
        <FieldLabel>Show illegal</FieldLabel>
        <SyncSelect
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
      <Field>
        <FieldLabel>Sort by</FieldLabel>
        <div className="inline-flex">
          <SyncSelect
            className="rounded-r-none border-r-0"
            name="sortType"
            defaultValue={defaultFormValues.sortType}
          >
            {deckFilters
              .filter((f) => !f.requiresLogin || me)
              .map((f) => (
                <SelectItem key={f.key} value={f.key}>
                  {f.display}
                </SelectItem>
              ))}
          </SyncSelect>

          <Button
            className="rounded-l-none"
            variant="outline"
            size="icon"
            onClick={(e) => {
              e.preventDefault();
              setParams((prev) => {
                prev.set(
                  "sortDirection",
                  sortDirection === "ascending" ? "descending" : "ascending",
                );
                return removeDefaultParams(prev);
              });
            }}
          >
            <span>{sortDirIconMap.get(sortDirection)}</span>
          </Button>
        </div>
      </Field>
      <Field>
        <FieldLabel>Per page</FieldLabel>
        <SyncSelect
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
