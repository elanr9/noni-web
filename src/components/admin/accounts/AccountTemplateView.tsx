"use client";

import { Check, ImagePlus, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { exampleUploadTarget, saveAccountTemplate, suggestAccountTemplate, type StepDoneInfo } from "@/app/admin/accounts/actions";
import { CompanyTabs } from "@/components/admin/CompanyTabs";
import { StepDone } from "@/components/admin/todo/StepDone";
import { Card, Pill } from "@/components/kit";
import {
  ACCOUNT_TEMPLATE_BUCKET,
  BIO_MAX,
  displayNameFromIdea,
  ideaFromExample,
  nameIdeaFromExample,
  usernameFromIdea,
  type AccountTemplateFields,
} from "@/lib/account-template";
import { createClient } from "@/lib/supabase/client";

/* Creator accounts: what every creator copies when they make their TikTok
   and Instagram for this company, on one card that fits the screen: each part
   says in full what is asked for ("Suggested creator usernames", never just
   "Usernames"), is edited in place and shows what a creator ends up with, the
   admin's own first name put in. Beside it, the screenshot of a profile that gets it right. */

/* Greyed examples, written with the stand-in name so they read as
   real usernames; "yourniche" is the part the company fills in. */
const exampleUsernames = (first: string) => [`${first}.yourniche`, `yournichewith${first}`, `${first}_yourniche`];
/* The stand-in creator every example is written with (owner, 2026-12-01:
   "say jake", not the admin's own name). */
const EXAMPLE_NAME = "Jake";
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const INPUT =
  "min-w-0 flex-1 border-none bg-transparent px-0 text-[16px] font-semibold text-ink outline-none placeholder:text-slate-300 sm:text-[15px]";

function clean(f: AccountTemplateFields): string {
  return JSON.stringify([f.usernames.map((u) => u.trim()).filter(Boolean), f.name.trim(), f.bio.trim(), f.link.trim(), f.niche.trim()]);
}

/** One part of the card: what the company is asked for, in full words, over
    its field or fields. */
function Section({ label, divider = true, className = "", children }: { label: string; divider?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={`px-5 pb-1.5 pt-3 sm:px-6 ${divider ? "border-t border-line" : ""} ${className}`}>
      <div className="text-[13px] font-bold text-slate-500">{label}</div>
      {children}
    </div>
  );
}

/** One field of a section. A click anywhere on the line lands in it. Beside
    it, what a creator ends up with, the admin's own first name put in. */
function Line({ lead, gets, top = false, className = "", children }: { lead?: ReactNode; gets?: string; top?: boolean; className?: string; children: ReactNode }) {
  return (
    <label
      className={`-mx-5 flex cursor-text gap-2 px-5 transition-colors duration-[160ms] ease-om focus-within:bg-blue-50 sm:-mx-6 sm:px-6 ${
        top ? "items-start" : "items-center"
      } ${className}`}
    >
      {lead ? <span className="shrink-0 text-[15px] font-bold text-slate-300">{lead}</span> : null}
      {children}
      {gets ? (
        <span className="hidden min-w-0 max-w-[55%] shrink-0 text-[13px] font-bold text-slate-400 sm:flex">
          <span className="truncate">{gets}</span>
        </span>
      ) : null}
    </label>
  );
}

/** The profile a creator ends up with, drawn from what is typed: the same
    card the app shows a creator before they make their accounts. Parts not
    typed yet are greyed stand-ins, so the card always reads as a profile. */
function ProfileMock({ name, username, bio, link }: { name: string; username: string; bio: string; link: string }) {
  const soft = "text-slate-300";
  return (
    <div className="border border-line bg-white p-4 shadow-card rounded-[22px]">
      <div className="flex items-center gap-3.5">
        <span className="inline-flex h-[60px] w-[60px] shrink-0 items-center justify-center bg-fill-quiet rounded-pill">
          <UserRound size={26} className="text-slate-300" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[17px] font-extrabold leading-[1.3] tracking-[-0.3px] ${name ? "text-ink" : soft}`}>
            {name || "Mia | Your niche"}
          </span>
          <span className={`block truncate text-[14px] font-semibold ${username ? "text-slate-400" : soft}`}>
            @{username || "mia.yourniche"}
          </span>
        </span>
      </div>
      <p className={`mb-0 mt-3 line-clamp-3 whitespace-pre-line text-[14px] leading-[1.45] ${bio ? "text-ink" : soft}`}>
        {bio || "The bio goes here"}
      </p>
      {link ? (
        <p className="mb-0 mt-0.5 truncate text-[14px] font-semibold text-blue-700">{link.replace(/^https?:\/\//, "")}</p>
      ) : null}
    </div>
  );
}

export function AccountTemplateView({
  companyId,
  initial,
  exampleUrl,
  website = "",
  previewStepDone = null,
}: {
  companyId: string;
  initial: AccountTemplateFields;
  exampleUrl: string | null;
  /** The company's site: the link in bio starts as this until one is saved. */
  website?: string;
  /** Dev preview only: opens with the step done reward showing. */
  previewStepDone?: StepDoneInfo | null;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  /* The fields hold what the admin reads and types: usernames and the profile
     name with the stand-in first name (Jake) in them. The saved ideas mark that spot
     with the word "name", which is put back on Save. */
  const [saved, setSaved] = useState(() => ({
    ...initial,
    usernames: initial.usernames.map((u) => usernameFromIdea(u, EXAMPLE_NAME)),
    name: displayNameFromIdea(initial.name, EXAMPLE_NAME),
  }));
  const [fields, setFields] = useState(() => ({ ...saved, link: saved.link || website }));
  /** A screenshot picked on this visit: shown at once, uploaded on Save. */
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stepDone, setStepDone] = useState<StepDoneInfo | null>(previewStepDone);

  useEffect(() => () => {
    if (picked) URL.revokeObjectURL(picked.url);
  }, [picked]);

  /* Nothing written yet: Noni fills the fields from the company's confirmed
     brain, so the company only reads, fixes and saves. A field someone has
     already typed in is left alone. */
  const [filling, setFilling] = useState(false);
  const asked = useRef(false);
  useEffect(() => {
    const empty = !initial.name.trim() && !initial.bio.trim() && !initial.niche.trim() && initial.usernames.every((u) => !u.trim());
    if (asked.current || !empty || companyId === "preview") return;
    asked.current = true;
    let live = true;
    const timer = window.setTimeout(() => setFilling(true), 0);
    void suggestAccountTemplate(companyId).then((s) => {
      if (!live) return;
      setFilling(false);
      if (!s) return;
      const first = EXAMPLE_NAME.toLowerCase();
      const [a, b, c] = s.handleWords;
      /* The niche's own words with the creator's name: collegerecruiting.jake,
         d1withjake, recruitingwithjake. Never slang or a slogan. */
      const ideas = [a ? `${a}.${first}` : "", b ? `${b}with${first}` : "", c ? `${c}with${first}` : ""];
      setFields((f) => ({
        ...f,
        usernames: f.usernames.map((u, n) => u.trim() || ideas[n] || ""),
        name: f.name.trim() || (s.nameTail ? `${EXAMPLE_NAME} | ${s.nameTail}` : ""),
        bio: f.bio.trim() || s.bio,
        niche: f.niche.trim() || s.niche,
      }));
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (patch: Partial<AccountTemplateFields>) => {
    setDone(false);
    setFields((f) => ({ ...f, ...patch }));
  };
  const changed = picked !== null || clean(fields) !== clean(saved);
  const image = picked?.url ?? exampleUrl;

  /* Beside each line: what a creator gets, shown for one with another name. */
  const creator = "Mia";
  const ideas = fields.usernames.map((u) => ideaFromExample(u, EXAMPLE_NAME));
  const nameIdea = nameIdeaFromExample(fields.name, EXAMPLE_NAME);
  const usernames = ideas.map((u) => usernameFromIdea(u, creator));
  const shownName = displayNameFromIdea(nameIdea, creator);
  const hints = exampleUsernames(usernameFromIdea("name", EXAMPLE_NAME));

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      setError("Use a JPG, PNG or WebP screenshot.");
      return;
    }
    setError(null);
    setDone(false);
    setPicked({ file, url: URL.createObjectURL(file) });
  };

  const save = async () => {
    if (busy || !changed) return;
    setBusy(true);
    setError(null);
    try {
      if (picked) {
        const target = await exampleUploadTarget(companyId);
        if (!target.ok) throw new Error(target.error);
        const { error: upErr } = await createClient()
          .storage.from(ACCOUNT_TEMPLATE_BUCKET)
          .uploadToSignedUrl(target.path, target.token, picked.file, { contentType: picked.file.type, upsert: true });
        if (upErr) throw new Error("Could not upload the screenshot. Try again.");
      }
      const r = await saveAccountTemplate(companyId, { ...fields, usernames: ideas, name: nameIdea, exampleUploaded: picked !== null });
      if (!r.ok) throw new Error(r.error);
      setSaved(fields);
      setPicked(null);
      setDone(true);
      setStepDone(r.stepDone);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const isSaved = done && !changed;
  const saveButton = (className: string) => (
    <Pill icon={isSaved ? Check : undefined} variant={isSaved ? "tint" : "primary"} disabled={!changed && !done} loading={busy} onClick={() => void save()} className={className}>
      {isSaved ? "Saved" : "Save"}
    </Pill>
  );

  return (
    <div className="flex min-h-[calc(100cqh-60px)] flex-col md:block md:min-h-0 lg:-mb-12 lg:flex lg:h-[calc(100cqh-58px)] lg:min-h-[400px]">
      <CompanyTabs
        active="/admin/accounts"
        right={
          <div className="hidden items-center gap-2.5 md:flex">
            {error ? <span className="text-[13px] font-bold text-danger">{error}</span> : null}
            {saveButton("")}
          </div>
        }
      />
      {/* What this page is for, in the owner's ask (2026-12-07): admins did not know what a template is. */}
      <p className="-mt-1 mb-2 text-[13.5px] lg:mb-3 font-semibold leading-[1.4] text-slate-500">
        Every creator makes a new TikTok and Instagram for your company. This is what they copy onto it.
        {filling ? " Noni is filling it in from your company brain…" : ""}
      </p>
      <div className="mb-3 flex flex-col gap-3 md:mb-0 md:gap-4 lg:min-h-0 lg:flex-1 lg:flex-row lg:items-stretch">
        <Card pad={0} className="min-w-0 flex-1 overflow-hidden lg:flex lg:flex-col">
          <Section label="Suggested creator usernames" divider={false}>
            {fields.usernames.map((idea, n) => (
              <Line key={n} lead="@" gets={usernames[n] ? `${creator} gets @${usernames[n]}` : undefined}>
                <input
                  value={idea}
                  onChange={(e) => set({ usernames: fields.usernames.map((u, k) => (k === n ? e.target.value : u)) })}
                  placeholder={hints[n]}
                  aria-label={`Suggested creator username ${n + 1}`}
                  maxLength={30}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={`${INPUT} py-1.5`}
                />
              </Line>
            ))}
          </Section>
          <Section label="Creator profile name">
            <Line gets={shownName ? `${creator} gets ${shownName}` : undefined}>
              <input
                value={fields.name}
                onChange={(e) => set({ name: e.target.value })}
                placeholder={`${EXAMPLE_NAME} | Your niche`}
                aria-label="Creator profile name"
                maxLength={60}
                className={`${INPUT} py-1.5`}
              />
            </Line>
          </Section>
          {/* The bio takes what height is left, so the card always ends at the foot of the screen. */}
          <Section label="Creator bio" className="lg:flex lg:min-h-[56px] lg:flex-1 lg:flex-col">
            <Line top className="lg:min-h-0 lg:flex-1">
              <textarea
                value={fields.bio}
                onChange={(e) => set({ bio: e.target.value })}
                aria-label="Creator bio"
                rows={3}
                maxLength={BIO_MAX}
                className={`${INPUT} scrollbar-none block h-[44px] resize-none py-1.5 leading-[1.5] sm:h-[92px] lg:h-full`}
              />
              {fields.bio.length >= BIO_MAX - 20 ? (
                <span className="shrink-0 self-end pb-2 text-[12px] font-bold text-slate-400">{fields.bio.length}/{BIO_MAX}</span>
              ) : null}
            </Line>
          </Section>
          {/* Niche and link share a row on a laptop. */}
          <div className="border-t border-line lg:grid lg:grid-cols-2">
          <Section label="Niche" divider={false}>
            <Line>
              <input
                value={fields.niche}
                onChange={(e) => set({ niche: e.target.value })}
                placeholder="college recruitment"
                aria-label="Niche"
                maxLength={40}
                className={`${INPUT} py-1.5`}
              />
            </Line>
          </Section>
          <Section label="Link in bio" divider={false} className="border-t border-line lg:border-l lg:border-t-0">
            <Line>
              <input
                type="url"
                value={fields.link}
                onChange={(e) => set({ link: e.target.value })}
                aria-label="Link in bio"
                autoCapitalize="none"
                spellCheck={false}
                className={`${INPUT} py-1.5`}
              />
            </Line>
          </Section>
          </div>
        </Card>

        {/* A laptop shows the profile a creator ends up with, live, until the
            company adds a screenshot of a real account that gets it right. */}
        <div className="hidden w-[340px] shrink-0 flex-col overflow-hidden border border-line bg-fill-quiet/60 rounded-ops-md lg:flex">
          <div className="flex shrink-0 items-center gap-2 px-4 pb-2 pt-3.5">
            <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-500">
              {image ? "Example creator profile" : `${creator}’s profile`}
            </span>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-none bg-white px-3 py-1.5 text-[12.5px] font-bold text-ink shadow-card rounded-pill"
            >
              <ImagePlus size={13} className="text-slate-400" />
              {image ? "Change" : "Add real screenshot"}
            </button>
          </div>
          {image ? (
            <span className="relative block min-h-0 flex-1 overflow-hidden border-t border-line bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="" className="absolute left-0 top-0 w-full" />
            </span>
          ) : (
            <div className="min-h-0 flex-1 overflow-hidden px-4 pb-4 pt-1">
              <ProfileMock name={shownName} username={usernames.find(Boolean) ?? ""} bio={fields.bio.trim()} link={fields.link.trim()} />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={image ? "Change example creator profile" : "Add example creator profile"}
          className="relative block h-14 w-full shrink-0 cursor-pointer overflow-hidden border border-line bg-white p-0 shadow-card rounded-ops-md md:h-[220px] lg:hidden"
        >
          {image ? (
            <span className="flex h-full items-center gap-3 px-3 md:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="" className="h-11 w-11 shrink-0 border border-line object-cover object-top rounded-ops-sm" />
              <span className="min-w-0 flex-1 text-left text-[14px] font-bold text-ink">Example creator profile</span>
              <span className="bg-fill-quiet px-3 py-1.5 text-[12.5px] font-bold text-ink rounded-pill">Change</span>
            </span>
          ) : null}
          {image ? (
            <span className="hidden h-full flex-col md:flex">
              <span className="flex shrink-0 items-center border-b border-line px-5 py-3">
                <span className="flex-1 text-left text-[13px] font-bold text-slate-500">Example creator profile</span>
                <span className="bg-fill-quiet px-3 py-1.5 text-[12.5px] font-bold text-ink rounded-pill">Change</span>
              </span>
              <span className="relative block min-h-0 flex-1 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="" className="absolute left-0 top-0 w-full" />
              </span>
            </span>
          ) : (
            <span className="flex h-full items-center justify-center gap-2.5 text-[14px] font-bold text-ink md:flex-col">
              <ImagePlus size={22} className="text-slate-400" />
              Add example creator profile
            </span>
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={IMAGE_TYPES.join(",")}
          className="hidden"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {stepDone ? (
        <StepDone
          title="Creators set up"
          done={stepDone.done}
          total={stepDone.total}
          next={stepDone.next}
          onClose={() => setStepDone(null)}
        />
      ) : null}
      {/* On a phone Save sits under the thumb, always in reach. It sticks to the foot of the page scroll: a fixed bar floats mid screen in iOS Safari after the keyboard closes. */}
      <div className="sticky bottom-0 z-30 -mx-4 -mb-10 mt-auto border-t border-line bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:hidden">
        {error ? <div className="mb-2 text-center text-[13px] font-bold text-danger">{error}</div> : null}
        {saveButton("w-full")}
      </div>
    </div>
  );
}
