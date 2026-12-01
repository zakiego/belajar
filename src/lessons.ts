import type { IconName } from "./kit/icons";
import type { Locale } from "./i18n";

type LessonText = { title: string; summary: string };

// Tracks group lessons on the home page. The first five follow a request: find the server, load fast, log in, stay safe, keep the server up.
export const tracks = [
  { id: "network", icon: "wifi", text: { en: "Networking", id: "Jaringan" } },
  { id: "speed", icon: "timer", text: { en: "Speed", id: "Kecepatan" } },
  { id: "login", icon: "user", text: { en: "Login", id: "Login" } },
  { id: "security", icon: "shield", text: { en: "Security", id: "Keamanan" } },
  { id: "servers", icon: "server", text: { en: "Servers", id: "Server" } },
  { id: "systems", icon: "hard-drive", text: { en: "Systems", id: "Sistem" } },
  { id: "apps", icon: "app-window", text: { en: "Apps", id: "Aplikasi" } },
] as const satisfies readonly { id: string; icon: IconName; text: Record<Locale, string> }[];

export type Track = (typeof tracks)[number];
export type TrackId = Track["id"];

export type Lesson = {
  slug: string;
  track: TrackId;
  minutes: number;
  icon: IconName;
  published: string;
  text: Record<Locale, LessonText>;
};

// In track order, so "Next" walks a track. A lesson's page lives at src/pages/[...lang]/<slug>/index.astro.
export const lessons: Lesson[] = [
  {
    slug: "dns",
    track: "network",
    minutes: 8,
    icon: "globe",
    published: "2026-12-02",
    text: {
      en: { title: "How DNS works", summary: "Follow a domain lookup to its name server, then cache it" },
      id: { title: "Cara kerja DNS", summary: "Ikuti pencarian domain sampai name server, lalu simpan di cache" },
    },
  },
  {
    slug: "tcp",
    track: "network",
    minutes: 9,
    icon: "router",
    published: "2026-12-02",
    text: {
      en: { title: "How TCP delivers data", summary: "Open a connection, drop a packet, and watch it resend" },
      id: { title: "Cara TCP mengirim data", summary: "Buka koneksi, jatuhkan satu paket, dan lihat paket itu dikirim ulang" },
    },
  },
  {
    slug: "https",
    track: "network",
    minutes: 10,
    icon: "lock",
    published: "2026-12-01",
    text: {
      en: { title: "How HTTPS works", summary: "Send a password over HTTP and HTTPS, then fake a certificate" },
      id: { title: "Cara kerja HTTPS", summary: "Kirim password lewat HTTP dan HTTPS, lalu palsukan sertifikat" },
    },
  },
  {
    slug: "websockets",
    track: "network",
    minutes: 8,
    icon: "zap",
    published: "2026-12-02",
    text: {
      en: { title: "How WebSockets work", summary: "Turn one request into a line that talks both ways" },
      id: { title: "Cara kerja WebSocket", summary: "Ubah satu request jadi koneksi yang terbuka untuk dua arah" },
    },
  },
  {
    slug: "http-caching",
    track: "speed",
    minutes: 8,
    icon: "archive",
    published: "2026-12-02",
    text: {
      en: { title: "How HTTP caching works", summary: "Reuse a file while it's fresh, then revalidate with an ETag" },
      id: { title: "Cara kerja HTTP caching", summary: "Pakai ulang file selama masih segar, lalu validasi ulang dengan ETag" },
    },
  },
  {
    slug: "cdn",
    track: "speed",
    minutes: 7,
    icon: "cloud",
    published: "2026-12-02",
    text: {
      en: { title: "How a CDN works", summary: "Fetch a page from far away, then from a nearby edge" },
      id: { title: "Cara kerja CDN", summary: "Ambil halaman dari jauh, lalu dari server edge terdekat" },
    },
  },
  {
    slug: "compression",
    track: "speed",
    minutes: 8,
    icon: "layers",
    published: "2026-12-02",
    text: {
      en: { title: "How gzip compression works", summary: "Squeeze repeated text into back-references and watch bytes drop" },
      id: { title: "Cara kerja kompresi gzip", summary: "Ringkas teks berulang jadi back-reference dan lihat jumlah byte turun" },
    },
  },
  {
    slug: "hashing",
    track: "login",
    minutes: 7,
    icon: "hash",
    published: "2026-12-02",
    text: {
      en: { title: "How hashing works", summary: "Change one letter and see why a hash can't be reversed" },
      id: { title: "Cara kerja hashing", summary: "Ubah satu huruf dan lihat kenapa hash tidak bisa dibalik" },
    },
  },
  {
    slug: "cookies",
    track: "login",
    minutes: 8,
    icon: "cookie",
    published: "2026-12-02",
    text: {
      en: { title: "How cookies and sessions work", summary: "Log in and watch the browser send your session cookie back" },
      id: { title: "Cara kerja cookie dan session", summary: "Login dan lihat browser mengirim balik cookie sesimu" },
    },
  },
  {
    slug: "jwt",
    track: "login",
    minutes: 10,
    icon: "key",
    published: "2026-12-01",
    text: {
      en: { title: "How JWT login works", summary: "Hash a password with bcrypt, sign a token, then try to forge one" },
      id: { title: "Cara kerja login JWT", summary: "Hash password dengan bcrypt, tanda tangani token, lalu coba memalsukannya" },
    },
  },
  {
    slug: "oauth",
    track: "login",
    minutes: 10,
    icon: "log-in",
    published: "2026-12-02",
    text: {
      en: { title: "How OAuth login works", summary: "Sign in with another site and trade a code for a token" },
      id: { title: "Cara kerja login OAuth", summary: "Masuk lewat situs lain dan tukar kode dengan token" },
    },
  },
  {
    slug: "passkeys",
    track: "login",
    minutes: 9,
    icon: "fingerprint",
    published: "2026-12-02",
    text: {
      en: { title: "How passkeys work", summary: "Sign a challenge with your device, then try to replay it" },
      id: { title: "Cara kerja passkey", summary: "Tanda tangani challenge dengan perangkatmu, lalu coba putar ulang" },
    },
  },
  {
    slug: "cors",
    track: "security",
    minutes: 9,
    icon: "arrow-left-right",
    published: "2026-12-02",
    text: {
      en: { title: "How CORS works", summary: "Get blocked calling another origin, then let the server allow it" },
      id: { title: "Cara kerja CORS", summary: "Kena blokir saat memanggil origin lain, lalu izinkan dari server" },
    },
  },
  {
    slug: "xss",
    track: "security",
    minutes: 8,
    icon: "code",
    published: "2026-12-02",
    text: {
      en: { title: "How XSS works", summary: "Post a comment that runs a script, then escape it" },
      id: { title: "Cara kerja XSS", summary: "Kirim komentar yang menjalankan script, lalu escape komentarnya" },
    },
  },
  {
    slug: "csrf",
    track: "security",
    minutes: 9,
    icon: "mouse-pointer-click",
    published: "2026-12-02",
    text: {
      en: { title: "How CSRF works", summary: "Visit a trap page that acts as you, then block it" },
      id: { title: "Cara kerja CSRF", summary: "Buka halaman jebakan yang beraksi atas namamu, lalu blokir serangannya" },
    },
  },
  {
    slug: "sql-injection",
    track: "security",
    minutes: 8,
    icon: "syringe",
    published: "2026-12-02",
    text: {
      en: { title: "How SQL injection works", summary: "Break a login query with a quote, then fix it with parameters" },
      id: { title: "Cara kerja SQL injection", summary: "Rusak query login dengan tanda kutip, lalu perbaiki dengan parameter" },
    },
  },
  {
    slug: "rate-limiting",
    track: "servers",
    minutes: 7,
    icon: "gauge",
    published: "2026-12-02",
    text: {
      en: { title: "How rate limiting works", summary: "Drain a token bucket until the API answers 429" },
      id: { title: "Cara kerja rate limiting", summary: "Kuras token bucket sampai API menjawab 429" },
    },
  },
  {
    slug: "load-balancing",
    track: "servers",
    minutes: 8,
    icon: "split",
    published: "2026-12-02",
    text: {
      en: { title: "How load balancing works", summary: "Spread requests across servers, then take one down" },
      id: { title: "Cara kerja load balancing", summary: "Sebar request ke beberapa server, lalu matikan satu" },
    },
  },
  {
    slug: "retries",
    track: "servers",
    minutes: 8,
    icon: "rotate-ccw",
    published: "2026-12-02",
    text: {
      en: { title: "How retries and backoff work", summary: "Retry a flaky service with backoff and jitter" },
      id: { title: "Cara kerja retry dan backoff", summary: "Ulangi panggilan ke layanan yang sering gagal dengan backoff dan jitter" },
    },
  },
  {
    slug: "webhooks",
    track: "servers",
    minutes: 8,
    icon: "inbox",
    published: "2026-12-02",
    text: {
      en: { title: "How webhooks work", summary: "Let a service call you, then verify its signature" },
      id: { title: "Cara kerja webhook", summary: "Biarkan layanan memanggilmu, lalu verifikasi tanda tangannya" },
    },
  },
  {
    slug: "database-indexes",
    track: "servers",
    minutes: 9,
    icon: "search",
    published: "2026-12-02",
    text: {
      en: { title: "How database indexes work", summary: "Scan every row, then jump straight to the row with a B-tree" },
      id: { title: "Cara kerja index database", summary: "Periksa tiap baris, lalu lompat langsung ke barisnya dengan B-tree" },
    },
  },
  {
    slug: "ram",
    track: "systems",
    minutes: 10,
    icon: "memory-stick",
    published: "2026-12-02",
    text: {
      en: { title: "How RAM works", summary: "Store bytes at addresses, then hit and miss the cache" },
      id: { title: "Cara kerja RAM", summary: "Simpan byte di alamat, lalu kena cache hit dan miss" },
    },
  },
  {
    slug: "kernel",
    track: "systems",
    minutes: 10,
    icon: "terminal",
    published: "2026-12-02",
    text: {
      en: { title: "How the kernel works", summary: "Make a system call and see why apps can't touch hardware" },
      id: { title: "Cara kerja kernel", summary: "Lakukan system call dan lihat kenapa aplikasi tak bisa menyentuh hardware" },
    },
  },
  {
    slug: "event-loop",
    track: "systems",
    minutes: 10,
    icon: "repeat",
    published: "2026-12-02",
    text: {
      en: { title: "How the JavaScript event loop works", summary: "Step through the stack and queues to see what runs first" },
      id: { title: "Cara kerja event loop JavaScript", summary: "Telusuri stack dan antrean untuk melihat apa yang jalan duluan" },
    },
  },
  {
    slug: "embedded",
    track: "systems",
    minutes: 10,
    icon: "cpu",
    published: "2026-12-02",
    text: {
      en: { title: "How embedded systems work", summary: "Read a sensor on a tiny chip, then flip a pin" },
      id: { title: "Cara kerja sistem embedded", summary: "Baca sensor di chip mungil, lalu ubah pin" },
    },
  },
  {
    slug: "webview",
    track: "apps",
    minutes: 10,
    icon: "smartphone",
    published: "2026-12-02",
    text: {
      en: { title: "How a WebView works", summary: "Put a web page in a native app and message across" },
      id: { title: "Cara kerja WebView", summary: "Taruh halaman web di aplikasi native dan kirim pesan lewat bridge" },
    },
  },
  {
    slug: "rag",
    track: "apps",
    minutes: 10,
    icon: "search",
    published: "2026-12-02",
    text: {
      en: { title: "How RAG works", summary: "Turn documents into vectors and feed the best matches to a model" },
      id: { title: "Cara kerja RAG", summary: "Ubah dokumen jadi vektor dan berikan yang paling cocok ke model" },
    },
  },
];

export const trackLessons = (id: TrackId) => lessons.filter((l) => l.track === id);

export function getTrack(id: TrackId) {
  return tracks.find((t) => t.id === id)!;
}

export function getLesson(slug: string) {
  const lesson = lessons.find((l) => l.slug === slug);
  if (!lesson) throw new Error(`No lesson "${slug}" in src/lessons.ts`);
  return lesson;
}

export function nextLesson(slug: string) {
  const i = lessons.findIndex((l) => l.slug === slug);
  return lessons[i + 1] ?? null;
}
