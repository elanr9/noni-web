"use client";

import { BriefsLibraryView } from "@/components/manager/briefs/library/BriefsLibraryView";
import type { Understanding, UploadApi } from "@/lib/manager/brief-import-client";
import type { LinkApi } from "@/lib/manager/reference-brief-client";
import type { Brief, BriefType, FillResponse, PlannedPost } from "@/lib/manager/brief-library";

/* Dev preview: the Briefs library with Upload brief answered from canned
   posts, so the whole flow runs with no session and no model. A recorded run
   can be replayed by setting window.__briefImportReplay = { posts, written }. */

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const SAMPLE: [string, BriefType][] = [
  ["I wrote my whole essay in 10 minutes", "Talking Head"],
  ["Reacting to my professor's feedback", "Greenscreen"],
  ["5 study apps I cannot live without", "Slideshow"],
  ["Things that just make sense in college", "Long Text"],
  ["Why I stopped pulling all nighters", "Talking Head"],
  ["The essay hack nobody tells freshmen", "Talking Head"],
  ["My GPA before and after", "Slideshow"],
  ["What I do the night before a deadline", "Talking Head"],
];

type Replay = { posts: PlannedPost[]; written: (FillResponse & { index: number })[] };

function canned(post: PlannedPost): FillResponse {
  const spoken = post.type === "Talking Head" || post.type === "Greenscreen";
  if (post.type === "Long Text") return { title: post.title, clips: [{ onScreen: "when you finish the essay at 9pm instead of 4am" }] };
  return {
    title: post.title,
    phrase: "how to write essays faster",
    caption: "How to write essays faster when finals are close.",
    tags: ["#studytok", "#college"],
    outline_note: "Video on how you write essays faster",
    clips: [
      { say: spoken ? `${post.title}.` : "", onScreen: post.title },
      { say: spoken ? "I used to spend six hours on one essay." : "", onScreen: "6 hours per essay", shot: "At your desk, laptop open." },
      { say: spoken ? "Now it outlines and drafts in my own voice." : "", onScreen: "Drafts in your voice", shot: "Screen recording of a draft." },
      { say: spoken ? "Search Inkbound if finals are coming up." : "", onScreen: "Search Inkbound", cta: true },
    ],
  };
}

let failedOnce = false;
let moreAsked = 0;

/* What a read of a brief looks like: rules of several kinds, posts it holds, one thing missing. */
const UNDERSTOOD: Understanding = {
  productName: "Stride Coach",
  product: "A running app for people starting from zero or coming back after a break. It builds a plan from one question and reshuffles the week when a run is missed.",
  audience: "Adults 22 to 45 who think they are not a runner.",
  tone: "Kind. Zero shame. The friend who also hated running.",
  asked: 0,
  rules: [
    { id: "r1", kind: "say", text: '"It never makes you catch up" must be said or shown in every video, word for word.', applies: "", need: "all", where: "anywhere", exact: ["It never makes you catch up"] },
    { id: "r2", kind: "show", text: "A real run. You, outside or on a treadmill, actually moving. At least one clip.", applies: "", need: "judge", where: "anywhere", exact: [] },
    { id: "r3", kind: "never_say", text: "lose weight, weight loss, burn calories, fat, shred, beach body, no excuses, lazy, beast mode, crush it", applies: "", need: "none", where: "anywhere", exact: ["lose weight", "weight loss"] },
    { id: "r4", kind: "claim", text: "No pace, distance or time result as a promise. No health claims.", applies: "", need: "judge", where: "anywhere", exact: [] },
    { id: "r5", kind: "disclosure", text: "#StridePartner in the caption. Always first tag.", applies: "", need: "all", where: "caption", exact: ["#StridePartner"] },
    { id: "r6", kind: "tag", text: "Also use #couchto5k OR #runningforbeginners, one of them, not both. Max 4 tags.", applies: "", need: "one", where: "caption", exact: ["#couchto5k", "#runningforbeginners"] },
    { id: "r7", kind: "cta", text: '"First two weeks are free" and tell them to search Stride Coach. Never say "link in bio".', applies: "", need: "all", where: "anywhere", exact: ["First two weeks are free"] },
    { id: "r8", kind: "format", text: "5 to 7 slides.", applies: "slideshows", need: "judge", where: "anywhere", exact: [] },
  ],
  facts: [{ id: "doc:1", wording: "Free for the first 2 weeks of any plan, then $8 a month.", qualifier: null }],
  examples: [
    { name: 'Template A: "I quit ___ times"', kind: "template", type: "Talking Head", text: "", link: "" },
    { name: 'Template B: "Run with me, week [X]"', kind: "template", type: "Talking Head", text: "", link: "" },
    { name: 'Template C: "What nobody tells you"', kind: "template", type: "Slideshow", text: "", link: "" },
    { name: 'Template D: "The comeback"', kind: "template", type: "Talking Head", text: "", link: "" },
  ],
  formats: [],
  angles: ["Winter running", "Running with a stroller", "Lunch break runs"],
  hooks: [],
  limits: { tagsMin: 0, tagsMax: 4, secondsMin: 20, secondsMax: 40, slidesMin: 5, slidesMax: 7 },
  gaps: [{ question: "Can creators say the price?", why: "The brief gives it but does not say." }],
  leftOut: ["monthly quota"],
  read: { parts: 1, chars: 3500, cut: false },
};

const samplePosts = (): PlannedPost[] =>
  (window as unknown as { __briefImportReplay?: Replay }).__briefImportReplay?.posts ?? SAMPLE.map(([title, type], index) => ({ index, title, type, origin: "document", angle: "", hook: title }));

const api: UploadApi = {
  read: async (_company, _files, _link, handlers) => {
    handlers.onSkipped?.([]);
    for (let done = 0; done < 3; done += 1) {
      handlers.onPart?.(done, 3);
      await wait(500);
    }
    return { importId: "preview", understanding: UNDERSTOOD };
  },
  pitch: async (_id, _understanding, more, handlers) => {
    await wait(700);
    // A second batch adds two, a third finds nothing new.
    const posts: PlannedPost[] = more
      ? moreAsked++ === 0
        ? [
            { index: samplePosts().length, title: "My lunch break run in work clothes", type: "Talking Head", origin: "new", angle: "", hook: "" },
            { index: samplePosts().length + 1, title: "Things my stroller has seen", type: "Slideshow", origin: "new", angle: "", hook: "" },
          ]
        : []
      : samplePosts();
    for (const post of posts) {
      handlers.onPost?.(post);
      await wait(350);
    }
    return { count: posts.length };
  },
  write: async (_id, post) => {
    await wait(1200 + Math.random() * 2600);
    const replay = (window as unknown as { __briefImportReplay?: Replay }).__briefImportReplay;
    if (replay) return replay.written.find((w) => w.index === post.index) ?? canned(post);
    if (post.index === 4 && !failedOnce) {
      failedOnce = true;
      throw new Error("preview failure");
    }
    // One post comes back with something the rule check could not put right.
    if (post.index === 2) return { ...canned(post), check: { rounds: 2, fixed: 1, flags: [{ kind: "rule", rule: "A real run. You, outside or on a treadmill, actually moving.", message: "No slide shows a run." }] } };
    return canned(post);
  },
  finish: () => undefined,
};

/* Add link with canned answers. The kind of post follows a word in the link ("slides", "green", "text"). */
const kindOf = (link: string): BriefType => (/slides|\/p\//.test(link) ? "Slideshow" : /green/.test(link) ? "Greenscreen" : /text/.test(link) ? "Long Text" : "Talking Head");

const linkApi: LinkApi = {
  read: async (link, handlers) => {
    for (const step of ["reading", "transcribing", "sampling_frames", "analyzing"] as const) {
      handlers.onPhase?.(step);
      await wait(1100);
    }
    const type = kindOf(link);
    return { type, media: type === "Slideshow" ? "slideshow" : "video", author: "applyfast", seconds: type === "Long Text" ? 6 : 24, slides: type === "Slideshow" ? 6 : 0, views: 1_240_000 };
  },
  write: async (link) => {
    await wait(2400);
    const type = kindOf(link);
    return { ...canned({ index: 0, title: "Sixty emails and two replies", type, origin: "new", angle: "", hook: "" }), type };
  },
};

export function BriefsPreviewClient({ initial, initialOpen }: { initial: Brief[]; initialOpen: string | null }) {
  return <BriefsLibraryView initial={initial} companyId="preview" initialOpen={initialOpen} uploadApi={api} linkApi={linkApi} />;
}
