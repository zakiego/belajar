import type { IconName } from "./kit/icons";
import type { Locale } from "./i18n";

type LessonText = { title: string; summary: string };

// Every topic a lesson can carry. A lesson lists one or more, and a topic gathers many lessons.
// Each topic gets a page at /topics/<id>/.
export const topics = [
  { id: "networking", text: { en: "Networking", id: "Jaringan" } },
  { id: "web", text: { en: "Web", id: "Web" } },
  { id: "performance", text: { en: "Performance", id: "Performa" } },
  { id: "mobile", text: { en: "Mobile", id: "Mobile" } },
  { id: "security", text: { en: "Security", id: "Keamanan" } },
  { id: "auth", text: { en: "Auth", id: "Autentikasi" } },
  { id: "post-quantum", text: { en: "Post-quantum", id: "Post-quantum" } },
  { id: "backend", text: { en: "Backend", id: "Backend" } },
  { id: "databases", text: { en: "Databases", id: "Basis data" } },
  { id: "javascript", text: { en: "JavaScript", id: "JavaScript" } },
  { id: "systems", text: { en: "Systems", id: "Sistem" } },
  { id: "hardware", text: { en: "Hardware", id: "Perangkat keras" } },
  { id: "devops", text: { en: "DevOps", id: "DevOps" } },
  { id: "data", text: { en: "Data", id: "Data" } },
  { id: "ai", text: { en: "AI", id: "AI" } },
  { id: "algorithms", text: { en: "Algorithms", id: "Algoritma" } },
] as const satisfies readonly { id: string; text: Record<Locale, string> }[];

export type Topic = (typeof topics)[number];
export type TopicId = Topic["id"];

// Tabs on the home page. A tab shows every lesson with at least one of its topics,
// so a lesson whose topics sit in two tracks shows in both tabs.
export const tracks = [
  { id: "network", icon: "wifi", topics: ["networking"], text: { en: "Networking", id: "Jaringan" } },
  { id: "web", icon: "app-window", topics: ["web", "performance", "mobile"], text: { en: "Web", id: "Web" } },
  { id: "security", icon: "shield", topics: ["security", "auth", "post-quantum"], text: { en: "Security", id: "Keamanan" } },
  { id: "backend", icon: "server", topics: ["backend", "databases"], text: { en: "Backend", id: "Backend" } },
  { id: "javascript", icon: "code", topics: ["javascript"], text: { en: "JavaScript", id: "JavaScript" } },
  { id: "systems", icon: "hard-drive", topics: ["systems", "hardware"], text: { en: "Systems", id: "Sistem" } },
  { id: "devops", icon: "cog", topics: ["devops"], text: { en: "DevOps", id: "DevOps" } },
  { id: "data", icon: "sparkles", topics: ["data", "ai", "algorithms"], text: { en: "Data & AI", id: "Data & AI" } },
] as const satisfies readonly { id: string; icon: IconName; topics: readonly TopicId[]; text: Record<Locale, string> }[];

export type Track = (typeof tracks)[number];
export type TrackId = Track["id"];

export type Lesson = {
  slug: string;
  minutes: number;
  icon: IconName;
  published: string;
  // The first topic is the main one. It names the lesson on its share card.
  topics: TopicId[];
  text: Record<Locale, LessonText>;
};

// Newest first. A lesson's page lives at src/pages/[...lang]/<slug>/index.astro.
export const lessons: Lesson[] = [
  {
    slug: "tool-calling",
    minutes: 8,
    icon: "terminal",
    published: "2026-12-19",
    topics: ["ai"],
    text: {
      en: {
        title: "How AI agents call tools",
        summary: "Watch a model ask for a tool, the app run it and every result land back in the context window",
      },
      id: {
        title: "Cara agen AI memanggil tool",
        summary: "Lihat model meminta tool, aplikasi menjalankannya, lalu tiap hasilnya masuk lagi ke context window",
      },
    },
  },
  {
    slug: "code-mode",
    minutes: 9,
    icon: "code",
    published: "2026-12-19",
    topics: ["ai", "security"],
    text: {
      en: {
        title: "Code Mode for AI agents",
        summary: "Let the model write one script against a typed API, run it in a sandbox and read only what it prints",
      },
      id: {
        title: "Code Mode untuk agen AI",
        summary: "Biarkan model menulis satu skrip untuk API bertipe, jalankan di sandbox, lalu baca yang dicetak saja",
      },
    },
  },
  {
    slug: "prepaid-meter",
    minutes: 9,
    icon: "zap",
    published: "2026-12-19",
    topics: ["hardware", "security"],
    text: {
      en: {
        title: "How prepaid meters check tokens",
        summary: "Buy 20 digits, type them into a meter with no internet and see how it tells a real token from a typo",
      },
      id: {
        title: "Cara meteran listrik mengecek token",
        summary: "Beli 20 digit, ketik di meteran tanpa internet, lalu lihat cara meteran membedakan token asli dari salah ketik",
      },
    },
  },
  {
    slug: "meter-keys",
    minutes: 8,
    icon: "key",
    published: "2026-12-19",
    topics: ["hardware", "security"],
    text: {
      en: {
        title: "Meter keys and token IDs",
        summary: "Why a token only works on one meter, why a used token fails twice and why meters needed a new key in 2024",
      },
      id: {
        title: "Kunci meteran dan ID token",
        summary: "Kenapa token cuma jalan di satu meteran, kenapa token bekas ditolak dan kenapa meteran butuh kunci baru di 2024",
      },
    },
  },
  {
    slug: "post-quantum-migration",
    minutes: 8,
    icon: "list-checks",
    published: "2026-12-03",
    topics: ["post-quantum", "security"],
    text: {
      en: {
        title: "How the post-quantum migration works",
        summary: "Walk through the NSA's December 2026 advisory, then sort your own algorithms into replace, stopgap and keep",
      },
      id: {
        title: "Cara kerja migrasi post-quantum",
        summary: "Ikuti advisory NSA Desember 2026, lalu pilah algoritma milikmu jadi ganti, sementara, dan pertahankan",
      },
    },
  },
  {
    slug: "harvest-now-decrypt-later",
    minutes: 7,
    icon: "archive",
    published: "2026-12-03",
    topics: ["post-quantum", "security"],
    text: {
      en: {
        title: "How harvest now, decrypt later works",
        summary: "Record an encrypted message today, break its key exchange years later and read it",
      },
      id: {
        title: "Cara kerja harvest now, decrypt later",
        summary: "Rekam pesan terenkripsi hari ini, bobol key exchange-nya bertahun-tahun kemudian, lalu baca isinya",
      },
    },
  },
  {
    slug: "hybrid-key-exchange",
    minutes: 9,
    icon: "split",
    published: "2026-12-03",
    topics: ["post-quantum", "security", "networking"],
    text: {
      en: {
        title: "How hybrid key exchange works",
        summary: "Run X25519 and ML-KEM side by side, mix both secrets into one key, then break one half",
      },
      id: {
        title: "Cara kerja hybrid key exchange",
        summary: "Jalankan X25519 dan ML-KEM berdampingan, gabungkan dua secret jadi satu kunci, lalu bobol salah satunya",
      },
    },
  },
  {
    slug: "ip-routing",
    minutes: 9,
    icon: "router",
    published: "2026-12-02",
    topics: ["networking"],
    text: {
      en: {
        title: "How IP routing works",
        summary: "Send a packet router to router, pick the longest matching prefix and watch the TTL run down",
      },
      id: {
        title: "Cara kerja routing IP",
        summary: "Kirim paket dari router ke router, pilih prefix terpanjang yang cocok, lalu lihat TTL-nya menyusut",
      },
    },
  },
  {
    slug: "udp",
    minutes: 8,
    icon: "zap",
    published: "2026-12-02",
    topics: ["networking"],
    text: {
      en: {
        title: "How UDP works",
        summary: "Send a datagram with no handshake, lose a few on the way and see why games and DNS still pick it",
      },
      id: {
        title: "Cara kerja UDP",
        summary: "Kirim datagram tanpa handshake, hilangkan beberapa di jalan, dan lihat kenapa game dan DNS tetap memilihnya",
      },
    },
  },
  {
    slug: "http-requests",
    minutes: 9,
    icon: "file-text",
    published: "2026-12-02",
    topics: ["web", "networking"],
    text: {
      en: {
        title: "How HTTP requests work",
        summary: "Build a request from method, path, headers and body, send it and read the status code that comes back",
      },
      id: {
        title: "Cara kerja request HTTP",
        summary: "Rakit request dari method, path, header, dan body, kirim, lalu baca status code yang kembali",
      },
    },
  },
  {
    slug: "quic",
    minutes: 10,
    icon: "globe-lock",
    published: "2026-12-02",
    topics: ["networking", "performance"],
    text: {
      en: {
        title: "How QUIC and HTTP/3 work",
        summary: "Open a connection in one round trip, lose a packet without stalling every stream and switch networks mid-download",
      },
      id: {
        title: "Cara kerja QUIC dan HTTP/3",
        summary: "Buka koneksi dalam satu round trip, hilangkan paket tanpa menahan semua stream, lalu pindah jaringan di tengah unduhan",
      },
    },
  },
  {
    slug: "nat",
    minutes: 9,
    icon: "router",
    published: "2026-12-02",
    topics: ["networking"],
    text: {
      en: {
        title: "How NAT works",
        summary: "Swap a private address for a public one, fill the translation table and see why a packet from outside gets dropped",
      },
      id: {
        title: "Cara kerja NAT",
        summary: "Tukar alamat privat dengan alamat publik, isi tabel translasinya, dan lihat kenapa paket dari luar dibuang",
      },
    },
  },
  {
    slug: "processes",
    minutes: 9,
    icon: "layers",
    published: "2026-12-02",
    topics: ["systems"],
    text: {
      en: {
        title: "How processes and threads work",
        summary: "Fork a shell, exec a program, and see why threads share memory while processes copy it",
      },
      id: {
        title: "Cara kerja proses dan thread",
        summary: "Fork sebuah shell, exec sebuah program, lalu lihat kenapa thread berbagi memori sementara proses menyalinnya",
      },
    },
  },
  {
    slug: "virtual-memory",
    minutes: 10,
    icon: "layers",
    published: "2026-12-02",
    topics: ["systems", "hardware"],
    text: {
      en: {
        title: "How virtual memory works",
        summary: "Split an address into page and offset, walk a page table, and see malloc take RAM one page at a time",
      },
      id: {
        title: "Cara kerja virtual memory",
        summary: "Pecah alamat jadi page dan offset, telusuri page table, dan lihat malloc mengambil RAM per page",
      },
    },
  },
  {
    slug: "file-systems",
    minutes: 10,
    icon: "hard-drive",
    published: "2026-12-02",
    topics: ["systems"],
    text: {
      en: {
        title: "How file systems work",
        summary: "Save a file into blocks, walk a path through directory tables, then watch free space break files apart",
      },
      id: {
        title: "Cara kerja file system",
        summary: "Simpan file ke dalam blok, telusuri path lewat tabel direktori, lalu lihat ruang kosong memecah file",
      },
    },
  },
  {
    slug: "cpu-cache",
    minutes: 9,
    icon: "cpu",
    published: "2026-12-02",
    topics: ["performance", "hardware", "systems"],
    text: {
      en: {
        title: "How a CPU cache works",
        summary: "Find a byte through L1, L2 and L3, grow the data past each cache, and walk a matrix the fast way",
      },
      id: {
        title: "Cara kerja cache CPU",
        summary: "Cari byte lewat L1, L2 dan L3, perbesar data melewati tiap cache, lalu jelajahi matriks dengan cara yang cepat",
      },
    },
  },
  {
    slug: "context-switching",
    minutes: 9,
    icon: "repeat",
    published: "2026-12-02",
    topics: ["systems"],
    text: {
      en: {
        title: "How context switching works",
        summary: "Block a task on the disk, save and load its registers, then pick a time slice for one core",
      },
      id: {
        title: "Cara kerja context switching",
        summary: "Buat task menunggu disk, simpan dan muat register-nya, lalu pilih time slice untuk satu core",
      },
    },
  },
  {
    slug: "hash-tables",
    minutes: 9,
    icon: "hash",
    published: "2026-12-02",
    topics: ["algorithms", "data"],
    text: {
      en: { title: "How hash tables work", summary: "Hash a key into a bucket, chain the collisions, and watch the table double when it fills up" },
      id: { title: "Cara kerja hash table", summary: "Hash key ke bucket, rangkai collision-nya, lalu lihat tabel membesar dua kali lipat saat penuh" },
    },
  },
  {
    slug: "binary-search",
    minutes: 7,
    icon: "search",
    published: "2026-12-02",
    topics: ["algorithms"],
    text: {
      en: { title: "How binary search works", summary: "Halve a sorted array until one cell is left, then break it with unsorted data" },
      id: { title: "Cara kerja binary search", summary: "Belah dua array yang urut sampai tersisa satu sel, lalu rusak dengan data yang tidak urut" },
    },
  },
  {
    slug: "big-o",
    minutes: 8,
    icon: "gauge",
    published: "2026-12-02",
    topics: ["algorithms", "performance"],
    text: {
      en: { title: "How Big O notation works", summary: "Count the steps five loops take, then push n to a million and see which ones blow up" },
      id: { title: "Cara kerja notasi Big O", summary: "Hitung langkah lima loop, lalu naikkan n sampai sejuta dan lihat mana yang meledak" },
    },
  },
  {
    slug: "recursion",
    minutes: 8,
    icon: "layers",
    published: "2026-12-02",
    topics: ["algorithms"],
    text: {
      en: { title: "How recursion works", summary: "Push a frame per call, unwind from the base case, then overflow your browser's real stack" },
      id: { title: "Cara kerja rekursi", summary: "Tumpuk satu frame per panggilan, urai dari base case, lalu bikin stack browser kamu overflow" },
    },
  },
  {
    slug: "graph-search",
    minutes: 9,
    icon: "split",
    published: "2026-12-02",
    topics: ["algorithms"],
    text: {
      en: { title: "How graph search works", summary: "Walk BFS with a queue and DFS with a stack, then race both through a maze you draw" },
      id: { title: "Cara kerja pencarian graph", summary: "Jalankan BFS dengan queue dan DFS dengan stack, lalu adu keduanya di labirin yang kamu gambar" },
    },
  },
  {
    slug: "transactions",
    minutes: 10,
    icon: "list-checks",
    published: "2026-12-02",
    topics: ["databases"],
    text: {
      en: {
        title: "How database transactions work",
        summary: "Move money in a transaction, crash it halfway, and catch two withdrawals losing an update",
      },
      id: {
        title: "Cara kerja transaction database",
        summary: "Pindahkan uang dalam transaction, buat crash di tengah jalan, lalu tangkap dua penarikan yang kehilangan update",
      },
    },
  },
  {
    slug: "sql-joins",
    minutes: 8,
    icon: "arrow-left-right",
    published: "2026-12-02",
    topics: ["databases"],
    text: {
      en: {
        title: "How SQL joins work",
        summary: "Match rows across two tables, then switch between INNER, LEFT, RIGHT and FULL joins",
      },
      id: {
        title: "Cara kerja SQL join",
        summary: "Cocokkan baris di dua tabel, lalu ganti antara INNER, LEFT, RIGHT, dan FULL join",
      },
    },
  },
  {
    slug: "replication",
    minutes: 10,
    icon: "copy",
    published: "2026-12-02",
    topics: ["databases", "backend"],
    text: {
      en: {
        title: "How database replication works",
        summary: "Ship the WAL to a replica, read before it catches up, then crash the primary",
      },
      id: {
        title: "Cara kerja replikasi database",
        summary: "Kirim WAL ke replica, baca sebelum ia menyusul, lalu matikan primary-nya",
      },
    },
  },
  {
    slug: "sharding",
    minutes: 10,
    icon: "split",
    published: "2026-12-02",
    topics: ["databases", "backend"],
    text: {
      en: {
        title: "How database sharding works",
        summary: "Route rows to shards by key, find the hot shard, and see which queries hit them all",
      },
      id: {
        title: "Cara kerja sharding database",
        summary: "Arahkan row ke shard berdasarkan key, temukan hot shard, dan lihat query mana yang mengenai semuanya",
      },
    },
  },
  {
    slug: "connection-pooling",
    minutes: 9,
    icon: "cable",
    published: "2026-12-02",
    topics: ["databases", "backend"],
    text: {
      en: {
        title: "How connection pooling works",
        summary: "Count what a new connection costs, then flood a pool until requests start waiting",
      },
      id: {
        title: "Cara kerja connection pooling",
        summary: "Hitung harga sebuah koneksi baru, lalu banjiri pool sampai request mulai menunggu",
      },
    },
  },
  {
    slug: "message-queues",
    minutes: 9,
    icon: "list-checks",
    published: "2026-12-02",
    topics: ["backend"],
    text: {
      en: {
        title: "How message queues work",
        summary: "Hand work to a queue, crash a worker mid-job, and watch the message come back until it lands in a dead-letter queue",
      },
      id: {
        title: "Cara kerja message queue",
        summary: "Serahkan kerjaan ke queue, buat worker crash di tengah jalan, dan lihat pesannya kembali sampai masuk dead-letter queue",
      },
    },
  },
  {
    slug: "idempotency",
    minutes: 8,
    icon: "copy",
    published: "2026-12-02",
    topics: ["backend"],
    text: {
      en: {
        title: "How idempotency works",
        summary: "Send the same payment twice, race two copies, and watch a stored key keep it to one charge",
      },
      id: {
        title: "Cara kerja idempotency",
        summary: "Kirim pembayaran yang sama dua kali, adu dua salinannya, dan lihat key yang tersimpan menjaganya tetap satu tagihan",
      },
    },
  },
  {
    slug: "cache-aside",
    minutes: 9,
    icon: "database",
    published: "2026-12-02",
    topics: ["backend", "databases", "performance"],
    text: {
      en: {
        title: "How cache-aside works",
        summary: "Put Redis in front of a database, fill it on a miss, expire it with a TTL, and delete the key on every write",
      },
      id: {
        title: "Cara kerja cache-aside",
        summary: "Taruh Redis di depan database, isi saat miss, biarkan kedaluwarsa lewat TTL, dan hapus key-nya setiap write",
      },
    },
  },
  {
    slug: "consistent-hashing",
    minutes: 10,
    icon: "server",
    published: "2026-12-02",
    topics: ["backend", "algorithms"],
    text: {
      en: {
        title: "How consistent hashing works",
        summary: "Put servers and keys on a hash ring, add a server, and see only a few keys move where hash % N moves almost all",
      },
      id: {
        title: "Cara kerja consistent hashing",
        summary: "Taruh server dan key di hash ring, tambah satu server, dan lihat cuma sedikit key yang pindah sementara hash % N memindahkan hampir semuanya",
      },
    },
  },
  {
    slug: "circuit-breakers",
    minutes: 9,
    icon: "shield",
    published: "2026-12-02",
    topics: ["backend"],
    text: {
      en: {
        title: "How circuit breakers work",
        summary: "Trip a breaker on a failing service, fail fast while it's open, then let one trial call close it again",
      },
      id: {
        title: "Cara kerja circuit breaker",
        summary: "Buat breaker trip saat service gagal, tolak panggilan dengan cepat selama open, lalu biarkan satu panggilan uji menutupnya lagi",
      },
    },
  },
  {
    slug: "public-key-crypto",
    minutes: 10,
    icon: "key",
    published: "2026-12-02",
    topics: ["security"],
    text: {
      en: {
        title: "How public-key cryptography works",
        summary: "Make an RSA key pair, encrypt with the public key, and see why only the private key opens it",
      },
      id: {
        title: "Cara kerja kriptografi public key",
        summary: "Buat key pair RSA, enkripsi dengan public key, dan lihat kenapa hanya private key yang bisa membukanya",
      },
    },
  },
  {
    slug: "digital-signatures",
    minutes: 8,
    icon: "file-text",
    published: "2026-12-02",
    topics: ["security"],
    text: {
      en: {
        title: "How digital signatures work",
        summary: "Sign a message with a private key, check it with the public key, and break it by changing one byte",
      },
      id: {
        title: "Cara kerja tanda tangan digital",
        summary: "Tanda tangani pesan dengan private key, periksa dengan public key, lalu rusak dengan mengubah satu byte",
      },
    },
  },
  {
    slug: "totp",
    minutes: 8,
    icon: "timer",
    published: "2026-12-02",
    topics: ["auth", "security"],
    text: {
      en: {
        title: "How authenticator codes work",
        summary: "Turn a shared secret and the clock into a 6-digit code with HMAC-SHA1, then knock the clock off",
      },
      id: {
        title: "Cara kerja kode authenticator",
        summary: "Ubah secret bersama dan jam jadi kode 6 digit dengan HMAC-SHA1, lalu kacaukan jamnya",
      },
    },
  },
  {
    slug: "csp",
    minutes: 9,
    icon: "shield",
    published: "2026-12-02",
    topics: ["security", "web"],
    text: {
      en: {
        title: "How Content Security Policy works",
        summary: "Send a CSP header, watch it block an injected script, and see why the nonce changes every time",
      },
      id: {
        title: "Cara kerja Content Security Policy",
        summary: "Kirim header CSP, lihat ia memblokir script yang disusupkan, dan kenapa nonce-nya berganti setiap kali",
      },
    },
  },
  {
    slug: "ssrf",
    minutes: 9,
    icon: "cloud",
    published: "2026-12-02",
    topics: ["security", "backend"],
    text: {
      en: {
        title: "How SSRF works",
        summary: "Trick a link preview into fetching the cloud's keys, then try to sneak past four defenses",
      },
      id: {
        title: "Cara kerja SSRF",
        summary: "Kelabui preview link agar mengambil kunci cloud, lalu coba lolos dari empat pertahanan",
      },
    },
  },
  {
    slug: "browser-rendering",
    minutes: 10,
    icon: "layers",
    published: "2026-12-02",
    topics: ["web", "performance"],
    text: {
      en: {
        title: "How a browser renders a page",
        summary: "Turn HTML and CSS into trees, boxes and pixels, then see what a reflow really costs",
      },
      id: {
        title: "Cara browser merender halaman",
        summary: "Ubah HTML dan CSS jadi pohon, kotak, lalu piksel, dan lihat seberapa mahal sebuah reflow",
      },
    },
  },
  {
    slug: "service-workers",
    minutes: 10,
    icon: "cog",
    published: "2026-12-02",
    topics: ["web", "javascript", "performance"],
    text: {
      en: {
        title: "How service workers work",
        summary: "Put a worker between the page and the network, cache what matters, then keep working offline",
      },
      id: {
        title: "Cara kerja service worker",
        summary: "Taruh worker di antara halaman dan jaringan, cache yang penting, lalu tetap jalan saat offline",
      },
    },
  },
  {
    slug: "ssr",
    minutes: 9,
    icon: "server",
    published: "2026-12-02",
    topics: ["web", "performance"],
    text: {
      en: {
        title: "How server-side rendering works",
        summary: "Compare CSR, SSR and static pages by what the browser gets and when the content shows up",
      },
      id: {
        title: "Cara kerja server-side rendering",
        summary: "Bandingkan CSR, SSR, dan halaman statis dari apa yang diterima browser dan kapan kontennya muncul",
      },
    },
  },
  {
    slug: "hydration",
    minutes: 9,
    icon: "mouse-pointer-click",
    published: "2026-12-02",
    topics: ["web", "javascript"],
    text: {
      en: {
        title: "How hydration works",
        summary: "Paint server HTML, load the JavaScript, then attach handlers to a button that only looked ready",
      },
      id: {
        title: "Cara kerja hydration",
        summary: "Tampilkan HTML dari server, muat JavaScript, lalu pasang handler ke tombol yang tadinya cuma terlihat siap",
      },
    },
  },
  {
    slug: "lazy-loading",
    minutes: 9,
    icon: "timer",
    published: "2026-12-02",
    topics: ["performance", "web"],
    text: {
      en: {
        title: "How lazy loading works",
        summary: "Load images as they near the screen, split code with import(), and count the bytes you save",
      },
      id: {
        title: "Cara kerja lazy loading",
        summary: "Muat gambar saat mendekati layar, pecah kode dengan import(), lalu hitung byte yang dihemat",
      },
    },
  },
  {
    slug: "promises",
    minutes: 9,
    icon: "clock",
    published: "2026-12-02",
    topics: ["javascript"],
    text: {
      en: {
        title: "How promises work",
        summary: "Follow a promise from pending to settled, chain then and catch, and race several with all and any",
      },
      id: {
        title: "Cara kerja promise",
        summary: "Ikuti promise dari pending sampai selesai, rangkai then dan catch, lalu adu beberapa dengan all dan any",
      },
    },
  },
  {
    slug: "closures",
    minutes: 8,
    icon: "layers",
    published: "2026-12-02",
    topics: ["javascript"],
    text: {
      en: {
        title: "How closures work",
        summary: "Return a function that keeps its scope alive, then see why var in a loop prints the same number",
      },
      id: {
        title: "Cara kerja closure",
        summary: "Kembalikan fungsi yang menjaga scope-nya tetap hidup, lalu lihat kenapa var di loop mencetak angka yang sama",
      },
    },
  },
  {
    slug: "garbage-collection",
    minutes: 9,
    icon: "rotate-ccw",
    published: "2026-12-02",
    topics: ["javascript", "systems"],
    text: {
      en: {
        title: "How garbage collection works",
        summary: "Mark what the roots can reach, sweep the rest, and leak memory through a forgotten listener",
      },
      id: {
        title: "Cara kerja garbage collection",
        summary: "Tandai yang terjangkau dari root, sapu sisanya, lalu bikin memory leak lewat listener yang lupa dilepas",
      },
    },
  },
  {
    slug: "debounce",
    minutes: 8,
    icon: "timer",
    published: "2026-12-02",
    topics: ["javascript", "performance"],
    text: {
      en: {
        title: "How debounce and throttle work",
        summary: "Hold back a burst of keystrokes and scroll events, then count the calls you save",
      },
      id: {
        title: "Cara kerja debounce dan throttle",
        summary: "Tahan rentetan ketikan dan event scroll, lalu hitung panggilan yang berhasil dihemat",
      },
    },
  },
  {
    slug: "web-workers",
    minutes: 9,
    icon: "split",
    published: "2026-12-02",
    topics: ["javascript", "web"],
    text: {
      en: {
        title: "How Web Workers work",
        summary: "Move heavy work off the main thread, pass messages, and keep the page smooth",
      },
      id: {
        title: "Cara kerja Web Worker",
        summary: "Pindahkan kerja berat dari main thread, kirim pesan, dan jaga halaman tetap mulus",
      },
    },
  },
  {
    slug: "git",
    minutes: 10,
    icon: "hash",
    published: "2026-12-02",
    topics: ["devops"],
    text: {
      en: {
        title: "How Git works",
        summary: "Hash files into blobs, snapshot them as trees and commits, and move a branch pointer",
      },
      id: {
        title: "Cara kerja Git",
        summary: "Hash file jadi blob, simpan snapshot sebagai tree dan commit, lalu geser pointer branch",
      },
    },
  },
  {
    slug: "containers",
    minutes: 10,
    icon: "layers",
    published: "2026-12-02",
    topics: ["devops", "systems"],
    text: {
      en: {
        title: "How containers work",
        summary: "Stack an image from layers, then run it as a process the kernel fences off with namespaces and cgroups",
      },
      id: {
        title: "Cara kerja container",
        summary: "Susun image dari layer, lalu jalankan sebagai proses yang dipagari kernel dengan namespace dan cgroup",
      },
    },
  },
  {
    slug: "ci-cd",
    minutes: 8,
    icon: "repeat",
    published: "2026-12-02",
    topics: ["devops"],
    text: {
      en: {
        title: "How CI/CD works",
        summary: "Push a commit, run install, test and build on a runner, and let a failing test stop the deploy",
      },
      id: {
        title: "Cara kerja CI/CD",
        summary: "Push sebuah commit, jalankan install, test, dan build di runner, lalu biarkan test yang gagal menghentikan deploy",
      },
    },
  },
  {
    slug: "semver",
    minutes: 7,
    icon: "list-checks",
    published: "2026-12-02",
    topics: ["devops"],
    text: {
      en: {
        title: "How semantic versioning works",
        summary: "Read MAJOR.MINOR.PATCH, then see which versions a ^ or ~ range lets in",
      },
      id: {
        title: "Cara kerja semantic versioning",
        summary: "Baca MAJOR.MINOR.PATCH, lalu lihat versi mana yang diterima range ^ atau ~",
      },
    },
  },
  {
    slug: "feature-flags",
    minutes: 8,
    icon: "split",
    published: "2026-12-02",
    topics: ["devops", "backend"],
    text: {
      en: {
        title: "How feature flags work",
        summary: "Ship code switched off, roll it out to a share of users by hash, and turn it off without a deploy",
      },
      id: {
        title: "Cara kerja feature flag",
        summary: "Kirim kode dalam keadaan mati, rollout ke sebagian user lewat hash, dan matikan tanpa deploy",
      },
    },
  },
  {
    slug: "tokenizers",
    minutes: 9,
    icon: "layers",
    published: "2026-12-02",
    topics: ["ai", "data"],
    text: {
      en: { title: "How tokenizers work", summary: "Train byte-pair merges on a tiny corpus, then see why some text costs more tokens" },
      id: { title: "Cara kerja tokenizer", summary: "Latih merge byte-pair di korpus mungil, lalu lihat kenapa sebagian teks butuh lebih banyak token" },
    },
  },
  {
    slug: "llm-sampling",
    minutes: 9,
    icon: "dice",
    published: "2026-12-02",
    topics: ["ai"],
    text: {
      en: { title: "How LLM sampling works", summary: "Turn next-token scores into probabilities, reshape them with temperature, top-k and top-p, then draw one" },
      id: { title: "Cara kerja sampling LLM", summary: "Ubah skor token berikutnya jadi probabilitas, bentuk dengan temperature, top-k dan top-p, lalu undi satu" },
    },
  },
  {
    slug: "floating-point",
    minutes: 10,
    icon: "hash",
    published: "2026-12-02",
    topics: ["data"],
    text: {
      en: { title: "How floating point works", summary: "Read the sign, exponent and mantissa bits of a real double, then see why 0.1 + 0.2 isn't 0.3" },
      id: { title: "Cara kerja floating point", summary: "Baca bit sign, exponent dan mantissa dari double sungguhan, lalu lihat kenapa 0.1 + 0.2 bukan 0.3" },
    },
  },
  {
    slug: "utf-8",
    minutes: 9,
    icon: "file-text",
    published: "2026-12-02",
    topics: ["data", "web"],
    text: {
      en: { title: "How UTF-8 works", summary: "Turn code points into 1 to 4 bytes, then see why a string's length depends on who counts" },
      id: { title: "Cara kerja UTF-8", summary: "Ubah code point jadi 1 sampai 4 byte, lalu lihat kenapa panjang string tergantung siapa yang menghitung" },
    },
  },
  {
    slug: "base64",
    minutes: 8,
    icon: "code",
    published: "2026-12-02",
    topics: ["data", "web"],
    text: {
      en: { title: "How base64 works", summary: "Turn every 3 bytes into 4 characters, pad the rest, and keep tokens safe in a URL" },
      id: { title: "Cara kerja base64", summary: "Ubah tiap 3 byte jadi 4 karakter, beri padding sisanya, dan jaga token tetap aman di URL" },
    },
  },
  {
    slug: "embedded",
    minutes: 10,
    icon: "cpu",
    published: "2026-12-02",
    topics: ["hardware", "systems"],
    text: {
      en: {
        title: "How embedded systems work",
        summary: "Read a sensor on a tiny chip, then flip a pin",
      },
      id: {
        title: "Cara kerja sistem embedded",
        summary: "Baca sensor di chip mungil, lalu ubah pin",
      },
    },
  },
  {
    slug: "rag",
    minutes: 10,
    icon: "search",
    published: "2026-12-02",
    topics: ["ai", "databases"],
    text: {
      en: {
        title: "How RAG works",
        summary: "Turn documents into vectors and feed the best matches to a model",
      },
      id: {
        title: "Cara kerja RAG",
        summary: "Ubah dokumen jadi vektor dan berikan yang paling cocok ke model",
      },
    },
  },
  {
    slug: "webview",
    minutes: 10,
    icon: "smartphone",
    published: "2026-12-02",
    topics: ["mobile", "web"],
    text: {
      en: {
        title: "How a WebView works",
        summary: "Put a web page in a native app and message across",
      },
      id: {
        title: "Cara kerja WebView",
        summary: "Taruh halaman web di aplikasi native dan kirim pesan lewat bridge",
      },
    },
  },
  {
    slug: "kernel",
    minutes: 10,
    icon: "terminal",
    published: "2026-12-02",
    topics: ["systems"],
    text: {
      en: {
        title: "How the kernel works",
        summary: "Make a system call and see why apps can't touch hardware",
      },
      id: {
        title: "Cara kerja kernel",
        summary: "Lakukan system call dan lihat kenapa aplikasi tak bisa menyentuh hardware",
      },
    },
  },
  {
    slug: "ram",
    minutes: 10,
    icon: "memory-stick",
    published: "2026-12-02",
    topics: ["systems", "hardware"],
    text: {
      en: {
        title: "How RAM works",
        summary: "Store bytes at addresses, then hit and miss the cache",
      },
      id: {
        title: "Cara kerja RAM",
        summary: "Simpan byte di alamat, lalu kena cache hit dan miss",
      },
    },
  },
  {
    slug: "dns",
    minutes: 8,
    icon: "globe",
    published: "2026-12-02",
    topics: ["networking", "web"],
    text: {
      en: {
        title: "How DNS works",
        summary: "Follow a domain lookup to its name server, then cache it",
      },
      id: {
        title: "Cara kerja DNS",
        summary: "Ikuti pencarian domain sampai name server, lalu simpan di cache",
      },
    },
  },
  {
    slug: "tcp",
    minutes: 9,
    icon: "router",
    published: "2026-12-02",
    topics: ["networking"],
    text: {
      en: {
        title: "How TCP delivers data",
        summary: "Open a connection, drop a packet, and watch it resend",
      },
      id: {
        title: "Cara TCP mengirim data",
        summary: "Buka koneksi, jatuhkan satu paket, dan lihat paket itu dikirim ulang",
      },
    },
  },
  {
    slug: "http-caching",
    minutes: 8,
    icon: "archive",
    published: "2026-12-02",
    topics: ["performance", "web"],
    text: {
      en: {
        title: "How HTTP caching works",
        summary: "Reuse a file while it's fresh, then revalidate with an ETag",
      },
      id: {
        title: "Cara kerja HTTP caching",
        summary: "Pakai ulang file selama masih segar, lalu validasi ulang dengan ETag",
      },
    },
  },
  {
    slug: "cdn",
    minutes: 7,
    icon: "cloud",
    published: "2026-12-02",
    topics: ["performance", "networking"],
    text: {
      en: {
        title: "How a CDN works",
        summary: "Fetch a page from far away, then from a nearby edge",
      },
      id: {
        title: "Cara kerja CDN",
        summary: "Ambil halaman dari jauh, lalu dari server edge terdekat",
      },
    },
  },
  {
    slug: "compression",
    minutes: 8,
    icon: "layers",
    published: "2026-12-02",
    topics: ["performance", "data"],
    text: {
      en: {
        title: "How gzip compression works",
        summary: "Squeeze repeated text into back-references and watch bytes drop",
      },
      id: {
        title: "Cara kerja kompresi gzip",
        summary: "Ringkas teks berulang jadi back-reference dan lihat jumlah byte turun",
      },
    },
  },
  {
    slug: "cors",
    minutes: 9,
    icon: "arrow-left-right",
    published: "2026-12-02",
    topics: ["security", "web"],
    text: {
      en: {
        title: "How CORS works",
        summary: "Get blocked calling another origin, then let the server allow it",
      },
      id: {
        title: "Cara kerja CORS",
        summary: "Kena blokir saat memanggil origin lain, lalu izinkan dari server",
      },
    },
  },
  {
    slug: "cookies",
    minutes: 8,
    icon: "cookie",
    published: "2026-12-02",
    topics: ["auth", "web"],
    text: {
      en: {
        title: "How cookies and sessions work",
        summary: "Log in and watch the browser send your session cookie back",
      },
      id: {
        title: "Cara kerja cookie dan session",
        summary: "Login dan lihat browser mengirim balik cookie sesimu",
      },
    },
  },
  {
    slug: "oauth",
    minutes: 10,
    icon: "log-in",
    published: "2026-12-02",
    topics: ["auth", "web"],
    text: {
      en: {
        title: "How OAuth login works",
        summary: "Sign in with another site and trade a code for a token",
      },
      id: {
        title: "Cara kerja login OAuth",
        summary: "Masuk lewat situs lain dan tukar kode dengan token",
      },
    },
  },
  {
    slug: "passkeys",
    minutes: 9,
    icon: "fingerprint",
    published: "2026-12-02",
    topics: ["auth", "security"],
    text: {
      en: {
        title: "How passkeys work",
        summary: "Sign a challenge with your device, then try to replay it",
      },
      id: {
        title: "Cara kerja passkey",
        summary: "Tanda tangani challenge dengan perangkatmu, lalu coba putar ulang",
      },
    },
  },
  {
    slug: "hashing",
    minutes: 7,
    icon: "hash",
    published: "2026-12-02",
    topics: ["security", "auth"],
    text: {
      en: {
        title: "How hashing works",
        summary: "Change one letter and see why a hash can't be reversed",
      },
      id: {
        title: "Cara kerja hashing",
        summary: "Ubah satu huruf dan lihat kenapa hash tidak bisa dibalik",
      },
    },
  },
  {
    slug: "sql-injection",
    minutes: 8,
    icon: "syringe",
    published: "2026-12-02",
    topics: ["security", "databases"],
    text: {
      en: {
        title: "How SQL injection works",
        summary: "Break a login query with a quote, then fix it with parameters",
      },
      id: {
        title: "Cara kerja SQL injection",
        summary: "Rusak query login dengan tanda kutip, lalu perbaiki dengan parameter",
      },
    },
  },
  {
    slug: "xss",
    minutes: 8,
    icon: "code",
    published: "2026-12-02",
    topics: ["security", "web"],
    text: {
      en: {
        title: "How XSS works",
        summary: "Post a comment that runs a script, then escape it",
      },
      id: {
        title: "Cara kerja XSS",
        summary: "Kirim komentar yang menjalankan script, lalu escape komentarnya",
      },
    },
  },
  {
    slug: "csrf",
    minutes: 9,
    icon: "mouse-pointer-click",
    published: "2026-12-02",
    topics: ["security", "web"],
    text: {
      en: {
        title: "How CSRF works",
        summary: "Visit a trap page that acts as you, then block it",
      },
      id: {
        title: "Cara kerja CSRF",
        summary: "Buka halaman jebakan yang beraksi atas namamu, lalu blokir serangannya",
      },
    },
  },
  {
    slug: "rate-limiting",
    minutes: 7,
    icon: "gauge",
    published: "2026-12-02",
    topics: ["backend", "security"],
    text: {
      en: {
        title: "How rate limiting works",
        summary: "Drain a token bucket until the API answers 429",
      },
      id: {
        title: "Cara kerja rate limiting",
        summary: "Kuras token bucket sampai API menjawab 429",
      },
    },
  },
  {
    slug: "load-balancing",
    minutes: 8,
    icon: "split",
    published: "2026-12-02",
    topics: ["backend", "networking"],
    text: {
      en: {
        title: "How load balancing works",
        summary: "Spread requests across servers, then take one down",
      },
      id: {
        title: "Cara kerja load balancing",
        summary: "Sebar request ke beberapa server, lalu matikan satu",
      },
    },
  },
  {
    slug: "retries",
    minutes: 8,
    icon: "rotate-ccw",
    published: "2026-12-02",
    topics: ["backend"],
    text: {
      en: {
        title: "How retries and backoff work",
        summary: "Retry a flaky service with backoff and jitter",
      },
      id: {
        title: "Cara kerja retry dan backoff",
        summary: "Ulangi panggilan ke layanan yang sering gagal dengan backoff dan jitter",
      },
    },
  },
  {
    slug: "webhooks",
    minutes: 8,
    icon: "inbox",
    published: "2026-12-02",
    topics: ["backend", "web"],
    text: {
      en: {
        title: "How webhooks work",
        summary: "Let a service call you, then verify its signature",
      },
      id: {
        title: "Cara kerja webhook",
        summary: "Biarkan layanan memanggilmu, lalu verifikasi tanda tangannya",
      },
    },
  },
  {
    slug: "websockets",
    minutes: 8,
    icon: "zap",
    published: "2026-12-02",
    topics: ["networking", "web"],
    text: {
      en: {
        title: "How WebSockets work",
        summary: "Turn one request into a line that talks both ways",
      },
      id: {
        title: "Cara kerja WebSocket",
        summary: "Ubah satu request jadi koneksi yang terbuka untuk dua arah",
      },
    },
  },
  {
    slug: "database-indexes",
    minutes: 9,
    icon: "search",
    published: "2026-12-02",
    topics: ["databases", "algorithms", "performance"],
    text: {
      en: {
        title: "How database indexes work",
        summary: "Scan every row, then jump straight to the row with a B-tree",
      },
      id: {
        title: "Cara kerja index database",
        summary: "Periksa tiap baris, lalu lompat langsung ke barisnya dengan B-tree",
      },
    },
  },
  {
    slug: "event-loop",
    minutes: 10,
    icon: "repeat",
    published: "2026-12-02",
    topics: ["javascript"],
    text: {
      en: {
        title: "How the JavaScript event loop works",
        summary: "Step through the stack and queues to see what runs first",
      },
      id: {
        title: "Cara kerja event loop JavaScript",
        summary: "Telusuri stack dan antrean untuk melihat apa yang jalan duluan",
      },
    },
  },
  {
    slug: "https",
    minutes: 10,
    icon: "lock",
    published: "2026-12-01",
    topics: ["security", "networking", "web"],
    text: {
      en: {
        title: "How HTTPS works",
        summary: "Send a password over HTTP and HTTPS, then fake a certificate",
      },
      id: {
        title: "Cara kerja HTTPS",
        summary: "Kirim password lewat HTTP dan HTTPS, lalu palsukan sertifikat",
      },
    },
  },
  {
    slug: "jwt",
    minutes: 10,
    icon: "key",
    published: "2026-12-01",
    topics: ["auth", "security"],
    text: {
      en: {
        title: "How JWT login works",
        summary: "Hash a password with bcrypt, sign a token, then try to forge one",
      },
      id: {
        title: "Cara kerja login JWT",
        summary: "Hash password dengan bcrypt, tanda tangani token, lalu coba memalsukannya",
      },
    },
  },
];

export const topicOf = (id: TopicId) => topics.find((t) => t.id === id)!;

export const topicLessons = (id: TopicId) => lessons.filter((l) => l.topics.includes(id));

export function trackLessons(id: TrackId) {
  const own: readonly TopicId[] = tracks.find((t) => t.id === id)!.topics;
  return lessons.filter((l) => l.topics.some((t) => own.includes(t)));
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

// Runs when the build loads this file, so a broken registry fails the build.
for (const l of lessons) {
  if (!l.topics.length) throw new Error(`Lesson "${l.slug}" has no topics in src/lessons.ts`);
  if (new Set(l.topics).size !== l.topics.length) throw new Error(`Lesson "${l.slug}" lists a topic twice in src/lessons.ts`);
}
for (const t of topics) {
  if (!tracks.some((tr) => (tr.topics as readonly TopicId[]).includes(t.id))) throw new Error(`Topic "${t.id}" has no track in src/lessons.ts`);
  if (!topicLessons(t.id).length) throw new Error(`Topic "${t.id}" has no lessons in src/lessons.ts`);
}
