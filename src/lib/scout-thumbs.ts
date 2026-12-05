/* Where a Scout picture comes from. Nothing is copied into storage: a post's
   cover and a profile picture are asked for when they are shown, the way a
   link preview does it. */

/** A TikTok profile or video page, and nothing else. */
export const TIKTOK_PAGE = /^https:\/\/www\.tiktok\.com\/@[A-Za-z0-9._]{1,40}(\/video\/\d{5,25})?\/?$/;

const INSTAGRAM_POST = /^https:\/\/www\.instagram\.com\/(?:[A-Za-z0-9._]+\/)?(?:p|reel|reels|tv)\/([A-Za-z0-9_-]{5,40})/;

function viaTikTok(page: string): string | null {
  const clean = page.split("?")[0];
  return TIKTOK_PAGE.test(clean) ? `/api/scout/thumb?u=${encodeURIComponent(clean)}` : null;
}

/** The cover of a post, from the post's own link. Null when the link is neither platform's. */
export function coverSrc(postUrl: string): string | null {
  const code = INSTAGRAM_POST.exec(postUrl)?.[1];
  /* Instagram serves a post's picture at this address, no lookup needed. */
  if (code) return `https://www.instagram.com/p/${code}/media/?size=m`;
  return viaTikTok(postUrl);
}

/** A creator's profile picture. Instagram gives none to ask for, so the small copy kept at search time is used. */
export function faceSrc(platform: string, handle: string, kept: string | null): string | null {
  if (platform === "tiktok") return viaTikTok(`https://www.tiktok.com/@${handle.replace(/^@/, "")}`);
  return kept;
}
