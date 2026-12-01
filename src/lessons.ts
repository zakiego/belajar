import type { IconName } from "./kit/icons";
import { localePath, locales as allLocales, type Locale } from "./i18n";

type LessonText = { title: string; summary: string; topic: string };

export type Lesson = {
  slug: string;
  minutes: number;
  icon: IconName;
  published: string;
  // Locales with a translated page. Missing means every locale.
  locales?: readonly Locale[];
  text: Record<Locale, LessonText>;
};

// Newest first. A lesson's page lives at src/pages/[...lang]/<slug>/index.astro.
export const lessons: Lesson[] = [
  {
    slug: "dns",
    minutes: 8,
    icon: "globe",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How DNS works", summary: "Type a domain, follow the lookup from resolver to root to the name server, then watch the cache skip it all", topic: "Networking" },
      id: { title: "Cara kerja DNS", summary: "Ketik domain, ikuti pencariannya dari resolver ke root sampai name server, lalu lihat cache melewati semuanya", topic: "Jaringan" },
    },
  },
  {
    slug: "tcp",
    minutes: 9,
    icon: "router",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How TCP delivers data", summary: "Open a connection with a three-way handshake, then drop a packet and watch it get resent", topic: "Networking" },
      id: { title: "Cara TCP mengirim data", summary: "Buka koneksi dengan three-way handshake, lalu jatuhkan satu paket dan lihat paket itu dikirim ulang", topic: "Jaringan" },
    },
  },
  {
    slug: "http-caching",
    minutes: 8,
    icon: "archive",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How HTTP caching works", summary: "Fetch a file, reuse it while it's fresh, then revalidate it with an ETag", topic: "Performance" },
      id: { title: "Cara kerja cache HTTP", summary: "Ambil file, pakai lagi selama masih segar, lalu validasi ulang dengan ETag", topic: "Performa" },
    },
  },
  {
    slug: "cdn",
    minutes: 7,
    icon: "cloud",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How a CDN works", summary: "Request a page from far away, then from an edge server that already has a copy", topic: "Performance" },
      id: { title: "Cara kerja CDN", summary: "Minta halaman dari server yang jauh, lalu dari server edge yang sudah punya salinannya", topic: "Performa" },
    },
  },
  {
    slug: "compression",
    minutes: 8,
    icon: "layers",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How gzip compression works", summary: "Squeeze repeated text into back-references and watch the byte count drop", topic: "Performance" },
      id: { title: "Cara kerja kompresi gzip", summary: "Ringkas teks berulang jadi back-reference dan lihat jumlah byte turun", topic: "Performa" },
    },
  },
  {
    slug: "cors",
    minutes: 9,
    icon: "arrow-left-right",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How CORS works", summary: "Call another origin's API, get blocked, then let the server allow it with headers", topic: "Security" },
      id: { title: "Cara kerja CORS", summary: "Panggil API dari origin lain, kena blokir, lalu biarkan server mengizinkannya lewat header", topic: "Keamanan" },
    },
  },
  {
    slug: "cookies",
    minutes: 8,
    icon: "cookie",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How cookies and sessions work", summary: "Log in, get a session cookie, and watch the browser send it back on every request", topic: "Auth" },
      id: { title: "Cara kerja cookie dan sesi", summary: "Login, dapat cookie sesi, dan lihat browser mengirimnya lagi di setiap request", topic: "Autentikasi" },
    },
  },
  {
    slug: "oauth",
    minutes: 10,
    icon: "log-in",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How OAuth login works", summary: "Sign in with another site, trade a code for a token, and see why the secret stays on the server", topic: "Auth" },
      id: { title: "Cara kerja login OAuth", summary: "Masuk lewat situs lain, tukar kode dengan token, dan lihat kenapa secret tetap di server", topic: "Autentikasi" },
    },
  },
  {
    slug: "passkeys",
    minutes: 9,
    icon: "fingerprint",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How passkeys work", summary: "Register a key pair, sign a challenge with your device, then try to replay it", topic: "Auth" },
      id: { title: "Cara kerja passkey", summary: "Daftarkan pasangan kunci, tanda tangani challenge dengan perangkatmu, lalu coba memutarnya ulang", topic: "Autentikasi" },
    },
  },
  {
    slug: "hashing",
    minutes: 7,
    icon: "hash",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How hashing works", summary: "Hash some text, change one letter, and see why you can't turn a hash back into the input", topic: "Security" },
      id: { title: "Cara kerja hashing", summary: "Hash sebuah teks, ubah satu huruf, dan lihat kenapa hash tidak bisa dibalik jadi input", topic: "Keamanan" },
    },
  },
  {
    slug: "sql-injection",
    minutes: 8,
    icon: "syringe",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How SQL injection works", summary: "Log in with a quote mark, break the query, then fix it with parameters", topic: "Security" },
      id: { title: "Cara kerja SQL injection", summary: "Login dengan tanda kutip, rusak query-nya, lalu perbaiki dengan parameter", topic: "Keamanan" },
    },
  },
  {
    slug: "xss",
    minutes: 8,
    icon: "code",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How XSS works", summary: "Post a comment that runs a script, then escape it so it shows as plain text", topic: "Security" },
      id: { title: "Cara kerja XSS", summary: "Kirim komentar yang menjalankan script, lalu escape supaya tampil sebagai teks biasa", topic: "Keamanan" },
    },
  },
  {
    slug: "csrf",
    minutes: 9,
    icon: "mouse-pointer-click",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How CSRF works", summary: "Visit a trap page that submits a form as you, then stop it with a token and SameSite", topic: "Security" },
      id: { title: "Cara kerja CSRF", summary: "Buka halaman jebakan yang mengirim form atas namamu, lalu hentikan dengan token dan SameSite", topic: "Keamanan" },
    },
  },
  {
    slug: "rate-limiting",
    minutes: 7,
    icon: "gauge",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How rate limiting works", summary: "Fire requests at an API and watch a token bucket drain, refill and say 429", topic: "Backend" },
      id: { title: "Cara kerja rate limiting", summary: "Tembakkan request ke API dan lihat token bucket terkuras, terisi lagi, lalu menjawab 429", topic: "Backend" },
    },
  },
  {
    slug: "load-balancing",
    minutes: 8,
    icon: "split",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How load balancing works", summary: "Spread requests across servers, take one down, and watch traffic route around it", topic: "Backend" },
      id: { title: "Cara kerja load balancing", summary: "Sebar request ke beberapa server, matikan satu, dan lihat trafik mengalir memutarinya", topic: "Backend" },
    },
  },
  {
    slug: "retries",
    minutes: 8,
    icon: "rotate-ccw",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How retries and backoff work", summary: "Call a flaky service, retry with exponential backoff and jitter, and stop before you pile on", topic: "Backend" },
      id: { title: "Cara kerja retry dan backoff", summary: "Panggil layanan yang sering gagal, ulangi dengan exponential backoff dan jitter, dan berhenti sebelum menumpuk", topic: "Backend" },
    },
  },
  {
    slug: "webhooks",
    minutes: 8,
    icon: "inbox",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How webhooks work", summary: "Let a service call you when something happens, then verify its signature", topic: "Backend" },
      id: { title: "Cara kerja webhook", summary: "Biarkan layanan memanggilmu saat sesuatu terjadi, lalu verifikasi tanda tangannya", topic: "Backend" },
    },
  },
  {
    slug: "websockets",
    minutes: 8,
    icon: "zap",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How WebSockets work", summary: "Upgrade an HTTP request into an open line and push messages both ways", topic: "Networking" },
      id: { title: "Cara kerja WebSocket", summary: "Upgrade request HTTP jadi jalur yang tetap terbuka dan kirim pesan dua arah", topic: "Jaringan" },
    },
  },
  {
    slug: "database-indexes",
    minutes: 9,
    icon: "search",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How database indexes work", summary: "Search a table row by row, then jump straight to the row with a B-tree", topic: "Databases" },
      id: { title: "Cara kerja index database", summary: "Cari di tabel baris demi baris, lalu lompat langsung ke barisnya dengan B-tree", topic: "Database" },
    },
  },
  {
    slug: "event-loop",
    minutes: 10,
    icon: "repeat",
    published: "2026-12-02",
    locales: ["en"],
    text: {
      en: { title: "How the JavaScript event loop works", summary: "Step through the call stack, task queue and microtasks to see what runs first", topic: "JavaScript" },
      id: { title: "Cara kerja event loop JavaScript", summary: "Telusuri call stack, task queue dan microtask untuk melihat apa yang jalan duluan", topic: "JavaScript" },
    },
  },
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

export const lessonLocales = (l: Lesson) => l.locales ?? allLocales;

// Link to a lesson in this locale, or to its English page when it isn't translated yet.
export function lessonHref(locale: Locale, l: Lesson) {
  return lessonLocales(l).includes(locale) ? localePath(locale, `/${l.slug}/`) : `/${l.slug}/`;
}

export function nextLesson(slug: string) {
  const i = lessons.findIndex((l) => l.slug === slug);
  return lessons[i + 1] ?? null;
}
