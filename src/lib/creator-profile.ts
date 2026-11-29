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
  { key: "social", label: "Social" },
  { key: "finance", label: "Finance" },
  { key: "entertainment", label: "Entertainment" },
  { key: "music", label: "Music" },
  { key: "fitness", label: "Fitness" },
  { key: "education", label: "Education" },
  { key: "travel", label: "Travel" },
  { key: "lifestyle", label: "Lifestyle" },
  { key: "tech", label: "Tech" },
  { key: "photo_video", label: "Photo" },
  { key: "food", label: "Food" },
  { key: "home_family", label: "Family" },
  { key: "fashion_beauty", label: "Beauty" },
  { key: "sports", label: "Sports" },
  { key: "gaming", label: "Gaming" },
  { key: "other", label: "Other" },
] as const;

/* Every language a creator can pick, found by search. The first ten are the
   ones brands ask for most and are offered before anything is typed; the rest
   are alphabetical. One not listed can be typed in and added as written.
   Keep in step with the app's lib/marketplace.ts. */
export const LANGUAGES = [
  "English", "Spanish", "Chinese", "French", "Portuguese", "Arabic", "Hindi", "Korean",
  "Tagalog", "Vietnamese", "Abkhaz", "Afar", "Afrikaans", "Akan", "Albanian", "American Sign Language",
  "Amharic", "Aragonese", "Armenian", "Assamese", "Avar", "Aymara", "Azerbaijani", "Bambara",
  "Bashkir", "Basque", "Belarusian", "Bengali", "Bislama", "Bosnian", "Breton", "Bulgarian",
  "Burmese", "Cantonese", "Catalan", "Cebuano", "Chamorro", "Chechen", "Cherokee", "Chichewa",
  "Chuvash", "Cornish", "Corsican", "Cree", "Croatian", "Czech", "Danish", "Dari",
  "Dhivehi", "Dutch", "Dzongkha", "Esperanto", "Estonian", "Ewe", "Faroese", "Fijian",
  "Filipino", "Finnish", "Frisian", "Fula", "Galician", "Georgian", "German", "Greek",
  "Greenlandic", "Guarani", "Gujarati", "Haitian Creole", "Hausa", "Hawaiian", "Hebrew", "Herero",
  "Hmong", "Hungarian", "Icelandic", "Igbo", "Ilocano", "Indonesian", "Inuktitut", "Irish",
  "Italian", "Japanese", "Javanese", "Kannada", "Kanuri", "Kashmiri", "Kazakh", "Khmer",
  "Kikuyu", "Kinyarwanda", "Kirundi", "Kongo", "Kurdish", "Kyrgyz", "Lao", "Latin",
  "Latvian", "Limburgish", "Lingala", "Lithuanian", "Luganda", "Luxembourgish", "Macedonian", "Malagasy",
  "Malay", "Malayalam", "Maltese", "Mandarin", "Manx", "Maori", "Marathi", "Marshallese",
  "Mongolian", "Montenegrin", "Nauruan", "Navajo", "Ndebele", "Nepali", "Norwegian", "Occitan",
  "Odia", "Ojibwe", "Oromo", "Ossetian", "Pashto", "Persian", "Polish", "Punjabi",
  "Quechua", "Romanian", "Romansh", "Russian", "Sami", "Samoan", "Sango", "Sanskrit",
  "Sardinian", "Scottish Gaelic", "Serbian", "Shona", "Sindhi", "Sinhala", "Slovak", "Slovenian",
  "Somali", "Sotho", "Sundanese", "Swahili", "Swati", "Swedish", "Tahitian", "Tajik",
  "Tamil", "Tatar", "Telugu", "Thai", "Tibetan", "Tigrinya", "Tongan", "Tsonga",
  "Tswana", "Turkish", "Turkmen", "Twi", "Ukrainian", "Urdu", "Uyghur", "Uzbek",
  "Venda", "Walloon", "Welsh", "Wolof", "Xhosa", "Yiddish", "Yoruba", "Zhuang",
  "Zulu",
].map((label) => ({ key: label.toLowerCase().replace(/\s+/g, "_"), label }));

const LANGUAGE_MATCHES = 8;

export function languageLabel(key: string): string {
  return LANGUAGES.find((l) => l.key === key)?.label ?? key.replace(/_/g, " ").replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
}

/** Languages to offer for what has been typed, without the ones already picked: names that start with it, then names that contain it. Nothing typed gives the most asked for. */
export function searchLanguages(query: string, picked: readonly string[]): { key: string; label: string }[] {
  const q = query.trim().toLowerCase();
  const open = LANGUAGES.filter((l) => !picked.includes(l.key));
  if (!q) return open.slice(0, LANGUAGE_MATCHES);
  const starts = open.filter((l) => l.label.toLowerCase().startsWith(q));
  const inside = open.filter((l) => !l.label.toLowerCase().startsWith(q) && l.label.toLowerCase().includes(q));
  return [...starts, ...inside].slice(0, LANGUAGE_MATCHES);
}

/** The key a typed language is saved under when it is not on the list. Null when it is listed, already picked, or not a name. */
export function customLanguageKey(query: string, picked: readonly string[]): string | null {
  const name = query.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 40 || !/^[\p{L}][\p{L} '().-]*$/u.test(name)) return null;
  const key = name.toLowerCase().replace(/\s+/g, "_");
  if (picked.includes(key) || LANGUAGES.some((l) => l.key === key || l.label.toLowerCase() === name.toLowerCase())) return null;
  return key;
}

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
