"use client";

import { Check, Copy, ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { exampleUploadTarget, saveAccountTemplate } from "@/app/admin/accounts/actions";
import { CompanyTabs } from "@/components/admin/CompanyTabs";
import { Card, Label, Pill } from "@/components/kit";
import {
  ACCOUNT_TEMPLATE_BUCKET,
  BIO_MAX,
  displayNameFromIdea,
  usernameFromIdea,
  type AccountTemplateFields,
} from "@/lib/account-template";
import { createClient } from "@/lib/supabase/client";

/* Creator accounts: what every creator copies when they make their TikTok
   and Instagram for this company. Left: the things to edit. Right: the page
   a creator gets in the app, filled in live with the admin's own first name. */

const IDEA_HINTS = [".collegerecruiting", ".d1recruit", "recruitingwithname"];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const INPUT =
  "w-full border border-line bg-white px-3.5 py-3 text-[16px] font-semibold text-ink outline-none rounded-ops-sm placeholder:text-slate-300 sm:text-[14.5px] focus:border-blue-500 focus:[box-shadow:var(--ring-focus)]";

function clean(f: AccountTemplateFields): string {
  return JSON.stringify([f.usernames.map((u) => u.trim()).filter(Boolean), f.name.trim(), f.bio.trim(), f.link.trim()]);
}

/** One row of the creator's page, as the app draws it. */
function Row({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
  return (
    <div className={`flex items-center gap-3 py-3 ${first ? "" : "border-t border-line"}`}>
      <div className="min-w-0 flex-1">
        <div className="text-[11.5px] font-semibold text-slate-400">{label}</div>
        <div className="mt-0.5 whitespace-pre-line break-words text-[14px] font-bold leading-[1.35] text-ink">{value}</div>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 bg-blue-100 px-2.5 py-1.5 text-[12px] font-bold text-blue-700 rounded-pill">
        <Copy size={12} />
        Copy
      </span>
    </div>
  );
}

export function AccountTemplateView({
  companyId,
  initial,
  exampleUrl,
  firstName,
  website = "",
}: {
  companyId: string;
  initial: AccountTemplateFields;
  exampleUrl: string | null;
  firstName: string;
  /** The company's site: the link in bio starts as this until one is saved. */
  website?: string;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(initial);
  const [fields, setFields] = useState(() => ({ ...initial, link: initial.link || website }));
  /** A screenshot picked on this visit: shown at once, uploaded on Save. */
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (picked) URL.revokeObjectURL(picked.url);
  }, [picked]);

  const set = (patch: Partial<AccountTemplateFields>) => {
    setDone(false);
    setFields((f) => ({ ...f, ...patch }));
  };
  const changed = picked !== null || clean(fields) !== clean(saved);
  const image = picked?.url ?? exampleUrl;

  const usernames = fields.usernames.map((u) => usernameFromIdea(u, firstName));
  const shownUsername = usernames.find(Boolean) ?? "";
  const shownName = displayNameFromIdea(fields.name, firstName);
  const bio = fields.bio.trim();
  const link = fields.link.trim().replace(/^https?:\/\//, "");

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
      const r = await saveAccountTemplate(companyId, { ...fields, exampleUploaded: picked !== null });
      if (!r.ok) throw new Error(r.error);
      setSaved(fields);
      setPicked(null);
      setDone(true);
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
    <div className="pb-20 md:pb-0">
      <CompanyTabs
        active="/admin/accounts"
        right={
          <div className="hidden items-center gap-2.5 md:flex">
            {error ? <span className="text-[13px] font-bold text-danger">{error}</span> : null}
            {saveButton("")}
          </div>
        }
      />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <Card pad={24} className="min-w-0 flex-1">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <Label>Usernames</Label>
              {fields.usernames.map((idea, n) => (
                <div key={n} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <input
                    value={idea}
                    onChange={(e) => set({ usernames: fields.usernames.map((u, k) => (k === n ? e.target.value : u)) })}
                    placeholder={IDEA_HINTS[n]}
                    aria-label={`Username ${n + 1}`}
                    maxLength={30}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className={`${INPUT} sm:max-w-[280px]`}
                  />
                  {usernames[n] ? <span className="min-w-0 truncate pl-1 text-[13.5px] font-bold text-slate-400 sm:flex-1 sm:pl-0">@{usernames[n]}</span> : null}
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              <Label>Name</Label>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                <input
                  value={fields.name}
                  onChange={(e) => set({ name: e.target.value })}
                  placeholder="name | College Recruiting"
                  aria-label="Name"
                  maxLength={60}
                  className={`${INPUT} sm:max-w-[280px]`}
                />
                {shownName ? <span className="min-w-0 truncate pl-1 text-[13.5px] font-bold text-slate-400 sm:flex-1 sm:pl-0">{shownName}</span> : null}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <span className="flex items-baseline justify-between">
                <Label>Bio</Label>
                <span className="text-[11.5px] font-semibold text-slate-400">{fields.bio.length}/{BIO_MAX}</span>
              </span>
              <textarea
                value={fields.bio}
                onChange={(e) => set({ bio: e.target.value })}
                aria-label="Bio"
                rows={3}
                maxLength={BIO_MAX}
                className={`${INPUT} box-border block resize-none leading-[1.5]`}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Link in bio</Label>
              <input
                type="url"
                value={fields.link}
                onChange={(e) => set({ link: e.target.value })}
                aria-label="Link in bio"
                autoCapitalize="none"
                spellCheck={false}
                className={INPUT}
              />
            </div>
          </div>
        </Card>

        <div className="w-full shrink-0 lg:w-[340px]">
          <div className="border border-line bg-ground p-3 shadow-card rounded-[28px]">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label={image ? "Change screenshot" : "Add screenshot"}
              className="group/shot relative block aspect-[3/2] w-full cursor-pointer overflow-hidden border border-line bg-white p-0 rounded-[20px]"
            >
              {image ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt="" className="absolute left-0 top-0 w-full" />
                  <span className="absolute bottom-2.5 right-2.5 bg-white px-3 py-1.5 text-[12px] font-bold text-ink opacity-0 shadow-card transition-opacity duration-[160ms] ease-om rounded-pill group-hover/shot:opacity-100">
                    Change
                  </span>
                </>
              ) : (
                <span className="flex h-full flex-col items-center justify-center gap-2 text-[13.5px] font-bold text-blue-700">
                  <span className="flex h-11 w-11 items-center justify-center bg-blue-100 rounded-pill">
                    <ImagePlus size={20} />
                  </span>
                  Add screenshot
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
            <div className="mt-3 border border-line bg-white px-4 rounded-[20px]">
              <Row first label="Username" value={shownUsername ? `@${shownUsername}` : ""} />
              <Row label="Name" value={shownName} />
              <Row label="Bio" value={bio} />
              <Row label="Link in bio" value={link} />
            </div>
          </div>
        </div>
      </div>
      {/* On a phone Save sits under the thumb, always in reach. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:hidden">
        {error ? <div className="mb-2 text-center text-[13px] font-bold text-danger">{error}</div> : null}
        {saveButton("w-full")}
      </div>
    </div>
  );
}
