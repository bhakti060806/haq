import type { SpeechMessage } from "../engine/types";
import type { StringKey, StringTable } from "./types";

/**
 * Resolves a SpeechMessage into a rendered string using the provided StringTable.
 * Supports `@key:<stringKey>` tokens inside params (including nested suffixes like `@key:month12 2025`).
 */
export function formatSpeechMessage(msg: SpeechMessage, table: StringTable): string {
  let template = table[msg.key];
  if (!msg.params) {
    return template;
  }

  for (const [paramName, rawVal] of Object.entries(msg.params)) {
    const resolved = rawVal
      .replace(/@phrase:([a-zA-Z0-9_]+)/g, (_, keyName: string) => {
        const k = keyName as StringKey;
        const rawText = k in table ? table[k] : keyName;
        return rawText.replace(/[.।?!]+$/u, "").trim();
      })
      .replace(/@key:([a-zA-Z0-9_]+)/g, (_, keyName: string) => {
        const k = keyName as StringKey;
        return k in table ? table[k] : keyName;
      });
    template = template.replaceAll(`{${paramName}}`, resolved);
  }
  return template;
}

export function formatSpeechMessages(
  messages: readonly SpeechMessage[],
  resolveTable: (langOverride?: SpeechMessage["lang"]) => StringTable
): string {
  return messages
    .map((m) => formatSpeechMessage(m, resolveTable(m.lang)))
    .join(" ")
    .trim();
}

export function splitIntoSentences(text: string): string[] {
  return text
    .split(/[.।?!]+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function countWords(sentence: string): number {
  return sentence
    .trim()
    .split(/\s+/u)
    .filter((w) => w.length > 0).length;
}
