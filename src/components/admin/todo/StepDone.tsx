"use client";

import { ArrowRight, Check } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { Pill } from "@/components/kit";
import { Confetti } from "@/components/motion/Celebration";
import { useNavigate } from "@/components/motion/NavProgress";

/* The reward for finishing a setup step from its own page: the page dims,
   confetti is thrown, and one card says the step is done, fills the setup
   bar up to it and goes back to the onboarding list, where the next step
   is the raised row. Everything fades in; nothing
   springs or zooms. A click outside the card closes it. */
export function StepDone({
  title,
  done,
  total,
  next,
  onClose,
}: {
  /** e.g. "Account template done". */
  title: string;
  done: number;
  total: number;
  /** The step that is next on the list; null when setup is finished. */
  next: { title: string; href: string } | null;
  onClose: () => void;
}) {
  const { go, pending } = useNavigate();
  const pathname = usePathname();
  /* The bar starts one step back and fills to where the company is now. */
  const [filled, setFilled] = useState(Math.max(done - 1, 0));
  /* Drawn in the browser only: the card is portalled to document.body. */
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const show = window.setTimeout(() => setMounted(true), 0);
    const fill = window.setTimeout(() => setFilled(done), 250);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(fill);
    };
  }, [done]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  /* Back to the onboarding list, never straight into the next task. */
  const href = next ? "/admin" : "/admin/analytics";
  const proceed = () => (pathname === href ? onClose() : go(href));

  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-ink/25 px-5 [animation:om-fade_200ms_var(--ease-om)_both]"
    >
      <div className="relative w-full max-w-[400px]" onClick={(e) => e.stopPropagation()}>
        <Confetti />
        <div className="relative flex flex-col items-center border border-line bg-white px-7 pb-7 pt-9 text-center shadow-raised rounded-[28px]">
          <span className="inline-flex h-[64px] w-[64px] items-center justify-center bg-green rounded-pill">
            <Check size={32} strokeWidth={3.2} className="text-white" />
          </span>
          <h2 className="m-0 mt-5 text-[24px] font-bold leading-tight tracking-[-0.5px] text-ink">{title}</h2>
          <div className="mt-6 flex w-full items-center gap-3">
            <span
              role="progressbar"
              aria-label="Setup"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
              className="block h-2 flex-1 overflow-hidden bg-fill-quiet rounded-pill"
            >
              <span
                className="block h-full bg-green rounded-pill transition-[width] duration-700 ease-om"
                style={{ width: `${(filled / Math.max(total, 1)) * 100}%` }}
              />
            </span>
            <span className="text-[13px] font-bold tabular-nums text-slate-500">
              {done} of {total}
            </span>
          </div>
          <Pill icon={ArrowRight} loading={pending} onClick={proceed} className="mt-7 w-full">
            {next ? "Continue" : "Open Analytics"}
          </Pill>
        </div>
      </div>
    </div>,
    document.body,
  );
}
