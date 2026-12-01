// The clip key a character's scripted line is stored under (bundled clips, fix pass 10 §5).
// No imports beyond the hash, so the pre-render script and the app agree on it.
import { normalizeSpeechText, speechCacheKey } from "@/services/speechCacheKey";

export function personaLineClipKey(text: string): string {
  return `line_${speechCacheKey(normalizeSpeechText(text))}`;
}
