/**
 * Tells the round list in the rail that a session was just stored, so its
 * "Ready" marks stay true without refetching the calendar on every navigation.
 */
const EVENT = "gm:rounds-changed";

export function notifyRoundsChanged(): void {
  window.dispatchEvent(new Event(EVENT));
}

/** Calls back when a session was stored. Returns the cleanup, for a React effect. */
export function onRoundsChanged(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}
