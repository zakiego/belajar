// The algorithms a visitor can tick, sorted the way the NSA advisory of 1 December 2026 sorts them.
// replace: on the advisory's list. stopgap: not flagged, but not post-quantum either. keep: where it points.
export type Verdict = "replace" | "stopgap" | "keep";
export type Use = "kex" | "sig";

export const ALGS = [
  { id: "x25519", name: "X25519", use: "kex", verdict: "replace" },
  { id: "ecdhP256", name: "ECDH P-256", use: "kex", verdict: "replace" },
  { id: "dh1024", name: "DH-1024", use: "kex", verdict: "replace" },
  { id: "ecdhP384", name: "ECDH P-384", use: "kex", verdict: "stopgap" },
  { id: "hybrid", name: "X25519MLKEM768", use: "kex", verdict: "keep" },
  { id: "mlkem", name: "ML-KEM-1024", use: "kex", verdict: "keep" },
  { id: "ed25519", name: "Ed25519", use: "sig", verdict: "replace" },
  { id: "ecdsaP256", name: "ECDSA P-256", use: "sig", verdict: "replace" },
  { id: "dsa", name: "DSA", use: "sig", verdict: "replace" },
  { id: "bls", name: "BLS12-381", use: "sig", verdict: "replace" },
  { id: "ecdsaP384", name: "ECDSA P-384", use: "sig", verdict: "stopgap" },
  { id: "rsa3072", name: "RSA 3072", use: "sig", verdict: "stopgap" },
  { id: "rsa2048", name: "RSA 2048", use: "sig", verdict: "stopgap" },
  { id: "mldsa", name: "ML-DSA-87", use: "sig", verdict: "keep" },
] as const satisfies readonly { id: string; name: string; use: Use; verdict: Verdict }[];

export type AlgId = (typeof ALGS)[number]["id"];

export const ORDER: Verdict[] = ["replace", "stopgap", "keep"];

export const SOURCES = {
  advisory: "https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF",
  statement: "https://www.cisa.gov/news-events/news/joint-statement-recent-advances-cryptographic-and-cybersecurity-capabilities",
  notes: "https://words.filippo.io/nsa-advisory/",
};
