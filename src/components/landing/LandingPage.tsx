"use client";

/* The public landing page. Every phone on it is a real Noni screen
   (public/landing, captured from the app). Kept short on purpose: hero,
   the film, how it works, questions. */

import { ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { type ReactNode } from "react";

import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";

import { HeroNoteStyles, HeroPingDock, HeroPings } from "./HeroNotifications";
import { HeroVideo } from "./HeroVideo";
import { HowItWorks } from "./HowItWorks";



/* Sections used to slide in as they scrolled into view; on a phone that read
   as a glitch (blank, then a jump), so the wrapper is now a plain block. */
function Reveal({ children, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return <div className={className}>{children}</div>;
}

function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-[12.5px] font-extrabold uppercase tracking-[0.14em] text-accent-deep ${className}`}>
      {children}
    </p>
  );
}

/* ── What each side gets: one real screen each, a few words under it ── */


/** Each section is exactly one screen under the navbar. The page scrolls freely, no snapping. */
function LandingScreenStyles() {
  return (
    <style>{`
      .landing-root { --nav: 56px; }
      @media (min-width: 768px) { .landing-root { --nav: 72px; } }
      html:has(.landing-root) { scroll-padding-top: 56px; }
      @media (min-width: 768px) { html:has(.landing-root) { scroll-padding-top: 72px; } }
      .landing-screen { min-height: calc(100svh - var(--nav)); }
      .landing-hero-top { min-height: calc((100svh - var(--nav)) * 0.76); }
      .landing-screen-fixed { height: calc(100svh - var(--nav)); min-height: 430px; }
      /* Short laptop windows: shrink the text sections a little so each still fits. */
      @media (min-width: 640px) and (max-height: 780px) { .landing-fit { zoom: 0.86; } }
      .landing-swipe { scrollbar-width: none; }
      .landing-swipe::-webkit-scrollbar { display: none; }
    `}</style>
  );
}

const FAQ = [
  {
    q: "What is Noni?",
    a: "One app for running UGC campaigns: briefs, filming, posting, analytics and creator payouts.",
  },
  {
    q: "How are sales tracked?",
    a: "Connect Stripe and Noni tracks sales next to every post's views.",
  },
  {
    q: "How do creators get paid?",
    a: "You set a monthly creator budget and Noni pays creators from it.",
  },
  {
    q: "Is there an Android app?",
    a: "Not yet. iPhone only, plus a web dashboard for companies.",
  },
];

export function LandingPage() {
  return (
    <div className="landing-root min-h-screen overflow-x-clip bg-white">
      <LandingScreenStyles />
      <Navbar />

      <main>
        {/* ── Hero ── */}
        {/* The words take most of the first screen; the film's top edge shows under them. */}
        <section className="relative overflow-hidden">
          <HeroNoteStyles />
          <div className="landing-hero-top relative flex flex-col justify-center">
          <div className="relative mx-auto w-full max-w-[1240px] px-5 py-8 md:px-8">
            <div className="relative mx-auto max-w-[880px] text-center animate-om-rise">
              <h1 data-hero-text className="display text-balance text-[clamp(38px,6.6svh,62px)] font-extrabold leading-[1.02] tracking-[-0.03em] text-ink">
                <span className="text-accent-deep">UGC Campaigns</span> made easy
              </h1>
              <p data-hero-text className="mx-auto mt-[clamp(14px,2.6svh,24px)] max-w-[640px] text-balance text-[clamp(16px,2.2svh,20px)] leading-[1.5] text-muted">
                Creators, briefs, recording, editing, cross-posting, contracts, tracking, and payouts all in one place
              </p>
              <div data-hero-block className="mx-auto mt-[clamp(18px,3.4svh,32px)] flex w-fit flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/apply"
                  className="group inline-flex items-center justify-center gap-2 rounded-[14px] bg-ink px-8 py-4 text-[16px] font-bold text-white no-underline transition hover:bg-ink-soft active:scale-[0.97]"
                >
                  Get started
                  <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" />
                </Link>
                <Link
                  href="#how"
                  className="group inline-flex items-center justify-center gap-2 rounded-[14px] border border-line-strong bg-white px-8 py-4 text-[16px] font-bold text-ink no-underline transition hover:bg-soft active:scale-[0.97]"
                >
                  Learn more
                  <ChevronDown className="h-4 w-4 transition-transform duration-150 group-hover:translate-y-0.5" />
                </Link>
              </div>
            </div>

            {/* Small screens: the same notifications one at a time under the buttons */}
            <div className="mt-[clamp(20px,4svh,40px)] lg:hidden">
              <HeroPingDock />
            </div>
          </div>
          <HeroPings />
          </div>
          <div className="px-4 pb-[clamp(32px,7svh,72px)] md:px-8">
            <HeroVideo />
          </div>
        </section>

        {/* ── How it works: a Companies / Creators switch, four steps each ── */}
        <HowItWorks />

        {/* ── FAQ and the last call to action, one screen ── */}
        <section id="faq" className="landing-screen flex flex-col justify-center py-6">
          <div className="landing-fit mx-auto w-full max-w-[820px] px-5 md:px-8">
            <Reveal className="text-center">
              <Eyebrow>FAQ</Eyebrow>
              <h2 className="display mt-2 text-[clamp(28px,4.6svh,44px)] font-bold leading-[1.04] text-ink">
                Questions
              </h2>
            </Reveal>
            <div className="mt-[clamp(14px,3svh,32px)] flex flex-col gap-2.5">
              {FAQ.map((item) => (
                <details
                  key={item.q}
                  className="group rounded-[18px] border border-line bg-white px-5 py-3.5 md:px-6 [&_summary::-webkit-details-marker]:hidden"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15.5px] font-extrabold text-ink">
                    {item.q}
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-soft text-[18px] font-semibold text-ink-soft transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="m-0 mt-2.5 text-[15px] leading-[1.6] text-muted">{item.a}</p>
                </details>
              ))}
            </div>

            <Reveal className="mt-[clamp(20px,4svh,44px)] text-center">
              <h2 className="display m-0 text-[clamp(24px,3.6svh,34px)] font-bold leading-[1.08] text-ink">
                Ready when you are
              </h2>
              <div className="mt-[clamp(12px,2.4svh,22px)] flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/apply"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-7 py-3.5 text-[15px] font-bold text-white no-underline transition hover:bg-ink-soft active:scale-[0.97]"
                >
                  Get started
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/apply?as=creator"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-7 py-3.5 text-[15px] font-bold text-white no-underline transition hover:bg-accent-deep active:scale-[0.97]"
                >
                  Apply as a creator
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
