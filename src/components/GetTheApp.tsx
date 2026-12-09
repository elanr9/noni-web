"use client";

import { Check, Fan, Mail } from "lucide-react";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { useState, useSyncExternalStore } from "react";

import { submitLead } from "@/lib/leads";
import { IOS_APP_AVAILABILITY, IOS_APP_URL } from "@/lib/site-config";

/* "Get the app" block for invitees and onboarding. Reads the one app link
   config (NEXT_PUBLIC_IOS_APP_URL in @/lib/site-config) and works in all
   three launch states:
   - app_store: a public App Store listing exists, link straight to it.
   - testflight: a public TestFlight link exists. On an iPhone the person is
     walked through it one step at a time (TestFlight first, then Noni, then
     sign in); on anything else they get a code to scan with their iPhone.
   - invite_only: no public link yet. Noni emails a TestFlight invite, and
     the person can ask for it here so the request lands in public.leads. */

/* Apple's own TestFlight app listing, needed before any beta installs. */
const TESTFLIGHT_APP_URL = "https://apps.apple.com/app/testflight/id899247664";

type Look = "site" | "ops";

const PRIMARY: Record<Look, string> = {
  site: "inline-flex w-full items-center justify-center rounded-full bg-ink px-6 py-3.5 text-[15px] font-bold text-white no-underline transition hover:bg-ink-soft disabled:cursor-default disabled:opacity-60",
  ops: "flex w-full items-center justify-center rounded-pill bg-blue-500 px-[22px] py-[15px] text-[15px] font-bold text-white no-underline shadow-accent disabled:cursor-default disabled:opacity-60",
};

const SECONDARY: Record<Look, string> = {
  site: "inline-flex w-full items-center justify-center rounded-full border border-line bg-white px-6 py-3.5 text-[15px] font-bold text-ink no-underline transition hover:bg-soft",
  ops: "flex w-full items-center justify-center rounded-pill border border-line bg-white px-[22px] py-[13px] text-[14px] font-bold text-ink no-underline transition-colors hover:bg-fill-quiet",
};

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="m-0 flex list-none flex-col gap-2.5 p-0 text-left">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2.5 text-[13.5px] font-semibold leading-[1.5] text-ink">
          <span className="mt-px inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11.5px] font-bold text-blue-700">
            {i + 1}
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

export function GetTheApp({
  email,
  name,
  source,
  look = "site",
  showOpenApp = true,
  bare = false,
  onDownload,
  openHref = "noni://",
  scanPath,
}: {
  /** The address the person signs in with; their TestFlight invite goes here. */
  email: string;
  name?: string;
  /** Stored with a TestFlight request, e.g. "invite" or "onboarding". */
  source: string;
  look?: Look;
  /** Offer the noni:// deep link for people who already have the app. */
  showOpenApp?: boolean;
  /** Leave out the guide's own step bar: the page around it has one. */
  bare?: boolean;
  /** Called after the primary download link opens. */
  onDownload?: () => void;
  /** The Open Noni link, e.g. noni://join/<token> to carry a group link invite into the app. */
  openHref?: string;
  /** What the code on a laptop opens. Defaults to this invite page or /get. */
  scanPath?: string;
}) {
  const [requesting, setRequesting] = useState(false);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = <span className="font-bold">{email || "your email"}</span>;

  const requestInvite = async () => {
    if (requesting || requested) return;
    setRequesting(true);
    setError(null);
    const result = await submitLead({ kind: "testflight", name: name ?? "", email, source });
    setRequesting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setRequested(true);
  };

  const openApp = showOpenApp ? (
    <a href={openHref} className={SECONDARY[look]}>
      Already have the app? Open it
    </a>
  ) : null;

  if (IOS_APP_AVAILABILITY === "app_store" && IOS_APP_URL) {
    return (
      <div className="flex flex-col gap-3">
        <a
          href={IOS_APP_URL}
          target="_blank"
          rel="noreferrer"
          onClick={onDownload}
          className={PRIMARY[look]}
        >
          Download on the App Store
        </a>
        {openApp}
        <p className="m-0 text-center text-[12.5px] font-semibold text-slate-400">
          Sign in with {who} and Noni puts you in the right place.
        </p>
      </div>
    );
  }

  if (IOS_APP_AVAILABILITY === "testflight" && IOS_APP_URL) {
    return (
      <TestFlightGuide
        url={IOS_APP_URL}
        email={email}
        look={look}
        hasApp={showOpenApp}
        bare={bare}
        onDownload={onDownload}
        openHref={openHref}
        scanPath={scanPath}
      />
    );
  }

  /* invite_only: no public link configured yet. */
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-[16px] border border-line bg-off-white p-4">
        <p className="m-0 mb-3 flex items-center gap-2 text-left text-[12.5px] font-bold uppercase tracking-[0.4px] text-slate-400">
          <Mail size={14} /> We&apos;ll send you a TestFlight invite
        </p>
        <Steps
          items={[
            <>Noni is in private beta on iPhone. Your invite goes to {who}.</>,
            <>Open the email from TestFlight on your iPhone, install TestFlight, then tap Accept and Install.</>,
            <>Open Noni and sign in with {who}.</>,
          ]}
        />
      </div>
      {requested ? (
        <p
          role="status"
          className="m-0 flex items-center justify-center gap-2 rounded-full bg-green-soft px-4 py-3 text-[13.5px] font-bold text-green"
        >
          <Check size={15} /> Request sent. Watch {email || "your inbox"} for TestFlight.
        </p>
      ) : (
        <button
          type="button"
          disabled={requesting || !email}
          onClick={() => void requestInvite()}
          className={`${PRIMARY[look]} cursor-pointer border-none`}
        >
          {requesting ? "Sending request…" : "Request my TestFlight invite"}
        </button>
      )}
      {error ? (
        <p role="alert" className="m-0 text-center text-[13px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
      {openApp}
    </div>
  );
}

/* The page a scanned code opens: the same guide, signed in or not. */
const GUIDE_PATH = "/get";
const LIVE_ORIGIN = "https://www.usenoni.app";
const STEP_KEY = "noni.get-app.step";

const QUIET =
  "cursor-pointer border-none bg-transparent p-0 text-[13.5px] font-bold text-slate-500 hover:text-ink";

const noSubscribe = () => () => {};

/** True on an iPhone or iPad, false elsewhere, null until the browser says. */
function useIsIphone(): boolean | null {
  return useSyncExternalStore(
    noSubscribe,
    () => /iPhone|iPad|iPod/.test(navigator.userAgent),
    () => null,
  );
}

function savedStep(): number {
  try {
    const n = Number(window.localStorage.getItem(STEP_KEY));
    return n === 1 || n === 2 ? n : 0;
  } catch {
    return 0;
  }
}

function TestFlightGuide({
  url,
  email,
  look,
  hasApp,
  bare,
  onDownload,
  openHref,
  scanPath,
}: {
  url: string;
  email: string;
  look: Look;
  hasApp: boolean;
  bare: boolean;
  onDownload?: () => void;
  openHref: string;
  scanPath?: string;
}) {
  const iphone = useIsIphone();
  /* Same height in both states, so the card does not jump once the browser
     has said which it is. */
  if (iphone === null) return <div className="h-[252px]" />;
  if (!iphone) return <ScanToGet scanPath={scanPath} />;
  return <GuideSteps url={url} email={email} look={look} hasApp={hasApp} bare={bare} onDownload={onDownload} openHref={openHref} />;
}

function ScanToGet({ scanPath }: { scanPath?: string }) {
  const origin = window.location.hostname === "localhost" ? LIVE_ORIGIN : window.location.origin;
  /* An invite page scans to itself, so the phone also shows which email to
     sign in with. Every other page scans to the public guide. */
  const path = scanPath ?? (window.location.pathname.startsWith("/invite/") ? window.location.pathname : GUIDE_PATH);
  return (
    <div className="flex h-[252px] flex-col items-center justify-center gap-4">
      <div className="rounded-[16px] border border-line bg-white p-3">
        <QRCodeSVG value={`${origin}${path}`} size={164} fgColor="#0f1720" />
      </div>
      <p className="m-0 text-[17px] font-bold tracking-[-0.3px] text-ink">Scan with your iPhone</p>
    </div>
  );
}

function GuideSteps({
  url,
  email,
  look,
  hasApp,
  bare,
  onDownload,
  openHref,
}: {
  url: string;
  /** The address to sign in with, shown on the last step when known: an
      invite only lands on the account with that email. */
  email: string;
  look: Look;
  hasApp: boolean;
  bare: boolean;
  onDownload?: () => void;
  openHref: string;
}) {
  const [step, setStep] = useState(savedStep);
  const go = (n: number) => {
    setStep(n);
    try {
      window.localStorage.setItem(STEP_KEY, String(n));
    } catch {
      /* Private tabs: the step just is not remembered. */
    }
  };
  /* The tap leaves for the App Store or TestFlight; the next step is waiting
     when the person comes back. */
  const after = (n: number) => window.setTimeout(() => go(n), 700);
  /* Open Noni only works with the app on the phone. Without it Safari says
     the address is not valid and the page stays put, so the guide goes back
     to Get Noni. With it the page is hidden as the app opens and the step
     stays. */
  const backIfNotOpened = () => {
    const stay = () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", stay);
    };
    const timer = window.setTimeout(() => {
      stay();
      if (document.visibilityState === "visible") go(1);
    }, 2500);
    document.addEventListener("visibilitychange", stay);
  };

  const steps = [
    { title: "Get TestFlight", action: "Open App Store", href: TESTFLIGHT_APP_URL },
    { title: "Get Noni", action: "Install Noni", href: url },
    { title: email ? "Sign in with Google" : "Sign in", action: "Open Noni", href: openHref },
  ];
  const current = steps[step];

  return (
    <div className="flex h-[252px] flex-col items-center">
      {bare ? null : (
        <div className="flex w-full gap-1.5" aria-label={`Step ${step + 1} of 3`}>
          {steps.map((s, i) => (
            <span key={s.title} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-blue-500" : "bg-line"}`} />
          ))}
        </div>
      )}

      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        {step === 0 ? (
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-[16px] bg-blue-100 text-blue-700">
            <Fan size={32} strokeWidth={2.2} />
          </span>
        ) : (
          <Image src="/brand/app-icon.png" alt="" width={64} height={64} className="rounded-[16px] border border-line bg-white" />
        )}
        <p className="m-0 text-[22px] font-bold tracking-[-0.5px] text-ink">{current.title}</p>
        {step === 2 && email ? (
          <p className="m-0 -mt-1.5 max-w-full truncate text-[15px] font-semibold text-slate-500">{email}</p>
        ) : null}
      </div>

      <a
        href={current.href}
        {...(step < 2 ? { target: "_blank", rel: "noreferrer" } : {})}
        onClick={() => {
          if (step === 0) after(1);
          if (step === 1) {
            onDownload?.();
            after(2);
          }
          if (step === 2) backIfNotOpened();
        }}
        className={PRIMARY[look]}
      >
        {current.action}
      </a>

      <div className="mt-4 flex h-5 items-center justify-center gap-5">
        {step === 0 ? (
          <>
            <button type="button" onClick={() => go(1)} className={QUIET}>
              I have TestFlight
            </button>
            {hasApp ? (
              <button type="button" onClick={() => go(2)} className={QUIET}>
                I have Noni
              </button>
            ) : null}
          </>
        ) : (
          <button type="button" onClick={() => go(step - 1)} className={QUIET}>
            Back
          </button>
        )}
      </div>
    </div>
  );
}
