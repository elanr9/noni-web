"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { finishWelcome } from "@/app/onboarding/actions";
import { WelcomeLaunch } from "@/components/admin/onboarding/WelcomeLaunch";

/* The first thing a company admin sees after opening their invite: the
   rocket, the confetti, hello by name, and one button to the dashboard.
   Shown once per company. */
export function Welcome({ companyId, firstName }: { companyId: string; firstName: string }) {
  const router = useRouter();
  const [going, setGoing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    if (going) return;
    setGoing(true);
    setError(null);
    const r = await finishWelcome(companyId);
    if (!r.ok) {
      setGoing(false);
      setError(r.error);
      return;
    }
    router.replace("/admin");
    router.refresh();
  };

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[#fbfbfc] font-ops">
      <WelcomeLaunch />
      <header className="flex items-center gap-[9px] px-5 py-4 sm:px-7">
        <Image src="/brand/noni-logo.svg" alt="" width={26} height={26} />
        <span className="text-[18px] font-bold tracking-[-0.6px] text-ink">noni</span>
      </header>
      <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center justify-center gap-8 px-5 pb-24 text-center">
        <h1 className="display m-0 text-[40px] font-bold leading-[1.05] tracking-[-1.4px] text-ink animate-om-rise sm:text-[52px] sm:tracking-[-1.8px]">
          Hey{firstName ? ` ${firstName}` : ""}, welcome to <span className="text-blue-500">Noni</span>!
        </h1>
        <button
          type="button"
          onClick={() => void go()}
          disabled={going}
          className="group inline-flex cursor-pointer items-center gap-2 rounded-full border-none bg-blue-500 px-9 py-[18px] text-[18px] font-bold text-white shadow-[0_12px_28px_rgba(59,130,246,0.34)] transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.96] disabled:opacity-70 animate-om-rise"
        >
          Go to dashboard
          <ArrowRight size={19} className="transition-transform duration-150 group-hover:translate-x-1" />
        </button>
        {error ? <p className="m-0 text-[14px] font-semibold text-danger">{error}</p> : null}
      </main>
    </div>
  );
}
