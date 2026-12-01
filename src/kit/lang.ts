import { toLocale, type Locale } from "../i18n";

// The page's locale, from <html lang>. Lesson scripts use it to pick their copy.
export const pageLocale = (): Locale => toLocale(document.documentElement.lang);
export const pick = <T>(byLocale: Record<Locale, T>): T => byLocale[pageLocale()];

export const formatNumber = (n: number) => n.toLocaleString(pageLocale() === "id" ? "id-ID" : "en-US");
