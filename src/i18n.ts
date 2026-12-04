// Locales, URL helpers and the copy shared by every page.
// English lives at /, Indonesian at /id/. Lesson copy lives next to each lesson in copy.ts.

export const locales = ["en", "id"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const localeNames: Record<Locale, string> = { en: "English", id: "Bahasa Indonesia" };
export const ogLocales: Record<Locale, string> = { en: "en_US", id: "id_ID" };

export const isLocale = (v: unknown): v is Locale => locales.includes(v as Locale);
export const toLocale = (v: unknown): Locale => (isLocale(v) ? v : defaultLocale);

// "/https/" in English is "/id/https/" in Indonesian.
export function localePath(locale: Locale, path = "/") {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return locale === defaultLocale ? clean : `/${locale}${clean}`;
}

// Drops the locale prefix: "/id/https/" becomes "/https/".
export function stripLocale(pathname: string) {
  const m = pathname.match(/^\/([a-z]{2})(\/.*|$)/);
  return m && isLocale(m[1]) && m[1] !== defaultLocale ? m[2] || "/" : pathname;
}

// Share image for a page: /og/https.png in English, /og/id/https.png in Indonesian.
export const ogPath = (locale: Locale, slug = "index") => `/og${localePath(locale, `/${slug}.png`)}`;

// getStaticPaths for a page under src/pages/[...lang]/: one copy per locale, English unprefixed.
export const localeParams = () => locales.map((l) => ({ params: { lang: l === defaultLocale ? undefined : l } }));

const en = {
  skip: "Skip to content",
  source: "Source ↗",
  language: "Language",
  footer: "Interactive lessons on how the web works",
  homeTitle: "Belajar: learn how the web works by clicking through it",
  homeDescription: "Interactive lessons where you press each step, watch data move, and see the code that runs it.",
  homeHeading: "Learn how the web works by clicking through it",
  homeLead: "Press each step, watch the data move, and read the code that runs it",
  homeCardLine: "Interactive lessons with code you watch run",
  tracks: "Tracks",
  allTracks: "All",
  topics: "Topics",
  allTopics: "All topics",
  topicTitle: (name: string) => `${name} lessons · Belajar`,
  topicDescription: (name: string, n: number) =>
    `${n === 1 ? "One interactive lesson" : `${n} interactive lessons`} on ${name}: press each step, watch the data move, and read the code that runs it.`,
  topicLead: (n: number) => (n === 1 ? "One lesson you click through step by step" : `${n} lessons you click through step by step`),
  topicCardLine: (n: number) => (n === 1 ? "One interactive lesson" : `${n} interactive lessons`),
  minutes: (n: number) => `${n} min`,
  stepByStep: (title: string) => `${title}, step by step · Belajar`,
  allLessons: "All lessons",
  backToAll: "← All lessons",
  next: (title: string) => `Next: ${title}`,
  openLesson: "Open lesson",
  lastLesson: "That's the last lesson",
  back: "Back",
  copyCode: "Copy code",
};

export type UiText = typeof en;

const id: UiText = {
  skip: "Langsung ke isi",
  source: "Kode sumber ↗",
  language: "Bahasa",
  footer: "Pelajaran interaktif tentang cara kerja web",
  homeTitle: "Belajar: pahami cara kerja web dengan mengekliknya sendiri",
  homeDescription: "Pelajaran interaktif: tekan tiap langkah, lihat datanya bergerak, dan baca kode yang menjalankannya.",
  homeHeading: "Pahami cara kerja web dengan mengekliknya sendiri",
  homeLead: "Tekan tiap langkah, lihat datanya bergerak, dan baca kode yang menjalankannya",
  homeCardLine: "Pelajaran interaktif dengan kode yang bisa kamu lihat berjalan",
  tracks: "Jalur",
  allTracks: "Semua",
  topics: "Topik",
  allTopics: "Semua topik",
  topicTitle: (name: string) => `Pelajaran ${name} · Belajar`,
  topicDescription: (name: string, n: number) =>
    `${n} pelajaran interaktif tentang ${name}: tekan tiap langkah, lihat datanya bergerak, dan baca kode yang menjalankannya.`,
  topicLead: (n: number) => `${n} pelajaran yang kamu klik langkah demi langkah`,
  topicCardLine: (n: number) => `${n} pelajaran interaktif`,
  minutes: (n: number) => `${n} menit`,
  stepByStep: (title: string) => `${title}, langkah demi langkah · Belajar`,
  allLessons: "Semua pelajaran",
  backToAll: "← Semua pelajaran",
  next: (title: string) => `Berikutnya: ${title}`,
  openLesson: "Buka pelajaran",
  lastLesson: "Ini pelajaran terakhir",
  back: "Kembali",
  copyCode: "Salin kode",
};

export const ui: Record<Locale, UiText> = { en, id };
