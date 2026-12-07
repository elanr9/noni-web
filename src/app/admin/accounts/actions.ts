"use server";

import { revalidatePath } from "next/cache";
import { callEdgeFunction } from "@/lib/edge";

import {
  ACCOUNT_TEMPLATE_BUCKET,
  BIO_MAX,
  exampleScreenshotPath,
  type AccountTemplateFields,
} from "@/lib/account-template";
import { getAdminData } from "@/lib/admin/data";
import { deriveSetupStatus } from "@/lib/admin/setup";
import { getSessionProfile, isCompanyAdmin, isPlatformAdmin } from "@/lib/auth";
import { isStaleCompany, STALE_COMPANY_ERROR } from "@/lib/stale-company";
import { createServiceClient } from "@/lib/supabase/service";

/* Creator accounts page actions. Each takes the company id the page was
   rendered for, so a page left open across a company switch never writes to
   another company. */

type Gate = { ok: true; companyId: string } | { ok: false; error: string };

async function gate(renderedFor: string): Promise<Gate> {
  const { profile } = await getSessionProfile();
  if (!isCompanyAdmin(profile) && !isPlatformAdmin(profile)) {
    return { ok: false, error: "Only the company admin can change this." };
  }
  if (isStaleCompany(profile?.active_company_id, renderedFor)) {
    return { ok: false, error: STALE_COMPANY_ERROR };
  }
  return { ok: true, companyId: renderedFor };
}

/** Where the browser sends a new screenshot. It is not shown to creators
    until the template is saved with `exampleUploaded`. */
export async function exampleUploadTarget(
  renderedFor: string,
): Promise<{ ok: true; path: string; token: string } | { ok: false; error: string }> {
  const g = await gate(renderedFor);
  if (!g.ok) return g;
  const path = exampleScreenshotPath(g.companyId);
  const { data, error } = await createServiceClient()
    .storage.from(ACCOUNT_TEMPLATE_BUCKET)
    .createSignedUploadUrl(path, { upsert: true });
  if (error || !data) return { ok: false, error: "Could not start the upload. Try again." };
  return { ok: true, path, token: data.token };
}

/** What the page shows once this save leaves the setup step done. */
export type StepDoneInfo = {
  done: number;
  total: number;
  /** The step to go to next; null when setup is finished. */
  next: { title: string; href: string } | null;
};

function isReady(t: Record<string, unknown>): boolean {
  const text = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  return (
    Array.isArray(t.username_ideas) &&
    t.username_ideas.some(text) &&
    text(t.display_name) &&
    (text(t.instagram_bio) || text(t.tiktok_bio) || text(t.bio)) &&
    text(t.example_screenshot_path)
  );
}

/* The reward is for the setup step: shown when this save finished it, and on
   any later save while the company is still setting up, so the admin is
   walked on to what is next. Once setup is over a save is just a save. */
async function stepDoneAfterSave(companyId: string, wasReady: boolean): Promise<StepDoneInfo | null> {
  try {
    const setup = deriveSetupStatus(await getAdminData(companyId));
    const step = setup.steps.find((s) => s.key === "accounts");
    if (!step?.done) return null;
    if (wasReady && setup.complete) return null;
    const next = setup.steps.find((s) => !s.done) ?? null;
    return { done: setup.doneCount, total: setup.steps.length, next: next ? { title: next.title, href: next.href } : null };
  } catch {
    return null;
  }
}

export async function saveAccountTemplate(
  renderedFor: string,
  input: AccountTemplateFields & { exampleUploaded: boolean },
): Promise<{ ok: true; stepDone: StepDoneInfo | null } | { ok: false; error: string }> {
  const g = await gate(renderedFor);
  if (!g.ok) return g;
  const db = createServiceClient();
  const { data, error: readError } = await db
    .from("companies")
    .select("settings")
    .eq("id", g.companyId)
    .single();
  if (readError) return { ok: false, error: "Could not save. Try again." };
  const settings =
    data.settings && typeof data.settings === "object" && !Array.isArray(data.settings)
      ? (data.settings as Record<string, unknown>)
      : {};
  const had =
    settings.account_template && typeof settings.account_template === "object" && !Array.isArray(settings.account_template)
      ? (settings.account_template as Record<string, unknown>)
      : {};
  const bio = input.bio.trim().slice(0, BIO_MAX);
  const { error } = await db
    .from("companies")
    .update({
      settings: {
        ...settings,
        // Search phrases and anything else the app keeps here stay as they are.
        account_template: {
          ...had,
          // One bio for both apps.
          instagram_bio: bio,
          tiktok_bio: bio,
          instagram_link: input.link.trim().slice(0, 300),
          username_ideas: input.usernames
            .map((u) => u.trim().slice(0, 30))
            .filter(Boolean)
            .slice(0, 3),
          display_name: input.name.trim().slice(0, 60),
          niche: input.niche.trim().slice(0, 40),
          ...(input.exampleUploaded ? { example_screenshot_path: exampleScreenshotPath(g.companyId) } : {}),
        },
      },
    })
    .eq("id", g.companyId);
  if (error) return { ok: false, error: "Could not save. Try again." };
  revalidatePath("/admin/accounts");
  return { ok: true, stepDone: await stepDoneAfterSave(g.companyId, isReady(had)) };
}


/** What Noni suggests for the creator accounts, written from the company's
    confirmed summary. Nothing is saved: the page fills its empty fields
    with it and the company saves. null when there is no summary yet. */
export type AccountSuggestion = { niche: string; handleWords: string[]; nameTail: string; bio: string };

export async function suggestAccountTemplate(renderedFor: string): Promise<AccountSuggestion | null> {
  const g = await gate(renderedFor);
  if (!g.ok) return null;
  try {
    const { data, error } = await callEdgeFunction<{
      template: { niche?: string; handle_words?: string[]; name_tail?: string; bio?: string } | null;
    }>("brain-survey", { action: "account_template" });
    const t = error === null ? data?.template : null;
    if (!t) return null;
    return {
      niche: t.niche ?? "",
      handleWords: Array.isArray(t.handle_words) ? t.handle_words.filter((w) => typeof w === "string") : [],
      nameTail: t.name_tail ?? "",
      bio: t.bio ?? "",
    };
  } catch {
    return null;
  }
}
