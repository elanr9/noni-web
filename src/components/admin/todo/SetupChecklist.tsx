"use client";

import { ArrowRight, Check, ChevronRight, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { markAppReady } from "@/app/admin/app/actions";
import { Pill, ProgressBar } from "@/components/kit";
import { useNavigate } from "@/components/motion/NavProgress";
import type { SetupStep } from "@/lib/admin/setup";

/* The Onboarding tab: the setup list. Every step is its own row card,
   in order: finished ones carry a green check and open their page again,
   the step in hand is the raised card with the one button, and the ones
   after it wait, greyed, until it is done. Every step opens its page. The rows share the height under the
   page title, so nothing scrolls on a laptop or a phone. */
/* On a phone the step's button is a round arrow beside its title, so a row
   stays one line tall; the words come back on a wider screen. */
const ROUND_ON_PHONE = "shrink-0 max-sm:h-11 max-sm:w-11 max-sm:gap-0 max-sm:px-0";
const QUIET =
  "cursor-pointer border-none bg-transparent p-0 text-[13.5px] font-bold text-slate-500 transition-colors duration-150 hover:text-ink disabled:cursor-default disabled:opacity-50";

/* How often the app step looks again for the admin's first sign in on the
   iPhone, so the page moves on by itself. */
const APP_CHECK_MS = 6000;
/* Rows a short laptop window shows at full size. */
const WINDOW = 5;

export function SetupChecklist({
  companyId,
  steps,
}: {
  /** The company this card was rendered for. */
  companyId: string;
  steps: SetupStep[];
}) {
  const { go, pending } = useNavigate();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [appPending, startApp] = useTransition();

  const current = steps.findIndex((s) => !s.done);
  const step = current >= 0 ? steps[current] : null;
  const onAppStep = step?.key === "app";

  useEffect(() => {
    if (!onAppStep) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, APP_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [onAppStep, router]);

  const haveApp = () => {
    if (appPending) return;
    setError(null);
    startApp(async () => {
      const result = await markAppReady(companyId);
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  };

  if (!step) return null;

  const doneCount = steps.filter((s) => s.done).length;
  const windowStart = Math.max(0, Math.min(current - 1, steps.length - WINDOW));

  return (
    <div className="flex h-[calc(100cqh-198px)] min-h-[330px] flex-col gap-2 sm:gap-2.5">
      <div data-tour="onb-progress" className="flex items-center gap-3.5 pb-1.5">
        <ProgressBar value={(doneCount / steps.length) * 100} label="Setup" tone="green" className="h-[6px] flex-1" />
        <span className="text-[13px] font-bold tabular-nums text-slate-500">
          {doneCount} of {steps.length}
        </span>
      </div>

      {steps.map((s, i) => {
        const isCurrent = i === current;
        /* A short window has room for five full rows: the step before the
           one in hand, the one in hand and what is next. The rest wait
           their turn (setup-extra shows them when the window is tall). */
        const extra = i < windowStart || i >= windowStart + WINDOW ? "setup-extra" : "";
        const badge = (
          <span
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-pill text-[14px] font-extrabold ${
              s.done ? "bg-green-soft text-green" : isCurrent ? "bg-blue-500 text-white" : "bg-fill-quiet text-slate-400"
            }`}
          >
            {s.done ? <Check size={16} strokeWidth={3} /> : i + 1}
          </span>
        );
        const row = "flex min-h-[48px] flex-1 items-center gap-3.5 rounded-ops-md border border-line px-4 sm:gap-4 sm:px-6";

        if (s.done) {
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => go(s.href)}
              className={`${row} ${extra} group cursor-pointer bg-white text-left transition-colors duration-150 hover:bg-fill-quiet/50`}
            >
              {badge}
              <span className="min-w-0 flex-1 truncate text-[16px] font-bold tracking-[-0.2px] text-slate-500">{s.title}</span>
              <ChevronRight size={18} className="shrink-0 text-slate-300 transition-colors duration-150 group-hover:text-slate-500" />
            </button>
          );
        }

        if (!isCurrent) {
          return (
            <div key={s.key} aria-disabled className={`${row} ${extra} bg-white/50`}>
              {badge}
              <span className="min-w-0 flex-1 truncate text-[16px] font-bold tracking-[-0.2px] text-slate-400">{s.title}</span>
              <Lock size={15} className="shrink-0 text-slate-300" />
            </div>
          );
        }

        return (
          <div
            key={s.key}
            data-tour="onb-first-step"
            aria-current="step"
            className={`${row} flex-[1.5_1_0%] bg-white py-3 shadow-raised`}
          >
            {badge}
            <span className="min-w-0 flex-1">
              <span className="block text-[18px] font-bold leading-[1.2] tracking-[-0.3px] text-ink sm:text-[21px]">{s.title}</span>
              {error ? (
                <span role="alert" className="mt-1 block text-[13px] font-semibold text-danger">
                  {error}
                </span>
              ) : null}
              {s.key === "app" ? (
                <button type="button" disabled={appPending} onClick={haveApp} className={`${QUIET} mt-1 block sm:hidden`}>
                  I have the app
                </button>
              ) : null}
            </span>
            {s.key === "app" ? (
              <button type="button" disabled={appPending} onClick={haveApp} className={`${QUIET} hidden shrink-0 sm:block`}>
                I have the app
              </button>
            ) : null}
            <Pill icon={ArrowRight} loading={pending} onClick={() => go(s.href)} className={ROUND_ON_PHONE}>
              <span className="sr-only sm:not-sr-only">{s.action}</span>
            </Pill>
          </div>
        );
      })}
    </div>
  );
}
