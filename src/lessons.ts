import type { IconName } from "./kit/icons";
import type { Locale } from "./i18n";

type LessonText = { title: string; summary: string; topic: string };

// Tabs on the home page. Each track gathers lessons by their English topic.
export const tracks = [
  { id: "network", icon: "wifi", topics: ["Networking"], text: { en: "Networking", id: "Jaringan" } },
  { id: "web", icon: "app-window", topics: ["Web", "Performance", "Mobile"], text: { en: "Web", id: "Web" } },
  { id: "security", icon: "shield", topics: ["Security", "Auth", "Post-quantum"], text: { en: "Security", id: "Keamanan" } },
  { id: "backend", icon: "server", topics: ["Backend", "Databases"], text: { en: "Backend", id: "Backend" } },
  { id: "javascript", icon: "code", topics: ["JavaScript"], text: { en: "JavaScript", id: "JavaScript" } },
  { id: "systems", icon: "hard-drive", topics: ["Systems", "Hardware"], text: { en: "Systems", id: "Sistem" } },
  { id: "devops", icon: "cog", topics: ["DevOps"], text: { en: "DevOps", id: "DevOps" } },
  { id: "data", icon: "sparkles", topics: ["Data", "AI", "Algorithms"], text: { en: "Data & AI", id: "Data & AI" } },
] as const satisfies readonly { id: string; icon: IconName; topics: readonly string[]; text: Record<Locale, string> }[];

export type Track = (typeof tracks)[number];
export type TrackId = Track["id"];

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
    slug: "post-quantum-migration",
    minutes: 8,
    icon: "list-checks",
    published: "2026-12-03",
    text: {
      en: {
        title: "How the post-quantum migration works",
        summary: "Walk through the NSA's December 2026 advisory, then sort your own algorithms into replace, stopgap and keep",
        topic: "Post-quantum",
      },
      id: {
        title: "Cara kerja migrasi post-quantum",
        summary: "Ikuti advisory NSA Desember 2026, lalu pilah algoritma milikmu jadi ganti, sementara, dan pertahankan",
        topic: "Post-quantum",
      },
    },
  },
  {
    slug: "harvest-now-decrypt-later",
    minutes: 7,
    icon: "archive",
    published: "2026-12-03",
    text: {
      en: {
        title: "How harvest now, decrypt later works",
        summary: "Record an encrypted message today, break its key exchange years later and read it",
        topic: "Post-quantum",
      },
      id: {
        title: "Cara kerja harvest now, decrypt later",
        summary: "Rekam pesan terenkripsi hari ini, bobol key exchange-nya bertahun-tahun kemudian, lalu baca isinya",
        topic: "Post-quantum",
      },
    },
  },
  {
    slug: "hybrid-key-exchange",
    minutes: 9,
    icon: "split",
    published: "2026-12-03",
    text: {
      en: {
        title: "How hybrid key exchange works",
        summary: "Run X25519 and ML-KEM side by side, mix both secrets into one key, then break one half",
        topic: "Post-quantum",
      },
      id: {
        title: "Cara kerja hybrid key exchange",
        summary: "Jalankan X25519 dan ML-KEM berdampingan, gabungkan dua secret jadi satu kunci, lalu bobol salah satunya",
        topic: "Post-quantum",
      },
    },
  },
  {
    slug: "ip-routing",
    minutes: 9,
    icon: "router",
    published: "2026-12-02",
    text: {
      en: {
        title: "How IP routing works",
        summary: "Send a packet router to router, pick the longest matching prefix and watch the TTL run down",
        topic: "Networking",
      },
      id: {
        title: "Cara kerja routing IP",
        summary: "Kirim paket dari router ke router, pilih prefix terpanjang yang cocok, lalu lihat TTL-nya menyusut",
        topic: "Jaringan",
      },
    },
  },
  {
    slug: "udp",
    minutes: 8,
    icon: "zap",
    published: "2026-12-02",
    text: {
      en: {
        title: "How UDP works",
        summary: "Send a datagram with no handshake, lose a few on the way and see why games and DNS still pick it",
        topic: "Networking",
      },
      id: {
        title: "Cara kerja UDP",
        summary: "Kirim datagram tanpa handshake, hilangkan beberapa di jalan, dan lihat kenapa game dan DNS tetap memilihnya",
        topic: "Jaringan",
      },
    },
  },
  {
    slug: "http-requests",
    minutes: 9,
    icon: "file-text",
    published: "2026-12-02",
    text: {
      en: {
        title: "How HTTP requests work",
        summary: "Build a request from method, path, headers and body, send it and read the status code that comes back",
        topic: "Web",
      },
      id: {
        title: "Cara kerja request HTTP",
        summary: "Rakit request dari method, path, header, dan body, kirim, lalu baca status code yang kembali",
        topic: "Web",
      },
    },
  },
  {
    slug: "quic",
    minutes: 10,
    icon: "globe-lock",
    published: "2026-12-02",
    text: {
      en: {
        title: "How QUIC and HTTP/3 work",
        summary: "Open a connection in one round trip, lose a packet without stalling every stream and switch networks mid-download",
        topic: "Networking",
      },
      id: {
        title: "Cara kerja QUIC dan HTTP/3",
        summary: "Buka koneksi dalam satu round trip, hilangkan paket tanpa menahan semua stream, lalu pindah jaringan di tengah unduhan",
        topic: "Jaringan",
      },
    },
  },
  {
    slug: "nat",
    minutes: 9,
    icon: "router",
    published: "2026-12-02",
    text: {
      en: {
        title: "How NAT works",
        summary: "Swap a private address for a public one, fill the translation table and see why a packet from outside gets dropped",
        topic: "Networking",
      },
      id: {
        title: "Cara kerja NAT",
        summary: "Tukar alamat privat dengan alamat publik, isi tabel translasinya, dan lihat kenapa paket dari luar dibuang",
        topic: "Jaringan",
      },
    },
  },
  {
    slug: "processes",
    minutes: 9,
    icon: "layers",
    published: "2026-12-02",
    text: {
      en: {
        title: "How processes and threads work",
        summary: "Fork a shell, exec a program, and see why threads share memory while processes copy it",
        topic: "Systems",
      },
      id: {
        title: "Cara kerja proses dan thread",
        summary: "Fork sebuah shell, exec sebuah program, lalu lihat kenapa thread berbagi memori sementara proses menyalinnya",
        topic: "Sistem",
      },
    },
  },
  {
    slug: "virtual-memory",
    minutes: 10,
    icon: "layers",
    published: "2026-12-02",
    text: {
      en: {
        title: "How virtual memory works",
        summary: "Split an address into page and offset, walk a page table, and see malloc take RAM one page at a time",
        topic: "Systems",
      },
      id: {
        title: "Cara kerja virtual memory",
        summary: "Pecah alamat jadi page dan offset, telusuri page table, dan lihat malloc mengambil RAM per page",
        topic: "Sistem",
      },
    },
  },
  {
    slug: "file-systems",
    minutes: 10,
    icon: "hard-drive",
    published: "2026-12-02",
    text: {
      en: {
        title: "How file systems work",
        summary: "Save a file into blocks, walk a path through directory tables, then watch free space break files apart",
        topic: "Systems",
      },
      id: {
        title: "Cara kerja file system",
        summary: "Simpan file ke dalam blok, telusuri path lewat tabel direktori, lalu lihat ruang kosong memecah file",
        topic: "Sistem",
      },
    },
  },
  {
    slug: "cpu-cache",
    minutes: 9,
    icon: "cpu",
    published: "2026-12-02",
    text: {
      en: {
        title: "How a CPU cache works",
        summary: "Find a byte through L1, L2 and L3, grow the data past each cache, and walk a matrix the fast way",
        topic: "Performance",
      },
      id: {
        title: "Cara kerja cache CPU",
        summary: "Cari byte lewat L1, L2 dan L3, perbesar data melewati tiap cache, lalu jelajahi matriks dengan cara yang cepat",
        topic: "Performa",
      },
    },
  },
  {
    slug: "context-switching",
    minutes: 9,
    icon: "repeat",
    published: "2026-12-02",
    text: {
      en: {
        title: "How context switching works",
        summary: "Block a task on the disk, save and load its registers, then pick a time slice for one core",
        topic: "Systems",
      },
      id: {
        title: "Cara kerja context switching",
        summary: "Buat task menunggu disk, simpan dan muat register-nya, lalu pilih time slice untuk satu core",
        topic: "Sistem",
      },
    },
  },
  {
    slug: "hash-tables",
    minutes: 9,
    icon: "hash",
    published: "2026-12-02",
    text: {
      en: { title: "How hash tables work", summary: "Hash a key into a bucket, chain the collisions, and watch the table double when it fills up", topic: "Algorithms" },
      id: { title: "Cara kerja hash table", summary: "Hash key ke bucket, rangkai collision-nya, lalu lihat tabel membesar dua kali lipat saat penuh", topic: "Algoritma" },
    },
  },
  {
    slug: "binary-search",
    minutes: 7,
    icon: "search",
    published: "2026-12-02",
    text: {
      en: { title: "How binary search works", summary: "Halve a sorted array until one cell is left, then break it with unsorted data", topic: "Algorithms" },
      id: { title: "Cara kerja binary search", summary: "Belah dua array yang urut sampai tersisa satu sel, lalu rusak dengan data yang tidak urut", topic: "Algoritma" },
    },
  },
  {
    slug: "big-o",
    minutes: 8,
    icon: "gauge",
    published: "2026-12-02",
    text: {
      en: { title: "How Big O notation works", summary: "Count the steps five loops take, then push n to a million and see which ones blow up", topic: "Algorithms" },
      id: { title: "Cara kerja notasi Big O", summary: "Hitung langkah lima loop, lalu naikkan n sampai sejuta dan lihat mana yang meledak", topic: "Algoritma" },
    },
  },
  {
    slug: "recursion",
    minutes: 8,
    icon: "layers",
    published: "2026-12-02",
    text: {
      en: { title: "How recursion works", summary: "Push a frame per call, unwind from the base case, then overflow your browser's real stack", topic: "Algorithms" },
      id: { title: "Cara kerja rekursi", summary: "Tumpuk satu frame per panggilan, urai dari base case, lalu bikin stack browser kamu overflow", topic: "Algoritma" },
    },
  },
  {
    slug: "graph-search",
    minutes: 9,
    icon: "split",
    published: "2026-12-02",
    text: {
      en: { title: "How graph search works", summary: "Walk BFS with a queue and DFS with a stack, then race both through a maze you draw", topic: "Algorithms" },
      id: { title: "Cara kerja pencarian graph", summary: "Jalankan BFS dengan queue dan DFS dengan stack, lalu adu keduanya di labirin yang kamu gambar", topic: "Algoritma" },
    },
  },
  {
    slug: "transactions",
    minutes: 10,
    icon: "list-checks",
    published: "2026-12-02",
    text: {
      en: {
        title: "How database transactions work",
        summary: "Move money in a transaction, crash it halfway, and catch two withdrawals losing an update",
        topic: "Databases",
      },
      id: {
        title: "Cara kerja transaction database",
        summary: "Pindahkan uang dalam transaction, buat crash di tengah jalan, lalu tangkap dua penarikan yang kehilangan update",
        topic: "Basis data",
      },
    },
  },
  {
    slug: "sql-joins",
    minutes: 8,
    icon: "arrow-left-right",
    published: "2026-12-02",
    text: {
      en: {
        title: "How SQL joins work",
        summary: "Match rows across two tables, then switch between INNER, LEFT, RIGHT and FULL joins",
        topic: "Databases",
      },
      id: {
        title: "Cara kerja SQL join",
        summary: "Cocokkan baris di dua tabel, lalu ganti antara INNER, LEFT, RIGHT, dan FULL join",
        topic: "Basis data",
      },
    },
  },
  {
    slug: "replication",
    minutes: 10,
    icon: "copy",
    published: "2026-12-02",
    text: {
      en: {
        title: "How database replication works",
        summary: "Ship the WAL to a replica, read before it catches up, then crash the primary",
        topic: "Databases",
      },
      id: {
        title: "Cara kerja replikasi database",
        summary: "Kirim WAL ke replica, baca sebelum ia menyusul, lalu matikan primary-nya",
        topic: "Basis data",
      },
    },
  },
  {
    slug: "sharding",
    minutes: 10,
    icon: "split",
    published: "2026-12-02",
    text: {
      en: {
        title: "How database sharding works",
        summary: "Route rows to shards by key, find the hot shard, and see which queries hit them all",
        topic: "Databases",
      },
      id: {
        title: "Cara kerja sharding database",
        summary: "Arahkan row ke shard berdasarkan key, temukan hot shard, dan lihat query mana yang mengenai semuanya",
        topic: "Basis data",
      },
    },
  },
  {
    slug: "connection-pooling",
    minutes: 9,
    icon: "cable",
    published: "2026-12-02",
    text: {
      en: {
        title: "How connection pooling works",
        summary: "Count what a new connection costs, then flood a pool until requests start waiting",
        topic: "Databases",
      },
      id: {
        title: "Cara kerja connection pooling",
        summary: "Hitung harga sebuah koneksi baru, lalu banjiri pool sampai request mulai menunggu",
        topic: "Basis data",
      },
    },
  },
  {
    slug: "message-queues",
    minutes: 9,
    icon: "list-checks",
    published: "2026-12-02",
    text: {
      en: {
        title: "How message queues work",
        summary: "Hand work to a queue, crash a worker mid-job, and watch the message come back until it lands in a dead-letter queue",
        topic: "Backend",
      },
      id: {
        title: "Cara kerja message queue",
        summary: "Serahkan kerjaan ke queue, buat worker crash di tengah jalan, dan lihat pesannya kembali sampai masuk dead-letter queue",
        topic: "Backend",
      },
    },
  },
  {
    slug: "idempotency",
    minutes: 8,
    icon: "copy",
    published: "2026-12-02",
    text: {
      en: {
        title: "How idempotency works",
        summary: "Send the same payment twice, race two copies, and watch a stored key keep it to one charge",
        topic: "Backend",
      },
      id: {
        title: "Cara kerja idempotency",
        summary: "Kirim pembayaran yang sama dua kali, adu dua salinannya, dan lihat key yang tersimpan menjaganya tetap satu tagihan",
        topic: "Backend",
      },
    },
  },
  {
    slug: "cache-aside",
    minutes: 9,
    icon: "database",
    published: "2026-12-02",
    text: {
      en: {
        title: "How cache-aside works",
        summary: "Put Redis in front of a database, fill it on a miss, expire it with a TTL, and delete the key on every write",
        topic: "Backend",
      },
      id: {
        title: "Cara kerja cache-aside",
        summary: "Taruh Redis di depan database, isi saat miss, biarkan kedaluwarsa lewat TTL, dan hapus key-nya setiap write",
        topic: "Backend",
      },
    },
  },
  {
    slug: "consistent-hashing",
    minutes: 10,
    icon: "server",
    published: "2026-12-02",
    text: {
      en: {
        title: "How consistent hashing works",
        summary: "Put servers and keys on a hash ring, add a server, and see only a few keys move where hash % N moves almost all",
        topic: "Backend",
      },
      id: {
        title: "Cara kerja consistent hashing",
        summary: "Taruh server dan key di hash ring, tambah satu server, dan lihat cuma sedikit key yang pindah sementara hash % N memindahkan hampir semuanya",
        topic: "Backend",
      },
    },
  },
  {
    slug: "circuit-breakers",
    minutes: 9,
    icon: "shield",
    published: "2026-12-02",
    text: {
      en: {
        title: "How circuit breakers work",
        summary: "Trip a breaker on a failing service, fail fast while it's open, then let one trial call close it again",
        topic: "Backend",
      },
      id: {
        title: "Cara kerja circuit breaker",
        summary: "Buat breaker trip saat service gagal, tolak panggilan dengan cepat selama open, lalu biarkan satu panggilan uji menutupnya lagi",
        topic: "Backend",
      },
    },
  },
  {
    slug: "public-key-crypto",
    minutes: 10,
    icon: "key",
    published: "2026-12-02",
    text: {
      en: {
        title: "How public-key cryptography works",
        summary: "Make an RSA key pair, encrypt with the public key, and see why only the private key opens it",
        topic: "Security",
      },
      id: {
        title: "Cara kerja kriptografi public key",
        summary: "Buat key pair RSA, enkripsi dengan public key, dan lihat kenapa hanya private key yang bisa membukanya",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "digital-signatures",
    minutes: 8,
    icon: "file-text",
    published: "2026-12-02",
    text: {
      en: {
        title: "How digital signatures work",
        summary: "Sign a message with a private key, check it with the public key, and break it by changing one byte",
        topic: "Security",
      },
      id: {
        title: "Cara kerja tanda tangan digital",
        summary: "Tanda tangani pesan dengan private key, periksa dengan public key, lalu rusak dengan mengubah satu byte",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "totp",
    minutes: 8,
    icon: "timer",
    published: "2026-12-02",
    text: {
      en: {
        title: "How authenticator codes work",
        summary: "Turn a shared secret and the clock into a 6-digit code with HMAC-SHA1, then knock the clock off",
        topic: "Auth",
      },
      id: {
        title: "Cara kerja kode authenticator",
        summary: "Ubah secret bersama dan jam jadi kode 6 digit dengan HMAC-SHA1, lalu kacaukan jamnya",
        topic: "Autentikasi",
      },
    },
  },
  {
    slug: "csp",
    minutes: 9,
    icon: "shield",
    published: "2026-12-02",
    text: {
      en: {
        title: "How Content Security Policy works",
        summary: "Send a CSP header, watch it block an injected script, and see why the nonce changes every time",
        topic: "Security",
      },
      id: {
        title: "Cara kerja Content Security Policy",
        summary: "Kirim header CSP, lihat ia memblokir script yang disusupkan, dan kenapa nonce-nya berganti setiap kali",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "ssrf",
    minutes: 9,
    icon: "cloud",
    published: "2026-12-02",
    text: {
      en: {
        title: "How SSRF works",
        summary: "Trick a link preview into fetching the cloud's keys, then try to sneak past four defenses",
        topic: "Security",
      },
      id: {
        title: "Cara kerja SSRF",
        summary: "Kelabui preview link agar mengambil kunci cloud, lalu coba lolos dari empat pertahanan",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "browser-rendering",
    minutes: 10,
    icon: "layers",
    published: "2026-12-02",
    text: {
      en: {
        title: "How a browser renders a page",
        summary: "Turn HTML and CSS into trees, boxes and pixels, then see what a reflow really costs",
        topic: "Web",
      },
      id: {
        title: "Cara browser merender halaman",
        summary: "Ubah HTML dan CSS jadi pohon, kotak, lalu piksel, dan lihat seberapa mahal sebuah reflow",
        topic: "Web",
      },
    },
  },
  {
    slug: "service-workers",
    minutes: 10,
    icon: "cog",
    published: "2026-12-02",
    text: {
      en: {
        title: "How service workers work",
        summary: "Put a worker between the page and the network, cache what matters, then keep working offline",
        topic: "Web",
      },
      id: {
        title: "Cara kerja service worker",
        summary: "Taruh worker di antara halaman dan jaringan, cache yang penting, lalu tetap jalan saat offline",
        topic: "Web",
      },
    },
  },
  {
    slug: "ssr",
    minutes: 9,
    icon: "server",
    published: "2026-12-02",
    text: {
      en: {
        title: "How server-side rendering works",
        summary: "Compare CSR, SSR and static pages by what the browser gets and when the content shows up",
        topic: "Web",
      },
      id: {
        title: "Cara kerja server-side rendering",
        summary: "Bandingkan CSR, SSR, dan halaman statis dari apa yang diterima browser dan kapan kontennya muncul",
        topic: "Web",
      },
    },
  },
  {
    slug: "hydration",
    minutes: 9,
    icon: "mouse-pointer-click",
    published: "2026-12-02",
    text: {
      en: {
        title: "How hydration works",
        summary: "Paint server HTML, load the JavaScript, then attach handlers to a button that only looked ready",
        topic: "Web",
      },
      id: {
        title: "Cara kerja hydration",
        summary: "Tampilkan HTML dari server, muat JavaScript, lalu pasang handler ke tombol yang tadinya cuma terlihat siap",
        topic: "Web",
      },
    },
  },
  {
    slug: "lazy-loading",
    minutes: 9,
    icon: "timer",
    published: "2026-12-02",
    text: {
      en: {
        title: "How lazy loading works",
        summary: "Load images as they near the screen, split code with import(), and count the bytes you save",
        topic: "Performance",
      },
      id: {
        title: "Cara kerja lazy loading",
        summary: "Muat gambar saat mendekati layar, pecah kode dengan import(), lalu hitung byte yang dihemat",
        topic: "Performa",
      },
    },
  },
  {
    slug: "promises",
    minutes: 9,
    icon: "clock",
    published: "2026-12-02",
    text: {
      en: {
        title: "How promises work",
        summary: "Follow a promise from pending to settled, chain then and catch, and race several with all and any",
        topic: "JavaScript",
      },
      id: {
        title: "Cara kerja promise",
        summary: "Ikuti promise dari pending sampai selesai, rangkai then dan catch, lalu adu beberapa dengan all dan any",
        topic: "JavaScript",
      },
    },
  },
  {
    slug: "closures",
    minutes: 8,
    icon: "layers",
    published: "2026-12-02",
    text: {
      en: {
        title: "How closures work",
        summary: "Return a function that keeps its scope alive, then see why var in a loop prints the same number",
        topic: "JavaScript",
      },
      id: {
        title: "Cara kerja closure",
        summary: "Kembalikan fungsi yang menjaga scope-nya tetap hidup, lalu lihat kenapa var di loop mencetak angka yang sama",
        topic: "JavaScript",
      },
    },
  },
  {
    slug: "garbage-collection",
    minutes: 9,
    icon: "rotate-ccw",
    published: "2026-12-02",
    text: {
      en: {
        title: "How garbage collection works",
        summary: "Mark what the roots can reach, sweep the rest, and leak memory through a forgotten listener",
        topic: "JavaScript",
      },
      id: {
        title: "Cara kerja garbage collection",
        summary: "Tandai yang terjangkau dari root, sapu sisanya, lalu bikin memory leak lewat listener yang lupa dilepas",
        topic: "JavaScript",
      },
    },
  },
  {
    slug: "debounce",
    minutes: 8,
    icon: "timer",
    published: "2026-12-02",
    text: {
      en: {
        title: "How debounce and throttle work",
        summary: "Hold back a burst of keystrokes and scroll events, then count the calls you save",
        topic: "JavaScript",
      },
      id: {
        title: "Cara kerja debounce dan throttle",
        summary: "Tahan rentetan ketikan dan event scroll, lalu hitung panggilan yang berhasil dihemat",
        topic: "JavaScript",
      },
    },
  },
  {
    slug: "web-workers",
    minutes: 9,
    icon: "split",
    published: "2026-12-02",
    text: {
      en: {
        title: "How Web Workers work",
        summary: "Move heavy work off the main thread, pass messages, and keep the page smooth",
        topic: "JavaScript",
      },
      id: {
        title: "Cara kerja Web Worker",
        summary: "Pindahkan kerja berat dari main thread, kirim pesan, dan jaga halaman tetap mulus",
        topic: "JavaScript",
      },
    },
  },
  {
    slug: "git",
    minutes: 10,
    icon: "hash",
    published: "2026-12-02",
    text: {
      en: {
        title: "How Git works",
        summary: "Hash files into blobs, snapshot them as trees and commits, and move a branch pointer",
        topic: "DevOps",
      },
      id: {
        title: "Cara kerja Git",
        summary: "Hash file jadi blob, simpan snapshot sebagai tree dan commit, lalu geser pointer branch",
        topic: "DevOps",
      },
    },
  },
  {
    slug: "containers",
    minutes: 10,
    icon: "layers",
    published: "2026-12-02",
    text: {
      en: {
        title: "How containers work",
        summary: "Stack an image from layers, then run it as a process the kernel fences off with namespaces and cgroups",
        topic: "DevOps",
      },
      id: {
        title: "Cara kerja container",
        summary: "Susun image dari layer, lalu jalankan sebagai proses yang dipagari kernel dengan namespace dan cgroup",
        topic: "DevOps",
      },
    },
  },
  {
    slug: "ci-cd",
    minutes: 8,
    icon: "repeat",
    published: "2026-12-02",
    text: {
      en: {
        title: "How CI/CD works",
        summary: "Push a commit, run install, test and build on a runner, and let a failing test stop the deploy",
        topic: "DevOps",
      },
      id: {
        title: "Cara kerja CI/CD",
        summary: "Push sebuah commit, jalankan install, test, dan build di runner, lalu biarkan test yang gagal menghentikan deploy",
        topic: "DevOps",
      },
    },
  },
  {
    slug: "semver",
    minutes: 7,
    icon: "list-checks",
    published: "2026-12-02",
    text: {
      en: {
        title: "How semantic versioning works",
        summary: "Read MAJOR.MINOR.PATCH, then see which versions a ^ or ~ range lets in",
        topic: "DevOps",
      },
      id: {
        title: "Cara kerja semantic versioning",
        summary: "Baca MAJOR.MINOR.PATCH, lalu lihat versi mana yang diterima range ^ atau ~",
        topic: "DevOps",
      },
    },
  },
  {
    slug: "feature-flags",
    minutes: 8,
    icon: "split",
    published: "2026-12-02",
    text: {
      en: {
        title: "How feature flags work",
        summary: "Ship code switched off, roll it out to a share of users by hash, and turn it off without a deploy",
        topic: "DevOps",
      },
      id: {
        title: "Cara kerja feature flag",
        summary: "Kirim kode dalam keadaan mati, rollout ke sebagian user lewat hash, dan matikan tanpa deploy",
        topic: "DevOps",
      },
    },
  },
  {
    slug: "tokenizers",
    minutes: 9,
    icon: "layers",
    published: "2026-12-02",
    text: {
      en: { title: "How tokenizers work", summary: "Train byte-pair merges on a tiny corpus, then see why some text costs more tokens", topic: "AI" },
      id: { title: "Cara kerja tokenizer", summary: "Latih merge byte-pair di korpus mungil, lalu lihat kenapa sebagian teks butuh lebih banyak token", topic: "AI" },
    },
  },
  {
    slug: "llm-sampling",
    minutes: 9,
    icon: "dice",
    published: "2026-12-02",
    text: {
      en: { title: "How LLM sampling works", summary: "Turn next-token scores into probabilities, reshape them with temperature, top-k and top-p, then draw one", topic: "AI" },
      id: { title: "Cara kerja sampling LLM", summary: "Ubah skor token berikutnya jadi probabilitas, bentuk dengan temperature, top-k dan top-p, lalu undi satu", topic: "AI" },
    },
  },
  {
    slug: "floating-point",
    minutes: 10,
    icon: "hash",
    published: "2026-12-02",
    text: {
      en: { title: "How floating point works", summary: "Read the sign, exponent and mantissa bits of a real double, then see why 0.1 + 0.2 isn't 0.3", topic: "Data" },
      id: { title: "Cara kerja floating point", summary: "Baca bit sign, exponent dan mantissa dari double sungguhan, lalu lihat kenapa 0.1 + 0.2 bukan 0.3", topic: "Data" },
    },
  },
  {
    slug: "utf-8",
    minutes: 9,
    icon: "file-text",
    published: "2026-12-02",
    text: {
      en: { title: "How UTF-8 works", summary: "Turn code points into 1 to 4 bytes, then see why a string's length depends on who counts", topic: "Data" },
      id: { title: "Cara kerja UTF-8", summary: "Ubah code point jadi 1 sampai 4 byte, lalu lihat kenapa panjang string tergantung siapa yang menghitung", topic: "Data" },
    },
  },
  {
    slug: "base64",
    minutes: 8,
    icon: "code",
    published: "2026-12-02",
    text: {
      en: { title: "How base64 works", summary: "Turn every 3 bytes into 4 characters, pad the rest, and keep tokens safe in a URL", topic: "Data" },
      id: { title: "Cara kerja base64", summary: "Ubah tiap 3 byte jadi 4 karakter, beri padding sisanya, dan jaga token tetap aman di URL", topic: "Data" },
    },
  },
  {
    slug: "embedded",
    minutes: 10,
    icon: "cpu",
    published: "2026-12-02",
    text: {
      en: {
        title: "How embedded systems work",
        summary: "Read a sensor on a tiny chip, then flip a pin",
        topic: "Hardware",
      },
      id: {
        title: "Cara kerja sistem embedded",
        summary: "Baca sensor di chip mungil, lalu ubah pin",
        topic: "Perangkat keras",
      },
    },
  },
  {
    slug: "rag",
    minutes: 10,
    icon: "search",
    published: "2026-12-02",
    text: {
      en: {
        title: "How RAG works",
        summary: "Turn documents into vectors and feed the best matches to a model",
        topic: "AI",
      },
      id: {
        title: "Cara kerja RAG",
        summary: "Ubah dokumen jadi vektor dan berikan yang paling cocok ke model",
        topic: "AI",
      },
    },
  },
  {
    slug: "webview",
    minutes: 10,
    icon: "smartphone",
    published: "2026-12-02",
    text: {
      en: {
        title: "How a WebView works",
        summary: "Put a web page in a native app and message across",
        topic: "Mobile",
      },
      id: {
        title: "Cara kerja WebView",
        summary: "Taruh halaman web di aplikasi native dan kirim pesan lewat bridge",
        topic: "Mobile",
      },
    },
  },
  {
    slug: "kernel",
    minutes: 10,
    icon: "terminal",
    published: "2026-12-02",
    text: {
      en: {
        title: "How the kernel works",
        summary: "Make a system call and see why apps can't touch hardware",
        topic: "Systems",
      },
      id: {
        title: "Cara kerja kernel",
        summary: "Lakukan system call dan lihat kenapa aplikasi tak bisa menyentuh hardware",
        topic: "Sistem",
      },
    },
  },
  {
    slug: "ram",
    minutes: 10,
    icon: "memory-stick",
    published: "2026-12-02",
    text: {
      en: {
        title: "How RAM works",
        summary: "Store bytes at addresses, then hit and miss the cache",
        topic: "Systems",
      },
      id: {
        title: "Cara kerja RAM",
        summary: "Simpan byte di alamat, lalu kena cache hit dan miss",
        topic: "Sistem",
      },
    },
  },
  {
    slug: "dns",
    minutes: 8,
    icon: "globe",
    published: "2026-12-02",
    text: {
      en: {
        title: "How DNS works",
        summary: "Follow a domain lookup to its name server, then cache it",
        topic: "Networking",
      },
      id: {
        title: "Cara kerja DNS",
        summary: "Ikuti pencarian domain sampai name server, lalu simpan di cache",
        topic: "Jaringan",
      },
    },
  },
  {
    slug: "tcp",
    minutes: 9,
    icon: "router",
    published: "2026-12-02",
    text: {
      en: {
        title: "How TCP delivers data",
        summary: "Open a connection, drop a packet, and watch it resend",
        topic: "Networking",
      },
      id: {
        title: "Cara TCP mengirim data",
        summary: "Buka koneksi, jatuhkan satu paket, dan lihat paket itu dikirim ulang",
        topic: "Jaringan",
      },
    },
  },
  {
    slug: "http-caching",
    minutes: 8,
    icon: "archive",
    published: "2026-12-02",
    text: {
      en: {
        title: "How HTTP caching works",
        summary: "Reuse a file while it's fresh, then revalidate with an ETag",
        topic: "Performance",
      },
      id: {
        title: "Cara kerja HTTP caching",
        summary: "Pakai ulang file selama masih segar, lalu validasi ulang dengan ETag",
        topic: "Performa",
      },
    },
  },
  {
    slug: "cdn",
    minutes: 7,
    icon: "cloud",
    published: "2026-12-02",
    text: {
      en: {
        title: "How a CDN works",
        summary: "Fetch a page from far away, then from a nearby edge",
        topic: "Performance",
      },
      id: {
        title: "Cara kerja CDN",
        summary: "Ambil halaman dari jauh, lalu dari server edge terdekat",
        topic: "Performa",
      },
    },
  },
  {
    slug: "compression",
    minutes: 8,
    icon: "layers",
    published: "2026-12-02",
    text: {
      en: {
        title: "How gzip compression works",
        summary: "Squeeze repeated text into back-references and watch bytes drop",
        topic: "Performance",
      },
      id: {
        title: "Cara kerja kompresi gzip",
        summary: "Ringkas teks berulang jadi back-reference dan lihat jumlah byte turun",
        topic: "Performa",
      },
    },
  },
  {
    slug: "cors",
    minutes: 9,
    icon: "arrow-left-right",
    published: "2026-12-02",
    text: {
      en: {
        title: "How CORS works",
        summary: "Get blocked calling another origin, then let the server allow it",
        topic: "Security",
      },
      id: {
        title: "Cara kerja CORS",
        summary: "Kena blokir saat memanggil origin lain, lalu izinkan dari server",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "cookies",
    minutes: 8,
    icon: "cookie",
    published: "2026-12-02",
    text: {
      en: {
        title: "How cookies and sessions work",
        summary: "Log in and watch the browser send your session cookie back",
        topic: "Auth",
      },
      id: {
        title: "Cara kerja cookie dan session",
        summary: "Login dan lihat browser mengirim balik cookie sesimu",
        topic: "Autentikasi",
      },
    },
  },
  {
    slug: "oauth",
    minutes: 10,
    icon: "log-in",
    published: "2026-12-02",
    text: {
      en: {
        title: "How OAuth login works",
        summary: "Sign in with another site and trade a code for a token",
        topic: "Auth",
      },
      id: {
        title: "Cara kerja login OAuth",
        summary: "Masuk lewat situs lain dan tukar kode dengan token",
        topic: "Autentikasi",
      },
    },
  },
  {
    slug: "passkeys",
    minutes: 9,
    icon: "fingerprint",
    published: "2026-12-02",
    text: {
      en: {
        title: "How passkeys work",
        summary: "Sign a challenge with your device, then try to replay it",
        topic: "Auth",
      },
      id: {
        title: "Cara kerja passkey",
        summary: "Tanda tangani challenge dengan perangkatmu, lalu coba putar ulang",
        topic: "Autentikasi",
      },
    },
  },
  {
    slug: "hashing",
    minutes: 7,
    icon: "hash",
    published: "2026-12-02",
    text: {
      en: {
        title: "How hashing works",
        summary: "Change one letter and see why a hash can't be reversed",
        topic: "Security",
      },
      id: {
        title: "Cara kerja hashing",
        summary: "Ubah satu huruf dan lihat kenapa hash tidak bisa dibalik",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "sql-injection",
    minutes: 8,
    icon: "syringe",
    published: "2026-12-02",
    text: {
      en: {
        title: "How SQL injection works",
        summary: "Break a login query with a quote, then fix it with parameters",
        topic: "Security",
      },
      id: {
        title: "Cara kerja SQL injection",
        summary: "Rusak query login dengan tanda kutip, lalu perbaiki dengan parameter",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "xss",
    minutes: 8,
    icon: "code",
    published: "2026-12-02",
    text: {
      en: {
        title: "How XSS works",
        summary: "Post a comment that runs a script, then escape it",
        topic: "Security",
      },
      id: {
        title: "Cara kerja XSS",
        summary: "Kirim komentar yang menjalankan script, lalu escape komentarnya",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "csrf",
    minutes: 9,
    icon: "mouse-pointer-click",
    published: "2026-12-02",
    text: {
      en: {
        title: "How CSRF works",
        summary: "Visit a trap page that acts as you, then block it",
        topic: "Security",
      },
      id: {
        title: "Cara kerja CSRF",
        summary: "Buka halaman jebakan yang beraksi atas namamu, lalu blokir serangannya",
        topic: "Keamanan",
      },
    },
  },
  {
    slug: "rate-limiting",
    minutes: 7,
    icon: "gauge",
    published: "2026-12-02",
    text: {
      en: {
        title: "How rate limiting works",
        summary: "Drain a token bucket until the API answers 429",
        topic: "Backend",
      },
      id: {
        title: "Cara kerja rate limiting",
        summary: "Kuras token bucket sampai API menjawab 429",
        topic: "Backend",
      },
    },
  },
  {
    slug: "load-balancing",
    minutes: 8,
    icon: "split",
    published: "2026-12-02",
    text: {
      en: {
        title: "How load balancing works",
        summary: "Spread requests across servers, then take one down",
        topic: "Backend",
      },
      id: {
        title: "Cara kerja load balancing",
        summary: "Sebar request ke beberapa server, lalu matikan satu",
        topic: "Backend",
      },
    },
  },
  {
    slug: "retries",
    minutes: 8,
    icon: "rotate-ccw",
    published: "2026-12-02",
    text: {
      en: {
        title: "How retries and backoff work",
        summary: "Retry a flaky service with backoff and jitter",
        topic: "Backend",
      },
      id: {
        title: "Cara kerja retry dan backoff",
        summary: "Ulangi panggilan ke layanan yang sering gagal dengan backoff dan jitter",
        topic: "Backend",
      },
    },
  },
  {
    slug: "webhooks",
    minutes: 8,
    icon: "inbox",
    published: "2026-12-02",
    text: {
      en: {
        title: "How webhooks work",
        summary: "Let a service call you, then verify its signature",
        topic: "Backend",
      },
      id: {
        title: "Cara kerja webhook",
        summary: "Biarkan layanan memanggilmu, lalu verifikasi tanda tangannya",
        topic: "Backend",
      },
    },
  },
  {
    slug: "websockets",
    minutes: 8,
    icon: "zap",
    published: "2026-12-02",
    text: {
      en: {
        title: "How WebSockets work",
        summary: "Turn one request into a line that talks both ways",
        topic: "Networking",
      },
      id: {
        title: "Cara kerja WebSocket",
        summary: "Ubah satu request jadi koneksi yang terbuka untuk dua arah",
        topic: "Jaringan",
      },
    },
  },
  {
    slug: "database-indexes",
    minutes: 9,
    icon: "search",
    published: "2026-12-02",
    text: {
      en: {
        title: "How database indexes work",
        summary: "Scan every row, then jump straight to the row with a B-tree",
        topic: "Databases",
      },
      id: {
        title: "Cara kerja index database",
        summary: "Periksa tiap baris, lalu lompat langsung ke barisnya dengan B-tree",
        topic: "Basis data",
      },
    },
  },
  {
    slug: "event-loop",
    minutes: 10,
    icon: "repeat",
    published: "2026-12-02",
    text: {
      en: {
        title: "How the JavaScript event loop works",
        summary: "Step through the stack and queues to see what runs first",
        topic: "JavaScript",
      },
      id: {
        title: "Cara kerja event loop JavaScript",
        summary: "Telusuri stack dan antrean untuk melihat apa yang jalan duluan",
        topic: "JavaScript",
      },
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
        summary: "Send a password over HTTP and HTTPS, then fake a certificate",
        topic: "Security",
      },
      id: {
        title: "Cara kerja HTTPS",
        summary: "Kirim password lewat HTTP dan HTTPS, lalu palsukan sertifikat",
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
        summary: "Hash a password with bcrypt, sign a token, then try to forge one",
        topic: "Auth",
      },
      id: {
        title: "Cara kerja login JWT",
        summary: "Hash password dengan bcrypt, tanda tangani token, lalu coba memalsukannya",
        topic: "Autentikasi",
      },
    },
  },
];

export function trackOf(l: Lesson): Track {
  const track = tracks.find((t) => (t.topics as readonly string[]).includes(l.text.en.topic));
  if (!track) throw new Error(`Topic "${l.text.en.topic}" of lesson "${l.slug}" has no track in src/lessons.ts`);
  return track;
}

export const trackLessons = (id: TrackId) => lessons.filter((l) => trackOf(l).id === id);

export function getLesson(slug: string) {
  const lesson = lessons.find((l) => l.slug === slug);
  if (!lesson) throw new Error(`No lesson "${slug}" in src/lessons.ts`);
  return lesson;
}

export function nextLesson(slug: string) {
  const i = lessons.findIndex((l) => l.slug === slug);
  return lessons[i + 1] ?? null;
}
