// The arrival time, in the destination's own clock. Pure.
//
// Waze sweep: "Drove 9 hours into a different state and it didn't calculate time change on my
// eta" (replica/fixes.md). In Australia that's every summer drive from NSW, VIC, TAS or the ACT
// into Queensland (no daylight saving), and every drive into SA / NT / WA. When the destination's
// clock differs from the phone's at the arrival moment, the time is shown in the destination's
// time with its state: "1:00 pm (QLD)". Outside Australia nothing changes (regionAt only knows
// Australia's zones; anywhere else it answers with the phone's own zone).
import { regionAt } from "@/schoolZones/regions";
import { formatArrivalClock, phoneUses24Hour } from "@/utils/navFormat";
import type { LatLng } from "@/utils/polyline";

/** "13:05" in a time zone (24-hour), or null if the phone can't say. */
export function hhmmIn(epochMs: number, timeZone: string): string | null {
  try {
    const s = new Date(epochMs).toLocaleString("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const m = /(\d{1,2}):(\d{2})/.exec(s);
    return m ? `${m[1].padStart(2, "0").replace(/^24/, "00")}:${m[2]}` : null;
  } catch {
    return null;
  }
}

function phoneZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function clockText(hhmm: string, use24: boolean): string {
  if (use24) return hhmm;
  const [h, mm] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** The label for a destination zone: the state ("QLD"), or the town for Broken Hill's own clock. */
function zoneLabel(region: string | null, timeZone: string): string | null {
  if (timeZone === "Australia/Broken_Hill") return "Broken Hill";
  return region?.startsWith("AU-") ? region.slice(3) : null;
}

export function arrivalClock(
  epochMs: number,
  destination: LatLng | null,
  opts: { use24Hour?: boolean; phoneTimeZone?: string } = {}
): string {
  const use24 = opts.use24Hour ?? phoneUses24Hour();
  const phone = formatArrivalClock(epochMs, use24);
  if (!destination) return phone;
  const { region, timezone } = regionAt(destination.latitude, destination.longitude);
  const label = zoneLabel(region, timezone);
  if (!label) return phone;
  const there = hhmmIn(epochMs, timezone);
  const here = hhmmIn(epochMs, opts.phoneTimeZone ?? phoneZone());
  if (!there || !here || there === here) return phone;
  return `${clockText(there, use24)} (${label})`;
}
