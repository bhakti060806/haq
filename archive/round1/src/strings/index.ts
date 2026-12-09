import type { Lang } from "../engine/types";
import { EN_STRINGS } from "./en";
import { HI_STRINGS } from "./hi";
import { MR_STRINGS } from "./mr";
import type { StringTable } from "./types";

export const STRINGS_BY_LANG: Record<Lang, StringTable> = {
  "en-IN": EN_STRINGS,
  "hi-IN": HI_STRINGS,
  "mr-IN": MR_STRINGS
};

export function getStringTable(lang: Lang): StringTable {
  return STRINGS_BY_LANG[lang];
}
