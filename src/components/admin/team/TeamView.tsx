"use client";

import { ChevronRight, Clock, Flame, Plus, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { resendTeamInvite, sendTeamInvite } from "@/app/admin/team/actions";
import { PlanBlockMessage } from "@/components/admin/billing/PlanNotice";
import { ResendInvite } from "@/components/admin/team/ResendInvite";
import { Avatar, Card, Chip, Field, Label, Modal, PageHead, Pill, Tabs } from "@/components/kit";
import { GroupLinkPane } from "@/components/manager/creators/GroupLinkPane";
import { warmingLeft } from "@/lib/manager/warming-format";
import type { Member, MemberRole } from "@/lib/admin/types";

/* Team tab (TeamPage in AdminSetupTabs.jsx): Campaign managers + Creators
   cards with counts, invite modal with a role-aware success state, and
   member rows that open the full profile page at /admin/team/[memberId]. */

function InviteModal({
  role,
  companyId,
  onClose,
}: {
  role: MemberRole;
  companyId: string;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; upgrade: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const roleLabel = role === "Campaign manager" ? "campaign manager" : "creator";
  const [mode, setMode] = useState<"Email" | "Group link">("Email");

  const send = () => {
    if (!name.trim() || !email.trim() || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await sendTeamInvite({
        companyId,
        role,
        name: name.trim(),
        email: email.trim(),
      });
      if (!result.ok) {
        setError({ text: result.error, upgrade: result.upgrade === true });
        return;
      }
      setSentTo(name.trim().split(" ")[0]);
    });
  };

  return (
    <Modal title={sentTo ? undefined : `Invite a ${roleLabel}`} onClose={onClose}>
      {sentTo ? (
        <div className="px-1 pb-1.5 pt-[18px] text-center">
          <span className="inline-flex h-[52px] w-[52px] items-center justify-center bg-green-soft rounded-pill">
            <Send size={21} className="text-green" />
          </span>
          <div className="mt-3.5 text-[18px] font-bold tracking-[-0.4px] text-ink">
            Invite sent!
          </div>
          <div className="mt-[18px] flex justify-center gap-2">
            <Pill
              size="sm"
              variant="tint"
              onClick={() => {
                setSentTo(null);
                setName("");
                setEmail("");
              }}
            >
              Invite another
            </Pill>
            <Pill size="sm" onClick={onClose}>
              Done
            </Pill>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {role === "Creator" ? (
            <Tabs tabs={["Email", "Group link"] as const} active={mode} onSelect={setMode} className="!mb-0" />
          ) : null}
          {role === "Creator" && mode === "Group link" ? (
            <GroupLinkPane companyId={companyId} />
          ) : (
          <>
          <Field
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <Field
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
          />
          {error ? (
            <PlanBlockMessage error={error.text} upgrade={error.upgrade} canOpenBilling />
          ) : null}
          <Pill
            icon={Send}
            onClick={send}
            disabled={!name.trim() || !email.trim() || pending}
          >
            {pending ? "Sending invite…" : "Send invite"}
          </Pill>
          </>
          )}
        </div>
      )}
    </Modal>
  );
}

function TeamSection({
  companyId,
  label,
  people,
  warming = {},
  inviteLabel,
  onInvite,
}: {
  companyId: string;
  label: string;
  people: Member[];
  /** Creator id to when their 48 hour warm up ends. */
  warming?: Record<string, string>;
  inviteLabel: string;
  onInvite: () => void;
}) {
  const router = useRouter();

  return (
    <Card pad={0}>
      <div className="flex items-center gap-2.5 px-5 py-4">
        <span className="flex-1">
          <Label>
            {label}
            {people.length ? `\u00a0·\u00a0${people.length}` : ""}
          </Label>
        </span>
        <Pill size="sm" variant="tint" icon={Plus} onClick={onInvite}>
          {inviteLabel}
        </Pill>
      </div>
      {people.length === 0 ? (
        <p className="m-0 border-t border-line px-5 py-3.5 text-[13.5px] font-semibold text-slate-400">
          Nobody yet.
        </p>
      ) : (
        people.map((p) => (
          <div
            key={p.id}
            role="button"
            onClick={() => router.push(`/admin/team/${p.id}`)}
            className="flex cursor-pointer items-center gap-3 border-t border-line px-5 py-3 transition-colors duration-[160ms] ease-om hover:bg-fill-quiet"
          >
            <Avatar name={p.name} size={34} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-bold text-ink">{p.name}</span>
              <span className="block truncate text-[12.5px] font-semibold text-slate-400">
                {p.email}
              </span>
            </span>
            {warming[p.id] ? (
              <Chip tone="amber" className="shrink-0">
                <Flame size={12} /> {`Warming up · ${warmingLeft(warming[p.id])}`}
              </Chip>
            ) : p.status === "Active" ? (
              <Chip tone="green" className="shrink-0">Active</Chip>
            ) : p.id.startsWith("invite-") ? (
              <>
                <span className="hidden shrink-0 sm:inline-flex">
                  <Chip tone="amber">
                    <Clock size={12} /> Invite sent
                  </Chip>
                </span>
                <ResendInvite resend={() => resendTeamInvite(companyId, p.id)} />
              </>
            ) : (
              <Chip tone="amber" className="shrink-0">
                <Clock size={12} /> Invite sent
              </Chip>
            )}
            <ChevronRight size={15} className="shrink-0 text-slate-400" />
          </div>
        ))
      )}
    </Card>
  );
}

const TEAM_TABS = ["Creators", "Managers"] as const;
type TeamTab = (typeof TEAM_TABS)[number];

export function TeamView({
  companyId,
  managers,
  creators,
  warming = {},
  start = "Creators",
}: {
  /** The tab to open on; the onboarding steps link straight to theirs. */
  start?: "Managers" | "Creators";
  /** The company this page was rendered for; the actions refuse when the
      account has since switched to another one. */
  companyId: string;
  managers: Member[];
  creators: Member[];
  /** Creator id to when their 48 hour warm up ends. */
  warming?: Record<string, string>;
}) {
  const [inviting, setInviting] = useState<MemberRole | null>(null);
  /* One group at a time, so the page never scrolls. */
  const [tab, setTab] = useState<TeamTab>(start);

  return (
    <div>
      <PageHead
        title="Team"
      />
      <Tabs tabs={TEAM_TABS} active={tab} onSelect={setTab} />
      <div key={tab} className="animate-om-rise">
        <div data-tour="team-managers" className={tab === "Managers" ? undefined : "hidden"}>
          <TeamSection
            companyId={companyId}
            label="Campaign managers"
            people={managers}
            inviteLabel="Invite manager"
            onInvite={() => setInviting("Campaign manager")}
          />
        </div>
        <div data-tour="team-creators" className={tab === "Creators" ? undefined : "hidden"}>
          <TeamSection
            companyId={companyId}
            label="Creators"
            people={creators}
            warming={warming}
            inviteLabel="Invite creator"
            onInvite={() => setInviting("Creator")}
          />
        </div>
      </div>
      {inviting ? (
        <InviteModal
          companyId={companyId}
          role={inviting}
          onClose={() => setInviting(null)}
        />
      ) : null}
    </div>
  );
}

export function AccessToggle({
  label,
  hint,
  on,
  onToggle,
}: {
  label: string;
  hint: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center gap-3 border-t border-line px-5 py-3.5">
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-bold text-ink">{label}</span>
        <span className="mt-px block text-[12.5px] font-semibold text-slate-400">
          {hint}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
        className={`relative h-[22px] w-[38px] shrink-0 cursor-pointer border-none transition-colors duration-[160ms] ease-om rounded-pill ${
          on ? "bg-blue-500" : "bg-slate-200"
        }`}
      >
        <span
          className={`absolute top-[3px] left-[3px] block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-[160ms] ease-om ${
            on ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}
