// Fix pass 10 §5: voices. Premium / Enhanced phone voices recognised; the character voices are
// real ElevenLabs clips shipped with the app (mockSpoken from those, the phone saying only street
// names); recorded voices picked straight away; a "Get more voices" row; sentence-case headings.
import * as fs from "fs";
import * as path from "path";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockPlayed: string[] = [];
const mockSpoken: string[] = [];

jest.mock("expo-speech", () => ({
  speak: (text: string, o: { onDone?: () => void }) => {
    mockSpoken.push(text);
    setTimeout(() => o.onDone?.(), 0);
  },
  stop: () => {},
  getAvailableVoicesAsync: async () => [],
}));
jest.mock("expo-audio", () => ({
  createAudioPlayer: ({ uri }: { uri: string }) => {
    let listener: ((s: { playing?: boolean; didJustFinish?: boolean }) => void) | null = null;
    return {
      volume: 1,
      addListener: (_e: string, l: typeof listener) => {
        listener = l;
        return { remove: () => {} };
      },
      play: () => {
        mockPlayed.push(uri);
        setTimeout(() => {
          listener?.({ playing: true });
          listener?.({ didJustFinish: true });
        }, 0);
      },
      pause: () => {},
      remove: () => {},
    };
  },
}));
jest.mock("expo-file-system", () => ({ File: class { exists = true; }, Directory: class {}, Paths: {} }));
jest.mock("expo-asset", () => ({
  Asset: { fromModule: (m: unknown) => ({ localUri: `file:///bundle/${String(m)}`, downloadAsync: async () => {} }) },
}));
jest.mock("@/services/recordedVoices", () => ({ getRecordedClipUris: async () => ({}), getCustomStartPhrases: async () => [] }));
jest.mock("@/services/personaSpeech", () => ({
  getPersonaSpeechUri: async () => {
    throw new Error("server must not be used when clips are bundled");
  },
  prefetchPersonaSpeech: () => {
    throw new Error("nothing to prefetch when clips are bundled");
  },
}));
jest.mock("@/services/permissionQueue", () => ({ isPermissionPromptOpen: () => false, permissionQueue: { whenNoPromptOpen: async () => {} } }));

import { compareVoices, voiceTier } from "@/services/voice";
import { PERSONA_CLIP_MODULES } from "@/services/personaClips.generated";
import { VOICE_CLIP_SECTIONS } from "@/services/recordedVoiceClips";
import { allPersonaLines, PERSONA_VOICES } from "@/services/personaVoices";
import { personaLineClipKey } from "@/services/personaClipKeys";
import { hasBundledPersona } from "@/services/personaClips";
import { speakPlan } from "@/services/navSpeech";
import { personaVoiceIdentifier, planStepAnnouncement, streetTail } from "@/services/navSpeechPlan";

const voice = (identifier: string, name: string, quality: "Default" | "Enhanced" = "Default") => ({ identifier, name, quality, language: "en-AU" }) as never;

beforeEach(() => {
  mockPlayed.length = 0;
  mockSpoken.length = 0;
});

describe("phone voices", () => {
  it("Premium voices are recognised (expo-speech reports them as Default) and listed first", () => {
    const premium = voice("com.apple.voice.premium.en-AU.Lee", "Lee");
    const enhanced = voice("com.apple.voice.enhanced.en-AU.Karen", "Karen", "Enhanced");
    const plain = voice("com.apple.voice.compact.en-AU.Catherine", "Catherine");
    expect(voiceTier(premium as never)).toBe("Premium");
    expect(voiceTier(enhanced as never)).toBe("Enhanced");
    expect(voiceTier(plain as never)).toBe("Default");
    expect([plain, enhanced, premium].sort(compareVoices).map((v: { name: string }) => v.name)).toEqual(["Lee", "Karen", "Catherine"]);
  });
});

describe("character voices: real clips shipped with the app", () => {
  it("every character has every guidance phrase and all its own lines, and each file is real audio", () => {
    const keys = VOICE_CLIP_SECTIONS.flatMap((s) => s.clips.map((c) => c.key));
    for (const p of PERSONA_VOICES) {
      expect(hasBundledPersona(p.id)).toBe(true);
      const have = Object.keys(PERSONA_CLIP_MODULES[p.id]);
      for (const k of keys) expect(have).toContain(k);
      for (const line of allPersonaLines(p.id)) expect(have).toContain(personaLineClipKey(line));
      for (const k of have) {
        const file = path.join(__dirname, "../../assets/voices", p.id, `${k}.mp3`);
        const head = fs.readFileSync(file).subarray(0, 3);
        // An MP3: an ID3 tag or an MPEG frame sync -- never a saved error message.
        expect(head.toString("latin1") === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)).toBe(true);
      }
    }
  });

  it("a turn is spoken from the character's clips; the phone voice says only the street name", async () => {
    const plan = planStepAnnouncement({ step: { instruction: "Turn left onto George Street", maneuver: "turn-left" }, distanceMeters: 400, kind: "early" }, "km");
    await new Promise<void>((done) => speakPlan(plan, { voiceIdentifier: personaVoiceIdentifier("matilda"), volume: 1, onDone: done }));
    expect(mockPlayed.length).toBeGreaterThanOrEqual(2);
    expect(mockPlayed.every((u) => u.startsWith("file:///bundle/"))).toBe(true);
    expect(mockSpoken.join(" ")).toMatch(/George Street/);
    expect(mockSpoken.join(" ")).not.toMatch(/400|turn left/i);
  });
});

describe("street tail", () => {
  it("finds the street part of a turn sentence", () => {
    expect(streetTail("In 400 metres, turn left onto George Street")).toBe("onto George Street");
    expect(streetTail("Keep right towards Parramatta, then merge")).toBe("towards Parramatta");
    expect(streetTail("Turn left")).toBeNull();
  });
});

describe("picker", () => {
  const src = fs.readFileSync(path.join(__dirname, "../../src/screens/VoicePickerScreen.tsx"), "utf8");
  it("characters show when available, hidden (not locked) otherwise", () => {
    expect(src).toMatch(/PERSONA_VOICES\.filter\(\(persona\) => personaIsAvailable\(persona\.id\)\)/);
    expect(src).not.toMatch(/Voice not available yet/);
  });
  it("the driver's recorded voice is picked straight away (no confirm dialog)", () => {
    expect(src).toMatch(/if \(identifier === RECORDED_VOICE_IDENTIFIER\) \{\s*commitSelection\(identifier, key, language\);\s*return;/);
  });
  it("a Get more voices row, and the list re-read on coming back from Settings", () => {
    expect(src).toMatch(/name="Get more voices"/);
    expect(src).toMatch(/Accessibility › Spoken Content › Voices/);
    expect(src).toMatch(/AppState\.addEventListener\("change", \(st\) => \{\s*if \(st === "active"\) readDeviceVoices\(\);/);
  });
  it("sentence-case section headings (no forced capitals)", () => {
    expect(src).not.toMatch(/textTransform: "uppercase"/);
  });
  it("the status bar is readable on the page's own colours", () => {
    expect(src).toMatch(/<StatusBar style=\{headerTheme\.scheme === "dark" \? "light" : "dark"\} \/>/);
  });
});
