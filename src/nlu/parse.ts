import {
  CONFIDENCE_ACCEPT_MIN,
  CONFIDENCE_NOISE_MAX,
  DEMO_TODAY_MONTH,
  DEMO_TODAY_YEAR
} from "../config";
import { subtractMonthsFromDemoToday } from "../engine/rules";
import type { ConfidenceBand, FixableItem, IndianState, Lang, ParsedUtterance, Scheme, YesNoUnknown } from "../engine/types";
import { fuzzyMatchTerm } from "./fuzzy";
import { detectLanguage } from "./langDetect";
import {
  DONT_KNOW_PHRASES,
  FIX_ITEM_LEXICON,
  HELPER_TOKENS,
  LANGUAGE_SWITCH_LEXICON,
  MONTH_LEXICON,
  NEVER_PHRASES,
  NO_TOKENS,
  PASSBOOK_MISSING_PHRASES,
  RELATIVE_MONTH_PHRASES,
  REPEAT_TOKENS,
  SCHEME_LEXICON,
  STATE_LEXICON,
  YES_TOKENS,
  type LexiconEntry
} from "./lexicons";
import { normaliseText, tokenizeNormalised } from "./normalise";
import { redactTwelveDigits } from "./redact";

export function classifyConfidence(confidence: number | null | undefined): ConfidenceBand {
  if (confidence === null || confidence === undefined || Number.isNaN(confidence) || confidence === 0) {
    return "medium";
  }
  if (confidence > 0 && confidence < CONFIDENCE_NOISE_MAX) {
    return "noise";
  }
  if (confidence < CONFIDENCE_ACCEPT_MIN) {
    return "medium";
  }
  return "high";
}

function findPhraseMatchIndices(tokens: readonly string[], phrase: string): number[] {
  const phraseTokens = phrase.split(" ").filter((t) => t.length > 0);
  if (phraseTokens.length === 0 || tokens.length < phraseTokens.length) {
    return [];
  }
  const indices: number[] = [];
  for (let i = 0; i <= tokens.length - phraseTokens.length; i++) {
    let match = true;
    for (let j = 0; j < phraseTokens.length; j++) {
      if (tokens[i + j] !== phraseTokens[j]) {
        match = false;
        break;
      }
    }
    if (match) {
      for (let j = 0; j < phraseTokens.length; j++) {
        indices.push(i + j);
      }
    }
  }
  return indices;
}

function matchLexicon<T>(
  tokens: readonly string[],
  lexicon: readonly LexiconEntry<T>[]
): T[] {
  const matched = new Set<T>();
  for (const entry of lexicon) {
    for (const phrase of entry.phrases) {
      if (findPhraseMatchIndices(tokens, phrase).length > 0) {
        matched.add(entry.value);
      }
    }
  }
  return [...matched];
}

export function parseUtterance(
  rawTranscript: string,
  confidence: number | null | undefined
): ParsedUtterance {
  const redactedTranscript = redactTwelveDigits(rawTranscript);
  const norm = normaliseText(redactedTranscript);
  const tokens = tokenizeNormalised(norm);
  const band = classifyConfidence(confidence);
  const detectedLang = detectLanguage(redactedTranscript);

  // Global intents
  let globalIntent: ParsedUtterance["globalIntent"] = null;
  let targetLang: Lang | undefined;

  if (HELPER_TOKENS.some((h) => findPhraseMatchIndices(tokens, h).length > 0)) {
    globalIntent = "helper";
  } else if (REPEAT_TOKENS.some((r) => findPhraseMatchIndices(tokens, r).length > 0)) {
    globalIntent = "repeat";
  } else {
    const langMatches = matchLexicon(tokens, LANGUAGE_SWITCH_LEXICON);
    const hasLangIntentCue =
      tokens.length <= 3 ||
      tokens.some((t) => ["speak", "language", "change", "बोलो", "बोला", "भाषा"].includes(t));
    if (langMatches.length === 1 && hasLangIntentCue) {
      globalIntent = "change_lang";
      targetLang = langMatches[0];
    }
  }

  // Mask out "don't know" and "never" multi-word phrases before checking yes/no tokens
  const maskedForYesNo = new Set<number>();
  let dontKnowMatched = false;
  for (const phrase of DONT_KNOW_PHRASES) {
    const idxs = findPhraseMatchIndices(tokens, phrase);
    if (idxs.length > 0) {
      dontKnowMatched = true;
      idxs.forEach((idx) => maskedForYesNo.add(idx));
    }
  }

  let neverMatched = false;
  for (const phrase of NEVER_PHRASES) {
    const idxs = findPhraseMatchIndices(tokens, phrase);
    if (idxs.length > 0) {
      neverMatched = true;
      idxs.forEach((idx) => maskedForYesNo.add(idx));
    }
  }

  const remainingTokens = tokens.filter((_, idx) => !maskedForYesNo.has(idx));
  const yesMatched = remainingTokens.some((t) => YES_TOKENS.includes(t));
  const noMatched = remainingTokens.some((t) => NO_TOKENS.includes(t)) || neverMatched;

  let isAmbiguous = false;
  let yesNoUnknown: YesNoUnknown | undefined;

  if (yesMatched && noMatched) {
    isAmbiguous = true;
  } else if (dontKnowMatched && (yesMatched || noMatched)) {
    isAmbiguous = true;
  } else if (dontKnowMatched) {
    yesNoUnknown = "unknown";
  } else if (yesMatched) {
    yesNoUnknown = "yes";
  } else if (noMatched) {
    yesNoUnknown = "no";
  }

  // Schemes (exact first, then fuzzy >= 5 code points)
  let scheme: Scheme | undefined;
  let isFuzzy = false;
  const exactSchemes = matchLexicon(tokens, SCHEME_LEXICON);
  if (exactSchemes.length > 1) {
    isAmbiguous = true;
  } else if (exactSchemes.length === 1) {
    scheme = exactSchemes[0];
  } else {
    const fuzzyScheme = fuzzyMatchTerm(tokens, SCHEME_LEXICON);
    if (fuzzyScheme) {
      scheme = fuzzyScheme.value;
      isFuzzy = true;
    }
  }

  // States (exact first, then fuzzy >= 5 code points)
  let state: IndianState | undefined;
  const exactStates = matchLexicon(tokens, STATE_LEXICON);
  if (exactStates.length > 1) {
    isAmbiguous = true;
  } else if (exactStates.length === 1) {
    state = exactStates[0];
  } else {
    const fuzzyState = fuzzyMatchTerm(tokens, STATE_LEXICON);
    if (fuzzyState) {
      state = fuzzyState.value;
      isFuzzy = true;
    }
  }

  // Months (relative phrases first, then named months)
  let lastReceived: string | undefined;
  let needsYearConfirm = false;

  const relMonths = matchLexicon(tokens, RELATIVE_MONTH_PHRASES);
  if (relMonths.length > 1) {
    isAmbiguous = true;
  } else if (relMonths.length === 1) {
    lastReceived = subtractMonthsFromDemoToday(relMonths[0]!);
  } else {
    const namedMonths = matchLexicon(tokens, MONTH_LEXICON);
    if (namedMonths.length > 1) {
      isAmbiguous = true;
    } else if (namedMonths.length === 1) {
      const m = namedMonths[0]!;
      const explicitYearToken = tokens.find((t) => /^20\d{2}$/.test(t));
      const mm = String(m).padStart(2, "0");
      if (explicitYearToken) {
        lastReceived = `${explicitYearToken}-${mm}`;
      } else if (m > DEMO_TODAY_MONTH) {
        lastReceived = `${DEMO_TODAY_YEAR - 1}-${mm}`;
        needsYearConfirm = true;
      } else {
        lastReceived = `${DEMO_TODAY_YEAR}-${mm}`;
      }
    }
  }

  const passbookMissing = PASSBOOK_MISSING_PHRASES.some(
    (p) => findPhraseMatchIndices(tokens, p).length > 0
  );

  const fixMatches = matchLexicon(tokens, FIX_ITEM_LEXICON);
  const fixItem: FixableItem | undefined = fixMatches.length === 1 ? fixMatches[0] : undefined;

  return {
    rawTranscript,
    redactedTranscript,
    confidence: confidence ?? null,
    band,
    detectedLang: targetLang ?? detectedLang,
    isAmbiguous,
    isFuzzy,
    globalIntent,
    targetLang,
    yesNoUnknown,
    scheme,
    state,
    lastReceived,
    needsYearConfirm,
    passbookMissing,
    fixItem
  };
}
