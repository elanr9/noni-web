"use client";

import { ArrowRight, Check, Fan } from "lucide-react";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { useState, useSyncExternalStore } from "react";

import { markAppReady } from "@/app/admin/app/actions";
import { GetTheApp } from "@/components/GetTheApp";
import { Pill } from "@/components/kit";
import { useNavigate } from "@/components/motion/NavProgress";
import { IOS_APP_AVAILABILITY, IOS_APP_URL } from "@/lib/site-config";

/* The "Get the iPhone app" onboarding step: the same three steps as the
   public guide, one at a time. 1 Get TestFlight, Next. 2 Get Noni, Next.
   3 Sign in, I downloaded Noni. On a laptop each step shows the code for
   that step's link to scan with the iPhone; on an iPhone it is a button
   that opens the link. */

/* Apple's own TestFlight app listing, needed before any beta installs. */
const TESTFLIGHT_APP_URL = "https://apps.apple.com/app/testflight/id899247664";
const noSubscribe = () => () => {};

export function AppStep({ companyId, email, name }: { companyId: string; email: string; name: string }) {
  const { go, pending: leaving } = useNavigate();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** True on an iPhone, false elsewhere, null until the browser says. */
  const iphone = useSyncExternalStore(
    noSubscribe,
    () => /iPhone|iPad|iPod/.test(navigator.userAgent),
    () => null,
  );

  const done = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await markAppReady(companyId);
    if (!r.ok) {
      setBusy(false);
      setError(r.error);
      return;
    }
    go("/admin");
  };

  const finish = (
    <Pill icon={Check} loading={busy || leaving} onClick={() => void done()} className="w-full sm:w-auto sm:min-w-[260px]">
      I downloaded Noni
    </Pill>
  );

  /* No public TestFlight link set: the guide that fits how the app is offered. */
  if (IOS_APP_AVAILABILITY !== "testflight" || !IOS_APP_URL) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-5 px-1 py-8">
        <h1 className="display m-0 self-start text-[30px] font-bold tracking-[-0.02em] text-ink">Get the app</h1>
        <div className="w-full rounded-[20px] border border-line bg-white p-5">
          <GetTheApp email={email} name={name} source="dashboard" look="ops" showOpenApp={false} />
        </div>
        {finish}
        {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
      </div>
    );
  }

  const steps = [
    { title: "Get TestFlight", href: TESTFLIGHT_APP_URL, open: "Open App Store" },
    { title: "Get Noni", href: IOS_APP_URL, open: "Install Noni" },
    { title: "Sign in with Google", href: "noni://", open: "Open Noni" },
  ];
  const current = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5 px-1 py-6 md:py-10">
      <h1 className="display m-0 text-[30px] font-bold tracking-[-0.02em] text-ink">Get the app</h1>

      <div className="flex flex-col items-center gap-6 rounded-[24px] border border-line bg-white p-6 sm:p-8">
        <div className="flex w-full items-center gap-2" aria-label={`Step ${step + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <span key={s.title} className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${i <= step ? "bg-blue-500" : "bg-line"}`} />
          ))}
        </div>

        <div key={step} className="flex h-[300px] w-full flex-col items-center justify-center gap-4 animate-om-fade">
          <span className="text-[13px] font-bold text-slate-400">
            Step {step + 1} of {steps.length}
          </span>
          <p className="m-0 text-[28px] font-bold tracking-[-0.7px] text-ink">{current.title}</p>
          {last ? (
            <>
              <Image src="/brand/app-icon.png" alt="" width={84} height={84} className="rounded-[20px] border border-line bg-white" />
              {email ? <p className="m-0 max-w-full truncate text-[16px] font-semibold text-slate-500">{email}</p> : null}
            </>
          ) : iphone ? (
            step === 0 ? (
              <span className="inline-flex h-[84px] w-[84px] items-center justify-center rounded-[20px] bg-blue-100 text-blue-700">
                <Fan size={40} strokeWidth={2.2} />
              </span>
            ) : (
              <Image src="/brand/app-icon.png" alt="" width={84} height={84} className="rounded-[20px] border border-line bg-white" />
            )
          ) : iphone === false ? (
            <>
              <div className="rounded-[18px] border border-line bg-white p-3">
                <QRCodeSVG value={current.href} size={164} fgColor="#0f1720" />
              </div>
              <span className="text-[15px] font-bold text-slate-500">Scan with your iPhone</span>
            </>
          ) : null}
        </div>

        <div className="flex w-full flex-col items-center gap-3">
          {iphone && !last ? (
            <a
              href={current.href}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center rounded-pill border border-line bg-white px-[22px] py-[13px] text-[15px] font-bold text-ink no-underline"
            >
              {current.open}
            </a>
          ) : null}
          {last ? (
            finish
          ) : (
            <Pill icon={ArrowRight} onClick={() => setStep(step + 1)} className="w-full sm:w-auto sm:min-w-[260px]">
              Next
            </Pill>
          )}
          <button
            type="button"
            onClick={() => setStep(step - 1)}
            className={`cursor-pointer border-none bg-transparent p-0 text-[14px] font-bold text-slate-500 hover:text-ink ${step === 0 ? "invisible" : ""}`}
          >
            Back
          </button>
          {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
