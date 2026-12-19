import { defaultFormValues } from "@/UserDeckFilterForm";

export function removeDefaultParams(
  params: URLSearchParams,
  defaults = defaultFormValues,
) {
  for (const [k, v] of Object.entries(defaults)) {
    if (params.get(k) === String(v) || !params.get(k)) {
      params.delete(k);
    }
  }

  return params;
}

/**
 * The one way to change the deck list's URL params. Applies `changes`, and if
 * any filter, search, sort or page size actually changed, goes back to page 1,
 * since the old page may no longer exist. Defaults are dropped from the URL.
 */
export function applyParams(
  params: URLSearchParams,
  changes: Record<string, string>,
  defaults = defaultFormValues,
) {
  const current = (k: string) =>
    params.get(k) ?? String(defaults[k as keyof typeof defaults] ?? "");
  const filtersChanged = Object.entries(changes).some(
    ([k, v]) => k !== "pageNumber" && current(k) !== v,
  );
  for (const [k, v] of Object.entries(changes)) params.set(k, v);
  if (filtersChanged) params.delete("pageNumber");
  return removeDefaultParams(params, defaults);
}
