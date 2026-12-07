"use client";

import { Check } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState, useSyncExternalStore } from "react";

import { markAppReady } from "@/app/admin/app/actions";
import { GetTheApp } from "@/components/GetTheApp";
import { Pill } from "@/components/kit";
import { useNavigate } from "@/components/motion/NavProgress";

/* The "Get the iPhone app" onboarding step. On a laptop: the steps in order
   beside a code to scan, so nobody is surprised that TestFlight comes first.
   On a phone: the same steps one at a time, each with its link. Either way
   one button finishes it: I downloaded Noni. */

const LIVE_ORIGIN = "https://www.usenoni.app";
const noSubscribe = () => () => {};

export function AppStep({ companyId, email, name }: { companyId: string; email: string; name: string }) {
  const { go, pending: leaving } = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /* The code opens the public guide; on localhost it points at the live site. */
  const origin = useSyncExternalStore(
    noSubscribe,
    () => (window.location.hostname === "localhost" ? LIVE_ORIGIN : window.location.origin),
    () => LIVE_ORIGIN,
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

  const steps = ["Scan the code with your iPhone", "Get TestFlight", "Get Noni", email ? `Sign in as ${email}` : "Sign in with Google"];

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-1 py-6 md:py-10">
      <h1 className="display m-0 text-[30px] font-bold tracking-[-0.02em] text-ink">Get the app</h1>

      {/* Laptop: the steps beside the code. */}
      <div className="hidden items-center gap-10 rounded-[24px] border border-line bg-white p-9 md:flex">
        <ol className="m-0 flex min-w-0 flex-1 list-none flex-col gap-5 p-0">
          {steps.map((s, i) => (
            <li key={s} className="flex items-center gap-3.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[15px] font-bold text-blue-700">
                {i + 1}
              </span>
              <span className="min-w-0 truncate text-[18px] font-bold tracking-[-0.3px] text-ink">{s}</span>
            </li>
          ))}
        </ol>
        <div className="shrink-0 rounded-[20px] border border-line bg-white p-4">
          <QRCodeSVG value={`${origin}/get`} size={196} fgColor="#0f1720" />
        </div>
      </div>

      {/* Phone: one step at a time, each with its link. */}
      <div className="rounded-[20px] border border-line bg-white p-5 md:hidden">
        <GetTheApp email={email} name={name} source="dashboard" look="ops" showOpenApp={false} />
      </div>

      <div className="flex flex-col items-center gap-2.5">
        <Pill icon={Check} loading={busy || leaving} onClick={() => void done()} className="w-full md:w-auto md:min-w-[280px]">
          I downloaded Noni
        </Pill>
        {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
      </div>
    </div>
  );
}
