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
export const standardLine: LineOptions = {
  planReview: true, approval: true, review: true, secondReview: false, splitBuild: false,
  maxRounds: 3, costUsd: 5, builder: models[0], reviewer: models[1],
};

export function buildLine(options: LineOptions): Record<string, Definition> {
  const firstBuild = options.splitBuild ? "backend" : "implement";
  const afterBrief = options.approval ? "approve" : firstBuild;
  const build = (to: string): Pick<Definition, "uses" | "crew" | "model" | "on"> => ({ uses: "sprowi.implement", crew: "ai", model: options.builder, on: {
    patched: { to, artifact: "Candidate patch" },
    failed: { to: "stop", artifact: "Build failure" } } });
  const finalReview = options.secondReview ? "second-review" : "handoff";
  const line: Record<string, Definition | false> = {
    prepare: { uses: "feature.prepare", label: "Refine the brief together", short: "Brief", crew: "pair", on: {
      ready: { to: options.planReview ? "plan-review" : afterBrief, artifact: "Agreed scope and test scenarios" },
      failed: { to: "stop", artifact: "Preflight findings" } } },
    "plan-review": options.planReview && { uses: "sprowi.plan-review", label: "Review the plan", short: "Plan review", crew: "ai", model: options.reviewer, on: {
      passed: { to: afterBrief, artifact: "Reviewed brief" },
      findings: { to: afterBrief, artifact: "Brief with open points" },
      failed: { to: "stop", artifact: "Plan review failure" } } },
    approve: options.approval && { uses: "factory.approval", label: "Approve the brief", short: "Approve", crew: "human", on: {
      approved: { to: firstBuild, artifact: "Approved brief" } } },
    implement: !options.splitBuild && { ...build("verify"), label: "Build the change", short: "Build" },
    backend: options.splitBuild && { ...build("frontend"), label: "Build the backend", short: "Backend", instructions: "Build only the API and its tests." },
    frontend: options.splitBuild && { ...build("verify"), label: "Build the frontend", short: "Frontend", instructions: "Build only the pages on top of it." },
    verify: { uses: "sprowi.verify", label: "Run checks and prove scenarios", short: "Checks", crew: "machine", on: {
      passed: { to: options.review ? "review" : finalReview, artifact: "Checked patch and evidence" },
      failed: { to: "rework", artifact: "Failed check or open scenario" } } },
    review: options.review && { uses: "sprowi.review", label: "Review the change", short: "Review", crew: "ai", model: options.reviewer, on: {
      passed: { to: finalReview, artifact: "Verified patch" },
      findings: { to: "rework", artifact: "Review findings" },
      failed: { to: "stop", artifact: "Review failure" } } },
    "second-review": options.secondReview && { uses: "sprowi.review", label: "Get a second opinion", short: "2nd opinion", look: "shield", crew: "ai", model: models[2], on: {
      passed: { to: "handoff", artifact: "Twice reviewed patch" },
      findings: { to: "rework", artifact: "Second review findings" },
      failed: { to: "stop", artifact: "Second review failure" } } },
    rework: { uses: "factory.rework", label: "Rework", short: "Rework", crew: "machine", on: {
      retry: { to: firstBuild, artifact: "Feedback for the next round" },
      exhausted: { to: "stop", artifact: "Open problem after the last round" } } },
    handoff: { uses: "factory.handoff", label: "Verified patch ready", short: "Handoff", crew: "machine" },
    stop: { uses: "factory.stop", label: "Stop", short: "Stop", crew: "machine" },
  };
  return Object.fromEntries(Object.entries(line).filter((entry): entry is [string, Definition] => Boolean(entry[1])));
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
    { text: "version: 1" }, { text: "name: My AI factory" }, { text: "" }, { text: "workflows:" }, { text: "  feature:" },
    { text: "    entry: prepare" },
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
    if (definition.model) {
      add("        engine: claude");
      add(`        model: ${definition.model}`);
    }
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

const roles: Record<string, string> = { "factory.handoff": "handoff", "factory.stop": "stop" };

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
  const spine = [...stations.values()].filter(({ id }) => id !== "rework" && id !== "stop");
  return { stations, spine, entry: spine[0], edges, travelled: new Set() };
}

// Round one fails on purpose: that is the part worth showing. A smooth run, which
// leads to the launch sooner, passes at once.
export function exampleVisits(options: LineOptions, isSmooth = false): Visit[] {
  const builds = options.splitBuild ? ["backend", "frontend"] : ["implement"];
  const build = (round: number): Visit[] => builds.map(station => ({ station, status: "running", round }));
  const visits: (Visit | false)[] = [
    { station: "prepare", status: "passed" },
    options.planReview && { station: "plan-review", status: "passed" },
    { station: "approve", status: "waiting" },
    ...build(1),
    !isSmooth && { station: "verify", status: "failed", round: 1 },
    !isSmooth && { station: "rework", status: "retry", round: 1 },
  ];
  const round = isSmooth ? 1 : 2;
  if (options.maxRounds < round) visits.push({ station: "stop", status: "failed" });
  else visits.push(
    ...(isSmooth ? [] : build(round)),
    { station: "verify", status: "passed", round },
    options.review && { station: "review", status: "passed", round },
    options.secondReview && { station: "second-review", status: "passed", round },
    { station: "handoff", status: "passed" },
  );
  return visits.filter((visit): visit is Visit => Boolean(visit));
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

const workFor: Record<string, string> = {
  "feature.prepare": "think", "sprowi.plan-review": "inspect", "factory.approval": "stamp", "sprowi.implement": "build",
  "sprowi.verify": "test", "sprowi.review": "inspect", "factory.rework": "repair",
};

export function drawHall(options: LineOptions, frame?: Frame, hrefOf: (id: string) => string = id => `#${id}`): { markup: string; ratio: string; aspect: string } {
  const scene = sceneOf(options);
  for (const edge of frame?.travelled ?? []) {
    const [source, target] = edge.split(":").map(id => scene.stations.get(id)?.index);
    scene.travelled.add(`${source}:${target}`);
  }
  return renderHallScene(scene, {
    html, name: "factory.yaml", live: true, flight: frame?.flight ?? false,
    workpiece: frame?.workpiece ?? "plan", parts: frame?.parts ?? [], adds: frame?.adds ?? [], working: false,
    workOf: station => workFor[station.uses] ?? "none",
    selected: frame && scene.stations.get(frame.visit.station),
    labelOf: station => station.label, shortOf: station => station.look.short,
    stateOf: station => frame?.states[station.id] ?? "pending", hrefOf: station => hrefOf(station.id),
  });
}
