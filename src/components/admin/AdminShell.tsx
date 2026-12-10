"use client";

import {
  ChartColumn,
  AtSign,
  CircleUserRound,
  Clapperboard,
  FileSignature,
  House,
  Images,
  Megaphone,
  Menu,
  Radar,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type ReactNode } from "react";

import { AccountSwitcher, PLATFORM_WORKSPACE } from "@/components/AccountSwitcher";
import { PlanBanner, type PlanBannerKind } from "@/components/admin/billing/PlanNotice";
import { CompanyPill, CompanyProvider } from "@/components/CompanySwitcher";
import { NotificationsBell } from "@/components/NotificationsBell";
import { ViewFlagsPill } from "@/components/ViewFlagsPill";
import type { CompanySummary } from "@/lib/company-summary";
import { CommandSearch, type CommandItem } from "@/components/kit";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  tour: string;
  /** Other pages under this item: it stays lit on them. */
  also?: string[];
}

/* Pages reached through a tab, not the sidebar. Search still jumps to them. */
const TAB_PAGES: ReadonlyArray<{ href: string; label: string; icon: LucideIcon; find: string }> = [
  { href: "/admin/brain", label: "Company Brain", icon: Sparkles, find: "sells for hook does logo website what noni knows" },
  {
    href: "/admin/accounts",
    label: "Account template",
    icon: AtSign,
    find: "bio username usernames handle name names link in bio profile screenshot example account template tiktok instagram",
  },
  {
    href: "/admin/campaign",
    label: "Campaign",
    icon: Megaphone,
    find: "marketplace listing pay rates pricing price per video slideshow views cap posts a day creators wanted spots age who you want agreement contract links apply",
  },
];

const NAV_SECTIONS: ReadonlyArray<{ label: string; items: NavItem[] }> = [
  {
    label: "Workspace",
    items: [
      { href: "/admin", label: "Onboarding", icon: House, tour: "nav-onboarding" },
      { href: "/admin/analytics", label: "Analytics", icon: ChartColumn, tour: "nav-analytics" },
      { href: "/admin/team", label: "Team", icon: Users, tour: "nav-team" },
      { href: "/admin/contracts", label: "Contracts", icon: FileSignature, tour: "nav-contracts" },
      { href: "/admin/posts", label: "Posts", icon: Images, tour: "nav-posts" },
      { href: "/admin/scout", label: "Scout", icon: Radar, tour: "nav-scout" },
    ],
  },
  {
    label: "Company",
    items: [
      { href: "/admin/brain", label: "Company", icon: Sparkles, tour: "nav-brain", also: ["/admin/accounts", "/admin/campaign"] },
      { href: "/admin/media", label: "Media", icon: Clapperboard, tour: "nav-media" },
      { href: "/admin/billing", label: "Settings", icon: Settings, tour: "nav-billing" },
    ],
  },
];

/* ⌘K reaches every page and team member. Person hits open the member's
   profile page. */
export interface AdminSearchPerson {
  id: string;
  name: string;
  role: string;
  status: string;
}

interface AdminSearchEntry extends CommandItem {
  href: string;
}

function SideItem({
  item,
  active,
  badge,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  badge?: number;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      data-tour={item.tour}
      onClick={onNavigate}
      className={`group/nav flex w-full items-center gap-[11px] px-[11px] py-[9px] text-[13.5px] font-bold transition-[background-color,color,scale] duration-[160ms] ease-om rounded-[11px] active:scale-[0.97] ${
        active
          ? "bg-blue-100 text-blue-700"
          : "text-slate-500 hover:bg-fill-quiet hover:text-ink"
      }`}
    >
      <Icon
        size={17}
        className={`transition-transform duration-200 ease-om group-hover/nav:scale-110 ${
          active ? "text-blue-700" : "text-slate-400"
        }`}
      />
      <span className="flex-1 whitespace-nowrap">{item.label}</span>
      {badge ? (
        <span
          className={`px-2 py-0.5 text-[11px] font-extrabold text-blue-700 rounded-pill ${
            active ? "bg-white" : "bg-blue-100"
          }`}
        >
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

export function AdminShell({
  children,
  companyName,
  name,
  people,
  setupRemaining,
  setupComplete,
  dualRole = false,
  platform = false,
  companies = [],
  planBanner = null,
}: {
  children: ReactNode;
  companyName: string;
  name?: string | null;
  people: AdminSearchPerson[];
  /** Setup steps left; badge on the Onboarding nav item. */
  setupRemaining: number;
  /** True retires the Onboarding tab from nav and search. */
  setupComplete: boolean;
  /** Admin who is also a campaign manager: offer version cards. */
  dualRole?: boolean;
  /** The Noni platform account running this company: offer the way back. */
  platform?: boolean;
  /** Every membership; the switcher shows when there is more than one. */
  companies?: CompanySummary[];
  /** No plan (paywall) or a failed renewal; hidden on Settings itself. */
  planBanner?: PlanBannerKind | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const searchIndex = useMemo<AdminSearchEntry[]>(
    () => [
      ...NAV_SECTIONS.flatMap((section) =>
        section.items
          /* An item with tabs is found through its tabs, below. */
          .filter((it) => !it.also && (it.label !== "Onboarding" || !setupComplete))
          .map(
            (it): AdminSearchEntry => ({
              id: "nav-" + it.href,
              section: "Go to",
              icon: it.icon,
              title: it.label,
              meta: section.label,
              href: it.href,
            }),
          ),
      ),
      ...TAB_PAGES.map(
        (t): AdminSearchEntry => ({
          id: "nav-" + t.href,
          section: "Go to",
          icon: t.icon,
          title: t.label,
          meta: "Company",
          keywords: t.find,
          href: t.href,
        }),
      ),
      ...people.map(
        (p): AdminSearchEntry => ({
          id: "pe-" + p.id,
          section: "Team",
          icon: CircleUserRound,
          title: p.name,
          meta: `${p.role} · ${p.status}`,
          href: `/admin/team/${p.id}`,
        }),
      ),
    ],
    [people, setupComplete],
  );

  const onSearchSelect = useCallback(
    (item: AdminSearchEntry) => router.push(item.href),
    [router],
  );

  const sidebar = (
    <>
      <div className="flex items-center gap-[9px] px-[9px]">
        <Image src="/brand/noni-logo.svg" alt="" width={30} height={30} />
        <span className="text-[20px] font-bold tracking-[-0.6px] text-ink">
          noni
        </span>
      </div>
      <div className="mb-1.5 mt-[18px] flex items-center gap-[9px] bg-fill-quiet px-[11px] py-2.5 rounded-ops-sm">
        <span className="h-[7px] w-[7px] shrink-0 bg-blue-500 rounded-pill" />
        <span className="flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-bold text-ink">
          {companyName}
        </span>
      </div>
      <nav className="scrollbar-none flex flex-1 flex-col gap-5 overflow-y-auto pt-3.5">
        {NAV_SECTIONS.map((section) => {
          const items = section.items.filter(
            (it) => it.label !== "Onboarding" || !setupComplete,
          );
          return (
            <div key={section.label} className="flex flex-col gap-0.5">
              <span className="px-[11px] pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.9px] text-slate-400">
                {section.label}
              </span>
              {items.map((it) => (
                <SideItem
                  key={it.href}
                  item={it}
                  active={
                    it.href === "/admin"
                      ? pathname === "/admin"
                      : pathname.startsWith(it.href) || (it.also ?? []).some((h) => pathname.startsWith(h))
                  }
                  badge={
                    it.label === "Onboarding" && setupRemaining > 0
                      ? setupRemaining
                      : undefined
                  }
                  onNavigate={() => setDrawerOpen(false)}
                />
              ))}
            </div>
          );
        })}
      </nav>
      <div className="mt-3 border-t border-line">
        <AccountSwitcher
          name={name ?? "Admin"}
          subtitle="Company admin"
          modes={dualRole ? { active: "admin" } : undefined}
          workspaces={platform ? [PLATFORM_WORKSPACE] : undefined}
        />
      </div>
    </>
  );

  return (
    <CompanyProvider initial={companies}>
      <div className="flex h-dvh overflow-hidden bg-ground text-ink font-ops">
        <aside className="hidden w-[236px] shrink-0 flex-col border-r border-line bg-white px-3.5 pb-3.5 pt-[22px] md:flex">
          {sidebar}
        </aside>

        {drawerOpen ? (
          <div className="fixed inset-0 z-50 md:hidden">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setDrawerOpen(false)}
              className="absolute inset-0 cursor-pointer border-none bg-ink/30 animate-om-fade"
            />
            <aside className="absolute bottom-0 left-0 top-0 flex w-[280px] max-w-[85vw] flex-col bg-white px-3.5 pb-3.5 pt-[22px] shadow-xl animate-om-rise">
              {sidebar}
            </aside>
          </div>
        ) : null}

        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-2.5 px-4 pt-4 md:px-11">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-line bg-white rounded-[13px] md:hidden"
            >
              <Menu size={18} className="text-slate-500" />
            </button>
            <CompanyPill />
            <div className="flex min-w-0 flex-1 justify-end md:justify-center">
              <div data-tour="search" className="flex justify-end md:w-full md:max-w-[560px] md:justify-center">
                <CommandSearch index={searchIndex} onSelect={onSearchSelect} />
              </div>
            </div>
            <ViewFlagsPill />
            <NotificationsBell />
          </div>
          <div className="page-scroll scrollbar-none flex-1 overflow-y-auto overflow-x-hidden">
            <div
              key={pathname}
              className="mx-auto w-full max-w-[1100px] px-4 pb-10 pt-5 animate-om-rise md:px-11 md:pb-[72px] md:pt-[30px]"
            >
              {planBanner &&
              !pathname.startsWith("/admin/billing") &&
              !(planBanner === "paywall" && pathname === "/admin") ? (
                <PlanBanner kind={planBanner} />
              ) : null}
              {children}
            </div>
          </div>
        </main>
      </div>
    </CompanyProvider>
  );
}
