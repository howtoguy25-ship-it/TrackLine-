// Pure helpers shared by the character-voice cache and the bundled clips. No imports.

// A short, stable name for a sentence's cache file. Two independent 32-bit FNV-1a passes -- this
// only has to keep one phone's own few thousand sentences apart, not resist an attacker.
export function speechCacheKey(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ (code + i), 0x811c9dc5) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

export function normalizeSpeechText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
