"use client";

import { Briefcase, FileText, Flag, Inbox, Radar,
  CircleUserRound,
  Clapperboard,
  Gauge,
  LayoutGrid,
  Menu,
  MessageCircle,
  Receipt,
  Send,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { AccountSwitcher, type Workspace } from "@/components/AccountSwitcher";
import { CommandSearch, type CommandItem } from "@/components/kit";
import type { Company, Invite, Person } from "@/lib/ops/types";
import { createClient } from "@/lib/supabase/client";

const NAV = [
  { href: "/ops", label: "Overview", icon: Gauge },
  { href: "/ops/creators", label: "Creators", icon: Clapperboard },
  { href: "/ops/leads", label: "Leads", icon: Briefcase },
  { href: "/ops/companies", label: "Companies", icon: LayoutGrid },
  { href: "/ops/invoices", label: "Invoices", icon: Receipt },
  { href: "/ops/tax", label: "1099s", icon: FileText },
  { href: "/ops/scout", label: "Scout", icon: Radar },
  { href: "/ops/users", label: "Users", icon: Users },
  { href: "/ops/messages", label: "Messages", icon: MessageCircle },
  { href: "/ops/applications", label: "Applications", icon: Inbox },
  { href: "/ops/invites", label: "Invites", icon: Send },
  { href: "/ops/reports", label: "Reports", icon: Flag },
] as const;

/* ── ⌘K search wiring ──────────────────────────────────────────────────
   The shell owns the command bar. Pages hook in through useOpsShell():
   - setSearchIndex(entries | null): replace the searchable index (Agent F
     swaps in real data; null restores the mock-data default).
   - setOnSelectUser(handler | null): register what happens when a person
     result is chosen (Agent E opens the profile modal here).
   - openUserProfile(person): invoke the registered handler directly. */

export interface OpsSearchEntry extends CommandItem {
  action:
    | { type: "navigate"; href: string }
    | { type: "user"; person: Person };
}

export interface OpsShellContextValue {
  setSearchIndex: (entries: OpsSearchEntry[] | null) => void;
  setOnSelectUser: (handler: ((person: Person) => void) | null) => void;
  openUserProfile: (person: Person) => void;
}

const OpsShellContext = createContext<OpsShellContextValue | null>(null);

export function useOpsShell(): OpsShellContextValue {
  const ctx = useContext(OpsShellContext);
  if (!ctx) throw new Error("useOpsShell must be used inside OpsShell");
  return ctx;
}

export interface OpsSearchData {
  companies: Company[];
  people: Person[];
  invites: Invite[];
}

function buildDefaultIndex(data: OpsSearchData): OpsSearchEntry[] {
  const names = new Map(data.companies.map((c) => [c.id, c.name]));
  return [
    ...NAV.map(
      (it): OpsSearchEntry => ({
        id: "nav-" + it.href,
        section: "Go to",
        icon: it.icon,
        title: it.label,
        meta: "Platform",
        action: { type: "navigate", href: it.href },
      }),
    ),
    ...data.companies
      .filter((c) => c.status === "Active")
      .map(
        (c): OpsSearchEntry => ({
          id: "co-" + c.id,
          section: "Companies",
          icon: LayoutGrid,
          title: c.name,
          meta: `${c.admin.email} · ${c.status}`,
          action: { type: "navigate", href: `/ops/companies/${c.id}` },
        }),
      ),
    ...data.people.map(
      (p): OpsSearchEntry => ({
        id: `pe-${p.id}-${p.company}`,
        section: "Users",
        icon: CircleUserRound,
        title: p.name,
        meta: `${names.get(p.company) ?? ""} · ${p.role}`,
        action: { type: "user", person: p },
      }),
    ),
    ...data.invites.map(
      (iv): OpsSearchEntry => ({
        id: "in-" + iv.id,
        section: "Invites",
        icon: Send,
        title: iv.email,
        meta: `${iv.company} · ${iv.status}`,
        action: { type: "navigate", href: "/ops/invites" },
      }),
    ),
  ];
}

function SideItem({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: typeof Gauge;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex w-full items-center gap-[11px] px-[11px] py-[9px] text-[13.5px] font-bold transition-colors duration-[160ms] ease-om rounded-[11px] ${
        active
          ? "bg-blue-100 text-blue-700"
          : "text-slate-500 hover:bg-fill-quiet"
      }`}
    >
      <Icon size={17} className={active ? "text-blue-700" : "text-slate-400"} />
      <span className="flex-1 whitespace-nowrap">{label}</span>
    </Link>
  );
}

export function OpsShell({
  children,
  userId,
  name,
  workspaces,
  searchData,
}: {
  children: ReactNode;
  /** The Noni account this screen was drawn for. Left out by the internal
      previews, which have no session to watch. */
  userId?: string;
  name?: string | null;
  /** Companies this platform account also runs or manages. */
  workspaces?: Workspace[];
  searchData: OpsSearchData;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [indexOverride, setIndexOverride] = useState<OpsSearchEntry[] | null>(null);
  const userHandlerRef = useRef<((person: Person) => void) | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  /* One browser holds one session. When another account signs in here from
     another tab (an invite link opened to test it), this screen is stale and
     every action on it is refused: reload, and the layout says who is in. */
  useEffect(() => {
    if (!userId) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await createClient().auth.getSession();
      if (data.session?.user.id !== userId) window.location.reload();
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [userId]);

  const openUserProfile = useCallback(
    (person: Person) => {
      if (userHandlerRef.current) userHandlerRef.current(person);
      else router.push("/ops/users");
    },
    [router],
  );

  const contextValue = useMemo<OpsShellContextValue>(
    () => ({
      setSearchIndex: setIndexOverride,
      setOnSelectUser: (handler) => {
        userHandlerRef.current = handler;
      },
      openUserProfile,
    }),
    [openUserProfile],
  );

  const defaultIndex = useMemo(() => buildDefaultIndex(searchData), [searchData]);
  const searchIndex = indexOverride ?? defaultIndex;

  const onSearchSelect = useCallback(
    (item: OpsSearchEntry) => {
      if (item.action.type === "navigate") router.push(item.action.href);
      else openUserProfile(item.action.person);
    },
    [router, openUserProfile],
  );

  /* The side rail on a laptop; a drawer behind the menu button on a phone. */
  const sidebar = (
    <>
          <div className="flex items-center gap-[9px] px-[9px]">
            <Image src="/brand/noni-logo.svg" alt="" width={30} height={30} />
            <span className="text-[20px] font-bold tracking-[-0.6px] text-ink">
              noni
            </span>
          </div>
          <nav className="scrollbar-none flex flex-1 flex-col gap-0.5 overflow-y-auto pt-3.5">
            <span className="px-[11px] pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.9px] text-slate-400">
              Platform
            </span>
            {NAV.map((it) => (
              <SideItem
                key={it.href}
                href={it.href}
                label={it.label}
                icon={it.icon}
                active={
                  it.href === "/ops"
                    ? pathname === "/ops"
                    : pathname.startsWith(it.href)
                }
              />
            ))}
          </nav>
          <div className="mt-3 border-t border-line">
            <AccountSwitcher
              name={name ?? "Noni ops"}
              subtitle="Noni admin"
              workspaces={workspaces}
            />
          </div>
    </>
  );

  return (
    <OpsShellContext.Provider value={contextValue}>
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
            <aside
              /* Following a link in the drawer closes it. */
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a")) setDrawerOpen(false);
              }}
              className="absolute bottom-0 left-0 top-0 flex w-[280px] max-w-[85vw] flex-col bg-white px-3.5 pb-3.5 pt-[22px] shadow-xl"
            >
              {sidebar}
            </aside>
          </div>
        ) : null}
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-2.5 px-4 pt-4 md:justify-center md:px-11">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-line bg-white rounded-[13px] md:hidden"
            >
              <Menu size={18} className="text-slate-500" />
            </button>
            <div className="flex min-w-0 flex-1 justify-end md:flex-none md:justify-center">
              <CommandSearch index={searchIndex} onSelect={onSearchSelect} />
            </div>
          </div>
          <div className="page-scroll scrollbar-none flex-1 overflow-y-auto overflow-x-hidden">
            <div
              key={pathname}
              className="mx-auto w-full max-w-[1100px] px-4 pb-10 pt-5 animate-om-rise md:px-11 md:pb-[72px] md:pt-[30px]"
            >
              {children}
            </div>
          </div>
        </main>
      </div>
    </OpsShellContext.Provider>
  );
}
