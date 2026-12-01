"use client";

import { Check, ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { exampleUploadTarget, saveAccountTemplate } from "@/app/admin/accounts/actions";
import { CompanyTabs } from "@/components/admin/CompanyTabs";
import { Card, Pill } from "@/components/kit";
import {
  ACCOUNT_TEMPLATE_BUCKET,
  BIO_MAX,
  displayNameFromIdea,
  usernameFromIdea,
  type AccountTemplateFields,
} from "@/lib/account-template";
import { createClient } from "@/lib/supabase/client";

/* Creator accounts: what every creator copies when they make their TikTok
   and Instagram for this company, on one card that fits the screen: each line
   is edited in place and shows how a creator gets it, with the admin's own
   first name put in. Beside it, the screenshot of a profile that gets it right. */

const IDEA_HINTS = [".collegerecruiting", ".d1recruit", "recruitingwithname"];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const INPUT =
  "min-w-0 flex-1 border-none bg-transparent px-0 text-[16px] font-semibold text-ink outline-none placeholder:text-slate-300 sm:text-[15px]";

function clean(f: AccountTemplateFields): string {
  return JSON.stringify([f.usernames.map((u) => u.trim()).filter(Boolean), f.name.trim(), f.bio.trim(), f.link.trim()]);
}

/** One line of the card: what it is on the left, the words to edit beside
    it. A click anywhere on the line lands in its field. */
function Row({
  label,
  hint,
  divider = true,
  top = false,
  labelClass = "pt-[15px]",
  children,
}: {
  label?: string;
  /** How a creator gets it, with their own first name put in. */
  hint?: string;
  divider?: boolean;
  top?: boolean;
  /** Lines the label up with the first line of a field that is not centred. */
  labelClass?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={`flex cursor-text gap-3 px-5 transition-colors duration-[160ms] ease-om focus-within:bg-blue-50 sm:px-6 ${
        divider ? "border-t border-line" : ""
      } ${top ? "items-start" : "items-center"}`}
    >
      <span className={`w-[84px] shrink-0 text-[13.5px] font-bold text-slate-500 sm:w-[120px] ${top ? labelClass : ""}`}>{label}</span>
      <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-4">
        {children}
        {hint ? (
          <span className="hidden min-w-0 max-w-[50%] shrink-0 truncate text-[13px] font-bold text-slate-400 sm:block">{hint}</span>
        ) : null}
      </span>
    </label>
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
  const shownName = displayNameFromIdea(fields.name, firstName);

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
          {fields.usernames.map((idea, n) => (
            <Row key={n} label={n === 0 ? "Usernames" : undefined} divider={false} top={n === 0} labelClass="pt-[14px] sm:pt-[17px]" hint={usernames[n] ? `@${usernames[n]}` : undefined}>
              <input
                value={idea}
                onChange={(e) => set({ usernames: fields.usernames.map((u, k) => (k === n ? e.target.value : u)) })}
                placeholder={IDEA_HINTS[n]}
                aria-label={`Username ${n + 1}`}
                maxLength={30}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className={`${INPUT} ${n === 0 ? "pb-2 pt-3 sm:pb-2.5 sm:pt-4" : n === 2 ? "pb-3 pt-2 sm:pb-4 sm:pt-2.5" : "py-2 sm:py-2.5"}`}
              />
            </Row>
          ))}
          <Row label="Name" hint={shownName || undefined}>
            <input
              value={fields.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="name | College Recruiting"
              aria-label="Name"
              maxLength={60}
              className={`${INPUT} py-3.5 sm:py-4`}
            />
          </Row>
          <Row label="Bio" top>
            <textarea
              value={fields.bio}
              onChange={(e) => set({ bio: e.target.value })}
              aria-label="Bio"
              rows={4}
              maxLength={BIO_MAX}
              className={`${INPUT} scrollbar-none block h-[100px] resize-none py-3.5 leading-[1.5] sm:h-auto`}
            />
            {fields.bio.length >= BIO_MAX - 20 ? (
              <span className="shrink-0 self-end pb-3.5 text-[12px] font-bold text-slate-400">{fields.bio.length}/{BIO_MAX}</span>
            ) : null}
          </Row>
          <Row label="Link">
            <input
              type="url"
              value={fields.link}
              onChange={(e) => set({ link: e.target.value })}
              aria-label="Link in bio"
              autoCapitalize="none"
              spellCheck={false}
              className={`${INPUT} py-3.5 sm:py-4`}
            />
          </Row>
        </Card>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={image ? "Change example profile" : "Add example profile"}
          className="relative block h-16 w-full shrink-0 cursor-pointer overflow-hidden border border-line bg-white p-0 shadow-card rounded-ops-md md:h-[220px] lg:h-auto lg:w-[380px]"
        >
          {image ? (
            <span className="flex h-full items-center gap-3 px-3 md:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="" className="h-11 w-11 shrink-0 border border-line object-cover object-top rounded-ops-sm" />
              <span className="min-w-0 flex-1 text-left text-[14px] font-bold text-ink">Example profile</span>
              <span className="bg-fill-quiet px-3 py-1.5 text-[12.5px] font-bold text-ink rounded-pill">Change</span>
            </span>
          ) : null}
          {image ? (
            <span className="hidden md:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="" className="absolute left-0 top-0 w-full" />
              <span className="absolute bottom-1/2 right-3 translate-y-1/2 border border-line bg-white px-3 py-1.5 text-[12.5px] font-bold text-ink shadow-card rounded-pill md:bottom-3 md:translate-y-0">
                Change
              </span>
            </span>
          ) : (
            <span className="flex h-full items-center justify-center gap-2.5 text-[14px] font-bold text-ink md:flex-col">
              <ImagePlus size={22} className="text-slate-400" />
              Add example profile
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
      {/* On a phone Save sits under the thumb, always in reach. It sticks to the foot of the page scroll: a fixed bar floats mid screen in iOS Safari after the keyboard closes. */}
      <div className="sticky bottom-0 z-30 -mx-4 -mb-10 mt-auto border-t border-line bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:hidden">
        {error ? <div className="mb-2 text-center text-[13px] font-bold text-danger">{error}</div> : null}
        {saveButton("w-full")}
      </div>
    </div>
  );
}
