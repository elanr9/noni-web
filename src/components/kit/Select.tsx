"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/* The one dropdown for picking a value. Never the browser's own <select>:
   its menu is the system's, not Noni's. The menu is drawn on the page body
   so a modal cannot clip it, and opens upward when there is no room below. */

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export interface SelectProps<T extends string> {
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** "field" fills its row like an input; "pill" is a small filter. */
  variant?: "field" | "pill";
  "aria-label"?: string;
  disabled?: boolean;
}

type Place = { left: number; width: number; top?: number; bottom?: number; maxHeight: number };

export function Select<T extends string>({
  options,
  value,
  onChange,
  variant = "field",
  "aria-label": ariaLabel,
  disabled,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);

  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const r = trigger.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const wanted = Math.min(options.length * 40 + 12, 320);
    const up = below < wanted && above > below;
    const width = Math.max(r.width, 180);
    setPlace({
      left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)),
      width,
      ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
      maxHeight: Math.max(120, Math.min(wanted, up ? above : below)),
    });
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const out = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!trigger.current?.contains(t) && !menu.current?.contains(t)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("mousedown", out);
    window.addEventListener("keydown", key, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("mousedown", out);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        className={
          variant === "field"
            ? `box-border flex w-full cursor-pointer items-center gap-2 border bg-white px-3.5 py-2.5 text-left text-[14.5px] font-semibold text-ink outline-none rounded-ops-sm disabled:opacity-50 ${open ? "border-blue-500" : "border-line"}`
            : `inline-flex h-[38px] cursor-pointer items-center gap-[7px] whitespace-nowrap border bg-white px-3.5 text-[13px] font-bold text-ink outline-none rounded-pill disabled:opacity-50 ${open ? "border-blue-500" : "border-line"}`
        }
      >
        <span className="min-w-0 flex-1 truncate">{current?.label ?? ""}</span>
        <ChevronDown size={variant === "field" ? 16 : 13} className="shrink-0 text-slate-400" />
      </button>
      {open && place
        ? createPortal(
            <div
              ref={menu}
              role="listbox"
              style={{ position: "fixed", ...place }}
              className="z-[300] overflow-y-auto font-ops border border-line bg-white p-1.5 shadow-raised rounded-[14px]"
            >
              {options.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={o.value === value}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center gap-2.5 border-none px-3 py-2.5 text-left text-[13.5px] font-bold text-ink rounded-[10px] hover:bg-fill-quiet ${
                    o.value === value ? "bg-fill-quiet" : "bg-transparent"
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.value === value ? <Check size={14} className="shrink-0 text-blue-700" /> : null}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
