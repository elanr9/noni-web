"use client";

/* Picking languages by search: the ones picked sit on top as blue chips with a
   cross, a search field under them, and a row of matches to click. Before
   anything is typed the row holds the languages asked for most. A language
   that is not on the list can be added as typed. Same as the app's picker. */

import { Plus, Search, X } from "lucide-react";
import { useState } from "react";

import { customLanguageKey, languageLabel, searchLanguages } from "@/lib/creator-profile";

export function LanguageSearch({ value, onToggle, max, disabled = false }: { value: string[]; onToggle: (key: string) => void; max: number; disabled?: boolean }) {
  const [query, setQuery] = useState("");
  const full = value.length >= max;
  const matches = full ? [] : searchLanguages(query, value);
  const custom = full ? null : customLanguageKey(query, value);
  const add = (key: string) => {
    onToggle(key);
    setQuery("");
  };
  return (
    <div className="flex flex-col gap-2.5">
      {value.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {value.map((key) => (
            <button
              key={key}
              type="button"
              disabled={disabled}
              aria-label={`Remove ${languageLabel(key)}`}
              onClick={() => onToggle(key)}
              className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border-none bg-blue-500 pl-4 pr-2.5 text-[15px] font-bold text-white disabled:opacity-60"
            >
              {languageLabel(key)}
              <X size={15} strokeWidth={3} />
            </button>
          ))}
        </div>
      ) : null}

      <label className={`flex h-12 cursor-text items-center gap-2 rounded-full bg-slate-100 pl-4 pr-3 ${full ? "opacity-50" : ""}`}>
        <Search size={18} strokeWidth={2.4} className="shrink-0 text-slate-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={full || disabled}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={full ? `${max} picked` : "Search languages"}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            // Enter picks the first match.
            const first = query.trim() ? (matches[0]?.key ?? custom) : null;
            if (first) add(first);
          }}
          className="min-w-0 flex-1 border-none bg-transparent text-[16px] font-medium text-ink outline-none placeholder:text-slate-400"
        />
        {query ? (
          <button type="button" aria-label="Clear" onClick={() => setQuery("")} className="flex cursor-pointer items-center border-none bg-transparent p-1 text-slate-500">
            <X size={16} strokeWidth={2.6} />
          </button>
        ) : null}
      </label>

      {/* The row keeps its height while typing, so nothing under it moves. */}
      <div className="flex min-h-10 flex-wrap gap-2">
        {matches.map((l) => (
          <button
            key={l.key}
            type="button"
            disabled={disabled}
            onClick={() => add(l.key)}
            className="inline-flex h-10 cursor-pointer items-center rounded-full border-none bg-slate-100 px-4 text-[15px] font-bold text-ink hover:bg-slate-200 disabled:opacity-60"
          >
            {l.label}
          </button>
        ))}
        {custom ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => add(custom)}
            className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border-none bg-blue-50 pl-3 pr-4 text-[15px] font-bold text-blue-600 hover:bg-blue-100 disabled:opacity-60"
          >
            <Plus size={16} strokeWidth={3} />
            {languageLabel(custom)}
          </button>
        ) : null}
      </div>
    </div>
  );
}
