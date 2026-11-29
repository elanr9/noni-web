"use client";

import {
  ArrowRight,
  Check,
  ChevronsUpDown,
  LogOut,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import { RestartOnboardingButton } from "@/components/RestartOnboardingButton";
import { isOnboardingTester } from "@/lib/onboarding-tester";
import { useCallback, useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/kit/Avatar";
import { UseTheApp } from "@/components/UseTheApp";
import {
  listSwitchableAccounts,
  rememberCurrentAccount,
  removeStoredAccount,
  roleLabel,
  switchToAccount,
  type StoredAccount,
} from "@/lib/accounts";
import { createClient } from "@/lib/supabase/client";

export type DashboardMode = "admin" | "manager";

/* Another place this same account works: the ops console for the Noni
   platform account, or a company it has joined. A companyId is made the
   active company before the dashboard opens. */
export type Workspace = {
  title: string;
  subtitle?: string;
  href: string;
  companyId?: string;
};

export const PLATFORM_WORKSPACE: Workspace = {
  title: "Noni platform",
  subtitle: "Ops console",
  href: "/ops",
};

const MODE_CARDS: Array<{
  mode: DashboardMode;
  title: string;
  icon: typeof ShieldCheck;
  href: string;
}> = [
  { mode: "admin", title: "Company admin", icon: ShieldCheck, href: "/admin" },
  { mode: "manager", title: "Campaign manager", icon: Users, href: "/manager" },
];

/* Sidebar footer for every web shell (ops, admin, manager): shows who is
   signed in and opens a popover to swap between remembered admin and
   campaign manager accounts, add another one, or sign out. Accounts that
   only create never appear; they live in the iOS app. When the signed-in
   account is a company admin who also runs campaigns (modes set), a This
   account section switches between the admin and campaign manager
   versions, mirroring the mobile switcher sheet. */
export function AccountSwitcher({
  name,
  subtitle,
  modes,
  workspaces,
}: {
  name: string;
  subtitle: string;
  modes?: { active: DashboardMode };
  workspaces?: Workspace[];
}) {
  const [open, setOpen] = useState(false);
  const [accounts, setAccounts] = useState<StoredAccount[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* A phone asking for the campaign manager version is sent to the app. */
  const [useApp, setUseApp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    const supabase = createClient();
    /* Seed or freshen the store with the live session before listing. */
    const current = await rememberCurrentAccount(supabase);
    setCurrentId(current?.userId ?? null);
    setAccounts(listSwitchableAccounts());
  }, []);

  function toggleOpen() {
    const next = !open;
    setOpen(next);
    setUseApp(false);
    if (next) void refresh();
  }

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function onSwitch(account: StoredAccount) {
    if (account.userId === currentId) {
      setOpen(false);
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createClient();
    try {
      await switchToAccount(supabase, account.userId);
      /* /dash routes by that account's seats as they are now, not by what
         was remembered when it was saved. */
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/dash");
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Could not switch accounts.");
      setAccounts(listSwitchableAccounts());
    }
  }

  async function onOpenWorkspace(workspace: Workspace) {
    setBusy(true);
    setError(null);
    if (workspace.companyId) {
      const { error: switchError } = await createClient().rpc("set_active_company", {
        p_company_id: workspace.companyId,
      });
      if (switchError) {
        setBusy(false);
        setError("Could not open that company. Try again.");
        return;
      }
    }
    window.location.assign(workspace.href);
  }

  async function onAddAccount() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    await rememberCurrentAccount(supabase);
    const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
          "/dash",
        )}&add=1`,
        skipBrowserRedirect: true,
      },
    });
    if (oauthError || !data.url) {
      setBusy(false);
      setError(oauthError?.message ?? "Could not open Google sign-in.");
      return;
    }
    window.location.assign(data.url);
  }

  async function onSignOut() {
    setBusy(true);
    const supabase = createClient();
    if (currentId) removeStoredAccount(currentId);
    /* This browser only: the default scope would also end the same person's
       session in the mobile app. */
    await supabase.auth.signOut({ scope: "local" });
    window.location.assign("/login");
  }

  return (
    <div ref={rootRef} className="relative">
      {open ? (
        <div className="absolute bottom-full left-0 right-0 z-50 mb-2 rounded-[16px] border border-line bg-white p-2 shadow-lg animate-om-fade">
          {useApp ? (
            <div className="px-3 pb-3 pt-5">
              <UseTheApp />
              <button
                type="button"
                onClick={() => setUseApp(false)}
                className="mt-4 w-full cursor-pointer border-none bg-transparent p-0 text-[12.5px] font-bold text-slate-400"
              >
                Back
              </button>
            </div>
          ) : (
          <>
          {modes ? (
            <div className="mb-1.5 border-b border-line pb-1.5">
              <span className="block px-2.5 pb-1.5 pt-1 text-[11px] font-extrabold uppercase tracking-[0.9px] text-slate-400">
                This account
              </span>
              <div className="flex flex-col gap-0.5">
                {MODE_CARDS.map((card) => {
                  const active = card.mode === modes.active;
                  const Icon = card.icon;
                  return (
                    <a
                      key={card.mode}
                      href={active ? undefined : card.href}
                      aria-current={active ? "true" : undefined}
                      onClick={
                        active
                          ? () => setOpen(false)
                          : card.mode === "manager"
                            ? (e) => {
                                if (!window.matchMedia("(max-width: 767px)").matches) return;
                                e.preventDefault();
                                setUseApp(true);
                              }
                            : undefined
                      }
                      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-[11px] px-2.5 py-2 text-left no-underline transition-colors duration-[160ms] ease-om ${
                        active ? "bg-blue-100" : "hover:bg-fill-quiet"
                      }`}
                    >
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill bg-white shadow-sm">
                        <Icon
                          size={14}
                          className={active ? "text-blue-700" : "text-slate-500"}
                        />
                      </span>
                      <span className="min-w-0 flex-1 text-[12.5px] font-bold text-ink">
                        {card.title}
                      </span>
                      {active ? (
                        <span className="rounded-pill bg-white px-2 py-0.5 text-[10.5px] font-extrabold text-blue-700">
                          Using
                        </span>
                      ) : (
                        <ArrowRight size={14} className="shrink-0 text-slate-400" />
                      )}
                    </a>
                  );
                })}
              </div>
            </div>
          ) : null}
          {workspaces && workspaces.length > 0 ? (
            <div className="mb-1.5 border-b border-line pb-1.5">
              <span className="block px-2.5 pb-1.5 pt-1 text-[11px] font-extrabold uppercase tracking-[0.9px] text-slate-400">
                Also yours
              </span>
              <div className="flex flex-col gap-0.5">
                {workspaces.map((workspace) => (
                  <button
                    key={workspace.href + (workspace.companyId ?? "")}
                    type="button"
                    disabled={busy}
                    onClick={() => void onOpenWorkspace(workspace)}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-[11px] border-none bg-transparent px-2.5 py-2 text-left transition-colors duration-[160ms] ease-om hover:bg-fill-quiet disabled:opacity-50"
                  >
                    <Avatar name={workspace.title} size={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px] font-bold text-ink">
                        {workspace.title}
                      </span>
                      {workspace.subtitle ? (
                        <span className="block overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-semibold text-slate-400">
                          {workspace.subtitle}
                        </span>
                      ) : null}
                    </span>
                    <ArrowRight size={14} className="shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <span className="block px-2.5 pb-1.5 pt-1 text-[11px] font-extrabold uppercase tracking-[0.9px] text-slate-400">
            Accounts
          </span>
          <div className="flex flex-col gap-0.5">
            {accounts.map((account) => {
              const active = account.userId === currentId;
              return (
                <button
                  key={account.userId}
                  type="button"
                  disabled={busy}
                  onClick={() => void onSwitch(account)}
                  className={`flex w-full cursor-pointer items-center gap-2.5 rounded-[11px] border-none px-2.5 py-2 text-left transition-colors duration-[160ms] ease-om disabled:opacity-50 ${
                    active ? "bg-blue-100" : "bg-transparent hover:bg-fill-quiet"
                  }`}
                >
                  <Avatar
                    name={account.fullName ?? account.email ?? "Account"}
                    size={28}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px] font-bold text-ink">
                      {account.fullName ?? account.email ?? "Account"}
                    </span>
                    <span className="block overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-semibold text-slate-400">
                      {roleLabel(account.role)}
                      {account.email ? ` · ${account.email}` : ""}
                    </span>
                  </span>
                  {active ? (
                    <Check size={15} className="shrink-0 text-blue-700" />
                  ) : null}
                </button>
              );
            })}
          </div>
          {error ? (
            <p className="mx-1 mt-1.5 rounded-[9px] bg-red-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-red-600">
              {error}
            </p>
          ) : null}
          <div className="mt-1.5 flex flex-col gap-0.5 border-t border-line pt-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void onAddAccount()}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-[11px] border-none bg-transparent px-2.5 py-2 text-left text-[12.5px] font-bold text-ink hover:bg-fill-quiet disabled:opacity-50"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill bg-fill-quiet">
                <Plus size={14} className="text-slate-500" />
              </span>
              Add account
            </button>
            {isOnboardingTester(accounts.find((a) => a.userId === currentId)?.email) ? (
              <RestartOnboardingButton />
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={() => void onSignOut()}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-[11px] border-none bg-transparent px-2.5 py-2 text-left text-[12.5px] font-bold text-slate-500 hover:bg-fill-quiet disabled:opacity-50"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill bg-fill-quiet">
                <LogOut size={14} className="text-slate-500" />
              </span>
              Sign out
            </button>
          </div>
          </>
          )}
        </div>
      ) : null}

      <button
        type="button"
        aria-label="Switch account"
        aria-expanded={open}
        onClick={toggleOpen}
        className="flex w-full cursor-pointer items-center gap-2.5 border-none bg-transparent px-[9px] pt-3 text-left"
      >
        <Avatar name={name} size={32} />
        <span className="min-w-0 flex-1">
          <span className="block overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-bold text-ink">
            {name}
          </span>
          <span className="block text-[11.5px] font-semibold text-slate-400">
            {subtitle}
          </span>
        </span>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-pill hover:bg-fill-quiet">
          <ChevronsUpDown size={15} className="text-slate-400" />
        </span>
      </button>
    </div>
  );
}
