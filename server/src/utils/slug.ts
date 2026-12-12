export function createSlug(input: string): string {
  const normalized = input
    .normalize('NFC')
    .trim()
    .toLowerCase()
    // Keep ASCII letters/digits, Tamil Unicode block (\u0B80-\u0BFF), spaces, and hyphens
    .replace(/[^\p{L}\p{N}\p{M}\s-]+/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  return normalized || `item-${Date.now()}`;
}
