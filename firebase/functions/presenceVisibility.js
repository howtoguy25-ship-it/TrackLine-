// Who may see a driver's Tracky, decided here on the server -- not only by the app choosing not
// to call updatePresence. Each call carries the driver's choice and when they made it (their
// own phone's clock, so only ever compared with itself). The newest choice wins, so an update
// that was already on its way when the driver switched to Ghost mode can't put them back on
// the map. No dependencies, so the tests can load it directly.

const MODES = new Set(["everyone", "friendsOnly", "ghost"]);

/** The choice a call carries, or null for an older app that sends none. */
function incomingChoice(data) {
  const mode = data && data.visibility;
  const setAt = data && data.visibilitySetAt;
  if (!MODES.has(mode) || typeof setAt !== "number" || !Number.isFinite(setAt)) return null;
  return { mode, setAt };
}

/**
 * The choice to act on, and whether it should be saved. `stored` is presenceVisibility/{uid}
 * (or null). An older app sends no choice: it only calls while it is visible, so it counts as
 * "everyone" unless a newer saved choice says otherwise.
 */
function resolveVisibility(stored, incoming) {
  const saved = stored && MODES.has(stored.mode) && typeof stored.setAt === "number" ? stored : null;
  if (!incoming) return { mode: saved ? saved.mode : "everyone", save: null };
  if (saved && saved.setAt > incoming.setAt) return { mode: saved.mode, save: null };
  return { mode: incoming.mode, save: incoming };
}

/**
 * Only "everyone" is shown. "Friends only" hides the driver too: there is no friends list yet,
 * so showing them to everyone (what it used to do) would be wrong.
 */
function isShownToOthers(mode) {
  return mode === "everyone";
}

module.exports = { incomingChoice, resolveVisibility, isShownToOthers };
