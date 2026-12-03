// Waze-match 4 §9: side-by-side images -- your reference (left) and the simulator screenshot (right),
// one per screen. Put references in docs/waze-match-4/reference/ named like the screenshots
// (e.g. 06-navigating.png or .jpg) and run: node scripts/wm4-compare.mjs
// Screens with no reference get a single "ours" image with "no reference supplied" on the left.
import { chromium } from "playwright";
import { existsSync, readdirSync, readFileSync } from "fs";
import { join, extname, basename } from "path";

const DIR = "docs/waze-match-4";
const REF = join(DIR, "reference");
const shots = readdirSync(DIR).filter((f) => /^\d\d-.*\.png$/.test(f) && !f.startsWith("compare-"));
const uri = (p) => `data:image/${extname(p).slice(1) === "jpg" ? "jpeg" : extname(p).slice(1)};base64,${readFileSync(p).toString("base64")}`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1100 }, deviceScaleFactor: 1 });
for (const s of shots) {
  const name = basename(s, ".png");
  const ref = [".png", ".jpg", ".jpeg"].map((e) => join(REF, name + e)).find((p) => existsSync(p));
  const left = ref ? `<img src="${uri(ref)}">` : `<div class="none">No reference supplied for “${name}”.<br>Add reference/${name}.png and re-run.</div>`;
  await page.setContent(`<html><body style="margin:0;font:16px -apple-system,Helvetica,sans-serif;background:#F2F3F5">
    <div style="display:flex;gap:24px;padding:24px;align-items:flex-start">
      <figure style="margin:0;flex:1"><figcaption style="font-weight:700;margin-bottom:8px">Reference</figcaption>${left}</figure>
      <figure style="margin:0;flex:1"><figcaption style="font-weight:700;margin-bottom:8px">TrackLine (simulator, ${name})</figcaption><img src="${uri(join(DIR, s))}"></figure>
    </div>
    <style>img{width:100%;border-radius:18px;border:1px solid #D0D4DA}.none{height:900px;border:2px dashed #B8BEC7;border-radius:18px;display:flex;align-items:center;justify-content:center;text-align:center;color:#5A6370;padding:24px}</style>
  </body></html>`);
  await page.screenshot({ path: join(DIR, `compare-${name}.png`), fullPage: true });
  console.log(`compare-${name}.png${ref ? "" : " (no reference)"}`);
}
await browser.close();
