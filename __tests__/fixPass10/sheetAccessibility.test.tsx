// Fix pass 10 §6 recording: the Sound sheet's rows ("Current voice"...) were missing from the
// accessibility tree -- bottom-sheet v5 makes its content container one `accessible` element
// ("Bottom Sheet"), which hides every row from VoiceOver and the UI tests. MapSheet (every
// sheet in the app) now turns that off.
import * as fs from "fs";
import * as path from "path";
import { describe, expect, it } from "@jest/globals";

describe("sheets expose their rows to VoiceOver", () => {
  it("MapSheet passes accessible={false} unless the caller says otherwise", () => {
    const src = fs.readFileSync(path.join(__dirname, "../../src/components/MapSheet.tsx"), "utf8");
    expect(src).toMatch(/accessible=\{props\.accessible \?\? false\}/);
  });
  it("no screen renders the library's BottomSheet directly (all go through MapSheet)", () => {
    const dir = path.join(__dirname, "../../src");
    const offenders: string[] = [];
    const walk = (d: string) => {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) walk(p);
        else if (/\.tsx$/.test(f.name) && !p.endsWith("MapSheet.tsx") && /<BottomSheet(\s|>(?!\())/.test(fs.readFileSync(p, "utf8"))) offenders.push(p);
      }
    };
    walk(dir);
    expect(offenders).toEqual([]);
  });
});
