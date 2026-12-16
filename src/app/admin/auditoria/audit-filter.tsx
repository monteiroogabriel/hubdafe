"use client";

import { Check, ChevronDown, SlidersHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";
import styles from "./audit.module.css";

export function AuditFilter({ value, options, initialResults }: {
  value: string;
  options: ReadonlyArray<{ value: string; label: string; results: ReactNode }>;
  initialResults: ReactNode;
}) {
  const [selection, setSelection] = useState<string | null>(null);
  const selected = options.find(option => option.value === (selection ?? value));

  return <><details className={styles.filter}>
    <summary className="button secondary small">
      <SlidersHorizontal size={17} aria-hidden="true" />
      Filtros: {selected?.label}
      <ChevronDown className={styles.chevron} size={16} aria-hidden="true" />
    </summary>
    <nav className={styles.filterOptions} aria-label="Tipo de ação">
      {options.map(option => (
        <a key={option.value} href={`?tipo=${encodeURIComponent(option.value)}`}
          aria-current={option.value === selected?.value ? "true" : undefined}
          onClick={event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            window.history.replaceState(null, "", event.currentTarget.href);
            setSelection(option.value);
            const disclosure = event.currentTarget.closest("details");
            if (disclosure) {
              disclosure.open = false;
              disclosure.querySelector("summary")?.focus();
            }
          }}>
          {option.label}
          {option.value === selected?.value && <Check size={16} aria-hidden="true" />}
        </a>
      ))}
    </nav>
  </details>
    <div key={selection ?? "initial"}>
      {selection === null && initialResults ? initialResults : selected?.results}
    </div>
  </>;
}
