"use client";

import { useState, type ReactNode } from "react";
import { AdminFilterSelect } from "../review-filter";

export function AuditFilter({ value, options, initialResults }: {
  value: string;
  options: ReadonlyArray<{ value: string; label: string; results: ReactNode }>;
  initialResults: ReactNode;
}) {
  const [selection, setSelection] = useState<string | null>(null);
  const selected = options.find(option => option.value === (selection ?? value));

  function apply(next: string) {
    const params = new URLSearchParams({ tipo: next });
    window.history.replaceState(null, "", `?${params}`);
    setSelection(next);
  }

  return <>
    <AdminFilterSelect name="tipo" value={selection ?? value} options={options} onChange={apply} />
    <div key={selection ?? "initial"}>
      {selection === null && initialResults ? initialResults : selected?.results}
    </div>
  </>;
}
