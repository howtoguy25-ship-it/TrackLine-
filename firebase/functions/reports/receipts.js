// "My reports": one receipt per report a driver sends, at users/{uid}/reportReceipts/{reportId},
// written only by the server (Admin SDK) and readable only by its owner (firestore.rules). The
// receipt's id is the report's own server id (the pending/alert id, or the roadFeatureReports id),
// so the app's "Report sent" acknowledgement and the receipt are the same id.
//
// Statuses (what the driver sees):
//   received      -- we have it (on the map for alerts; waiting for confirmations for road reports)
//   confirmed     -- other drivers confirmed it
//   fixed         -- applied for good (an approved map fix, or an approved fixed camera)
//   not_accepted  -- removed by other drivers' votes, rejected by a moderator or the report agent
// Pure; tested in firebase/tests/receipts.test.js.
"use strict";

const STATUSES = ["received", "confirmed", "fixed", "not_accepted"];
const RANK = { received: 0, confirmed: 1, fixed: 2, not_accepted: 2 };

/** A road report's status (roadFeatureReports.status) as the driver sees it. */
function statusForRoadReport(status) {
  if (status === "live") return "confirmed";
  if (status === "approved") return "fixed";
  if (status === "rejected") return "not_accepted";
  return "received";
}

/** The receipt change a vote on an alert causes (applyVote's action), or null for none. */
function receiptForVote(vote, action) {
  if (action === "delete") return { status: "not_accepted", reason: "Other drivers said it wasn't there." };
  if (vote === "confirm" && (action === "update" || action === "none")) return { status: "confirmed", reason: null };
  return null;
}

/** A moderator's decision on a fixed camera / road feature. */
function receiptForModeration(approve) {
  return approve ? { status: "fixed", reason: null } : { status: "not_accepted", reason: "A moderator didn't approve it." };
}

/**
 * Never move a receipt backwards: "confirmed" doesn't go back to "received", and a final status
 * (fixed / not accepted) only changes to the other final status (an admin can reverse a decision).
 */
function nextReceiptStatus(current, proposed) {
  if (!STATUSES.includes(proposed)) return current || "received";
  if (!current || !STATUSES.includes(current)) return proposed;
  if (RANK[proposed] >= RANK[current]) return proposed;
  return current;
}

/** The label stored on the receipt ("Police", "Speed limit 60", "Missing school zone"). */
function roadReportLabel(r) {
  if (r.kind === "school_zone_missing") return "Missing school zone";
  if (r.kind === "school_zone_wrong") return "Wrong school zone";
  if (r.kind === "speed_limit_wrong") return typeof r.postedKmh === "number" ? `Speed limit ${r.postedKmh}` : "Wrong speed limit";
  return "Map fix";
}

module.exports = { STATUSES, statusForRoadReport, receiptForVote, receiptForModeration, nextReceiptStatus, roadReportLabel };
