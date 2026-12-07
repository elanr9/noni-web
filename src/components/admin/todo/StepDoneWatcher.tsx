"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import type { SetupStep, SetupStepKey } from "@/lib/admin/setup";

import { StepDone } from "./StepDone";

/* The reward for every setup step, however it got finished: a save on its
   own page, a trip to Stripe and back, the app signing in on a phone. The
   dashboard remembers in this browser which steps it has already seen done;
   when one more turns up done, the confetti card shows for it once. The
   first look at a company only takes note, so nobody is congratulated for
   steps finished long ago. The account template throws its own card on
   save, so it is only noted here. */
const OWN_CARD: SetupStepKey[] = ["accounts"];

function read(key: string): SetupStepKey[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? (parsed as SetupStepKey[]) : null;
  } catch {
    return null;
  }
}

export function StepDoneWatcher({ companyId, steps }: { companyId: string; steps: SetupStep[] }) {
  const pathname = usePathname();
  /* The card belongs to the page it showed on: following Next closes it. */
  const [shown, setShown] = useState<{ step: SetupStep; path: string } | null>(null);
  const doneKeys = steps.filter((s) => s.done).map((s) => s.key).join(",");

  useEffect(() => {
    if (!companyId) return;
    const key = `noni-setup-done-${companyId}`;
    const done = doneKeys ? (doneKeys.split(",") as SetupStepKey[]) : [];
    const seen = read(key);
    try {
      window.localStorage.setItem(key, JSON.stringify(done));
    } catch {
      /* Storage blocked: no card rather than one on every page. */
      return;
    }
    if (!seen) return;
    const fresh = done.filter((k) => !seen.includes(k) && !OWN_CARD.includes(k));
    const step = steps.find((s) => s.key === fresh[fresh.length - 1]);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (step) setShown({ step, path: window.location.pathname });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, doneKeys]);

  const close = useCallback(() => setShown(null), []);
  if (!shown || shown.path !== pathname) return null;

  const next = steps.find((s) => !s.done) ?? null;
  return (
    <StepDone
      title={shown.step.doneTitle}
      done={steps.filter((s) => s.done).length}
      total={steps.length}
      next={next ? { title: next.title, href: next.href } : null}
      onClose={close}
    />
  );
}
