// Fix pass 9 §1: the pure rules for "My reports" receipts and the admin road-report detail.
const receipts = require("../functions/reports/receipts");
const { roadReportDetail } = require("../functions/admin/moderation");

describe("report receipts", () => {
  test("road report status -> what the driver sees", () => {
    expect(["pending", "live", "approved", "rejected"].map(receipts.statusForRoadReport)).toEqual(["received", "confirmed", "fixed", "not_accepted"]);
  });
  test("votes: a confirm makes it Confirmed, removal makes it Not accepted with the reason", () => {
    expect(receipts.receiptForVote("confirm", "update")).toEqual({ status: "confirmed", reason: null });
    expect(receipts.receiptForVote("deny", "delete")).toEqual({ status: "not_accepted", reason: "Other drivers said it wasn't there." });
    expect(receipts.receiptForVote("deny", "update")).toBeNull();
  });
  test("never goes backwards; a final decision can be reversed by an admin", () => {
    expect(receipts.nextReceiptStatus("confirmed", "received")).toBe("confirmed");
    expect(receipts.nextReceiptStatus("received", "confirmed")).toBe("confirmed");
    expect(receipts.nextReceiptStatus("fixed", "not_accepted")).toBe("not_accepted");
    expect(receipts.nextReceiptStatus(null, "received")).toBe("received");
    expect(receipts.nextReceiptStatus("received", "bogus")).toBe("received");
  });
  test("labels", () => {
    expect(receipts.roadReportLabel({ kind: "speed_limit_wrong", postedKmh: 60 })).toBe("Speed limit 60");
    expect(receipts.roadReportLabel({ kind: "school_zone_missing" })).toBe("Missing school zone");
  });
});

describe("admin road-report detail (the moderation lists)", () => {
  test("a wrong-limit report shows its limit (it used to show none: the list read a field nothing writes)", () => {
    expect(roadReportDetail({ kind: "speed_limit_wrong", postedKmh: 60, shownKmh: 50 })).toEqual({ speedLimit: 60, shownKmh: 50, detail: "Posted 60 km/h, app showed 50" });
  });
  test("a missing school zone shows its speed and hours", () => {
    expect(roadReportDetail({ kind: "school_zone_missing", speed: 40, unit: "km/h", windows: ["08:00-09:30"] })).toEqual({ speedLimit: 40, shownKmh: null, detail: "School zone 40 km/h, 08:00-09:30" });
  });
});
