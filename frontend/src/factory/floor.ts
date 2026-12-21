// The Factory floor with one works per project, for the overviews of the site.
import { renderFactoryFloor } from "./hall.mjs";
import { html } from "./line";

// stations: one letter per station. p passed, r running, w waiting, o not reached.
export interface Works { label: string; status: string; statusLabel: string; stations: string; href?: string }

const stateOf: Record<string, string> = { p: "passed", r: "running", w: "waiting" };

export function drawFloor(works: Works[], title: string): string {
  const floor = renderFactoryFloor(works.map(({ stations, href = "#", ...rest }) =>
    ({ ...rest, href, stations: [...stations].map(letter => stateOf[letter] ?? "pending") })), { html, title });
  if (works.some(({ href }) => href)) return floor;
  // Without destinations the floor is a picture, so it must not offer links.
  return floor.replaceAll("<a ", "<g ").replaceAll("</a>", "</g>").replaceAll(' href="#"', "").replace(/ role="group" aria-label="[^"]*"/, "");
}
