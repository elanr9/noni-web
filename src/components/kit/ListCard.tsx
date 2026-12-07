"use client";

import { Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "./Card";

/* A list page is one screen: the title and filters stay put and one card
   holds every row. The card is as tall as its rows and stops at the bottom
   of the screen, where it scrolls inside itself. The page never scrolls. */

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
    <Card pad={0} className={`flex min-h-0 flex-col overflow-hidden ${className}`}>
      {head ? (
        <div className="flex shrink-0 items-center gap-3.5 border-b border-line px-5 py-2.5 text-[11.5px] font-bold uppercase tracking-[0.6px] text-slate-400">
          {head}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </Card>
  );
}

export function ListEmpty({ children, icon: Icon = Inbox }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3.5 px-5 py-16">
      <span className="inline-flex h-12 w-12 items-center justify-center bg-blue-100 text-blue-700 rounded-pill">
        <Icon size={20} />
      </span>
      <p className="m-0 text-[14.5px] font-bold text-slate-500">{children}</p>
    </div>
  );
}

/* Labelled facts under a row: small label over its value, on a quiet panel. */
export function ListFacts({ facts, className = "" }: { facts: readonly (readonly [string, ReactNode])[]; className?: string }) {
  if (facts.length === 0) return null;
  return (
    <dl className={`m-0 flex flex-wrap gap-x-9 gap-y-3 bg-ground px-4 py-3 rounded-ops-sm ${className}`}>
      {facts.map(([label, value]) => (
        <div key={label} className="min-w-0 max-w-[340px]">
          <dt className="text-[11px] font-bold uppercase tracking-[0.6px] text-slate-400">{label}</dt>
          <dd className="m-0 mt-1 text-[13.5px] font-bold leading-[1.4] text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface FilterChipsProps<T extends string> {
  filters: readonly (readonly [T, string])[];
  active: T;
  count: (filter: T) => number;
  onSelect: (filter: T) => void;
  right?: ReactNode;
  /** A tab to tint for a moment: where the thing just acted on went. */
  flash?: T | null;
}

export function FilterChips<T extends string>({ filters, active, count, onSelect, right, flash }: FilterChipsProps<T>) {
  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center gap-2">
      {filters.map(([f, label]) => (
        <button
          key={f}
          type="button"
          onClick={() => onSelect(f)}
          className={`cursor-pointer rounded-full border-none px-4 py-[7px] text-[13.5px] font-bold transition-colors duration-[160ms] ease-om ${
            active === f
              ? "bg-blue-100 text-blue-700"
              : flash === f
                ? "bg-blue-50 text-blue-700"
                : "bg-transparent text-slate-400 hover:text-ink"
          }`}
        >
          {label} <span className="tabular-nums opacity-70">{count(f)}</span>
        </button>
      ))}
      {right ? <span className="ml-auto flex items-center gap-2.5">{right}</span> : null}
    </div>
  );
}
