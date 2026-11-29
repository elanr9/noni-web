import { NextResponse, type NextRequest } from "next/server";

/* The thumbnail for a pasted TikTok link, through TikTok's public oEmbed
   (the browser cannot call it directly). Only tiktok.com links. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url") ?? "";
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return NextResponse.json({ thumb: null }, { status: 400 });
  }
  if (!/(^|\.)tiktok\.com$/.test(host)) return NextResponse.json({ thumb: null }, { status: 400 });
  try {
    const res = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, { next: { revalidate: 86400 } });
    if (!res.ok) return NextResponse.json({ thumb: null });
    const j = (await res.json()) as { thumbnail_url?: string };
    return NextResponse.json({ thumb: j.thumbnail_url ?? null });
  } catch {
    return NextResponse.json({ thumb: null });
  }
}
