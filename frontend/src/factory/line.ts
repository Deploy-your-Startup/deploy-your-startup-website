// A feature line as data: the factory.yaml text, the hall drawn from it and the
// visits of one example run. Used at build time and by the page in the browser.
import { renderHallScene } from "./hall.mjs";

export interface LineOptions {
  planReview: boolean;
  approval: boolean;
  review: boolean;
  secondReview: boolean;
  maxRounds: number;
  costUsd: number;
  builder: string;
  reviewer: string;
}
interface Route { to: string; artifact: string }
interface Definition { uses: string; label: string; crew: string; short: string; look?: string; model?: string; on?: Record<string, Route> }
export interface Station extends Omit<Definition, "look" | "short"> { id: string; index: number; role: string; look: { short: string; icon?: string } }
interface Edge { key: string; source: Station; target: Station }
export interface Scene { stations: Map<string, Station>; spine: Station[]; entry: Station; edges: Map<string, Edge>; travelled: Set<string> }
export interface YamlLine { text: string; station?: string }
export interface Visit { station: string; status: string; workpiece: string; round?: number }
export interface Frame { visit: Visit; states: Record<string, string>; travelled: string[]; flight: boolean }

export const models = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"];
export const standardLine: LineOptions = {
  planReview: true, approval: true, review: true, secondReview: false,
  maxRounds: 3, costUsd: 5, builder: models[0], reviewer: models[1],
};

export function buildLine(options: LineOptions): Record<string, Definition> {
  const afterBrief = options.approval ? "approve" : "implement";
  const finalReview = options.secondReview ? "second-review" : "handoff";
  const line: Record<string, Definition | false> = {
    prepare: { uses: "feature.prepare", label: "Check the brief", short: "Brief", crew: "machine", on: {
      ready: { to: options.planReview ? "plan-review" : afterBrief, artifact: "Pinned brief and checks" },
      failed: { to: "stop", artifact: "Preflight findings" } } },
    "plan-review": options.planReview && { uses: "sprowi.plan-review", label: "Review the plan", short: "Plan review", crew: "ai", model: options.reviewer, on: {
      passed: { to: afterBrief, artifact: "Reviewed brief" },
      findings: { to: afterBrief, artifact: "Brief with open points" },
      failed: { to: "stop", artifact: "Plan review failure" } } },
    approve: options.approval && { uses: "factory.approval", label: "Approve the brief", short: "Approve", crew: "human", on: {
      approved: { to: "implement", artifact: "Approved brief" } } },
    implement: { uses: "sprowi.implement", label: "Build the change", short: "Build", crew: "ai", model: options.builder, on: {
      patched: { to: "verify", artifact: "Candidate patch" },
      failed: { to: "stop", artifact: "Build failure" } } },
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
      retry: { to: "implement", artifact: "Feedback for the next round" },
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
    return `workflows.feature.stations.${source}: implement cannot receive a brief.`;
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

// Round one fails on purpose: that is the part worth showing.
export function exampleVisits(options: LineOptions): Visit[] {
  const visits: (Visit | false)[] = [
    { station: "prepare", status: "passed", workpiece: "plan" },
    options.planReview && { station: "plan-review", status: "passed", workpiece: "plan" },
    { station: "approve", status: "waiting", workpiece: "plan" },
    { station: "implement", status: "running", workpiece: "assembly", round: 1 },
    { station: "verify", status: "failed", workpiece: "assembly", round: 1 },
    { station: "rework", status: "retry", workpiece: "assembly", round: 1 },
  ];
  if (options.maxRounds === 1) visits.push({ station: "stop", status: "failed", workpiece: "halt" });
  else visits.push(
    { station: "implement", status: "running", workpiece: "assembly", round: 2 },
    { station: "verify", status: "passed", workpiece: "ready", round: 2 },
    options.review && { station: "review", status: "passed", workpiece: "ready", round: 2 },
    options.secondReview && { station: "second-review", status: "passed", workpiece: "ready", round: 2 },
    { station: "handoff", status: "passed", workpiece: "ready" },
  );
  return visits.filter((visit): visit is Visit => Boolean(visit));
}

// What the hall shows at each visit: every station keeps its latest state.
export function toFrames(visits: Visit[]): Frame[] {
  const states: Record<string, string> = {};
  const travelled: string[] = [];
  return visits.map((visit, index) => {
    const previous = visits[index - 1];
    if (previous) {
      if (["running", "waiting"].includes(previous.status)) states[previous.station] = "passed";
      travelled.push(`${previous.station}:${visit.station}`);
    }
    states[visit.station] = visit.status;
    return { visit, states: { ...states }, travelled: [...travelled], flight: visit.station === "handoff" };
  });
}

export function drawHall(options: LineOptions, frame?: Frame, hrefOf: (id: string) => string = id => `#${id}`): { markup: string; ratio: string; aspect: string } {
  const scene = sceneOf(options);
  for (const edge of frame?.travelled ?? []) {
    const [source, target] = edge.split(":").map(id => scene.stations.get(id)?.index);
    scene.travelled.add(`${source}:${target}`);
  }
  return renderHallScene(scene, {
    html, name: "factory.yaml", live: true, flight: frame?.flight ?? false, workpiece: frame?.visit.workpiece ?? "plan",
    selected: frame && scene.stations.get(frame.visit.station),
    labelOf: station => station.label, shortOf: station => station.look.short,
    stateOf: station => frame?.states[station.id] ?? "pending", hrefOf: station => hrefOf(station.id),
  });
}
