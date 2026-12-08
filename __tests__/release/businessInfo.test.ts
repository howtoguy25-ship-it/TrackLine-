// Release gate: the seller is identifiable everywhere -- app (Settings > About), web app, server,
// privacy policy and terms all name the same business and ABN, and the ABN is a valid one.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { BUSINESS_INFO } from "@/config/business";

/** The ABR's published check: subtract 1 from the first digit, weight, sum divisible by 89. */
function validAbn(abn: string): boolean {
  const d = abn.replace(/\s/g, "").split("").map(Number);
  if (d.length !== 11 || d.some((x) => Number.isNaN(x))) return false;
  d[0] -= 1;
  const w = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  return d.reduce((s, x, i) => s + x * w[i], 0) % 89 === 0;
}

describe("business details", () => {
  it("set in the app, and a valid ABN", () => {
    expect(BUSINESS_INFO.businessName).toBe("TrackLine Maps");
    expect(validAbn(BUSINESS_INFO.abn)).toBe(true);
    expect(validAbn("32 866 987 844")).toBe(false);
  });
  it("the same in the web app, the server, the privacy policy and the terms", () => {
    const web = readFileSync("web/src/config/business.ts", "utf8");
    expect(web).toContain(`businessName: "${BUSINESS_INFO.businessName}"`);
    expect(web).toContain(`abn: "${BUSINESS_INFO.abn}"`);
    expect(readFileSync("firebase/functions/admin/index.js", "utf8")).toContain(`businessName: "${BUSINESS_INFO.businessName}", abn: "${BUSINESS_INFO.abn}"`);
    for (const page of ["web/public/privacy.html", "web/public/terms.html"]) {
      const html = readFileSync(page, "utf8");
      expect(html).toContain(BUSINESS_INFO.businessName);
      expect(html).toContain(`ABN ${BUSINESS_INFO.abn}`);
    }
  });
  it("the privacy policy says deletion is in the app", () => {
    const html = readFileSync("web/public/privacy.html", "utf8");
    expect(html).toContain("Settings › Account › Delete account");
    expect(html).not.toMatch(/isn't a self-service delete/);
  });
});
