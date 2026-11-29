// Whether an ahead alert gets the chime. Pure.
//
// Waze sweep: "even though my speed camera and police alerts are on it shows on the phone but
// never beeps like it used to anymore, which leads me constantly staring at my phone"
// (replica/fixes.md). So a camera or police warning is never silent: if the voice won't say it
// (voice off, or "Less chatty", which only speaks the critical ones) it chimes instead.
// Critical alerts always chime, as before.
import type { AheadAlert } from "@/nav/ahead/aheadFeed";
import { EARLY_WARN_KINDS } from "@/nav/ahead/aheadTiming";
import { shouldSpeakPhrase } from "@/services/navSpeechPlan";
import type { SpokenDirectionsMode } from "@/services/settings";

export function aheadChime(alert: Pick<AheadAlert, "critical" | "kind">, voice: { enabled: boolean; mode: SpokenDirectionsMode }): boolean {
  if (alert.critical) return true;
  if (!EARLY_WARN_KINDS.has(alert.kind)) return false;
  const spoken = voice.enabled && shouldSpeakPhrase(voice.mode, { kind: "ahead", text: "", critical: false });
  return !spoken;
}
