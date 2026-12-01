"use client";

import type { ReactNode } from "react";

import { Card } from "./Card";

/* A list page is one screen: the title and filters stay put and one tall
   card holds every row, scrolling inside itself. The page never scrolls. */

export function ListPage({ children }: { children: ReactNode }) {
  return <div className="page-fit page-fit-tall flex flex-col">{children}</div>;
}

export interface ListCardProps {
  children: ReactNode;
  /** Column labels, pinned above the rows. */
  head?: ReactNode;
  className?: string;
}

export function ListCard({ children, head, className = "" }: ListCardProps) {
  return (
    <Card pad={0} className={`flex min-h-0 flex-1 flex-col overflow-hidden ${className}`}>
      {head ? (
        <div className="flex shrink-0 items-center gap-3.5 border-b border-line px-5 py-2.5 text-[11.5px] font-bold uppercase tracking-[0.6px] text-slate-400">
          {head}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </Card>
  );
}

export function ListEmpty({ children }: { children: ReactNode }) {
  return <p className="m-0 px-5 py-[22px] text-[13.5px] font-semibold text-slate-400">{children}</p>;
}

export interface FilterChipsProps<T extends string> {
  filters: readonly (readonly [T, string])[];
  active: T;
  count: (filter: T) => number;
  onSelect: (filter: T) => void;
  right?: ReactNode;
}

export function FilterChips<T extends string>({ filters, active, count, onSelect, right }: FilterChipsProps<T>) {
  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center gap-2">
      {filters.map(([f, label]) => (
        <button
          key={f}
          type="button"
          onClick={() => onSelect(f)}
          className={`cursor-pointer rounded-full border-none px-4 py-[7px] text-[13.5px] font-bold transition-colors duration-[160ms] ease-om ${
            active === f ? "bg-blue-100 text-blue-700" : "bg-transparent text-slate-400 hover:text-ink"
          }`}
        >
          {label} <span className="tabular-nums opacity-70">{count(f)}</span>
        </button>
      ))}
      {right ? <span className="ml-auto flex items-center gap-2.5">{right}</span> : null}
    </div>
  );
}
