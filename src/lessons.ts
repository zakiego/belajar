import type { IconName } from "./kit/icons";
import type { Locale } from "./i18n";

type LessonText = { title: string; summary: string; topic: string };

export type Lesson = {
  slug: string;
  minutes: number;
  icon: IconName;
  published: string;
  text: Record<Locale, LessonText>;
};

// Newest first. A lesson's page lives at src/pages/[...lang]/<slug>/index.astro.
export const lessons: Lesson[] = [
  {
    slug: "https",
    minutes: 10,
    icon: "lock",
    published: "2026-12-01",
    text: {
      en: {
        title: "How HTTPS works",
        summary: "Send a password over HTTP and HTTPS, shake hands with TLS, then fake a certificate",
        topic: "Security",
      },
      id: {
        title: "Cara kerja HTTPS",
        summary: "Kirim password lewat HTTP dan HTTPS, jabat tangan dengan TLS, lalu palsukan sertifikat",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "jwt",
    minutes: 10,
    icon: "key",
    published: "2026-12-01",
    text: {
      en: {
        title: "How JWT login works",
        summary: "Log in, hash a password with bcrypt, sign a token, then try to forge one",
        topic: "Auth",
      },
      id: {
        title: "Cara kerja login JWT",
        summary: "Login, hash password dengan bcrypt, tanda tangani token, lalu coba memalsukannya",
        topic: "Autentikasi",
      },
    },
  },
];

export function getLesson(slug: string) {
  const lesson = lessons.find((l) => l.slug === slug);
  if (!lesson) throw new Error(`No lesson "${slug}" in src/lessons.ts`);
  return lesson;
}

export function nextLesson(slug: string) {
  const i = lessons.findIndex((l) => l.slug === slug);
  return lessons[i + 1] ?? null;
}
