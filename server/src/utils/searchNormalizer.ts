/**
 * Normalizes Tamil, English, and Tanglish text for reliable multilingual search.
 * Applies Unicode NFC normalization, lowercasing, whitespace collapsing,
 * and common Tanglish phonetic canonicalization.
 */
export function normalizeUnicode(input: string): string {
  return input.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeTanglish(input: string): string {
  let s = normalizeUnicode(input);
  // Strip punctuation separators commonly varied in SKU/sizes/Tanglish
  s = s.replace(/[._\-\/(),]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Only apply phonetic folding on Latin characters while leaving Tamil characters intact
  if (/^[a-z0-9\s]+$/.test(s)) {
    s = s
      .replace(/aa/g, 'a')
      .replace(/ee/g, 'i')
      .replace(/oo/g, 'u')
      .replace(/ou/g, 'au')
      .replace(/zh/g, 'l')
      .replace(/th/g, 't')
      .replace(/dh/g, 'd')
      .replace(/ph/g, 'f')
      .replace(/sh/g, 's')
      .replace(/ck/g, 'k')
      .replace(/v/g, 'w')
      .replace(/y/g, 'i');
  }
  return s;
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function tokenizeSearchQuery(query: string): string[] {
  const normalized = normalizeUnicode(query);
  if (!normalized) return [];
  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const foldedTokens = normalizeTanglish(query).split(/\s+/).filter(Boolean);
  return Array.from(new Set([...rawTokens, ...foldedTokens]));
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let corner = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const upper = prev[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, corner + cost);
      corner = upper;
    }
  }
  return prev[b.length];
}

export function fuzzyTokenMatch(queryToken: string, targetTokens: string[]): boolean {
  if (!queryToken) return false;
  const foldedQuery = normalizeTanglish(queryToken);
  for (const t of targetTokens) {
    if (!t) continue;
    const foldedTarget = normalizeTanglish(t);
    if (t.includes(queryToken) || foldedTarget.includes(foldedQuery)) {
      return true;
    }
    if (queryToken.length >= 4 && foldedTarget.length >= 4) {
      const maxDist = queryToken.length >= 7 ? 2 : 1;
      if (levenshteinDistance(foldedQuery, foldedTarget) <= maxDist) {
        return true;
      }
    }
  }
  return false;
}
