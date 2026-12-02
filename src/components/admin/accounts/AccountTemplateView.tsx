"use client";

import { Check, ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { exampleUploadTarget, saveAccountTemplate, type StepDoneInfo } from "@/app/admin/accounts/actions";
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
function Section({ label, divider = true, children }: { label: string; divider?: boolean; children: ReactNode }) {
  return (
    <div className={`px-5 pb-1.5 pt-3 sm:px-6 sm:pb-2 sm:pt-4 ${divider ? "border-t border-line" : ""}`}>
      <div className="text-[13px] font-bold text-slate-500">{label}</div>
      {children}
    </div>
  );
}

/** One field of a section. A click anywhere on the line lands in it. Beside
    it, what a creator ends up with, the admin's own first name put in. */
function Line({ lead, gets, top = false, children }: { lead?: ReactNode; gets?: string; top?: boolean; children: ReactNode }) {
  return (
    <label
      className={`-mx-5 flex cursor-text gap-2 px-5 transition-colors duration-[160ms] ease-om focus-within:bg-blue-50 sm:-mx-6 sm:px-6 ${
        top ? "items-start" : "items-center"
      }`}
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
    <div className="flex min-h-[calc(100cqh-60px)] flex-col md:block md:min-h-0">
      <CompanyTabs
        active="/admin/accounts"
        right={
          <div className="hidden items-center gap-2.5 md:flex">
            {error ? <span className="text-[13px] font-bold text-danger">{error}</span> : null}
            {saveButton("")}
          </div>
        }
      />
      <div className="mb-4 flex flex-col gap-4 md:mb-0 lg:flex-row lg:items-stretch">
        <Card pad={0} className="min-w-0 flex-1 overflow-hidden">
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
                  className={`${INPUT} py-1.5 sm:py-2`}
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
                className={`${INPUT} py-1.5 sm:py-2`}
              />
            </Line>
          </Section>
          <Section label="Creator bio">
            <Line top>
              <textarea
                value={fields.bio}
                onChange={(e) => set({ bio: e.target.value })}
                aria-label="Creator bio"
                rows={3}
                maxLength={BIO_MAX}
                className={`${INPUT} scrollbar-none block h-[76px] resize-none py-1.5 leading-[1.5] sm:h-[92px] sm:py-2`}
              />
              {fields.bio.length >= BIO_MAX - 20 ? (
                <span className="shrink-0 self-end pb-2 text-[12px] font-bold text-slate-400">{fields.bio.length}/{BIO_MAX}</span>
              ) : null}
            </Line>
          </Section>
          <Section label="Niche">
            <Line gets={fields.niche.trim() ? `Search ${fields.niche.trim()} topics` : undefined}>
              <input
                value={fields.niche}
                onChange={(e) => set({ niche: e.target.value })}
                placeholder="college recruitment"
                aria-label="Niche"
                maxLength={40}
                className={`${INPUT} py-1.5 sm:py-2`}
              />
            </Line>
          </Section>
          <Section label="Link in bio">
            <Line>
              <input
                type="url"
                value={fields.link}
                onChange={(e) => set({ link: e.target.value })}
                aria-label="Link in bio"
                autoCapitalize="none"
                spellCheck={false}
                className={`${INPUT} py-1.5 sm:py-2`}
              />
            </Line>
          </Section>
        </Card>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={image ? "Change example creator profile" : "Add example creator profile"}
          className="relative block h-16 w-full shrink-0 cursor-pointer overflow-hidden border border-line bg-white p-0 shadow-card rounded-ops-md md:h-[220px] lg:h-auto lg:w-[380px]"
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
          title="Account template done"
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
