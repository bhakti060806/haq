/**
 * Computes Levenshtein edit distance on Unicode code points.
 */
export function codePointEditDistance(a: string, b: string): number {
  const cpA = [...a];
  const cpB = [...b];
  const m = cpA.length;
  const n = cpB.length;

  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j]!;
      const cost = cpA[i - 1] === cpB[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n]!;
}

/**
 * Fuzzy-matches a candidate token or phrase against targets ONLY when both
 * candidate and target have at least 5 Unicode code points, with distance <= 2.
 */
export function fuzzyMatchTerm<T>(
  tokens: readonly string[],
  lexicon: readonly { value: T; phrases: readonly string[] }[]
): { value: T; distance: number } | null {
  let best: { value: T; distance: number } | null = null;

  for (const entry of lexicon) {
    for (const phrase of entry.phrases) {
      if ([...phrase].length < 5) {
        continue;
      }
      const phraseTokens = phrase.split(" ");
      const windowSize = phraseTokens.length;
      if (tokens.length < windowSize) {
        continue;
      }
      for (let i = 0; i <= tokens.length - windowSize; i++) {
        const candidate = tokens.slice(i, i + windowSize).join(" ");
        if ([...candidate].length < 5) {
          continue;
        }
        const dist = codePointEditDistance(candidate, phrase);
        if (dist > 0 && dist <= 2) {
          if (!best || dist < best.distance) {
            best = { value: entry.value, distance: dist };
          }
        }
      }
    }
  }
  return best;
}
