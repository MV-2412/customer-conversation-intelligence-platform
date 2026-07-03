import { useState, useMemo } from "react";

const EMPTY = [];

// Dataset-tab state + filtering - was copy-pasted into every analytics page.
// initialDs lets a caller land the page pre-scoped to a specific dataset
// (e.g. navigating in from another page that was already filtered).
export function useDatasetScope(processed, initialDs = "all") {
  const all = processed || EMPTY;

  const datasets = useMemo(
    () => [...new Set(all.map(r => r.dataset).filter(Boolean))],
    [all]
  );

  const tabCounts = useMemo(
    () => Object.fromEntries(datasets.map(d => [d, all.filter(r => r.dataset === d).length])),
    [all, datasets]
  );

  const [ds, setDs] = useState(initialDs);

  const rows = useMemo(
    () => (ds === "all" ? all : all.filter(r => r.dataset === ds)),
    [all, ds]
  );

  return { datasets, tabCounts, ds, setDs, rows };
}
