import { describe, expect, it } from "vitest";
import { buildGrievance } from "../../src/data/grievance";
import type { CauseRuleId, IndianState, Lang, Scheme } from "../../src/engine/types";
import { STRINGS_BY_LANG } from "../../src/strings";
import { EN_STRINGS } from "../../src/strings/en";
import { countWords, formatSpeechMessage, splitIntoSentences } from "../../src/strings/format";
import { HI_STRINGS } from "../../src/strings/hi";
import { MR_STRINGS } from "../../src/strings/mr";
import type { StringKey } from "../../src/strings/types";

describe("strings & grievance templates", () => {
  it("has identical keys across en, hi, mr", () => {
    const enKeys = Object.keys(EN_STRINGS).sort();
    const hiKeys = Object.keys(HI_STRINGS).sort();
    const mrKeys = Object.keys(MR_STRINGS).sort();
    expect(hiKeys).toEqual(enKeys);
    expect(mrKeys).toEqual(enKeys);
  });

  it("keeps every sentence Haq says strictly under 15 words after filling placeholders", () => {
    const langs: Lang[] = ["en-IN", "hi-IN", "mr-IN"];
    const keys = Object.keys(EN_STRINGS) as StringKey[];

    for (const lang of langs) {
      const table = STRINGS_BY_LANG[lang];
      for (const key of keys) {
        const rendered = formatSpeechMessage(
          {
            key,
            params: {
              scheme: `@key:schemeDisability`,
              state: `@key:stateUttarPradesh`,
              month: `@key:month09`,
              value: `@key:schemeDisability`,
              cause: `@phrase:cause1`,
              ref: "HQ-2026-1234"
            }
          },
          table
        );
        const sentences = splitIntoSentences(rendered);
        for (const s of sentences) {
          const words = countWords(s);
          expect(words, `${lang}.${key}: "${s}" has ${words} words`).toBeLessThan(15);
        }
      }
    }
  });

  it("always hedges causes and never says 'definitely'", () => {
    const causeKeys: StringKey[] = ["cause1", "cause2", "cause3", "cause4"];
    for (const key of causeKeys) {
      expect(EN_STRINGS[key].toLowerCase()).toContain("likely");
      expect(EN_STRINGS[key].toLowerCase()).not.toContain("definitely");
      expect(HI_STRINGS[key]).toContain("शायद");
      expect(MR_STRINGS[key]).toMatch(/कदाचित|शक्यता आहे/);
    }
  });

  it("builds grievance with exactly 3 sentences in English and user language", () => {
    const schemes: Scheme[] = ["old-age", "widow", "disability"];
    const states: IndianState[] = ["maharashtra", "uttar_pradesh", "bihar"];
    const rules: CauseRuleId[] = [1, 2, 3, 4, 5];
    const langs: Lang[] = ["en-IN", "hi-IN", "mr-IN"];

    for (const lang of langs) {
      for (const scheme of schemes) {
        for (const state of states) {
          for (const ruleId of rules) {
            for (const ever of ["yes", "no"] as const) {
              const built = buildGrievance({
                answers: {
                  scheme,
                  state,
                  everReceived: ever,
                  lastReceived: ever === "yes" ? "2026-09" : null,
                  bankOrSimChanged: "no",
                  yearlyVerified: "unknown",
                  passbookMissing: false
                },
                ruleId,
                userLang: lang,
                inYourWordsRaw: "Aadhaar 1234 5678 9012 problem",
                tables: STRINGS_BY_LANG
              });

              expect(built.englishSentences).toHaveLength(3);
              expect(built.userLangSentences).toHaveLength(3);
              for (const s of [...built.englishSentences, ...built.userLangSentences]) {
                expect(splitIntoSentences(s)).toHaveLength(1);
                expect(countWords(s)).toBeLessThan(15);
              }
              expect(built.inYourWordsRedacted).toBe("Aadhaar [REDACTED-12-DIGITS] problem");
            }
          }
        }
      }
    }
  });
});
