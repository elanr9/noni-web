"use client";

import { Users } from "lucide-react";
import { useState } from "react";

import { Avatar, Chip, ListCard, ListEmpty, ListPage, PageHead, SortDropdown, Tabs } from "@/components/kit";
import { useOpsShell } from "@/components/ops/OpsShell";
import { fmtK, statusTone } from "@/lib/ops/mock-data";
import type { Company, Person, Role } from "@/lib/ops/types";

const TABS = ["Admins", "Creators", "Campaign Managers"] as const;
type Tab = (typeof TABS)[number];

const ROLE_OF: Record<Tab, Role> = {
  Admins: "Company admin",
  Creators: "Creator",
  "Campaign Managers": "Campaign manager",
};

type Sort = "Views" | "Posts" | "Name" | "Company";

export function UsersPage({
  companies,
  people,
}: {
  companies: Company[];
  people: Person[];
}) {
  const { openUserProfile } = useOpsShell();
  const [filter, setFilter] = useState<Tab>("Admins");
  const [sort, setSort] = useState<Sort>("Name");
  const companyName = (id: string) =>
    companies.find((c) => c.id === id)?.name ?? "";
  const sortOptions: readonly Sort[] =
    filter === "Creators" ? ["Views", "Posts", "Name", "Company"] : ["Name", "Company"];
  const pick = (f: Tab) => {
    setFilter(f);
    setSort(f === "Creators" ? "Views" : "Name");
  };
  const activeIds = companies.filter((c) => c.status === "Active").map((c) => c.id);
  /* One row per person and tab: someone with the same role in several
     companies is listed once, with every company named and creator numbers
     added up. Clicking opens their first seat; the profile lists the rest. */
  const byPerson = new Map<string, Person & { companies: string[] }>();
  for (const p of people) {
    /* Creators is everyone who posts: a manager or admin who also creates is listed too. */
    const creates = filter === "Creators" && p.canCreate === true;
    if ((p.role !== ROLE_OF[filter] && !creates) || !activeIds.includes(p.company)) continue;
    const row = byPerson.get(p.id);
    if (!row) {
      byPerson.set(p.id, { ...p, companies: [companyName(p.company)] });
      continue;
    }
    row.companies.push(companyName(p.company));
    if (filter === "Creators") {
      row.posts = (row.posts ?? 0) + (p.posts ?? 0);
      row.viewsN = (row.viewsN ?? 0) + (p.viewsN ?? 0);
    }
  }
  const shown = [...byPerson.values()];
  shown.sort((a, b) =>
    sort === "Views"
      ? (b.viewsN ?? 0) - (a.viewsN ?? 0)
      : sort === "Posts"
        ? (b.posts ?? 0) - (a.posts ?? 0)
        : sort === "Company"
          ? companyName(a.company).localeCompare(companyName(b.company))
          : a.name.localeCompare(b.name),
  );
  return (
    <ListPage>
      <PageHead title="Users" />
      <Tabs
        tabs={TABS}
        active={filter}
        onSelect={pick}
        right={<SortDropdown options={sortOptions} value={sort} onSelect={setSort} />}
      />
      <ListCard key={filter}>
        {shown.length === 0 ? <ListEmpty icon={Users}>Nobody here yet</ListEmpty> : null}
        {shown.map((r, i) => (
          <div
            key={r.id}
            role="button"
            onClick={() => openUserProfile(people.find((p) => p.id === r.id && p.company === r.company) ?? r)}
            className={`flex cursor-pointer items-center gap-3.5 px-5 py-3 transition-colors duration-[160ms] ease-om hover:bg-fill-quiet ${
              i === shown.length - 1 ? "" : "border-b border-line"
            }`}
          >
            <Avatar name={r.name} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-bold text-ink">{r.name}</span>
              <span className="mt-0.5 block text-[12.5px] font-semibold text-slate-400">
                {r.companies.join(" · ")}
              </span>
            </span>
            {r.role === "Creator" ? (
              <span className="w-40 whitespace-nowrap text-right text-[13px] font-semibold text-slate-400">
                {r.posts} posts · {r.viewsN ? fmtK(r.viewsN) + " views" : "no views yet"}
              </span>
            ) : (
              <span className="text-[13px] font-semibold text-slate-400">{r.email}</span>
            )}
            <Chip tone={statusTone(r.status)}>{r.status}</Chip>
          </div>
        ))}
      </ListCard>
    </ListPage>
  );
}
