// Per-feature analytics funnels for the surface swaps (M1). Offline first: a step is queued on
// the phone and sent later in batches; nothing here ever waits on the network or throws into the
// UI. Two kill switches, both remote and both OFF by default: the `funnels` flag (all funnel
// analytics) and the feature's own flag (a feature that's off records nothing).
//
// No sink is connected yet: until one is chosen (setFunnelSink), steps stay in a capped queue on
// the phone and nothing leaves it. Step properties are limited to short strings, numbers and
// booleans -- never a position, name, plate or free text.
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SwapFlag } from "@/remote/swapFlags";

export type FunnelFeature = Exclude<SwapFlag, "funnels">;
export type FunnelProps = Record<string, string | number | boolean>;
export interface FunnelEvent {
  feature: FunnelFeature;
  step: string;
  atMs: number;
  props?: FunnelProps;
}
export type FunnelSink = (events: FunnelEvent[]) => Promise<void>;

const STORAGE_KEY = "@trackline/funnelQueue";
export const FUNNEL_QUEUE_MAX = 500;
const MAX_PROPS = 8;
const MAX_STRING = 40;
const STEP_RE = /^[a-z][a-zA-Z0-9_]{0,39}$/;

let queue: FunnelEvent[] = [];
let loaded = false;
let sink: FunnelSink | null = null;
let flushing = false;
let isOn: (flag: SwapFlag) => boolean = () => false;

/** Where the "is this flag on" answer comes from (useAppConfig's swapOnNow in the app). */
export function setFunnelFlagSource(fn: (flag: SwapFlag) => boolean): void {
  isOn = fn;
}

export function setFunnelSink(next: FunnelSink | null): void {
  sink = next;
}

/** Keeps only short, plain values; drops anything else. Pure. */
export function cleanProps(props?: Record<string, unknown>): FunnelProps | undefined {
  if (!props) return undefined;
  const out: FunnelProps = {};
  for (const [k, v] of Object.entries(props).slice(0, MAX_PROPS)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,30}$/.test(k)) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "string" && v.length <= MAX_STRING) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Adds to a queue, dropping the oldest past the cap. Pure. */
export function enqueue(q: FunnelEvent[], e: FunnelEvent, max = FUNNEL_QUEUE_MAX): FunnelEvent[] {
  const next = [...q, e];
  return next.length > max ? next.slice(next.length - max) : next;
}

/** Whether a step for this feature is recorded right now. Pure. */
export function funnelRecording(feature: FunnelFeature, on: (flag: SwapFlag) => boolean): boolean {
  return on("funnels") && on(feature);
}

// Nothing is written until the saved queue from earlier sessions has been read and merged --
// writing first would make that read bring back (and duplicate) the steps just recorded.
function persist(): void {
  if (!loaded) return;
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(queue)).catch(() => {});
}

let loading: Promise<void> | null = null;
function load(): Promise<void> {
  loading ??= (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const saved = raw ? (JSON.parse(raw) as FunnelEvent[]) : [];
      if (Array.isArray(saved)) queue = [...saved, ...queue].slice(-FUNNEL_QUEUE_MAX);
    } catch {
      /* a broken saved queue is dropped */
    }
    loaded = true;
    persist();
  })();
  return loading;
}

/** Record one funnel step. Fire and forget; never throws. */
export function funnelStep(feature: FunnelFeature, step: string, props?: Record<string, unknown>, nowMs = Date.now()): void {
  try {
    if (!STEP_RE.test(step) || !funnelRecording(feature, isOn)) return;
    queue = enqueue(queue, { feature, step, atMs: nowMs, props: cleanProps(props) });
    persist();
    void load();
  } catch {
    /* analytics never breaks the app */
  }
}

/** Send what's queued, if a sink is connected and funnels are on. Keeps the queue on failure. */
export async function flushFunnels(): Promise<number> {
  if (flushing || !sink || !isOn("funnels")) return 0;
  flushing = true;
  try {
    await load();
    const batch = queue.slice(0, 100);
    if (!batch.length) return 0;
    await sink(batch);
    queue = queue.slice(batch.length);
    persist();
    return batch.length;
  } catch {
    return 0;
  } finally {
    flushing = false;
  }
}

/** For tests. */
export function _resetFunnels(): void {
  queue = [];
  loaded = false;
  loading = null;
  sink = null;
  flushing = false;
  isOn = () => false;
}
export function _queued(): FunnelEvent[] {
  return queue;
}
