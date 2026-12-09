import { normalizeDigits } from "./redact";

/**
 * Normalises user speech transcripts for rule-based NLU:
 * 1. Unicode NFC
 * 2. Lower-case Latin
 * 3. Unify chandrabindu -> anusvara and strip Devanagari nukta
 * 4. Convert Devanagari digits to ASCII
 * 5. Strip punctuation and collapse whitespace
 */
export function normaliseText(raw: string): string {
  // Decompose NFD first to strip nukta (\u093C), then re-compose NFC
  const withoutNukta = raw.normalize("NFD").replace(/\u093C/g, "").normalize("NFC");
  const unifiedAnusvara = withoutNukta.replace(/\u0901/g, "\u0902");
  const digitsFixed = normalizeDigits(unifiedAnusvara);
  const lower = digitsFixed.toLowerCase();
  // Remove apostrophes inside contractions (don't -> dont) before converting punctuation to spaces
  const noApostrophe = lower.replace(/['’]/g, "");
  const noPunct = noApostrophe.replace(/[.,।?!:;()[\]{}"/\\\-_~`@#$%^&*+=<>|]+/g, " ");
  return noPunct.replace(/\s+/g, " ").trim();
}

export function tokenizeNormalised(normalised: string): string[] {
  if (!normalised) return [];
  return normalised.split(" ").filter((t) => t.length > 0);
}
