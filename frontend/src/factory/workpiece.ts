// Which parts the rocket has at each visit. Follows partsOf and followWorkpiece in
// sprowi/factory-report.mjs of the template, like the drawing in hall.mjs.
import { hullParts, rocketParts } from "./rocket.mjs";
import type { Station } from "./line";

// during: the parts a visit starts with, adds: those it makes, parts: those it leaves.
export interface Workpiece { during: string[]; adds: string[]; parts: string[]; workpiece: string }

const judges = ["sprowi.verify", "sprowi.review"];
const isBuild = ({ uses }: Station): boolean => uses === "sprowi.implement";
const isJudge = ({ uses }: Station): boolean => judges.includes(uses);

function wayFrom(stations: Map<string, Station>, start: Station | undefined): Station[] {
  const way: Station[] = [];
  for (let station = start; station && !way.includes(station);) {
    way.push(station);
    const onward = ["passed", "patched", "approved", "ready"].find(outcome => station?.on?.[outcome]);
    station = onward ? stations.get(station.on![onward].to) : undefined;
  }
  return way;
}

// The builds share the hull in line order, the first check or review adds the
// fins, and whatever comes last completes the rocket.
function partsOf(passed: Station[], ahead: Station[]): string[] {
  const made = passed.filter(isBuild).length;
  if (!made) return [];
  if (!ahead.some(station => isBuild(station) || isJudge(station))) return rocketParts;
  const share = Math.max(1, Math.round(hullParts.length * made / (made + ahead.filter(isBuild).length)));
  return [...hullParts.slice(0, share), ...(passed.some(isJudge) ? ["fins"] : [])];
}

// Work that is sent back loses what the stations from there on will make again.
export function followWorkpiece(stations: Map<string, Station>): (id: string, status: string) => Workpiece {
  let passed: Station[] = [];
  let parts: string[] = [];
  let isBuilding = false;
  return (id, status) => {
    const station = stations.get(id)!;
    let during = parts;
    let adds: string[] = [];
    if (isBuild(station) || isJudge(station)) {
      isBuilding = true;
      const way = wayFrom(stations, station);
      passed = passed.filter(item => !way.includes(item));
      during = partsOf(passed, way);
      adds = partsOf([...passed, station], way.slice(1)).filter(part => !during.includes(part));
      if (status === "passed") passed.push(station);
    }
    parts = status === "passed" ? [...during, ...adds] : during;
    if (status === "retry") {
      const way = wayFrom(stations, stations.get(station.on?.retry?.to ?? ""));
      passed = passed.filter(item => !way.includes(item));
      parts = partsOf(passed, way);
    }
    const kind = !isBuilding ? "plan" : station.role === "stop" ? "halt" : parts.length === rocketParts.length ? "ready" : "assembly";
    return { during, adds, parts, workpiece: kind };
  };
}
