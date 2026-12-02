import Link from "next/link";
import type { ReactNode } from "react";

/* The three pages under Company in the sidebar: what Noni knows about the
   company, what creators copy onto their accounts, and the campaign
   creators see and apply to. */

export const COMPANY_TABS = [
  { href: "/admin/brain", label: "Brain" },
  { href: "/admin/accounts", label: "Account template" },
  { href: "/admin/campaign", label: "Campaign" },
] as const;

export type CompanyTabHref = (typeof COMPANY_TABS)[number]["href"];

export function CompanyTabs({ active, right }: { active: CompanyTabHref; right?: ReactNode }) {
  return (
    <div className="mb-5 flex min-h-[46px] flex-wrap items-center gap-x-4 gap-y-3">
      <nav className="flex w-full gap-1 border border-line bg-white p-1 shadow-card rounded-pill sm:w-auto">
        {COMPANY_TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.href === active ? "page" : undefined}
            className={`flex-1 whitespace-nowrap px-2 py-2.5 text-center sm:px-[18px] text-[13.5px] font-bold sm:flex-none sm:py-2 transition-colors duration-[160ms] ease-om rounded-pill ${
              t.href === active ? "bg-blue-100 text-blue-700" : "text-slate-500 hover:bg-fill-quiet hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {right ? <div className="ml-auto flex max-w-full flex-wrap items-center gap-2.5">{right}</div> : null}
    </div>
  );
}
