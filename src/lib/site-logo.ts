/* Finding a company's logo on its own website, so nobody has to upload one.
   Pure: takes the home page's HTML and says where to look, best first. The
   fetching lives in company-logo-grab.ts. */

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "").trim() : null;
}

function absolute(href: string | null | undefined, base: string): string | null {
  if (!href || href.startsWith("data:")) return null;
  try {
    const u = new URL(href, base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The biggest side an icon link says it has; 0 when it does not say. */
function iconSize(tag: string): number {
  const sizes = attr(tag, "sizes") ?? "";
  if (/any/i.test(sizes)) return 1024;
  return Math.max(0, ...[...sizes.matchAll(/(\d+)x(\d+)/gi)].map((m) => Number(m[1])));
}

function jsonLdLogos(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (node: unknown): void => {
        if (Array.isArray(node)) return node.forEach(walk);
        if (!node || typeof node !== "object") return;
        const o = node as Record<string, unknown>;
        const logo = o.logo;
        if (typeof logo === "string") out.push(logo);
        else if (logo && typeof logo === "object" && typeof (logo as { url?: unknown }).url === "string") out.push((logo as { url: string }).url);
        Object.values(o).forEach(walk);
      };
      walk(JSON.parse(m[1]));
    } catch {
      /* A page's broken JSON is not ours to fix. */
    }
  }
  return out;
}

/**
 * Where the logo is likely to be, best first: the square app icon the site
 * made for phones, its other icons from big to small, the logo it declares
 * for search engines, then the two addresses sites keep icons at by habit.
 * A share picture (og:image) is a banner, not a logo, so it is never used.
 */
export function logoCandidates(html: string, pageUrl: string): string[] {
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const touch: { url: string; size: number }[] = [];
  const icons: { url: string; size: number }[] = [];
  for (const tag of links) {
    const rel = (attr(tag, "rel") ?? "").toLowerCase();
    const url = absolute(attr(tag, "href"), pageUrl);
    if (!url) continue;
    if (rel.includes("apple-touch-icon")) touch.push({ url, size: iconSize(tag) || 180 });
    else if (/\bicon\b/.test(rel) && !rel.includes("mask-icon")) icons.push({ url, size: iconSize(tag) });
  }
  const bySize = (a: { size: number }, b: { size: number }) => b.size - a.size;
  const out = [
    ...touch.sort(bySize).map((t) => t.url),
    ...icons.filter((i) => i.size >= 64 || /\.svg(\?|$)/i.test(i.url)).sort(bySize).map((i) => i.url),
    ...jsonLdLogos(html).map((u) => absolute(u, pageUrl)),
    ...icons.filter((i) => i.size < 64 && !/\.svg(\?|$)/i.test(i.url)).sort(bySize).map((i) => i.url),
    absolute("/apple-touch-icon.png", pageUrl),
    absolute("/favicon.png", pageUrl),
    absolute("/favicon.svg", pageUrl),
  ].filter((u): u is string => Boolean(u));
  return [...new Set(out)].slice(0, 8);
}

/** "inkbound.ai" or a full address, as the https home page; null when it is not a public site. */
export function homePage(website: string): string | null {
  const raw = website.trim();
  if (!raw) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = u.hostname.toLowerCase();
    if (!host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":")) return null;
    if (host === "localhost" || /\.(local|internal|lan|test)$/.test(host)) return null;
    return `https://${host}/`;
  } catch {
    return null;
  }
}
