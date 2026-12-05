"use client";

import { CompanyMark } from "@/components/CompanySwitcher";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Chip, PageHead, Tabs } from "@/components/kit";
import { statusTone } from "@/lib/ops/mock-data";
import type {
  BrainDoc,
  Company,
  CompanyBilling as Billing,
  CompanyDays,
  InspirationAccount,
  Person,
  Post,
} from "@/lib/ops/types";

import { CompanyAnalytics } from "./CompanyAnalytics";
import { CompanyBilling } from "./CompanyBilling";
import { CompanyBrain } from "./CompanyBrain";
import { CompanyPay } from "./CompanyPay";
import { CompanyPosts } from "./CompanyPosts";
import { CompanyTeam } from "./CompanyTeam";
import { CompanyTestMode } from "./CompanyTestMode";

const TABS = ["Analytics", "Team", "Posts", "Company Brain", "Creator pay", "Billing", "Test mode"] as const;
type CompanyTab = (typeof TABS)[number];

export interface CompanyDetailProps {
  company: Company;
  companies: Company[];
  people: Person[];
  posts: Post[];
  days: CompanyDays;
  billing: Billing | null;
  brainDocs: BrainDoc[];
  brainAccounts: InspirationAccount[];
  /** Open on Creator pay (?tab=pay, where a pay request email lands). */
  startOnPay?: boolean;
}

export function CompanyDetail({
  company,
  companies,
  people,
  posts,
  days,
  billing,
  brainDocs,
  brainAccounts,
  startOnPay = false,
}: CompanyDetailProps) {
  const router = useRouter();
  const [tab, setTab] = useState<CompanyTab>(startOnPay ? "Creator pay" : "Analytics");

  return (
    <div>
      <PageHead
        onBack={() => router.back()}
        title={
          <span className="flex items-center gap-3">
            <CompanyMark name={company.name} logoPath={company.logoPath ?? null} size={36} />
            {company.name}
          </span>
        }
        sub={`${company.website || "No website yet"} · joined ${company.joined} · ${company.admins} admin${company.admins === 1 ? "" : "s"}, ${company.managers} manager${company.managers === 1 ? "" : "s"}, ${company.creators} creator${company.creators === 1 ? "" : "s"}`}
        right={<Chip tone={statusTone(company.status)}>{company.status}</Chip>}
      />
      <Tabs tabs={TABS} active={tab} onSelect={setTab} />
      <div key={tab} className="animate-om-rise">
        {tab === "Analytics" ? (
          <CompanyAnalytics
            company={company}
            companies={companies}
            people={people}
            posts={posts}
            days={days}
          />
        ) : null}
        {tab === "Team" ? <CompanyTeam company={company} people={people} /> : null}
        {tab === "Posts" ? <CompanyPosts company={company} posts={posts} /> : null}
        {tab === "Company Brain" ? (
          <CompanyBrain docs={brainDocs} accounts={brainAccounts} />
        ) : null}
        {tab === "Creator pay" ? <CompanyPay companyId={company.id} /> : null}
        {tab === "Billing" ? (
          <CompanyBilling company={company} billing={billing} />
        ) : null}
        {tab === "Test mode" ? <CompanyTestMode company={company} /> : null}
      </div>
    </div>
  );
}
