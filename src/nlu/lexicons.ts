import type { FixableItem, IndianState, Lang, Scheme } from "../engine/types";

export interface LexiconEntry<T> {
  value: T;
  phrases: readonly string[]; // already normalised forms
}

// TODO(native-review): review Hindi and Marathi lexicon entries below
export const DONT_KNOW_PHRASES: readonly string[] = [
  "don t know",
  "dont know",
  "do not know",
  "not sure",
  "unknown",
  "पता नहीं", // TODO(native-review)
  "पता नही", // TODO(native-review)
  "मालूम नहीं", // TODO(native-review)
  "माहित नाही", // TODO(native-review)
  "माहिती नाही", // TODO(native-review)
  "पत्ता नाही", // TODO(native-review)
  "कळत नाही" // TODO(native-review)
];

export const YES_TOKENS: readonly string[] = [
  "yes",
  "yeah",
  "yep",
  "correct",
  "right",
  "ok",
  "okay",
  "haan",
  "han",
  "ha",
  "ji",
  "ho",
  "hoy",
  "हां", // TODO(native-review)
  "जी", // TODO(native-review)
  "सही", // TODO(native-review)
  "हो", // TODO(native-review)
  "होय", // TODO(native-review)
  "बरोबर" // TODO(native-review)
];

export const NO_TOKENS: readonly string[] = [
  "no",
  "nope",
  "wrong",
  "nahi",
  "nahin",
  "na",
  "nai",
  "नहीं", // TODO(native-review)
  "नही", // TODO(native-review)
  "गलत", // TODO(native-review)
  "नाही", // TODO(native-review)
  "नाय", // TODO(native-review)
  "चूक", // TODO(native-review)
  "चुक" // TODO(native-review)
];

export const NEVER_PHRASES: readonly string[] = [
  "never",
  "never came",
  "never received",
  "कभी नहीं", // TODO(native-review)
  "कधीच नाही", // TODO(native-review)
  "कधी नाही" // TODO(native-review)
];

export const HELPER_TOKENS: readonly string[] = [
  "helper",
  "human",
  "agent",
  "person",
  "हेल्पर", // TODO(native-review)
  "इन्सान", // TODO(native-review)
  "इंसान", // TODO(native-review)
  "मदतनीस", // TODO(native-review)
  "सहायक" // TODO(native-review)
];

export const REPEAT_TOKENS: readonly string[] = [
  "repeat",
  "again",
  "दोहराएं", // TODO(native-review)
  "फिर से", // TODO(native-review)
  "पुन्हा", // TODO(native-review)
  "परत" // TODO(native-review)
];

export const LANGUAGE_SWITCH_LEXICON: readonly LexiconEntry<Lang>[] = [
  { value: "hi-IN", phrases: ["hindi", "हिंदी", "हिन्दी"] }, // TODO(native-review)
  { value: "mr-IN", phrases: ["marathi", "मराठी"] }, // TODO(native-review)
  { value: "en-IN", phrases: ["english", "अंग्रेजी", "इंग्रजी"] } // TODO(native-review)
];

export const SCHEME_LEXICON: readonly LexiconEntry<Scheme>[] = [
  {
    value: "old-age",
    phrases: [
      "old age",
      "oldage",
      "senior",
      "वृद्ध", // TODO(native-review)
      "वृद्धावस्था", // TODO(native-review)
      "बुढापा", // TODO(native-review)
      "वृद्धापकाळ", // TODO(native-review)
      "ज्येष्ठ" // TODO(native-review)
    ]
  },
  {
    value: "widow",
    phrases: [
      "widow",
      "vidhwa",
      "vidhva",
      "विधवा" // TODO(native-review)
    ]
  },
  {
    value: "disability",
    phrases: [
      "disability",
      "disabled",
      "handicap",
      "divyang",
      "दिव्यांग", // TODO(native-review)
      "विकलांग", // TODO(native-review)
      "अपंग" // TODO(native-review)
    ]
  }
];

export const STATE_LEXICON: readonly LexiconEntry<IndianState>[] = [
  {
    value: "maharashtra",
    phrases: ["maharashtra", "महाराष्ट्र"] // TODO(native-review)
  },
  {
    value: "uttar_pradesh",
    phrases: ["uttar pradesh", "up", "उत्तर प्रदेश", "यूपी"] // TODO(native-review)
  },
  {
    value: "bihar",
    phrases: ["bihar", "बिहार"] // TODO(native-review)
  }
];

export const FIX_ITEM_LEXICON: readonly LexiconEntry<FixableItem>[] = [
  {
    value: "scheme",
    phrases: ["scheme", "pension", "पेंशन", "योजना", "वृद्ध", "विधवा", "दिव्यांग"] // TODO(native-review)
  },
  {
    value: "state",
    phrases: ["state", "राज्य", "महाराष्ट्र", "बिहार", "उत्तर प्रदेश"] // TODO(native-review)
  },
  {
    value: "month",
    phrases: ["month", "महीना", "महिना", "तारीख", "कधी", "कब"] // TODO(native-review)
  }
];

export const PASSBOOK_MISSING_PHRASES: readonly string[] = [
  "not in passbook",
  "no entry in passbook",
  "passbook में नहीं", // TODO(native-review)
  "पासबुक में नहीं", // TODO(native-review)
  "पासबुकमध्ये नाही", // TODO(native-review)
  "passbook मध्ये नाही" // TODO(native-review)
];

export const MONTH_LEXICON: readonly LexiconEntry<number>[] = [
  { value: 1, phrases: ["january", "jan", "जनवरी", "जानेवारी"] }, // TODO(native-review)
  { value: 2, phrases: ["february", "feb", "फरवरी", "फेब्रुवारी"] }, // TODO(native-review)
  { value: 3, phrases: ["march", "mar", "मार्च"] }, // TODO(native-review)
  { value: 4, phrases: ["april", "apr", "अप्रैल", "एप्रिल"] }, // TODO(native-review)
  { value: 5, phrases: ["may", "मई", "मे"] }, // TODO(native-review)
  { value: 6, phrases: ["june", "jun", "जून"] }, // TODO(native-review)
  { value: 7, phrases: ["july", "jul", "जुलाई", "जुलै"] }, // TODO(native-review)
  { value: 8, phrases: ["august", "aug", "अगस्त", "ऑगस्ट"] }, // TODO(native-review)
  { value: 9, phrases: ["september", "sep", "sept", "सितंबर", "सितम्बर", "सप्टेंबर"] }, // TODO(native-review)
  { value: 10, phrases: ["october", "oct", "अक्टूबर", "ऑक्टोबर"] }, // TODO(native-review)
  { value: 11, phrases: ["november", "nov", "नवंबर", "नवम्बर", "नोव्हेंबर"] }, // TODO(native-review)
  { value: 12, phrases: ["december", "dec", "दिसंबर", "दिसम्बर", "डिसेंबर"] } // TODO(native-review)
];

export const RELATIVE_MONTH_PHRASES: readonly LexiconEntry<number>[] = [
  { value: 1, phrases: ["last month", "1 month", "one month", "पिछले महीने", "एक महीना", "मागच्या महिन्यात", "मागील महिन्यात", "एक महिना"] }, // TODO(native-review)
  { value: 2, phrases: ["two months", "2 months", "दो महीने", "दो माह", "दोन महिने"] }, // TODO(native-review)
  { value: 3, phrases: ["three months", "3 months", "तीन महीने", "तीन महिने"] }, // TODO(native-review)
  { value: 4, phrases: ["four months", "4 months", "चार महीने", "चार महिने"] }, // TODO(native-review)
  { value: 5, phrases: ["five months", "5 months", "पांच महीने", "पाच महिने"] }, // TODO(native-review)
  { value: 6, phrases: ["six months", "6 months", "छह महीने", "सहा महिने"] } // TODO(native-review)
];

export const NEUTRAL_LOANWORDS = new Set<string>([
  "bank",
  "passbook",
  "aadhaar",
  "aadhar",
  "pension",
  "sim",
  "csc",
  "tehsil",
  "problem",
  "बैंक", // TODO(native-review)
  "पासबुक", // TODO(native-review)
  "आधार", // TODO(native-review)
  "पेंशन", // TODO(native-review)
  "सिम" // TODO(native-review)
]);

export const MARATHI_MARKERS = new Set<string>([
  "आहे", // TODO(native-review)
  "नाही", // TODO(native-review)
  "नाय", // TODO(native-review)
  "आला", // TODO(native-review)
  "आली", // TODO(native-review)
  "आले", // TODO(native-review)
  "मिळाले", // TODO(native-review)
  "मिळाली", // TODO(native-review)
  "मिळाला", // TODO(native-review)
  "महिना", // TODO(native-review)
  "महिने", // TODO(native-review)
  "काय", // TODO(native-review)
  "मला", // TODO(native-review)
  "माझी", // TODO(native-review)
  "माझा", // TODO(native-review)
  "माझ्या", // TODO(native-review)
  "होय", // TODO(native-review)
  "हो", // TODO(native-review)
  "कोणती", // TODO(native-review)
  "कोणत्या", // TODO(native-review)
  "कधी", // TODO(native-review)
  "बरोबर", // TODO(native-review)
  "तुम्ही", // TODO(native-review)
  "मदतनीस", // TODO(native-review)
  "माहित", // TODO(native-review)
  "दोन", // TODO(native-review)
  "मागच्या", // TODO(native-review)
  "वृद्धापकाळ", // TODO(native-review)
  "मराठी" // TODO(native-review)
]);

export const HINDI_MARKERS = new Set<string>([
  "है", // TODO(native-review)
  "हैं", // TODO(native-review)
  "नहीं", // TODO(native-review)
  "नही", // TODO(native-review)
  "आई", // TODO(native-review)
  "आया", // TODO(native-review)
  "आए", // TODO(native-review)
  "मिला", // TODO(native-review)
  "मिली", // TODO(native-review)
  "मिले", // TODO(native-review)
  "महीना", // TODO(native-review)
  "महीने", // TODO(native-review)
  "क्या", // TODO(native-review)
  "मुझे", // TODO(native-review)
  "मेरी", // TODO(native-review)
  "मेरा", // TODO(native-review)
  "हाँ", // TODO(native-review)
  "हां", // TODO(native-review)
  "कौन", // TODO(native-review)
  "कब", // TODO(native-review)
  "सही", // TODO(native-review)
  "आप", // TODO(native-review)
  "इंसान", // TODO(native-review)
  "पता", // TODO(native-review)
  "दो", // TODO(native-review)
  "पिछले", // TODO(native-review)
  "बुढापा", // TODO(native-review)
  "हिंदी" // TODO(native-review)
]);
