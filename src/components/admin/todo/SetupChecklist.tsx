"use client";

import { ArrowRight, Check, Lock, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { manageItMyself } from "@/app/admin/team/actions";

import { LogoCropModal } from "@/components/company/LogoCropModal";
import { COMPANY_LOGO_ACCEPT, validateCompanyLogo } from "@/lib/company-logo";

import { Card, Chip, Label, Pill } from "@/components/kit";
import { useNavigate } from "@/components/motion/NavProgress";
import type { SetupStep } from "@/lib/admin/setup";

/* The setup to-do card on the Onboarding tab. The steps run in order: the
   first unfinished one is the only one with a button, the ones after it
   are locked until it is done, and finished ones show a green check. The
   card fills the screen under the page title and the rows share its
   height, so there is no empty space below and nothing scrolls. A row is
   its title and nothing else. */
/* On a phone the step's button is a round arrow beside its title, so a step
   stays one line tall; the words come back on a wider screen. */
const ROUND_ON_PHONE = "shrink-0 max-sm:h-11 max-sm:w-11 max-sm:gap-0 max-sm:px-0";
const MANAGE_SELF =
  "cursor-pointer border-none bg-transparent p-0 text-[13.5px] font-bold text-slate-500 underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline disabled:cursor-default disabled:opacity-50";

export function SetupChecklist({
  companyId,
  companyName,
  steps,
  doneCount,
}: {
  /** The company this card was rendered for. */
  companyId: string;
  companyName: string;
  steps: SetupStep[];
  doneCount: number;
}) {
  const { go, pending } = useNavigate();
  const router = useRouter();
  const logoInput = useRef<HTMLInputElement>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [selfError, setSelfError] = useState<string | null>(null);
  const [selfPending, startSelf] = useTransition();

  /* The manager step's small option: the admin runs the campaigns. */
  const manageMyself = () => {
    if (selfPending) return;
    setSelfError(null);
    startSelf(async () => {
      const result = await manageItMyself(companyId);
      if (result.ok) router.refresh();
      else setSelfError(result.error);
    });
  };

  /* The logo step opens the file picker right here, then the crop. */
  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    const invalid = validateCompanyLogo(file);
    setLogoError(invalid);
    if (!invalid) setLogoFile(file);
  };
  const current = steps.findIndex((s) => !s.done);

  return (
    <Card pad={0} className="flex min-h-[calc(100dvh-232px)] flex-col">
      <div data-tour="onb-progress" className="px-5 pb-4 pt-[22px] sm:px-7">
        <div className="flex items-center gap-2.5">
          <Label className="flex-1">Set up {companyName}</Label>
          <span className="text-[13px] font-bold text-slate-500">
            {doneCount} of {steps.length} done
          </span>
        </div>
        <div className="mt-[11px] h-[7px] overflow-hidden bg-fill-quiet rounded-pill">
          <span
            className="block h-full bg-blue-500 rounded-pill transition-[width] duration-[400ms] ease-om"
            style={{
              width: `${(doneCount / Math.max(steps.length, 1)) * 100}%`,
            }}
          />
        </div>
      </div>
      <div className="om-stagger flex flex-1 flex-col">
        {steps.map((s, i) => {
          const isCurrent = i === current;
          const locked = !s.done && !isCurrent;
          return (
            <div
              key={s.key}
              data-tour={i === 0 ? "onb-first-step" : undefined}
              aria-disabled={locked || undefined}
              className={`flex min-h-[64px] flex-1 items-center gap-x-3.5 gap-y-3 px-5 py-3 sm:flex-wrap sm:gap-x-[18px] sm:px-7 ${
                isCurrent ? "bg-blue-100/40" : ""
              } ${i === steps.length - 1 ? "rounded-b-[inherit]" : "border-b border-line"}`}
            >
              <span
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center text-[15px] font-extrabold rounded-pill ${
                  s.done
                    ? "bg-green-soft"
                    : isCurrent
                      ? "bg-blue-500 text-white"
                      : "bg-fill-quiet text-slate-400"
                }`}
              >
                {s.done ? <Check size={15} className="text-green" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1 sm:min-w-[200px]">
                <span
                  className={`block font-bold tracking-[-0.2px] ${
                    isCurrent ? "text-[17px] sm:text-[20px]" : "text-[16px] sm:text-[17px]"
                  } ${
                    s.done
                      ? "text-ink line-through decoration-slate-400"
                      : locked
                        ? "text-slate-400"
                        : "text-ink"
                  }`}
                >
                  {s.title}
                </span>
                {isCurrent && s.key === "managers" ? (
                  <button type="button" disabled={selfPending} onClick={manageMyself} className={`${MANAGE_SELF} mt-1 block sm:hidden`}>
                    I&apos;ll manage it
                  </button>
                ) : null}
              </span>
              {s.done ? (
                <Chip tone="green">Done</Chip>
              ) : isCurrent && s.key === "logo" ? (
                <span className="flex items-center gap-3">
                  {logoError ? <span className="text-[13px] font-semibold text-danger">{logoError}</span> : null}
                  <Pill icon={Upload} onClick={() => logoInput.current?.click()} className={ROUND_ON_PHONE}>
                    <span className="sr-only sm:not-sr-only">{s.action}</span>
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
                </span>
              ) : isCurrent && s.key === "managers" ? (
                <span className="flex flex-wrap items-center gap-4">
                  {selfError ? <span className="text-[13px] font-semibold text-danger">{selfError}</span> : null}
                  <button
                    type="button"
                    disabled={selfPending}
                    onClick={manageMyself}
                    className={`${MANAGE_SELF} hidden sm:block`}
                  >
                    I&apos;ll manage it
                  </button>
                  <Pill icon={ArrowRight} loading={pending} onClick={() => go(s.href)} className={ROUND_ON_PHONE}>
                    <span className="sr-only sm:not-sr-only">{s.action}</span>
                  </Pill>
                </span>
              ) : isCurrent ? (
                <Pill
                  icon={ArrowRight}
                  loading={pending}
                  onClick={() => go(s.href)}
                  className={ROUND_ON_PHONE}
                >
                  <span className="sr-only sm:not-sr-only">{s.action}</span>
                </Pill>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-slate-400">
                  <Lock size={13} />
                  <span className="hidden sm:inline">After step {current + 1}</span>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
