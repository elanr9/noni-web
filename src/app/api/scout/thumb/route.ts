/* Scout pictures are never stored. A TikTok cover or profile picture is read
   the way a link preview reads it: the page's own preview picture, looked up
   when it is shown, and the browser is sent on to it. (Instagram posts need
   no lookup: their picture has an address of its own, see scout-thumbs.) */

import type { NextRequest } from "next/server";

import { TIKTOK_PAGE } from "@/lib/scout-thumbs";

const PREVIEW = /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i;

const PICTURE = /^https:\/\/[a-z0-9.-]+\.(tiktokcdn(-[a-z]+)?|ttwstatic)\.com\//i;
const AVATAR = /"avatarThumbUrl":"([^"]+)"/;

function miss(): Response {
  return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
}

export async function GET(request: NextRequest): Promise<Response> {
  const page = request.nextUrl.searchParams.get("u") ?? "";
  /* Only TikTok profile and video pages: this is not an open redirect. */
  if (!TIKTOK_PAGE.test(page)) return miss();
  try {
    const res = await fetch(page, {
      headers: { "User-Agent": "facebookexternalhit/1.1" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return miss();
    let found = PREVIEW.exec(await res.text())?.[1]?.replace(/&amp;/g, "&");
    /* Some profiles answer a preview with TikTok's own logo. Their picture is
       still on the page TikTok gives other sites to embed the profile. */
    if ((!found || !PICTURE.test(found)) && !page.includes("/video/")) {
      const embed = await fetch(page.replace("tiktok.com/@", "tiktok.com/embed/@"), {
        headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
      if (embed.ok) found = AVATAR.exec(await embed.text())?.[1]?.replace(/\\u0026/g, "&");
    }
    if (!found || !PICTURE.test(found)) return miss();
    return new Response(null, {
      status: 302,
      /* The picture's own address is good for months; a day here keeps it current. */
      headers: { Location: found, "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  } catch {
    return miss();
  }
}
