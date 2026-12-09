"use client";

import Image from "next/image";
import { useState, useTransition } from "react";

import { joinWithLink } from "@/app/j/[code]/actions";
import { GetTheApp } from "@/components/GetTheApp";

type Brand = { name: string; logo: string | null; color: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Dark text on a light brand color, white on the rest. */
function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 186 ? "#0f1720" : "#ffffff";
}

const INPUT =
  "w-full rounded-ops-sm border border-line bg-white px-[18px] py-4 text-[17px] font-semibold text-ink outline-none placeholder:text-slate-400 focus:border-blue-500 focus:[box-shadow:var(--ring-focus)]";

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#fbfbfc] font-ops">
      <header className="flex shrink-0 items-center gap-[9px] px-5 py-4 sm:px-7">
        <Image src="/brand/noni-logo.svg" alt="" width={24} height={24} />
        <span className="text-[17px] font-bold tracking-[-0.6px] text-ink">noni</span>
      </header>
      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center gap-5 px-5 pb-10">{children}</main>
    </div>
  );
}

function Logo({ brand }: { brand: Brand }) {
  return brand.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={brand.logo} alt="" className="h-14 w-14 rounded-[16px] border border-line bg-white object-contain p-1.5" />
  ) : (
    <span
      className="flex h-14 w-14 items-center justify-center rounded-[16px] text-[24px] font-bold text-white"
      style={{ backgroundColor: brand.color }}
    >
      {brand.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/* A company's group link: name and email, then the TestFlight steps with
   Open Noni carrying the invite (noni://join/<token>) into the app. */
export function GroupJoin({
  code,
  brand,
  invite,
}: {
  code: string;
  brand: Brand;
  /** Set when the page opened with ?t=: straight to the steps. */
  invite: { token: string; email: string } | null;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  /* token null with done set: already creating for this company. */
  const [done, setDone] = useState<{ token: string | null; email: string } | null>(invite);

  const valid = name.trim().length > 0 && EMAIL_RE.test(email.trim());

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || pending) return;
    setError(null);
    startTransition(async () => {
      const to = email.trim().toLowerCase();
      const result = await joinWithLink({ code, name: name.trim(), email: to });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      /* A return visit (back from the App Store) lands on the steps, not the form. */
      if (result.token) window.history.replaceState(null, "", `/j/${code}?t=${result.token}`);
      setDone({ token: result.token, email: to });
    });
  };

  if (done) {
    return (
      <Frame>
        <div className="flex items-center gap-3">
          <Logo brand={brand} />
          <h1 className="m-0 min-w-0 text-[26px] font-bold leading-[1.1] tracking-[-0.7px] text-ink">
            {done.token ? "Get Noni" : `You're in at ${brand.name}`}
          </h1>
        </div>
        <div className="rounded-[20px] border border-line bg-white p-5">
          <GetTheApp
            email={done.email}
            source="group_link"
            look="ops"
            openHref={done.token ? `noni://join/${done.token}` : "noni://"}
            scanPath={done.token ? `/j/${code}?t=${done.token}` : undefined}
          />
        </div>
      </Frame>
    );
  }

  return (
    <Frame>
      <Logo brand={brand} />
      <h1 className="m-0 text-[34px] font-bold leading-[1.08] tracking-[-0.9px] text-ink">Join {brand.name}</h1>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input
          className={INPUT}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          autoComplete="name"
          autoCapitalize="words"
          aria-label="Full name"
        />
        <input
          className={INPUT}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email you sign in with"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          aria-label="Email"
        />
        {error ? <p className="m-0 text-[14px] font-semibold text-danger">{error}</p> : null}
        <button
          type="submit"
          disabled={!valid || pending}
          className="mt-1 flex w-full cursor-pointer items-center justify-center rounded-pill border-none px-[22px] py-[15px] text-[16px] font-bold transition-transform duration-150 active:scale-[0.97] disabled:cursor-default disabled:opacity-50"
          style={{ backgroundColor: brand.color, color: textOn(brand.color) }}
        >
          {pending ? "Joining…" : "Join"}
        </button>
      </form>
    </Frame>
  );
}

export function GroupLinkClosed() {
  return (
    <Frame>
      <h1 className="m-0 text-[30px] font-bold leading-[1.1] tracking-[-0.8px] text-ink">Link closed</h1>
      <a
        href="/get"
        className="flex w-full items-center justify-center rounded-pill bg-blue-500 px-[22px] py-[15px] text-[15px] font-bold text-white no-underline"
      >
        Get Noni
      </a>
    </Frame>
  );
}
