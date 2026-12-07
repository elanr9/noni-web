<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Supabase access

You HAVE full admin access to the live Noni Supabase project. Read `SUPABASE_ACCESS.md` in this repo before claiming otherwise or asking for credentials. Migrations in `supabase/migrations/` are not auto applied; apply them via the Management API as documented there.

# Copy: no AI slop

Every screen, page, card and chat line uses as few words as possible.

- No subtitles. A title is followed by the thing to do (a button, a field, the content), never by a sentence restating or selling it ("Get started with Noni in a minute.", "Sign in to your Noni account." are banned). Copy the owner wrote word for word, like the landing hero subtitle, stays.
- Titles are 2 to 4 plain words. Buttons say the action.
- No helper or reassurance lines ("It only takes a minute", "We'll handle the rest", "No credit card required") unless the owner asked for that exact line.
- Noni speaks as software that does things automatically, never as "we do it for you".
- No dashes as punctuation, no emoji, no hype words.

When in doubt, delete the line.

# Layout: no scrolling, ever

No page scrolls, on a laptop or on a phone. This is the owner's rule for every screen (2026-12-01: "no scrolling ever").

- When content does not fit one screen, split it: tabs, a switch that shows one thing at a time, steps, or paging. Never let the page or a panel inside it scroll.
- One step at a time. A flow shows the step in hand and its one action; the other steps are a strip, not a list of rows.
- Check every new or changed screen at about 1440x900, at 390x844 AND at a short laptop window, about 1210x600, before calling it done. The short one is the size the owner's own browser shows (2026-12-07: a screen that fit 900 tall scrolled there). Size a screen from the room it has (`100cqh`), never from its content. The dashboard frame scrolls inside `.page-scroll`, so measure that, not the document.
- A chat transcript and a long table page instead of growing the screen.
