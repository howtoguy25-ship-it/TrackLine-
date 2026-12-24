import {
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  onSnapshot,
  orderBy,
  query,
  limit,
  where,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
  Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { httpsCallable } from "@firebase/functions";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { db, functions } from "@/services/firebase";
import { geohashCellAndNeighbours, viewportGeohashPrecision } from "@/utils/geo";
import type { TrackyMoodKey } from "@/components/trackys/moods";
import type { TrackyCustomization } from "@/components/trackys/customization";
import type { PathPoint } from "@/services/presencePlayback";
import type { VisibilityChoice } from "@/services/presenceRules";

// Real, explicit request (Ghost mode + visibility control, Part 3 client) -- the client half of
// the presence system. The server (firebase/functions/index.js's updatePresence/clearPresence,
// Part 3 server) is the only thing that ever writes a presence/{uid} doc; this file only ever
// reads that collection and calls the two callables, matching firestore.rules' own
// `allow write: if false` on that collection.

export interface PresenceDoc {
  uid: string;
  lat: number;
  lng: number;
  headingDeg: number | null;
  mood: TrackyMoodKey;
  displayName?: string;
  updatedAt: number;
  // ADD-ON Part A -- the driver's own "Make your Tracky" design, when they're showing one
  // instead of a mood. Already whitelisted field-by-field by the server (sanitizeLook).
  look?: TrackyCustomization;
  // ADD-ON Part B -- the short, road-following, already-60s-delayed path this driver's Tracky
  // glides along (see presencePlayback.ts), `w` the server time this version was written, and
  // `receivedAtLocalMs` THIS device's own clock at the moment this version first arrived --
  // playback is timed from elapsed local time since then, so no two clocks need to agree.
  path: PathPoint[];
  w: number;
  receivedAtLocalMs: number;
}

const MAX_PRESENCE_DOCS = 200;

// Real, explicit request -- "Map shows max 50 Trackys, clustered." This file fetches a larger
// safety margin (MAX_PRESENCE_DOCS) ordered by recency (not geo-bounded -- presence has no
// region/geohash field yet, see this function's own limitation note below), and the caller
// (MapScreen) is the one that actually filters to the current viewport and caps the rendered
// set at 50, closest-first -- same "fetch broad, render narrow" split this app already uses for
// alerts (visibleRegions) vs this screen's own viewport-only place layers.
//
// Known limitation, not silently worked around: without a geohash field on presence docs, a
// city with more than MAX_PRESENCE_DOCS simultaneously-visible drivers could have some of its
// nearest ones missed by this plain recency-ordered fetch. Acceptable for this app's real
// current scale; a geohash-bounded query (same pattern alerts.ts already uses) is the real fix
// if that ever becomes untrue.
export function subscribeNearbyPresence(
  selfUid: string,
  onChange: (presences: PresenceDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, "presence"), orderBy("updatedAt", "desc"), limit(MAX_PRESENCE_DOCS));
  // When each driver's CURRENT doc version (its `w`) first reached this device. A snapshot
  // re-delivers every doc whenever any one of them changes, so this can't just be "now" on
  // every callback -- that would restart every Tracky's playback each time anyone updated.
  const firstSeen = new Map<string, { w: number; receivedAtLocalMs: number }>();
  return onSnapshot(
    q,
    (snap) => {
      const presences: PresenceDoc[] = [];
      const stillPresent = new Set<string>();
      snap.forEach((docSnap) => {
        if (docSnap.id === selfUid) return;
        const data = docSnap.data();
        if (typeof data.lat !== "number" || typeof data.lng !== "number") return;
        const w = typeof data.w === "number" ? data.w : 0;
        const seen = firstSeen.get(docSnap.id);
        const receivedAtLocalMs = seen && seen.w === w ? seen.receivedAtLocalMs : Date.now();
        firstSeen.set(docSnap.id, { w, receivedAtLocalMs });
        stillPresent.add(docSnap.id);
        presences.push({
          uid: docSnap.id,
          lat: data.lat,
          lng: data.lng,
          headingDeg: typeof data.headingDeg === "number" ? data.headingDeg : null,
          mood: typeof data.mood === "string" ? (data.mood as TrackyMoodKey) : "happy",
          displayName: typeof data.displayName === "string" ? data.displayName : undefined,
          updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
          look: data.look && typeof data.look === "object" ? (data.look as TrackyCustomization) : undefined,
          path: parsePath(data.path),
          w,
          receivedAtLocalMs,
        });
      });
      for (const uid of firstSeen.keys()) {
        if (!stillPresent.has(uid)) firstSeen.delete(uid);
      }
      onChange(presences);
    },
    () => onChange([])
  );
}

/** At most this many Trackys per geohash cell query; the map then shows the nearest 50. */
export const VIEWPORT_PRESENCE_LIMIT = 50;

/** The cells (geohash prefixes) a map view reads Trackys from -- a stable key for resubscribing. */
export function viewportPresenceCells(view: { latitude: number; longitude: number; latitudeDelta: number }): string[] {
  return geohashCellAndNeighbours(view.latitude, view.longitude, viewportGeohashPrecision(view.latitudeDelta));
}

/**
 * Startup §3: the Trackys in the map view as you drive or move the map -- no fixed radius. One
 * live query per geohash cell around the view (presence docs carry a 6-character geohash written
 * by the server), each capped at 50; the caller keeps the nearest 50 overall. Ghost-mode drivers
 * and anyone inside a private zone have no presence doc at all (the server withholds it), so they
 * can't appear here however the query is made.
 */
export function subscribeViewportPresence(
  selfUid: string,
  cells: string[],
  onChange: (presences: PresenceDoc[]) => void
): Unsubscribe {
  const byCell = new Map<string, PresenceDoc[]>();
  const firstSeen = new Map<string, { w: number; receivedAtLocalMs: number }>();
  const emit = () => {
    const seen = new Set<string>();
    const all: PresenceDoc[] = [];
    for (const list of byCell.values()) {
      for (const p of list) {
        if (seen.has(p.uid)) continue;
        seen.add(p.uid);
        all.push(p);
      }
    }
    onChange(all);
  };
  const unsubs = cells.map((cell) =>
    onSnapshot(
      query(collection(db, "presence"), where("geohash", ">=", cell), where("geohash", "<=", `${cell}\uf8ff`), limit(VIEWPORT_PRESENCE_LIMIT)),
      (snap) => {
        const list: PresenceDoc[] = [];
        snap.forEach((docSnap) => {
          if (docSnap.id === selfUid) return;
          const parsed = parsePresenceDoc(docSnap.id, docSnap.data(), firstSeen);
          if (parsed) list.push(parsed);
        });
        byCell.set(cell, list);
        emit();
      },
      () => {
        byCell.set(cell, []);
        emit();
      }
    )
  );
  return () => unsubs.forEach((u) => u());
}

function parsePresenceDoc(uid: string, data: Record<string, unknown>, firstSeen: Map<string, { w: number; receivedAtLocalMs: number }>): PresenceDoc | null {
  if (typeof data.lat !== "number" || typeof data.lng !== "number") return null;
  const w = typeof data.w === "number" ? data.w : 0;
  const seen = firstSeen.get(uid);
  const receivedAtLocalMs = seen && seen.w === w ? seen.receivedAtLocalMs : Date.now();
  firstSeen.set(uid, { w, receivedAtLocalMs });
  return {
    uid,
    lat: data.lat,
    lng: data.lng,
    headingDeg: typeof data.headingDeg === "number" ? data.headingDeg : null,
    mood: typeof data.mood === "string" ? (data.mood as TrackyMoodKey) : "happy",
    displayName: typeof data.displayName === "string" ? data.displayName : undefined,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
    look: data.look && typeof data.look === "object" ? (data.look as TrackyCustomization) : undefined,
    path: parsePath(data.path),
    w,
    receivedAtLocalMs,
  };
}

function parsePath(raw: unknown): PathPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (p): p is PathPoint => !!p && typeof p.lat === "number" && typeof p.lng === "number" && typeof p.t === "number"
  );
}

// One of the driver's own GPS fixes, taken every 15s (see MapScreen.tsx's sampler). `ageMs` is
// how long ago it was taken as of sending -- a duration, not a timestamp, so the server never
// depends on this phone's clock being right.
export interface PresenceSample {
  lat: number;
  lng: number;
  ageMs: number;
}

export interface UpdatePresenceResult {
  // "buffering" is the real, expected first-minute state: the server is holding this driver's
  // points back behind its 60s privacy delay and has nothing old enough to publish yet.
  // "hidden": the server's newest saved choice for this driver is Ghost mode.
  outcome: "success" | "buffering" | "not_driving" | "suppressed_near_sensitive_location" | "hidden";
}

export { PRESENCE_MIN_SPEED_KMH, isShownToOthers, shouldSendPresence, type VisibilityChoice } from "@/services/presenceRules";

interface UpdatePresenceArgs extends VisibilityChoice {
  samples: PresenceSample[];
  speedKmh: number;
  mood: TrackyMoodKey;
  look?: TrackyCustomization;
  allowName: boolean;
  tripContext?: { sourceLat?: number; sourceLng?: number; destLat?: number; destLng?: number };
}

const updatePresenceCallable = httpsCallable<UpdatePresenceArgs, UpdatePresenceResult>(functions, "updatePresence", { timeout: 20000 });

export async function callUpdatePresence(args: UpdatePresenceArgs): Promise<UpdatePresenceResult> {
  const res = await updatePresenceCallable(args);
  return res.data;
}

const clearPresenceCallable = httpsCallable<Partial<VisibilityChoice>, { outcome: "success" }>(functions, "clearPresence", { timeout: 20000 });

/** Takes the driver off other drivers' maps now; with a choice, the server keeps it too. */
export async function callClearPresence(choice?: VisibilityChoice): Promise<void> {
  await clearPresenceCallable(choice ?? {}).catch(() => {});
}

// Real, explicit request -- "[Wave 👋] rate-limited 1/10min/blockable." Server-enforced (see
// sendWave in firebase/functions/index.js, which is the real rate-limit/block check -- this
// client-side cache is only a fast, honest UI disable so a driver doesn't tap Wave, wait for a
// round trip, and then learn it did nothing); it's cleared on app reinstall same as every other
// AsyncStorage-only local cache in this app.
const WAVE_COOLDOWN_KEY_PREFIX = "@trackline/waveCooldown/";
const WAVE_COOLDOWN_MS = 10 * 60 * 1000;

export async function getWaveCooldownRemainingMs(targetUid: string): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(`${WAVE_COOLDOWN_KEY_PREFIX}${targetUid}`);
    if (!raw) return 0;
    const sentAt = Number(raw);
    const remaining = WAVE_COOLDOWN_MS - (Date.now() - sentAt);
    return remaining > 0 ? remaining : 0;
  } catch {
    return 0;
  }
}

export interface SendWaveResult {
  outcome: "success" | "rate_limited" | "target_not_visible" | "no_token" | "error";
}

const sendWaveCallable = httpsCallable<{ targetUid: string }, SendWaveResult>(functions, "sendWave");

export async function callSendWave(targetUid: string): Promise<SendWaveResult> {
  try {
    const res = await sendWaveCallable({ targetUid });
    if (res.data.outcome === "success" || res.data.outcome === "rate_limited") {
      await AsyncStorage.setItem(`${WAVE_COOLDOWN_KEY_PREFIX}${targetUid}`, String(Date.now())).catch(() => {});
    }
    return res.data;
  } catch {
    return { outcome: "error" };
  }
}

// Real, explicit request -- "Block/report from card." A block is the BLOCKING driver's own,
// client-writable list (safe to allow directly, same self-only-write reasoning as alerts.ts's
// hiddenBy map) -- sendWave/presence reads check it server-side via the Admin SDK regardless of
// these rules.
export async function blockUser(selfUid: string, targetUid: string): Promise<void> {
  await setDoc(doc(db, "blocks", selfUid), { blockedUids: arrayUnion(targetUid) }, { merge: true });
}

export async function unblockUser(selfUid: string, targetUid: string): Promise<void> {
  await setDoc(doc(db, "blocks", selfUid), { blockedUids: arrayRemove(targetUid) }, { merge: true });
}

export async function getBlockedUids(selfUid: string): Promise<string[]> {
  const snap = await getDoc(doc(db, "blocks", selfUid));
  const list = snap.data()?.blockedUids;
  return Array.isArray(list) ? list.filter((u) => typeof u === "string") : [];
}

export type UserReportReason = "inappropriate_name" | "harassment" | "other";

// Real, explicit request -- the other half of "Block/report from card." Owner-only read (same
// admin-review convention as the `broadcasts` collection) -- see firestore.rules' own
// `userReports` block. Creation is validated server-side by the rule itself (reportedBy must be
// the caller, reportedUid must be a different real uid) rather than a Cloud Function, since
// this is a simple, safe, self-attributed create -- no secret/provider key or rate-sensitive
// logic involved the way sendWave has.
export async function reportUser(reportedUid: string, reason: UserReportReason, selfUid: string): Promise<void> {
  await addDoc(collection(db, "userReports"), {
    reportedUid,
    reportedBy: selfUid,
    reason,
    createdAt: serverTimestamp(),
  });
}
