"use client";

import { Briefcase, ExternalLink, RotateCcw, Send, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { inviteLead, resendLeadInvite, setLeadLost } from "@/app/ops/leads/actions";
import { Avatar, Chip, FilterChips, ListCard, ListEmpty, ListFacts, ListPage, Modal, PageHead, Pill, Select, type ChipTone } from "@/components/kit";
import type { SubscriptionPlan } from "@/lib/admin/types";

/* The company pipeline: Get started chat → call booked → invited (plan and
   budget agreed on the call) → subscribed. One row per lead; Invite opens
   the form that turns it into a company. */

export type OpsLead = {
  id: string;
  name: string | null;
  email: string | null;
  company: string | null;
  website: string | null;
  role: string | null;
  answers: Record<string, unknown> | null;
  status: "new" | "call_booked" | "invited" | "subscribed" | "lost";
  finished_at: string | null;
  call_booked_at: string | null;
  invited_at: string | null;
  subscribed_at: string | null;
  company_id: string | null;
  created_at: string;
};

const STATUS: Record<OpsLead["status"], [string, ChipTone]> = {
  new: ["New", "slate"],
  call_booked: ["Call booked", "amber"],
  invited: ["Invited", "blue"],
  subscribed: ["Subscribed", "green"],
  lost: ["Lost", "slate"],
};

const VALUES: Record<string, string> = {
  signups: "Sign ups and sales",
  audience: "A bigger audience",
  trust: "Trust in the brand",
  tiktok: "TikTok",
  instagram: "Instagram Reels",
  youtube: "YouTube Shorts",
  "1-5": "1 to 5",
  "5-10": "5 to 10",
  "10-25": "10 to 25",
  "25+": "25 or more",
  this_week: "This week",
  this_month: "Within a month",
  exploring: "Just exploring",
};

const PLANS: [SubscriptionPlan, string][] = [
  ["starter_monthly", "Starter, monthly"],
  ["starter_annual", "Starter, annual"],
  ["premium_monthly", "Premium, monthly"],
  ["premium_annual", "Premium, annual"],
  ["managed_monthly", "Done for you, monthly"],
  ["managed_annual", "Done for you, annual"],
];

const FILTERS = [
  ["open", "Open"],
  ["invited", "Invited"],
  ["subscribed", "Subscribed"],
  ["lost", "Lost"],
] as const;
type Filter = (typeof FILTERS)[number][0];

function show(v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => VALUES[String(x)] ?? String(x)).join(", ");
  return v ? (VALUES[String(v)] ?? String(v)) : "";
}

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
}

const field =
  "box-border w-full border border-line bg-white px-3.5 py-2.5 text-[14.5px] font-semibold text-ink outline-none rounded-ops-sm focus:border-blue-500";

function InviteModal({ lead, onClose }: { lead: OpsLead; onClose: () => void }) {
  const router = useRouter();
  const [plan, setPlan] = useState<SubscriptionPlan>("premium_annual");
  const [budget, setBudget] = useState("");
  const [runBy, setRunBy] = useState<"me" | "noni">("me");
  const [email, setEmail] = useState(lead.email ?? "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    setError(null);
    const dollars = Number(budget.replace(/[$,\s]/g, "") || "0");
    start(async () => {
      const r = await inviteLead({ leadId: lead.id, plan, budgetDollars: dollars, runBy, email });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      router.refresh();
      onClose();
    });
  };

  return (
    <Modal title={`Invite ${lead.company ?? "company"}`} onClose={() => (pending ? undefined : onClose())}>
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-[7px]">
          <span className="text-[12px] font-semibold text-slate-400">Plan</span>
          <Select aria-label="Plan" options={PLANS.map(([value, label]) => ({ value, label }))} value={plan} onChange={setPlan} />
        </div>
        <label className="flex flex-col gap-[7px]">
          <span className="text-[12px] font-semibold text-slate-400">Monthly creator budget ($)</span>
          <input className={field} inputMode="numeric" placeholder="0" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </label>
        <div className="flex flex-col gap-[7px]">
          <span className="text-[12px] font-semibold text-slate-400">Who runs it</span>
          <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-[#f1f4f8] p-1">
            {(
              [
                ["noni", "Noni team"],
                ["me", "They do"],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                onClick={() => setRunBy(v)}
                className={`cursor-pointer rounded-[9px] border-none px-2 py-2 text-[13px] font-bold transition-colors ${
                  runBy === v ? "bg-white text-ink shadow-[0_1px_3px_rgba(15,23,42,0.12)]" : "bg-transparent text-slate-500 hover:text-ink"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <label className="flex flex-col gap-[7px]">
          <span className="text-[12px] font-semibold text-slate-400">Send to</span>
          <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
        <div className="flex gap-2.5">
          <Pill variant="quiet" onClick={onClose} className="flex-1">
            Cancel
          </Pill>
          <Pill icon={Send} disabled={pending} onClick={submit} className="flex-1">
            {pending ? "Sending…" : "Create and invite"}
          </Pill>
        </div>
      </div>
    </Modal>
  );
}

function Row({ lead, onInvite }: { lead: OpsLead; onInvite: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [label, tone] = STATUS[lead.status];
  const a = lead.answers ?? {};
  const facts: [string, string][] = (
    [
      ["Phone", show(a.phone)],
      ["Role", lead.role ?? ""],
      ["Goal", show(a.goal)],
      ["Platforms", show(a.platforms)],
      ["Creators", show(a.creators_wanted)],
      ["Launch", show(a.launch)],
    ] as [string, string][]
  ).filter(([, v]) => v);

  const run = (fn: () => Promise<{ ok: boolean; error?: string; email?: string }>, done: string) =>
    start(async () => {
      setNote(null);
      const r = await fn();
      if (!r.ok) setNote({ ok: false, text: r.error ?? "That did not work." });
      else {
        setNote({ ok: true, text: done });
        router.refresh();
      }
    });

  const open = lead.status === "new" || lead.status === "call_booked";
  const site = lead.website ? (
    <a
      href={`https://${lead.website}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-ink no-underline hover:text-blue-600"
    >
      {lead.website.replace(/^www\./, "")} <ExternalLink size={12} className="text-slate-400" />
    </a>
  ) : null;

  return (
    <div className="border-b border-line px-5 py-4 last:border-b-0">
      <div className="flex items-center gap-3.5">
        <Avatar name={lead.company || lead.name || "?"} size={40} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2.5">
            <span className="truncate text-[15.5px] font-bold tracking-[-0.2px] text-ink">{lead.company || "No company yet"}</span>
            <Chip tone={tone}>{lead.status === "call_booked" && lead.call_booked_at ? `${label} ${when(lead.call_booked_at)}` : label}</Chip>
          </span>
          <span className="mt-0.5 block truncate text-[13px] font-semibold text-slate-400">
            {[lead.name, lead.email, when(lead.created_at)].filter(Boolean).join(" · ")}
            {!lead.finished_at && lead.status === "new" ? " · stopped partway" : ""}
          </span>
        </span>
        {note ? <span className={`text-[13px] font-semibold ${note.ok ? "text-green" : "text-danger"}`}>{note.text}</span> : null}
        {lead.company_id ? (
          <Link href={`/ops/companies/${lead.company_id}`} className="text-[13px] font-bold text-blue-600 no-underline">
            Open company
          </Link>
        ) : null}
        {open ? (
          <>
            <Pill size="sm" variant="ghost" icon={X} disabled={pending} onClick={() => run(() => setLeadLost(lead.id, true), "Marked lost.")}>
              Lost
            </Pill>
            <Pill size="sm" icon={Send} onClick={onInvite}>
              Invite
            </Pill>
          </>
        ) : null}
        {lead.status === "invited" ? (
          <Pill size="sm" variant="tint" icon={RotateCcw} disabled={pending} onClick={() => run(() => resendLeadInvite(lead.id), "Sent again.")}>
            {pending ? "Sending…" : "Resend"}
          </Pill>
        ) : null}
        {lead.status === "lost" ? (
          <Pill size="sm" variant="tint" icon={RotateCcw} disabled={pending} onClick={() => run(() => setLeadLost(lead.id, false), "Reopened.")}>
            Reopen
          </Pill>
        ) : null}
      </div>
      <ListFacts className="ml-[54px] mt-3.5" facts={site ? [...facts, ["Website", site] as const] : facts} />
    </div>
  );
}

export function LeadsView({ leads }: { leads: OpsLead[] }) {
  const [filter, setFilter] = useState<Filter>("open");
  const [inviting, setInviting] = useState<OpsLead | null>(null);
  const shown = leads.filter((l) =>
    filter === "open" ? l.status === "new" || l.status === "call_booked" : l.status === filter,
  );
  const count = (f: Filter) =>
    leads.filter((l) => (f === "open" ? l.status === "new" || l.status === "call_booked" : l.status === f)).length;

  return (
    <ListPage>
      <PageHead title="Leads" />
      <FilterChips filters={FILTERS} active={filter} count={count} onSelect={setFilter} />
      <ListCard>
        {shown.length === 0 ? <ListEmpty icon={Briefcase}>No leads here</ListEmpty> : null}
        {shown.map((l) => (
          <Row key={l.id} lead={l} onInvite={() => setInviting(l)} />
        ))}
      </ListCard>
      {inviting ? <InviteModal lead={inviting} onClose={() => setInviting(null)} /> : null}
    </ListPage>
  );
}
