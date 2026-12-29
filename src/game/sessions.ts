/**
 * sessions.ts — links that open the right place. A leader, teacher or parent opens (or sends) an address
 * ending in ?go=sheep, and the title screen's big button starts just that: a game, a Bible story, the
 * Creation Book. public/leaders.html (made by scripts/build-leaders.mjs) has a link for each session, with
 * its memory verse in the same address (?class=…, lesson.ts).
 *
 * Only names from this list do anything; whatever else an address says is ignored.
 */
import type { Game } from "./sportsday";

export type Go =
  | { t: "party"; game: Game } | { t: "mix" } | { t: "trail" } | { t: "derby" }
  | { t: "place"; place: "ark" | "jonah" | "david" | "christmas" | "island" } | { t: "creation" } | { t: "kind" };

export interface Session { icon: string; name: string; go: Go }

export const SESSIONS: Record<string, Session> = {
  creation: { icon: "🐾", name: "The Creation Book", go: { t: "creation" } },
  sheep: { icon: "🐑", name: "The Lost Sheep", go: { t: "party", game: "sheep" } },
  lamp: { icon: "🪔", name: "Pass the Lamp", go: { t: "party", game: "lamp" } },
  ark: { icon: "🌈", name: "Noah's Ark", go: { t: "place", place: "ark" } },
  jonah: { icon: "🐋", name: "Jonah and the Big Fish", go: { t: "place", place: "jonah" } },
  david: { icon: "🪨", name: "David and Goliath", go: { t: "place", place: "david" } },
  sports: { icon: "🏅", name: "Sports Day", go: { t: "mix" } },
  trail: { icon: "🌟", name: "The Star Trail", go: { t: "trail" } },
  derby: { icon: "🏁", name: "The Soapbox Derby", go: { t: "derby" } },
  kindness: { icon: "💛", name: "Kindness on Adventure Island", go: { t: "kind" } },
  christmas: { icon: "⭐", name: "Christmas in Bethlehem", go: { t: "place", place: "christmas" } },
};

/** The session a page address asks for (?go=…), or null. */
export function sessionFromLink(search: string): Session | null {
  const k = new URLSearchParams(search).get("go") ?? "";
  return Object.prototype.hasOwnProperty.call(SESSIONS, k) ? SESSIONS[k] : null;
}
