import type { Lang } from "../engine/types";
import { HINDI_MARKERS, MARATHI_MARKERS, NEUTRAL_LOANWORDS } from "./lexicons";
import { normaliseText, tokenizeNormalised } from "./normalise";

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_ALPHA_RE = /[a-z]/;

const ROMANIZED_INDIC_MARKERS = new Set([
  "haan",
  "han",
  "nahi",
  "nahin",
  "vidhwa",
  "vidhva",
  "divyang",
  "kya",
  "mera",
  "meri",
  "ho",
  "hoy"
]);

export function detectLanguage(raw: string): Lang | "tie" | "unknown" {
  const norm = normaliseText(raw);
  const tokens = tokenizeNormalised(norm);
  if (tokens.length === 0) {
    return "unknown";
  }

  let mrScore = 0;
  let hiScore = 0;
  const hasDevanagari = DEVANAGARI_RE.test(norm);
  let hasEnglishWord = false;
  let hasRomanIndic = false;

  for (const token of tokens) {
    if (MARATHI_MARKERS.has(token)) {
      mrScore++;
    }
    if (HINDI_MARKERS.has(token)) {
      hiScore++;
    }
    if (ROMANIZED_INDIC_MARKERS.has(token)) {
      hasRomanIndic = true;
    } else if (LATIN_ALPHA_RE.test(token) && !NEUTRAL_LOANWORDS.has(token)) {
      hasEnglishWord = true;
    }
  }

  if (mrScore > hiScore) return "mr-IN";
  if (hiScore > mrScore) return "hi-IN";

  // Equal Marathi and Hindi marker scores
  if (hasDevanagari) {
    // Check if there are non-loanword Devanagari tokens
    const nonLoanDeva = tokens.some(
      (t) => DEVANAGARI_RE.test(t) && !NEUTRAL_LOANWORDS.has(t)
    );
    if (mrScore > 0 || nonLoanDeva) {
      return "tie";
    }
  }

  if (hasEnglishWord && !hasDevanagari) {
    return "en-IN";
  }

  if (hasRomanIndic && !hasEnglishWord) {
    return "hi-IN";
  }

  // Only loanwords or numbers
  return "unknown";
}
