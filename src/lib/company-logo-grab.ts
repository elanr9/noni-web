import { COMPANY_LOGO_BUCKET, COMPANY_LOGO_MAX_BYTES } from "@/lib/company-logo";
import { homePage, logoCandidates } from "@/lib/site-logo";
import { createServiceClient } from "@/lib/supabase/service";

/* Server only. A company never has to upload its logo: the first time Noni
   knows the website and has no logo, it takes the site's own icon. Tried
   once per website (companies.settings.logo_grab), so a site without a usable
   icon costs one look and the Upload your logo step stays as the way in. */

const TIMEOUT_MS = 3000;
/** The whole look, however many places it tries. */
const BUDGET_MS = 6000;
const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};
/* Some sites answer a script with nothing; a plain browser name gets the page. */
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; logo-fetch)", accept: "text/html,image/*;q=0.9,*/*;q=0.5" };

async function get(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, { headers: HEADERS, redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

/** The site's logo as bytes, or null when it shows none Noni can use. */
export async function findSiteLogo(website: string): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  const home = homePage(website);
  if (!home) return null;
  const stopAt = Date.now() + BUDGET_MS;
  const page = await get(home);
  const html = page ? (await page.text().catch(() => "")).slice(0, 600_000) : "";
  /* The page address after redirects, so relative icon links resolve. */
  for (const url of logoCandidates(html, page?.url || home)) {
    if (Date.now() > stopAt) break;
    const res = await get(url);
    if (!res) continue;
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!EXT[type]) continue;
    const bytes = await res.arrayBuffer().catch(() => null);
    if (!bytes || bytes.byteLength < 200 || bytes.byteLength > COMPANY_LOGO_MAX_BYTES) continue;
    return { bytes, type };
  }
  return null;
}

/** Gives the company its website's logo when it has none. The saved path, or null. Never throws. */
export async function grabCompanyLogo(companyId: string): Promise<string | null> {
  if (!companyId) return null;
  try {
    const db = createServiceClient();
    const { data } = await db.from("companies").select("logo_path, website, settings").eq("id", companyId).maybeSingle();
    const row = data as { logo_path?: string | null; website?: string | null; settings?: unknown } | null;
    const website = (row?.website ?? "").trim();
    if (!row || row.logo_path || !website) return null;
    const settings = row.settings && typeof row.settings === "object" && !Array.isArray(row.settings) ? (row.settings as Record<string, unknown>) : {};
    if (settings.logo_grab === website) return null;

    const found = await findSiteLogo(website);
    let path: string | null = null;
    if (found) {
      path = `${companyId}/logo-${Date.now()}.${EXT[found.type]}`;
      const { error } = await db.storage.from(COMPANY_LOGO_BUCKET).upload(path, found.bytes, { contentType: found.type, upsert: false });
      if (error) path = null;
    }
    /* Only where there is still no logo: an upload made meanwhile wins. */
    const patch = { settings: { ...settings, logo_grab: website }, ...(path ? { logo_path: path } : {}) };
    const { data: saved } = await db.from("companies").update(patch).eq("id", companyId).is("logo_path", null).select("id");
    return path && saved?.length ? path : null;
  } catch {
    return null;
  }
}
