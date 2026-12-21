// The search experiment: the visitor's decisions drive the hall, and each build
// changes the little app next to it.
import { standardLine, toFrames } from "./line";
import type { Frame } from "./line";
import { announcements, isCalm, playVisit, showFrame } from "./player";
import type { Moment } from "./player";

type AppVersion = "blank" | "broken" | "hint" | "live";
const versionLabels: Record<AppVersion, string> = { blank: "Live today", broken: "Build 1", hint: "Build 2", live: "Live, with a hint" };

const lab = document.querySelector<HTMLElement>("#lab")!;
const canvas = document.querySelector<HTMLElement>("#search-hall")!;
const status = document.querySelector<HTMLElement>("#search-status")!;
const query = document.querySelector<HTMLInputElement>("#recipe-search")!;
const list = document.querySelector<HTMLElement>("#recipe-list")!;
const recipes: string[] = JSON.parse(list.dataset.recipes!);

function search(): void {
  const words = query.value.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = recipes.filter(recipe => words.every(word => recipe.toLowerCase().includes(word)));
  list.replaceChildren(...matches.map(recipe => Object.assign(document.createElement("li"), { textContent: recipe })));
  const hasHint = lab.dataset.app === "hint" || lab.dataset.app === "live";
  document.querySelector<HTMLElement>("#recipe-hint")!.hidden = matches.length > 0 || !hasHint;
  document.querySelector("#recipe-count")!.textContent = `${matches.length} ${matches.length === 1 ? "result" : "results"}`;
}

function install(version: AppVersion): void {
  lab.dataset.app = version;
  document.querySelector("#app-version")!.textContent = versionLabels[version];
  search();
}

const frames = toFrames(standardLine);
const indexOf = (station: string, round?: number): number => frames.findIndex(({ visit }) => visit.station === station && (!round || visit.round === round));
const approval = indexOf("approve");
const firstCheck = indexOf("verify", 1);
const secondBuild = indexOf("implement", 2);
const secondCheck = indexOf("verify", 2);
const launch = frames.length - 1;
let playing = 0;

function tell({ visit: { station, status: outcome, round }, flight }: Frame, moment: Moment): void {
  const state = moment === "work" ? (outcome === "waiting" ? "waiting" : "running") : outcome === "running" || outcome === "waiting" ? "passed" : outcome;
  const news = typeof moment === "number" ? `lift-off in ${moment}` : flight ? "lift-off" : announcements[state];
  status.textContent = `${station}${round ? ` · round ${round}` : ""} · ${news}`;
  status.dataset.state = state;
}

function arrive(index: number): void {
  if (index === firstCheck) install("broken");
  if (index === secondBuild) install("hint");
  if (index === launch) install("live");
}

// Plays the visits from one station to another. A newer decision takes over at once.
async function run(from: number, to: number): Promise<boolean> {
  playing += 1;
  const turn = playing;
  for (let index = from; index <= to; index += 1) {
    const frame = frames[index];
    if (isCalm) {
      if (index === to) { showFrame(canvas, standardLine, frame, { phase: "done" }); tell(frame, "done"); }
    } else if (!await playVisit(canvas, standardLine, frame, { work: frame.visit.station === "implement" ? 1700 : 900, near: 1.7, isOn: () => turn === playing, tell: moment => tell(frame, moment) })) return false;
    arrive(index);
  }
  return true;
}

function rest(index: number, phase: "work" | "done"): void {
  playing += 1;
  canvas.classList.remove("is-stopped");
  delete canvas.dataset.from;
  showFrame(canvas, standardLine, frames[index], { zoom: isCalm ? 1 : 1.7, phase });
  tell(frames[index], phase);
}

function startOver(): void {
  install("blank");
  rest(approval, "work");
}

const panels = [...document.querySelectorAll<HTMLElement>("#decisions section")];
const markers = document.querySelectorAll("#decisions li");

function show(next: number, decision = ""): void {
  panels.forEach((panel, index) => { panel.hidden = index !== next; });
  if (decision) panels[next].querySelector("h2")!.textContent = decision;
  markers.forEach((marker, index) => marker.setAttribute("aria-current", index === next ? "step" : "false"));
  panels[next].querySelector("button")?.focus({ preventScroll: true });
}

// What each panel's button sets in motion before the next panel opens.
const actions: ((choice: string) => Promise<boolean> | void)[] = [
  () => run(approval, firstCheck),
  () => { void run(firstCheck + 1, secondBuild); },
  async () => {
    // An impatient click can come before the second build has finished.
    install("hint");
    if (!await run(secondCheck, secondCheck)) return false;
    void run(secondCheck + 1, launch);
    return true;
  },
  () => {
    // Observing needs a launched change, so an impatient click skips the rest of the run.
    if (lab.dataset.app === "live") return;
    rest(launch, "done");
    install("live");
  },
  () => {},
  choice => {
    if (choice === "Stop") canvas.classList.add("is-stopped");
    // The next round starts with a new brief while the shipped hint stays live.
    if (choice === "Change the experiment") rest(0, "work");
  },
  () => startOver(),
];

panels.forEach((panel, index) => panel.querySelectorAll("button").forEach(button => button.addEventListener("click", async () => {
  const buttons = panel.querySelectorAll("button");
  buttons.forEach(other => { other.disabled = true; });
  const isDone = await actions[index](button.textContent!);
  buttons.forEach(other => { other.disabled = false; });
  if (isDone === false) return;
  const next = (index + 1) % panels.length;
  show(next, next === panels.length - 1 ? button.textContent! : "");
})));

query.addEventListener("input", search);
startOver();
