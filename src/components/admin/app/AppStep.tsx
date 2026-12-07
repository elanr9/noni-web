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
    <Pill icon={Check} loading={busy || leaving} onClick={() => void done()} className="w-full sm:w-auto sm:min-w-[220px]">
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

  /* Sized from the room the page has (never from its content), and laid
     out side by side on a wide screen, so nothing scrolls on a short laptop
     window or a phone. */
  const art = last ? (
    <span className="inline-flex h-24 w-24 items-center justify-center rounded-[22px] border border-line bg-white">
      <svg width="46" height="46" viewBox="0 0 48 48" aria-label="Google">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    </span>
  ) : iphone ? (
    step === 0 ? (
      <span className="inline-flex h-24 w-24 items-center justify-center rounded-[22px] bg-blue-100 text-blue-700">
        <Fan size={44} strokeWidth={2.2} />
      </span>
    ) : (
      <Image src="/brand/app-icon.png" alt="" width={96} height={96} className="rounded-[22px] border border-line bg-white" />
    )
  ) : iphone === false ? (
    <div className="flex flex-col items-center gap-2">
      <div className="rounded-[16px] border border-line bg-white p-2.5">
        <QRCodeSVG value={current.href} size={132} fgColor="#0f1720" />
      </div>
      <span className="text-[13.5px] font-bold text-slate-500">Scan with your iPhone</span>
    </div>
  ) : null;

  return (
    <div className="-mb-12 flex h-[calc(100cqh-70px)] min-h-0 flex-col items-center justify-center max-md:-mb-4">
      <div className="flex max-h-full w-full max-w-[720px] flex-col gap-5 overflow-hidden rounded-[24px] border border-line bg-white p-5 sm:p-7">
        <div className="flex w-full shrink-0 items-center gap-2" aria-label={`Step ${step + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <span key={s.title} className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${i <= step ? "bg-blue-500" : "bg-line"}`} />
          ))}
        </div>

        <div key={step} className="flex min-h-0 flex-col items-center gap-5 animate-om-fade sm:flex-row sm:items-center sm:gap-8">
          <div className="flex h-[176px] w-full shrink-0 items-center justify-center sm:w-[200px]">{art}</div>

          <div className="flex min-w-0 flex-1 flex-col items-center gap-3 sm:items-start">
            <span className="text-[13px] font-bold text-slate-400">
              Step {step + 1} of {steps.length}
            </span>
            <p className="m-0 text-[28px] font-bold leading-[1.1] tracking-[-0.7px] text-ink">{current.title}</p>
            {last && email ? <p className="m-0 max-w-full truncate text-[15px] font-semibold text-slate-500">{email}</p> : null}
            {iphone && !last ? (
              <a
                href={current.href}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center rounded-pill border border-line bg-white px-[22px] py-[12px] text-[15px] font-bold text-ink no-underline sm:w-auto sm:min-w-[220px]"
              >
                {current.open}
              </a>
            ) : null}
            <div className="mt-1 flex w-full flex-col items-center gap-2.5 sm:flex-row sm:gap-4">
              {last ? (
                finish
              ) : (
                <Pill icon={ArrowRight} onClick={() => setStep(step + 1)} className="w-full sm:w-auto sm:min-w-[220px]">
                  Next
                </Pill>
              )}
              {step > 0 ? (
                <button
                  type="button"
                  onClick={() => setStep(step - 1)}
                  className="cursor-pointer border-none bg-transparent p-0 text-[14px] font-bold text-slate-500 hover:text-ink"
                >
                  Back
                </button>
              ) : null}
            </div>
            {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
