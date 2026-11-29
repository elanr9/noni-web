/* The creator profile: what brands see, sort and filter on. The same lists
   live in the noni repo (lib/marketplace.ts and the apply-chat edge
   function); keep the three in step. */

export type Gender = "female" | "male" | "nonbinary" | "undisclosed";

export type CreatorProfile = {
  birth_year: number | null;
  gender: Gender | null;
  country: string | null;
  location: string | null;
  languages: string[];
  niches: string[];
  tiktok: string | null;
  tiktok_followers: number | null;
  instagram: string | null;
  instagram_followers: number | null;
  youtube: string | null;
  youtube_followers: number | null;
  portfolio: { url: string; note?: string }[];
  listed: boolean;
};

export const MAX_LANGUAGES = 5;
export const MAX_NICHES = 5;
export const MAX_VIDEOS = 3;

export const NICHES = [
  { key: "social", label: "Social and communication" },
  { key: "finance", label: "Finance and commerce" },
  { key: "entertainment", label: "Entertainment and media" },
  { key: "music", label: "Music" },
  { key: "fitness", label: "Health and fitness" },
  { key: "education", label: "Education and learning" },
  { key: "travel", label: "Travel and local" },
  { key: "lifestyle", label: "Lifestyle" },
  { key: "tech", label: "Tech and AI" },
  { key: "photo_video", label: "Photo and video" },
  { key: "food", label: "Food and drink" },
  { key: "home_family", label: "Home and family" },
  { key: "fashion_beauty", label: "Fashion and beauty" },
  { key: "sports", label: "Sports" },
  { key: "gaming", label: "Gaming" },
  { key: "other", label: "Other" },
] as const;

export const LANGUAGES = [
  "English", "Spanish", "Portuguese", "French", "German", "Italian", "Dutch",
  "Arabic", "Hindi", "Urdu", "Bengali", "Chinese", "Japanese", "Korean",
  "Vietnamese", "Thai", "Indonesian", "Tagalog", "Turkish", "Russian",
].map((label) => ({ key: label.toLowerCase(), label }));

export const COUNTRIES = [
  { key: "US", label: "United States" },
  { key: "CA", label: "Canada" },
  { key: "GB", label: "United Kingdom" },
  { key: "AU", label: "Australia" },
];

export const GENDERS: { key: Gender; label: string }[] = [
  { key: "female", label: "Female" },
  { key: "male", label: "Male" },
  { key: "nonbinary", label: "Non-binary" },
  { key: "undisclosed", label: "Prefer not to say" },
];

export const EMPTY_PROFILE: CreatorProfile = {
  birth_year: null,
  gender: null,
  country: null,
  location: null,
  languages: [],
  niches: [],
  tiktok: null,
  tiktok_followers: null,
  instagram: null,
  instagram_followers: null,
  youtube: null,
  youtube_followers: null,
  portfolio: [],
  listed: true,
};

export function ageFromBirthYear(year: number | null): number | null {
  return year ? new Date().getFullYear() - year : null;
}

export function birthYearFromAge(age: number): number {
  return new Date().getFullYear() - age;
}

export const isLink = (u: string) => /^https?:\/\/\S+\.\S+/i.test(u.trim());
export const cleanHandle = (v: string) => v.trim().replace(/^@+/, "").replace(/\s+/g, "");

export type VideoPlatform = "tiktok" | "instagram" | "youtube" | "other";

export function videoPlatform(url: string): VideoPlatform {
  const u = url.toLowerCase();
  if (u.includes("tiktok.com")) return "tiktok";
  if (u.includes("instagram.com")) return "instagram";
  if (u.includes("youtube.com") || u.includes("youtu.be")) return "youtube";
  return "other";
}

export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

/** 18400 to 18.4K. */
export function shortCount(n: number | null | undefined): string | null {
  if (n == null || n <= 0) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, "")}K`;
  return String(n);
}
