// Fix pass 10 §5: the character voices' bundled clips (real ElevenLabs audio rendered by
// scripts/prerender-persona-voices.ts and shipped with the app, so they arrive by OTA update and
// work offline with no server). A character speaks a guidance sentence from these clips -- "In
// 400 metres", "Turn left", its own scripted lines -- and the phone's voice says only what can't
// be pre-recorded (street names), the same way a driver's own recorded voice works.
import { Asset } from "expo-asset";
import { PERSONA_CLIP_MODULES } from "@/services/personaClips.generated";

/** Characters that have bundled clips (all four once the pre-render has run). */
export function hasBundledPersona(personaId: string): boolean {
  return Object.keys(PERSONA_CLIP_MODULES[personaId] ?? {}).length > 0;
}

export function bundledPersonaClipKeys(personaId: string): ReadonlySet<string> {
  return new Set(Object.keys(PERSONA_CLIP_MODULES[personaId] ?? {}));
}

const resolved = new Map<string, Promise<Record<string, string>>>();

/** Local file URIs for a character's clips (resolved once, then remembered). */
export function personaClipUris(personaId: string): Promise<Record<string, string>> {
  const known = resolved.get(personaId);
  if (known) return known;
  const job = (async () => {
    const out: Record<string, string> = {};
    for (const [key, mod] of Object.entries(PERSONA_CLIP_MODULES[personaId] ?? {})) {
      try {
        const asset = Asset.fromModule(mod);
        if (!asset.localUri) await asset.downloadAsync();
        if (asset.localUri) out[key] = asset.localUri;
      } catch {
        // That clip is spoken by the phone's voice instead.
      }
    }
    return out;
  })();
  resolved.set(personaId, job);
  return job;
}
