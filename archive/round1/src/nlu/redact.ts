const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9"
};

/**
 * Redacts any run of 12 (or 12-digit grouped with spaces/hyphens) Latin or Devanagari digits.
 */
export function redactTwelveDigits(input: string): string {
  // Match 12 digits (Latin 0-9 or Devanagari ०-९) optionally separated by spaces or hyphens.
  // Use boundaries so 13+ digits are also redacted in 12-digit chunks or as a long ID if contiguous.
  const digitChar = "[0-9\\u0966-\\u096F]";
  const twelveDigitRun = new RegExp(`(?<!${digitChar})(?:${digitChar}[ \\-]?){11}${digitChar}(?!${digitChar})`, "g");
  // Also catch runs of 12+ digits even if longer (e.g. 12-16 digits bank/Aadhaar)
  const twelveOrMore = new RegExp(`(?:${digitChar}[ \\-]?){12,}`, "g");
  return input
    .replace(twelveDigitRun, "[REDACTED-12-DIGITS]")
    .replace(twelveOrMore, (match) => {
      const digitCount = [...match].filter((ch) => /[0-9\u0966-\u096F]/.test(ch)).length;
      return digitCount >= 12 ? "[REDACTED-12-DIGITS] " : match;
    })
    .trimEnd();
}

export function normalizeDigits(input: string): string {
  return [...input].map((ch) => DEVANAGARI_DIGITS[ch] ?? ch).join("");
}
