import {
  causeToStringKey,
  monthToStringKey,
  schemeToStringKey,
  stateToStringKey
} from "../engine/reducer";
import type { CauseRuleId, Lang, UserAnswers } from "../engine/types";
import { redactTwelveDigits } from "../nlu/redact";
import { formatSpeechMessage } from "../strings/format";
import type { StringTable } from "../strings/types";

export interface BuiltGrievance {
  englishSentences: [string, string, string];
  userLangSentences: [string, string, string];
  inYourWordsRedacted: string;
}

function stripTrailingSentencePunct(text: string): string {
  return text.replace(/[.।?!]+$/u, "").trim();
}

function buildThreeSentences(
  answers: UserAnswers,
  ruleId: CauseRuleId,
  table: StringTable
): [string, string, string] {
  const schemeKey = answers.scheme ? schemeToStringKey(answers.scheme) : "unknownLabel";
  const stateKey = answers.state ? stateToStringKey(answers.state) : "unknownLabel";
  const s1 = formatSpeechMessage(
    {
      key: "grievanceLine1",
      params: { scheme: `@key:${schemeKey}`, state: `@key:${stateKey}` }
    },
    table
  );

  const s2 =
    answers.everReceived === "no"
      ? formatSpeechMessage({ key: "grievanceLine2Never" }, table)
      : formatSpeechMessage(
          {
            key: "grievanceLine2Stopped",
            params: { month: `@key:${monthToStringKey(answers.lastReceived)}` }
          },
          table
        );

  const causeText = stripTrailingSentencePunct(table[causeToStringKey(ruleId)]);
  const s3 =
    answers.everReceived === "no"
      ? formatSpeechMessage({ key: "grievanceLine3Start", params: { cause: causeText } }, table)
      : formatSpeechMessage({ key: "grievanceLine3Restore", params: { cause: causeText } }, table);

  return [s1, s2, s3];
}

export function buildGrievance(params: {
  answers: UserAnswers;
  ruleId: CauseRuleId;
  userLang: Lang;
  inYourWordsRaw: string;
  tables: Record<Lang, StringTable>;
}): BuiltGrievance {
  return {
    englishSentences: buildThreeSentences(params.answers, params.ruleId, params.tables["en-IN"]),
    userLangSentences: buildThreeSentences(params.answers, params.ruleId, params.tables[params.userLang]),
    inYourWordsRedacted: redactTwelveDigits(params.inYourWordsRaw.trim())
  };
}
