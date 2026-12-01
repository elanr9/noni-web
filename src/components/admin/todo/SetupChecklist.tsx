"use client";

import { ArrowRight, Check, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { markAppReady } from "@/app/admin/app/actions";
import { LogoCropModal } from "@/components/company/LogoCropModal";
import { GetTheApp } from "@/components/GetTheApp";
import { Card, Pill } from "@/components/kit";
import { useNavigate } from "@/components/motion/NavProgress";
import type { SetupStep } from "@/lib/admin/setup";
import { COMPANY_LOGO_ACCEPT, validateCompanyLogo } from "@/lib/company-logo";

/* The Onboarding tab: one step at a time. The strip along the top is every
   step (green once done, blue for the one in hand, grey while locked) and
   the rest of the card is only the step in hand: its title and the one
   thing to do. Steps that can be done right here are (the logo picker, the
   iPhone app); the others open their page. The card fills the screen under
   the page title, so nothing scrolls on a laptop or a phone. */
const QUIET =
  "cursor-pointer border-none bg-transparent p-0 text-[13.5px] font-bold text-slate-500 transition-colors duration-150 hover:text-ink disabled:cursor-default disabled:opacity-50";

/* How often the app step looks again for the admin's first sign in on the
   iPhone, so the page moves on by itself. */
const APP_CHECK_MS = 6000;

export function SetupChecklist({
  companyId,
  email,
  steps,
}: {
  /** The company this card was rendered for. */
  companyId: string;
  /** The admin's sign in email, shown on the app step. */
  email: string;
  steps: SetupStep[];
}) {
  const { go, pending } = useNavigate();
  const router = useRouter();
  const logoInput = useRef<HTMLInputElement>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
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

  /* The logo step opens the file picker right here, then the crop. */
  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    const invalid = validateCompanyLogo(file);
    setError(invalid);
    if (!invalid) setLogoFile(file);
  };

  if (!step) return null;

  return (
    <Card pad={0} className="flex min-h-[calc(100dvh-232px)] flex-col">
      <ol data-tour="onb-progress" className="m-0 flex list-none gap-1.5 px-5 pb-0 pt-5 sm:gap-2 sm:px-7 sm:pt-6">
        {steps.map((s, i) => (
          <li key={s.key} className="min-w-0 flex-1" aria-current={i === current ? "step" : undefined}>
            <span
              className={`block h-[5px] rounded-pill ${s.done ? "bg-green" : i === current ? "bg-blue-500" : "bg-fill-quiet"}`}
            />
            <span
              className={`mt-2 hidden items-center gap-1 truncate text-[12.5px] font-bold md:flex ${
                s.done ? "text-green" : i === current ? "text-ink" : "text-slate-400"
              }`}
            >
              {s.done ? <Check size={12} strokeWidth={3} className="shrink-0" /> : null}
              <span className="truncate">{s.short}</span>
            </span>
          </li>
        ))}
      </ol>

      <div data-tour="onb-first-step" className="flex flex-1 flex-col items-center justify-center gap-5 px-5 py-6 text-center">
        <span className="text-[13px] font-bold text-slate-400">
          Step {current + 1} of {steps.length}
        </span>
        <h2 className="m-0 text-[28px] font-bold leading-[1.1] tracking-[-0.8px] text-ink sm:text-[36px]">{step.title}</h2>

        {step.key === "app" ? (
          <>
            <div className="w-full max-w-[340px]">
              <GetTheApp email={email} source="dashboard" look="ops" showOpenApp={false} bare />
            </div>
            <button type="button" disabled={appPending} onClick={haveApp} className={QUIET}>
              I have the app
            </button>
          </>
        ) : step.key === "logo" ? (
          <>
            <Pill icon={Upload} onClick={() => logoInput.current?.click()}>
              {step.action}
            </Pill>
            <input
              ref={logoInput}
              type="file"
              accept={COMPANY_LOGO_ACCEPT}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                pickLogo(f);
              }}
            />
            {logoFile ? (
              <LogoCropModal
                file={logoFile}
                onClose={() => setLogoFile(null)}
                onSaved={() => {
                  setLogoFile(null);
                  router.refresh();
                }}
              />
            ) : null}
          </>
        ) : (
          <Pill icon={ArrowRight} loading={pending} onClick={() => go(step.href)}>
            {step.action}
          </Pill>
        )}

        {error ? (
          <p role="alert" className="m-0 text-[13px] font-semibold text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
