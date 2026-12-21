// A feature line as data: the factory.yaml text, the hall drawn from it and the
// visits of one example run. Used at build time and by the page in the browser.
import { renderHallScene } from "./hall.mjs";
import { followWorkpiece } from "./workpiece";
import type { Workpiece } from "./workpiece";

export interface LineOptions {
  planReview: boolean;
  approval: boolean;
  review: boolean;
  secondReview: boolean;
  splitBuild: boolean;
  maxRounds: number;
  costUsd: number;
  builder: string;
  reviewer: string;
}
export interface Route { to: string; artifact: string }
interface Definition { uses: string; label: string; crew: string; short: string; look?: string; model?: string; instructions?: string; on?: Record<string, Route> }
export interface Station extends Omit<Definition, "look" | "short"> { id: string; index: number; role: string; look: { short: string; icon?: string } }
interface Edge { key: string; source: Station; target: Station }
export interface Scene { stations: Map<string, Station>; spine: Station[]; entry: Station; edges: Map<string, Edge>; travelled: Set<string> }
export interface YamlLine { text: string; station?: string }
export interface Visit { station: string; status: string; round?: number }
export interface Frame extends Workpiece { visit: Visit; states: Record<string, string>; travelled: string[]; flight: boolean }

export const models = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"];
declare const __FACTORY_EXAMPLE__: {
  version: number; name: string;
  workflows: { feature: { entry: string; maxRounds: number; budget: { claude: { costUsd: number } }; stations: Record<string, Definition> } };
};
const example = __FACTORY_EXAMPLE__;
const feature = example.workflows.feature;
export const standardLine: LineOptions = {
  planReview: Boolean(feature.stations["plan-review"]), approval: Boolean(feature.stations.approve),
  review: Boolean(feature.stations.review), secondReview: false, splitBuild: false,
  maxRounds: feature.maxRounds, costUsd: feature.budget.claude.costUsd,
  builder: feature.stations.implement.model!, reviewer: feature.stations.review.model!,
};

export function buildLine(options: LineOptions): Record<string, Definition> {
  const line: Record<string, Definition> = {};
  const firstBuild = options.splitBuild ? "backend" : "implement";
  for (const [id, station] of Object.entries(structuredClone(feature.stations))) {
    if ((id === "plan-review" && !options.planReview) || (id === "approve" && !options.approval)) continue;
    for (const route of Object.values(station.on ?? {})) {
      if (route.to === "plan-review" && !options.planReview) route.to = "approve";
      if (route.to === "approve" && !options.approval) route.to = "implement";
      if (route.to === "implement") route.to = firstBuild;
      if (route.to === "review" && !options.review) route.to = options.secondReview ? "second-review" : "handoff";
    }
    if (station.model) station.model = id === "implement" ? options.builder : options.reviewer;
    if (id === "implement" && options.splitBuild) {
      line.backend = { ...structuredClone(station), label: "Build the backend", short: "Backend", instructions: "Build only the API and its tests." };
      line.backend.on!.patched.to = "frontend";
      line.frontend = { ...station, label: "Build the frontend", short: "Frontend", instructions: "Build only the pages on top of it." };
    } else if (id === "review") {
      if (options.secondReview) {
        const second = structuredClone(station);
        if (options.review) station.on!.passed.to = "second-review";
        if (options.review) line.review = station;
        line["second-review"] = { ...second, label: "Get a second opinion", short: "2nd opinion", look: "shield", model: models[2] };
      } else if (options.review) line.review = station;
    } else line[id] = station;
  }
  return line;
}

// The Factory checks what travels between stations. These are the two rules a
// visitor can break here, with the message the Factory itself prints.
export function findProblem(options: LineOptions): string | null {
  if (!options.approval) {
    const source = options.planReview ? "plan-review.on.passed" : "prepare.on.ready";
    return `workflows.feature.stations.${source}: ${options.splitBuild ? "backend" : "implement"} cannot receive a brief.`;
  }
  if (!options.review && !options.secondReview) {
    return "workflows.feature.stations.verify.on.passed: handoff cannot receive a checked candidate.";
  }
  return null;
}

export function toYaml(options: LineOptions): YamlLine[] {
  const lines: YamlLine[] = [
    { text: `version: ${example.version}` }, { text: `name: ${example.name}` }, { text: "" }, { text: "workflows:" }, { text: "  feature:" },
    { text: `    entry: ${feature.entry}` },
    { text: `    maxRounds: ${options.maxRounds}` },
    { text: "    budget:" },
    { text: `      claude: { costUsd: ${options.costUsd} }` },
    { text: "    stations:" },
  ];
  for (const [station, definition] of Object.entries(buildLine(options))) {
    const add = (text: string): void => { lines.push({ text, station }); };
    add(`      ${station}:`);
    add(`        uses: ${definition.uses}`);
    add(`        label: ${definition.label}`);
    add(`        crew: ${definition.crew}`);
    if (definition.look) add(`        look: { icon: ${definition.look}, short: ${definition.short} }`);
    if (definition.model) add(`        model: ${definition.model}`);
    if (definition.instructions) add(`        instructions: ${definition.instructions}`);
    if (definition.on) add("        on:");
    for (const [outcome, route] of Object.entries(definition.on ?? {})) add(`          ${outcome}: { to: ${route.to}, artifact: ${route.artifact} }`);
  }
  return lines;
}

export const html = (value: unknown): string => String(value ?? "").replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);

export const highlight = (text: string): string => html(text)
  .replace(/^( *)([\w.-]+):/, '$1<span class="yk">$2</span>:')
  .replace(/([{,] *)([\w.-]+):/g, '$1<span class="yk">$2</span>:');

const roles: Record<string, string> = { "factory.handoff": "handoff" };

function sceneOf(options: LineOptions): Scene {
  const stations = new Map(Object.entries(buildLine(options)).map(([id, { look, short, ...station }], index) =>
    [id, { ...station, id, index, role: roles[station.uses] ?? "work", look: { short, icon: look } }] as const));
  const edges = new Map<string, Edge>();
  for (const source of stations.values()) {
    for (const { to } of Object.values(source.on ?? {})) {
      const target = stations.get(to);
      if (target) edges.set(`${source.index}:${target.index}`, { key: `${source.index}:${target.index}`, source, target });
    }
  }
  const spine = [...stations.values()].filter(({ id }) => id !== "rework");
  return { stations, spine, entry: spine[0], edges, travelled: new Set() };
}

// Round one fails on purpose: that is the part worth showing. A smooth run, which
// leads to the launch sooner, passes at once.
export function exampleVisits(options: LineOptions, isSmooth = false): Visit[] {
  const line = buildLine(options);
  const visits: Visit[] = [];
  let id = feature.entry, round = 1;
  while (line[id]) {
    const station = line[id];
    const building = station.uses === "sprowi.implement";
    const failed = !isSmooth && station.uses === "sprowi.verify" && round === 1;
    const event = failed ? (round >= options.maxRounds ? "exhausted" : "failed")
      : ["ready", "approved", "patched", "passed", "retry"].find(key => station.on?.[key]);
    const status = failed ? "failed" : building ? "running" : station.crew === "human" ? "waiting" : event === "retry" ? "retry" : "passed";
    visits.push({ station: id, status, round: building || id === "verify" || id === "rework" || station.uses === "sprowi.review" ? round : undefined });
    if (!event) break;
    if (event === "retry") round++;
    id = station.on![event].to;
    if (visits.length > Object.keys(line).length * (options.maxRounds + 1)) throw new Error("Invalid example cycle");
  }
  return visits;
}

// The example tells a build and an approval while they last; both end well.
const isLasting = (status: string): boolean => status === "running" || status === "waiting";
export const outcomeOf = (status: string): string => isLasting(status) ? "passed" : status;

// What the hall shows at each visit: every station keeps its latest state.
export function toFrames(options: LineOptions, { isSmooth = false } = {}): Frame[] {
  const visits = exampleVisits(options, isSmooth);
  const follow = followWorkpiece(sceneOf(options).stations);
  const states: Record<string, string> = {};
  const travelled: string[] = [];
  return visits.map((visit, index) => {
    const previous = visits[index - 1];
    if (previous) {
      states[previous.station] = outcomeOf(previous.status);
      travelled.push(`${previous.station}:${visit.station}`);
    }
    states[visit.station] = visit.status;
    return { ...follow(visit.station, outcomeOf(visit.status)), visit, states: { ...states }, travelled: [...travelled], flight: visit.station === "handoff" };
  });
}

// The sample orders of the Factory page, each up to the station where it stands now.
export type OrderId = "01" | "02" | "03";
export function orderFrames(id: OrderId): Frame[] {
  const frames = toFrames(standardLine, { isSmooth: id === "03" });
  const last = { "01": "approve", "02": "rework", "03": "handoff" }[id];
  return frames.slice(0, frames.findIndex(frame => frame.visit.station === last) + 1);
}

const workFor: Record<string, string> = {
  "feature.prepare": "think", "sprowi.plan-review": "inspect", "factory.approval": "stamp", "sprowi.implement": "build",
  "sprowi.verify": "test", "sprowi.review": "inspect", "factory.rework": "repair",
};

export function drawHall(options: LineOptions, frame?: Frame, hrefOf: (id: string) => string = id => `#${id}`, { name = "factory.yaml", sign }: { name?: string; sign?: string } = {}): { markup: string; ratio: string; aspect: string } {
  const scene = sceneOf(options);
  for (const edge of frame?.travelled ?? []) {
    const [source, target] = edge.split(":").map(id => scene.stations.get(id)?.index);
    scene.travelled.add(`${source}:${target}`);
  }
  return renderHallScene(scene, {
    html, name, sign, live: true, flight: frame?.flight ?? false,
    workpiece: frame?.workpiece ?? "plan", parts: frame?.parts ?? [], adds: frame?.adds ?? [], working: false,
    workOf: station => workFor[station.uses] ?? "none",
    selected: frame && scene.stations.get(frame.visit.station),
    labelOf: station => station.label, shortOf: station => station.look.short,
    stateOf: station => frame?.states[station.id] ?? "pending", hrefOf: station => hrefOf(station.id),
  });
}
