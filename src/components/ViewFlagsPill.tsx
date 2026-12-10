"use client";

/* Fake view flags, in the header beside the bell. Shows only while the
   active company has a post whose views look bought. Opens the numbers the
   server saw (views against likes, comments and shares), the post on its
   platform, and the call: real or fake. A link from the bell or an email
   (?views=<flag id>) opens that flag. */

import { ChevronLeft, ChevronRight, ExternalLink, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useCompanies } from "@/components/CompanySwitcher";
import { Avatar, Modal, Pill } from "@/components/kit";
import { createClient } from "@/lib/supabase/client";
import {
  compactViews,
  flagReason,
  flagSpan,
  toViewFlags,
  VIEW_FLAG_EVENT,
  type ViewFlag,
} from "@/lib/view-flags";

type Rpc = (
  fn: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

function Figure({ value, label, hot }: { value: string; label: string; hot?: boolean }) {
  return (
    <div className={`min-w-0 flex-1 px-4 py-3.5 rounded-[16px] ${hot ? "bg-danger-soft" : "bg-fill-quiet"}`}>
      <div className={`text-[34px] font-extrabold leading-[40px] tracking-[-1px] tabular-nums ${hot ? "text-danger" : "text-ink"}`}>
        {value}
      </div>
      <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-semibold text-slate-500">
        {label}
      </div>
    </div>
  );
}

export function ViewFlagsPill() {
  const supabase = useMemo(() => createClient(), []);
  /* These functions are newer than the generated types. */
  const rpc = useMemo(() => supabase.rpc.bind(supabase) as unknown as Rpc, [supabase]);
  const { active } = useCompanies();
  const companyId = active?.company_id ?? null;
  const [flags, setFlags] = useState<ViewFlag[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"real" | "fake" | null>(null);
  const [failed, setFailed] = useState(false);

  const refetch = useCallback(async () => {
    if (!companyId) return;
    const { data, error } = await rpc("view_flags_feed", { p_company: companyId, p_open_only: true });
    if (!error) setFlags(toViewFlags(data));
  }, [rpc, companyId]);

  useEffect(() => {
    void Promise.resolve().then(refetch);
    /* A flag arrives with its notification; another manager settling one
       bumps company_activity. */
    const channel = supabase
      .channel(`view-flags-${companyId ?? "none"}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, () => void refetch())
      .on("postgres_changes", { event: "*", schema: "public", table: "company_activity" }, () => void refetch())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, companyId, refetch]);

  /* ?views=<id> from an email or a company switch, and the bell on this page. */
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("views");
    if (asked) void Promise.resolve().then(() => setOpenId(asked));
    const onAsk = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id === "string") {
        setOpenId(id);
        void refetch();
      }
    };
    window.addEventListener(VIEW_FLAG_EVENT, onAsk);
    return () => window.removeEventListener(VIEW_FLAG_EVENT, onAsk);
  }, [refetch]);

  const index = openId ? flags.findIndex((f) => f.id === openId) : -1;
  const flag = index >= 0 ? flags[index] : null;

  const close = useCallback(() => {
    setOpenId(null);
    setFailed(false);
  }, []);

  const settle = async (status: "real" | "fake") => {
    if (!flag || busy) return;
    setBusy(status);
    setFailed(false);
    const { error } = await rpc("resolve_view_flag", { p_flag: flag.id, p_status: status });
    setBusy(null);
    if (error) {
      setFailed(true);
      return;
    }
    const rest = flags.filter((f) => f.id !== flag.id);
    setFlags(rest);
    /* The next flag takes its place; the dialog closes after the last. */
    setOpenId(rest[Math.min(index, rest.length - 1)]?.id ?? null);
  };

  if (flags.length === 0) return null;
  const reason = flag ? flagReason(flag) : null;
  const platform = flag?.platform === "instagram" ? "Instagram" : flag?.platform === "tiktok" ? "TikTok" : null;

  return (
    <>
      <button
        type="button"
        aria-label={`Check views, ${flags.length} ${flags.length === 1 ? "post" : "posts"}`}
        onClick={() => setOpenId(flags[0].id)}
        className="inline-flex h-[38px] shrink-0 cursor-pointer items-center gap-1.5 border-none bg-danger-soft px-3 text-[13.5px] font-bold text-danger rounded-pill transition-[filter] duration-[160ms] ease-om hover:brightness-95"
      >
        <TriangleAlert size={16} />
        <span className="max-md:hidden">Check views</span>
        <span className="tabular-nums">{flags.length}</span>
      </button>
      {flag ? (
        <Modal title="Check views" onClose={close} width={440}>
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center gap-3">
              <Avatar name={flag.creator_name} size={44} />
              <div className="min-w-0 flex-1">
                <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[16px] font-bold tracking-[-0.2px] text-ink">
                  {flag.creator_name}
                </div>
                {flag.post_title ? (
                  <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-medium text-slate-500">
                    {flag.post_title}
                  </div>
                ) : null}
              </div>
              {flags.length > 1 ? (
                <div className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-slate-500">
                  <button
                    type="button"
                    aria-label="Previous post"
                    disabled={index === 0}
                    onClick={() => setOpenId(flags[index - 1].id)}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border-none bg-fill-quiet rounded-pill disabled:cursor-default disabled:opacity-35"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="tabular-nums">
                    {index + 1} of {flags.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next post"
                    disabled={index === flags.length - 1}
                    onClick={() => setOpenId(flags[index + 1].id)}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border-none bg-fill-quiet rounded-pill disabled:cursor-default disabled:opacity-35"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              ) : null}
            </div>
            <div className="flex gap-2">
              <Figure hot value={compactViews(flag.gained)} label={`Views in ${flagSpan(flag.window_hours)}`} />
              <Figure value={compactViews(flag.engaged)} label="Likes, comments, shares" />
            </div>
            {reason ? <div className="text-[14.5px] font-semibold text-ink">{reason}</div> : null}
            {flag.post_url ? (
              <a
                href={flag.post_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-[7px] bg-blue-100 px-[22px] py-3 text-[14.5px] font-bold text-blue-700 no-underline rounded-pill transition-[filter] duration-[160ms] ease-om hover:brightness-95"
              >
                <ExternalLink size={16} />
                {platform ? `Open on ${platform}` : "Open post"}
              </a>
            ) : null}
            {failed ? <div className="text-[13px] font-semibold text-danger">Could not save. Try again.</div> : null}
            <div className="flex gap-2">
              <Pill variant="quiet" className="flex-1" loading={busy === "fake"} disabled={busy === "real"} onClick={() => void settle("fake")}>
                Mark fake
              </Pill>
              <Pill className="flex-1" loading={busy === "real"} disabled={busy === "fake"} onClick={() => void settle("real")}>
                Mark real
              </Pill>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
