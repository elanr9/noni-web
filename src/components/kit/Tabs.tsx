"use client";

import type { ReactNode } from "react";

export interface TabsProps<T extends string> {
  tabs: readonly T[];
  active: T;
  onSelect: (tab: T) => void;
  /** Slot pinned to the right of the tab row, e.g. a SortDropdown. */
  right?: ReactNode;
  className?: string;
}

export function Tabs<T extends string>({
  tabs,
  active,
  onSelect,
  right,
  className = "",
}: TabsProps<T>) {
  return (
    <div className={`mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 ${className}`}>
      <div className="scrollbar-none flex min-w-0 flex-[1_1_auto] gap-1 overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onSelect(t)}
          className={`shrink-0 cursor-pointer whitespace-nowrap border-none px-2.5 py-[7px] text-[13px] sm:px-[15px] font-bold transition-colors duration-[160ms] ease-om rounded-pill ${
            active === t ? "bg-blue-100 text-blue-700" : "bg-transparent text-slate-400"
          }`}
        >
          {t}
        </button>
      ))}
      </div>
      {right ?? null}
    </div>
  );
}
