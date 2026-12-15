"use client";

import { ArrowDown, ArrowRight, ArrowUp, ChevronLeft, ChevronRight, Search, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Avatar, Card, Chip, FilterChips, ListEmpty, ListPage, Modal, PageHead, Pill, Select, type ChipTone } from "@/components/kit";
import {
  searchCreators,
  sortCreators,
  type CreatorRow,
  type CreatorSort,
  type CreatorSortKey,
  type CreatorStage,
} from "@/lib/ops/creators-shared";

/* Everyone who signed up as a creator, newest first. The list pages by the
   room it has, so nothing scrolls. A row opens the person. */

const STAGE: Record<CreatorStage, [string, ChipTone]> = {
  signed_up: ["Signed up", "slate"],
  profile: ["Profile done", "blue"],
  applied: ["Applied", "amber"],
  campaign: ["On campaign", "green"],
};

type Filter = "all" | CreatorStage;
const FILTERS: readonly (readonly [Filter, string])[] = [
  ["all", "All"],
  ["signed_up", "Signed up"],
  ["profile", "Profile done"],
  ["applied", "Applied"],
  ["campaign", "On campaign"],
];

const PHONE_SORTS = [
  { value: "signedUp:desc", label: "Newest" },
  { value: "signedUp:asc", label: "Oldest" },
  { value: "name:asc", label: "Name" },
  { value: "location:asc", label: "Location" },
  { value: "stage:desc", label: "Stage" },
] as const;

const EXPERIENCE: Record<string, string> = { new: "New to this", some: "Some", pro: "Pro" };
const CAMPAIGN_STATUS: Record<string, string> = {
  joined: "Joined",
  applied: "Applied",
  invited: "Invited",
  offered: "Offered",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn",
};

const ROW = 56;

/* One time zone for everyone, so the server and the browser draw the same day. */
const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });
const time = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function phoneText(p: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(p);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : p;
}

function Photo({ c, size }: { c: CreatorRow; size: number }) {
  const [failed, setFailed] = useState(false);
  if (!c.photo || failed) return <Avatar name={c.name} size={size} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed URL from a private bucket
    <img
      src={c.photo}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="shrink-0 bg-white object-cover rounded-pill"
      style={{ width: size, height: size }}
    />
  );
}

function SortHead({
  label,
  k,
  sort,
  onSort,
  className,
}: {
  label: string;
  k: CreatorSortKey;
  sort: CreatorSort;
  onSort: (k: CreatorSortKey) => void;
  className: string;
}) {
  const on = sort.key === k;
  const Arrow = sort.desc ? ArrowDown : ArrowUp;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onSort(k)}
      className={`flex cursor-pointer items-center gap-1 border-none bg-transparent p-0 text-left text-[12.5px] font-bold transition-colors duration-[160ms] ease-om hover:text-ink ${
        on ? "text-ink" : "text-slate-400"
      } ${className}`}
    >
      {label}
      <Arrow size={13} className={on ? "" : "invisible"} />
    </button>
  );
}

const LOCATION = "hidden w-[150px] shrink-0 lg:flex";
const SOCIALS = "hidden w-[150px] shrink-0 md:block";
const STAGE_COL = "hidden w-[120px] shrink-0 md:flex";
const DATE_COL = "w-[92px] shrink-0";

function Row({ c, last, onOpen }: { c: CreatorRow; last: boolean; onOpen: () => void }) {
  const [label, tone] = STAGE[c.stage];
  const at = new Date(c.signedUp);
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{ height: ROW }}
      className={`flex w-full cursor-pointer items-center gap-3.5 border-x-0 border-t-0 bg-transparent px-4 text-left transition-colors duration-[160ms] ease-om hover:bg-fill-quiet md:px-5 ${
        last ? "border-b-0" : "border-b border-line"
      }`}
    >
      <Photo c={c} size={36} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-bold text-ink">{c.name}</span>
        <span className="block truncate text-[12.5px] font-semibold text-slate-400">{c.email ?? "No email"}</span>
      </span>
      <span className={`${SOCIALS} text-[12.5px] font-semibold text-slate-500`}>
        {c.tiktok ? <span className="block truncate">TikTok @{c.tiktok}</span> : null}
        {c.instagram ? <span className="block truncate">IG @{c.instagram}</span> : null}
      </span>
      <span className={`${LOCATION} text-[13px] font-semibold text-slate-500`}>
        <span className="truncate">{c.location}</span>
      </span>
      <span className={STAGE_COL}>
        <Chip tone={tone}>{label}</Chip>
      </span>
      <span className={DATE_COL}>
        <span className="block whitespace-nowrap text-[13px] font-bold text-ink">{day.format(at)}</span>
        <span className="block whitespace-nowrap text-[12.5px] font-semibold text-slate-400">{time.format(at)}</span>
      </span>
    </button>
  );
}

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <dt className="text-[12px] font-semibold text-slate-400">{label}</dt>
      <dd className="m-0 mt-0.5 text-[13.5px] font-bold leading-[1.4] text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

const link = "text-blue-700 no-underline hover:underline";

function CreatorModal({ c, onClose }: { c: CreatorRow; onClose: () => void }) {
  const router = useRouter();
  const [label, tone] = STAGE[c.stage];
  return (
    <Modal title="" onClose={onClose} width={500}>
      <div className="mb-5 flex items-center gap-3.5 pr-10">
        <Photo c={c} size={52} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[18px] font-bold tracking-[-0.3px] text-ink">{c.name}</span>
          <span className="mt-1 block">
            <Chip tone={tone}>{label}</Chip>
          </span>
        </span>
      </div>
      <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3.5">
        <Fact label="Email">
          {c.email ? (
            <a href={`mailto:${c.email}`} className={link}>
              {c.email}
            </a>
          ) : (
            "None"
          )}
        </Fact>
        <Fact label="Phone">
          {c.phone ? (
            <a href={`tel:${c.phone}`} className={link}>
              {phoneText(c.phone)}
            </a>
          ) : (
            "None"
          )}
        </Fact>
        <Fact label="TikTok">
          {c.tiktok ? (
            <a href={`https://www.tiktok.com/@${encodeURIComponent(c.tiktok)}`} target="_blank" rel="noreferrer" className={link}>
              @{c.tiktok}
            </a>
          ) : (
            "None"
          )}
        </Fact>
        <Fact label="Instagram">
          {c.instagram ? (
            <a href={`https://www.instagram.com/${encodeURIComponent(c.instagram)}`} target="_blank" rel="noreferrer" className={link}>
              @{c.instagram}
            </a>
          ) : (
            "None"
          )}
        </Fact>
        <Fact label="Signed up">
          {day.format(new Date(c.signedUp))}, {time.format(new Date(c.signedUp))}
        </Fact>
        <Fact label="Last sign in">{c.lastSignIn ? day.format(new Date(c.lastSignIn)) : "Never"}</Fact>
        {c.location || c.country ? <Fact label="Location">{c.location ?? c.country}</Fact> : null}
        {c.birthYear ? <Fact label="Birth year">{c.birthYear}</Fact> : null}
        {c.experience ? <Fact label="Experience">{EXPERIENCE[c.experience] ?? c.experience}</Fact> : null}
        {c.foundVia ? <Fact label="Found Noni on">{c.foundVia === "tiktok" ? "TikTok" : cap(c.foundVia)}</Fact> : null}
        {c.niches.length ? (
          <Fact label="Niches" wide>
            {c.niches.map(cap).join(", ")}
          </Fact>
        ) : null}
        {c.campaigns.length ? (
          <Fact label="Campaigns" wide>
            {c.campaigns.map((x) => `${x.name} (${CAMPAIGN_STATUS[x.status] ?? cap(x.status)})`).join(", ")}
          </Fact>
        ) : null}
      </dl>
      {c.hasSeat ? (
        <Pill icon={ArrowRight} onClick={() => router.push(`/ops/users/${c.id}`)} className="mt-5 w-full">
          View posts
        </Pill>
      ) : null}
    </Modal>
  );
}

const disc =
  "inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center border border-line bg-white text-ink rounded-pill disabled:cursor-default disabled:opacity-30";

export function CreatorsView({ creators }: { creators: CreatorRow[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<CreatorSort>({ key: "signedUp", desc: true });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<CreatorRow | null>(null);
  const [perPage, setPerPage] = useState(6);
  const room = useRef<HTMLDivElement>(null);

  /* As many whole rows as fit under the filters. */
  useLayoutEffect(() => {
    const el = room.current;
    if (!el) return;
    const measure = () => {
      const head = el.querySelector<HTMLElement>("[data-head]")?.offsetHeight ?? 0;
      setPerPage(Math.max(1, Math.floor((el.clientHeight - head - 2) / ROW)));
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const found = useMemo(() => searchCreators(creators, query), [creators, query]);
  const shown = useMemo(
    () => sortCreators(filter === "all" ? found : found.filter((c) => c.stage === filter), sort),
    [found, filter, sort],
  );
  const count = (f: Filter) => (f === "all" ? found.length : found.filter((c) => c.stage === f).length);

  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  const at = Math.min(page, pages - 1);
  const rows = shown.slice(at * perPage, (at + 1) * perPage);

  const pickFilter = (f: Filter) => {
    setFilter(f);
    setPage(0);
  };
  const pickSort = (s: CreatorSort) => {
    setSort(s);
    setPage(0);
  };
  /* A second press turns the order round. Dates and stages start from the top. */
  const onSort = (key: CreatorSortKey) =>
    pickSort(sort.key === key ? { key, desc: !sort.desc } : { key, desc: key === "signedUp" || key === "stage" });

  const phoneSort =
    PHONE_SORTS.find((o) => o.value === `${sort.key}:${sort.desc ? "desc" : "asc"}`) ??
    PHONE_SORTS.find((o) => o.value.startsWith(`${sort.key}:`))!;

  const pager =
    pages > 1 ? (
      <>
        <span className="whitespace-nowrap text-[13px] font-semibold tabular-nums text-slate-400">
          {at * perPage + 1} to {at * perPage + rows.length} of {shown.length}
        </span>
        <button type="button" aria-label="Previous page" disabled={at === 0} onClick={() => setPage(at - 1)} className={disc}>
          <ChevronLeft size={16} />
        </button>
        <button type="button" aria-label="Next page" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} className={disc}>
          <ChevronRight size={16} />
        </button>
      </>
    ) : null;

  return (
    <ListPage>
      <PageHead
        title="Creators"
        right={
          <label className="flex h-[38px] w-[200px] items-center gap-2 border border-line bg-white px-3.5 rounded-pill focus-within:border-blue-500 md:w-[240px]">
            <Search size={15} className="shrink-0 text-slate-400" />
            <input
              type="search"
              aria-label="Search creators"
              placeholder="Search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              className="min-w-0 flex-1 border-none bg-transparent p-0 text-[13.5px] font-semibold text-ink outline-none placeholder:text-slate-400"
            />
          </label>
        }
      />
      <div className="hidden min-h-[34px] md:block">
        <FilterChips filters={FILTERS} active={filter} count={count} onSelect={pickFilter} right={pager} />
      </div>
      <div className="mb-3 flex shrink-0 items-center gap-2 md:hidden">
        <Select
          variant="pill"
          aria-label="Stage"
          options={FILTERS.map(([value, label]) => ({ value, label: `${label} ${count(value)}` }))}
          value={filter}
          onChange={pickFilter}
        />
        <Select
          variant="pill"
          aria-label="Sort"
          options={PHONE_SORTS}
          value={phoneSort.value}
          onChange={(v) => {
            const [key, dir] = v.split(":") as [CreatorSortKey, string];
            pickSort({ key, desc: dir === "desc" });
          }}
        />
      </div>
      <div ref={room} className="min-h-0 flex-1">
        <Card pad={0} className="overflow-hidden">
          <div data-head className="hidden items-center gap-3.5 border-b border-line px-5 py-2.5 md:flex">
            <SortHead label="Creator" k="name" sort={sort} onSort={onSort} className="min-w-0 flex-1" />
            <span className={`${SOCIALS} text-[12.5px] font-bold text-slate-400`}>Socials</span>
            <SortHead label="Location" k="location" sort={sort} onSort={onSort} className="!hidden w-[150px] shrink-0 lg:!flex" />
            <SortHead label="Stage" k="stage" sort={sort} onSort={onSort} className="w-[120px] shrink-0" />
            <SortHead label="Signed up" k="signedUp" sort={sort} onSort={onSort} className={DATE_COL} />
          </div>
          {rows.length === 0 ? <ListEmpty icon={UserRound}>{query ? "No match" : "Nobody here yet"}</ListEmpty> : null}
          {rows.map((c, i) => (
            <Row key={c.id} c={c} last={i === rows.length - 1} onOpen={() => setOpen(c)} />
          ))}
        </Card>
      </div>
      {pager ? <div className="mt-3 flex shrink-0 items-center justify-end gap-2.5 md:hidden">{pager}</div> : null}
      {open ? <CreatorModal c={open} onClose={() => setOpen(null)} /> : null}
    </ListPage>
  );
}
