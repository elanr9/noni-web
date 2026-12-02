/* What every creator account copies: three username ideas, the profile name,
   the bio, the link in bio and a screenshot of an account that gets it right.
   Lives in companies.settings.account_template; the screenshot sits in the
   account-verification bucket under the company folder. The name rules mirror
   lib/company-copy.ts in the app, which is what creators see. Keep this
   module free of server only imports. */

export const ACCOUNT_TEMPLATE_BUCKET = "account-verification";
export const BIO_MAX = 150;

export function exampleScreenshotPath(companyId: string): string {
  return `${companyId}/template/example-screenshot.jpg`;
}

export interface AccountTemplateFields {
  /** Always three slots; empty ones are dropped on save. */
  usernames: string[];
  name: string;
  bio: string;
  link: string;
  /** What creators' feeds should be about, typed by a person ("college recruitment"). The app says Search {niche} topics. */
  niche: string;
}

export function readAccountTemplate(settings: unknown): AccountTemplateFields & { examplePath: string | null } {
  const raw =
    settings && typeof settings === "object" && !Array.isArray(settings)
      ? (settings as Record<string, unknown>).account_template
      : null;
  const t = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const ideas = Array.isArray(t.username_ideas) ? t.username_ideas.filter((x): x is string => typeof x === "string") : [];
  return {
    usernames: [0, 1, 2].map((n) => ideas[n] ?? ""),
    name: str(t.display_name),
    bio: str(t.instagram_bio) || str(t.tiktok_bio) || str(t.bio),
    link: str(t.instagram_link),
    niche: str(t.niche),
    examplePath: str(t.example_screenshot_path) || null,
  };
}

function handleToken(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** A username idea with the creator's first name put in, no @. "name" at
    either end is where the name goes; any other idea gets the name in front. */
export function usernameFromIdea(idea: string, firstName: string): string {
  const first = handleToken(firstName).slice(0, 12) || "creator";
  const raw = idea
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9._]/g, "");
  if (!/[a-z0-9]/.test(raw)) return "";
  let out: string;
  if (raw === "name") out = first;
  else if (/^name[._]/.test(raw)) out = first + raw.slice(4);
  else if (raw.endsWith("name")) out = raw.slice(0, -4) + first;
  else if (/^[._]/.test(raw)) out = first + raw;
  else out = `${first}.${raw}`;
  return out.slice(0, 30).replace(/[._]+$/, "");
}

/** The profile name with the creator's first name put in: the word "name" is
    replaced, else the name leads. */
export function displayNameFromIdea(idea: string, firstName: string): string {
  const text = idea.replace(/\s+/g, " ").trim();
  if (!text) return "";
  const first = firstName.trim() || "Creator";
  return /\bname\b/i.test(text) ? text.replace(/\bname\b/i, first) : `${first} | ${text}`;
}

/* The admin never writes the word "name". They write each username and the
   profile name the way their own would read, with their own first name in
   it, and these turn that back into the saved idea, where "name" marks where
   each creator's first name goes. */

/** A username written with the admin's own first name, as the saved idea. */
export function ideaFromExample(example: string, adminFirstName: string): string {
  const raw = example
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9._]/g, "");
  const first = handleToken(adminFirstName).slice(0, 12);
  if (!raw || first.length < 2) return raw;
  if (raw === first) return "name";
  if (raw.startsWith(first) && /[._]/.test(raw[first.length] ?? "")) return `name${raw.slice(first.length)}`;
  if (first.length >= 3 && raw.endsWith(first) && raw.length > first.length) return `${raw.slice(0, -first.length)}name`;
  return raw;
}

/** A profile name written with the admin's own first name, as the saved idea. */
export function nameIdeaFromExample(example: string, adminFirstName: string): string {
  const text = example.replace(/\s+/g, " ").trim();
  const first = adminFirstName.trim();
  if (!text || !first) return text;
  const escaped = first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu"), "$1name");
}
