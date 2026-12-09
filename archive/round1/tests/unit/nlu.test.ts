import { describe, expect, it } from "vitest";
import { detectLanguage } from "../../src/nlu/langDetect";
import { normaliseText } from "../../src/nlu/normalise";
import { classifyConfidence, parseUtterance } from "../../src/nlu/parse";
import { redactTwelveDigits } from "../../src/nlu/redact";

describe("NLU normalise, redact, fuzzy, langDetect, parse", () => {
  it("redacts 12-digit runs (spaces allowed, Latin or Devanagari) from transcripts", () => {
    expect(redactTwelveDigits("My Aadhaar is 1234 5678 9012 please check")).toBe(
      "My Aadhaar is [REDACTED-12-DIGITS] please check"
    );
    expect(redactTwelveDigits("मेरा नंबर १२३४५६७८९०१२ है")).toBe(
      "मेरा नंबर [REDACTED-12-DIGITS] है"
    );
    expect(redactTwelveDigits("Call 123456789012 now")).toBe(
      "Call [REDACTED-12-DIGITS] now"
    );
    // 4-digit year or short number must NOT be redacted
    expect(redactTwelveDigits("Last received 2026")).toBe("Last received 2026");
  });

  it("normalises unicode, chandrabindu/anusvara, nukta, and Devanagari digits", () => {
    expect(normaliseText("हाँ, फ़रवरी २०२६!")).toBe("हां फरवरी 2026");
  });

  it("never matches Hindi 'में' as Marathi 'मे' (May)", () => {
    const res = parseUtterance("bank में problem है", 0.9);
    expect(res.lastReceived).toBeUndefined();
    expect(res.detectedLang).toBe("hi-IN");
  });

  it("matches Marathi 'मे' (May) when standalone token", () => {
    const res = parseUtterance("मे महिन्यात पैसे आले", 0.9);
    expect(res.lastReceived).toBe("2026-05");
    expect(res.detectedLang).toBe("mr-IN");
  });

  it("checks don't know BEFORE yes/no so 'पता नहीं' and 'माहित नाही' return unknown", () => {
    expect(parseUtterance("पता नहीं", 0.9).yesNoUnknown).toBe("unknown");
    expect(parseUtterance("माहित नाही", 0.9).yesNoUnknown).toBe("unknown");
    expect(parseUtterance("don't know", 0.9).yesNoUnknown).toBe("unknown");
  });

  it("parses yes/no in all three languages and treats 'haan nahi' as ambiguous", () => {
    expect(parseUtterance("हाँ", 0.9).yesNoUnknown).toBe("yes");
    expect(parseUtterance("होय", 0.9).yesNoUnknown).toBe("yes");
    expect(parseUtterance("yes", 0.9).yesNoUnknown).toBe("yes");
    expect(parseUtterance("नाही", 0.9).yesNoUnknown).toBe("no");
    expect(parseUtterance("नहीं", 0.9).yesNoUnknown).toBe("no");
    expect(parseUtterance("no", 0.9).yesNoUnknown).toBe("no");

    const ambig = parseUtterance("haan nahi", 0.9);
    expect(ambig.isAmbiguous).toBe(true);
  });

  it("treats two schemes in one utterance as ambiguous", () => {
    const res = parseUtterance("वृद्ध या विधवा", 0.9);
    expect(res.isAmbiguous).toBe(true);
  });

  it("applies fuzzy match (edit distance <= 2) ONLY for terms >= 5 chars and marks isFuzzy", () => {
    // "maharastra" -> "maharashtra" (distance 1, >= 5 chars)
    const fuzzyState = parseUtterance("maharastra", 0.9);
    expect(fuzzyState.state).toBe("maharashtra");
    expect(fuzzyState.isFuzzy).toBe(true);

    // "widw" -> distance 1 from "widow", 4 chars (< 5) -> must NOT fuzzy match
    const shortTerm = parseUtterance("widw", 0.9);
    expect(shortTerm.scheme).toBeUndefined();

    // "up" exact match works, "ut" must NOT fuzzy match "up"
    expect(parseUtterance("UP", 0.9).state).toBe("uttar_pradesh");
    expect(parseUtterance("UP", 0.9).isFuzzy).toBe(false);
    expect(parseUtterance("UT", 0.9).state).toBeUndefined();
  });

  it("maps future month relative to DEMO_TODAY (December) to previous year with confirm flag", () => {
    const dec = parseUtterance("December", 0.9);
    expect(dec.lastReceived).toBe("2025-12");
    expect(dec.needsYearConfirm).toBe(true);

    const sep = parseUtterance("two months", 0.9);
    expect(sep.lastReceived).toBe("2026-09");
    expect(sep.needsYearConfirm).toBe(false);
  });

  it("detects language including mixed-language sentences and Devanagari ties", () => {
    expect(detectLanguage("pension आला नाही, bank में problem है")).toBe("mr-IN");
    expect(detectLanguage("widow pension Maharashtra")).toBe("en-IN");
    expect(detectLanguage("मेरी पेंशन बंद है")).toBe("hi-IN");
    expect(detectLanguage("माझी पेंशन बंद आहे")).toBe("mr-IN");
    // Ambiguous Devanagari without markers -> tie
    expect(detectLanguage("महाराष्ट्र")).toBe("tie");
  });

  it("classifies confidence 0, null, missing as medium; 0.2 as noise; 0.4 as medium; 0.7 as high", () => {
    expect(classifyConfidence(0)).toBe("medium");
    expect(classifyConfidence(null)).toBe("medium");
    expect(classifyConfidence(undefined)).toBe("medium");
    expect(classifyConfidence(0.2)).toBe("noise");
    expect(classifyConfidence(0.4)).toBe("medium");
    expect(classifyConfidence(0.55)).toBe("medium");
    expect(classifyConfidence(0.7)).toBe("high");
    expect(classifyConfidence(0.95)).toBe("high");
  });
});
