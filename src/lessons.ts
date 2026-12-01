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
    slug: "embedded",
    title: "How embedded systems work",
    summary: "Read a sensor, run a loop on a tiny chip, and flip a pin to switch a fan",
    topic: "Hardware",
    minutes: 10,
    icon: "cpu",
    published: "2026-12-02",
  },
  {
    slug: "rag",
    title: "How RAG works",
    summary: "Split documents into chunks, turn them into vectors, then feed the best matches to a model",
    topic: "AI",
    minutes: 10,
    icon: "search",
    published: "2026-12-02",
  },
  {
    slug: "webview",
    title: "How a WebView works",
    summary: "Put a web page inside a native app, then pass messages across the bridge",
    topic: "Mobile",
    minutes: 10,
    icon: "smartphone",
    published: "2026-12-02",
  },
  {
    slug: "kernel",
    title: "How the kernel works",
    summary: "Make a system call, switch between processes, and see why apps can't touch hardware",
    topic: "Systems",
    minutes: 10,
    icon: "terminal",
    published: "2026-12-02",
  },
  {
    slug: "ram",
    title: "How RAM works",
    summary: "Store bytes at addresses, watch a cache hit and miss, then run out of memory",
    topic: "Systems",
    minutes: 10,
    icon: "memory-stick",
    published: "2026-12-02",
  },
  {
    slug: "dns",
    title: "How DNS works",
    summary: "Type a domain, follow the lookup from resolver to root to the name server, then watch the cache skip it all",
    topic: "Networking",
    minutes: 8,
    icon: "globe",
    published: "2026-12-02",
  },
  {
    slug: "tcp",
    title: "How TCP delivers data",
    summary: "Open a connection with a three-way handshake, then drop a packet and watch it get resent",
    topic: "Networking",
    minutes: 9,
    icon: "router",
    published: "2026-12-02",
  },
  {
    slug: "http-caching",
    title: "How HTTP caching works",
    summary: "Fetch a file, reuse it while it's fresh, then revalidate it with an ETag",
    topic: "Performance",
    minutes: 8,
    icon: "archive",
    published: "2026-12-02",
  },
  {
    slug: "cdn",
    title: "How a CDN works",
    summary: "Request a page from far away, then from an edge server that already has a copy",
    topic: "Performance",
    minutes: 7,
    icon: "cloud",
    published: "2026-12-02",
  },
  {
    slug: "compression",
    title: "How gzip compression works",
    summary: "Squeeze repeated text into back-references and watch the byte count drop",
    topic: "Performance",
    minutes: 8,
    icon: "layers",
    published: "2026-12-02",
  },
  {
    slug: "cors",
    title: "How CORS works",
    summary: "Call another origin's API, get blocked, then let the server allow it with headers",
    topic: "Security",
    minutes: 9,
    icon: "arrow-left-right",
    published: "2026-12-02",
  },
  {
    slug: "cookies",
    title: "How cookies and sessions work",
    summary: "Log in, get a session cookie, and watch the browser send it back on every request",
    topic: "Auth",
    minutes: 8,
    icon: "cookie",
    published: "2026-12-02",
  },
  {
    slug: "oauth",
    title: "How OAuth login works",
    summary: "Sign in with another site, trade a code for a token, and see why the secret stays on the server",
    topic: "Auth",
    minutes: 10,
    icon: "log-in",
    published: "2026-12-02",
  },
  {
    slug: "passkeys",
    title: "How passkeys work",
    summary: "Register a key pair, sign a challenge with your device, then try to replay it",
    topic: "Auth",
    minutes: 9,
    icon: "fingerprint",
    published: "2026-12-02",
  },
  {
    slug: "hashing",
    title: "How hashing works",
    summary: "Hash some text, change one letter, and see why you can't turn a hash back into the input",
    topic: "Security",
    minutes: 7,
    icon: "hash",
    published: "2026-12-02",
  },
  {
    slug: "sql-injection",
    title: "How SQL injection works",
    summary: "Log in with a quote mark, break the query, then fix it with parameters",
    topic: "Security",
    minutes: 8,
    icon: "syringe",
    published: "2026-12-02",
  },
  {
    slug: "xss",
    title: "How XSS works",
    summary: "Post a comment that runs a script, then escape it so it shows as plain text",
    topic: "Security",
    minutes: 8,
    icon: "code",
    published: "2026-12-02",
  },
  {
    slug: "csrf",
    title: "How CSRF works",
    summary: "Visit a trap page that submits a form as you, then stop it with a token and SameSite",
    topic: "Security",
    minutes: 9,
    icon: "mouse-pointer-click",
    published: "2026-12-02",
  },
  {
    slug: "rate-limiting",
    title: "How rate limiting works",
    summary: "Fire requests at an API and watch a token bucket drain, refill and say 429",
    topic: "Backend",
    minutes: 7,
    icon: "gauge",
    published: "2026-12-02",
  },
  {
    slug: "load-balancing",
    title: "How load balancing works",
    summary: "Spread requests across servers, take one down, and watch traffic route around it",
    topic: "Backend",
    minutes: 8,
    icon: "split",
    published: "2026-12-02",
  },
  {
    slug: "retries",
    title: "How retries and backoff work",
    summary: "Call a flaky service, retry with exponential backoff and jitter, and stop before you pile on",
    topic: "Backend",
    minutes: 8,
    icon: "rotate-ccw",
    published: "2026-12-02",
  },
  {
    slug: "webhooks",
    title: "How webhooks work",
    summary: "Let a service call you when something happens, then verify its signature",
    topic: "Backend",
    minutes: 8,
    icon: "inbox",
    published: "2026-12-02",
  },
  {
    slug: "websockets",
    title: "How WebSockets work",
    summary: "Upgrade an HTTP request into an open line and push messages both ways",
    topic: "Networking",
    minutes: 8,
    icon: "zap",
    published: "2026-12-02",
  },
  {
    slug: "database-indexes",
    title: "How database indexes work",
    summary: "Search a table row by row, then jump straight to the row with a B-tree",
    topic: "Databases",
    minutes: 9,
    icon: "search",
    published: "2026-12-02",
  },
  {
    slug: "event-loop",
    title: "How the JavaScript event loop works",
    summary: "Step through the call stack, task queue and microtasks to see what runs first",
    topic: "JavaScript",
    minutes: 10,
    icon: "repeat",
    published: "2026-12-02",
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

export function nextLesson(slug: string) {
  const i = lessons.findIndex((l) => l.slug === slug);
  return lessons[i + 1] ?? null;
}
