// Moves the rocket through a drawn hall. Every hall of the site uses this player, so
// a run looks the same on each page. Without it a hall still shows its built state.
import { outcomeOf, standardLine, toFrames, toYaml } from "./line";
import type { Frame, LineOptions } from "./line";

export type Moment = "work" | "done" | number;
export const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const announcements: Record<string, string> = {
  passed: "passed", failed: "failed", waiting: "waits for you", running: "working", retry: "sends it back",
};

export const pause = (time: number): Promise<void> => new Promise(resolve => window.setTimeout(resolve, time));

// Drives the sled along the drawn way to a station and returns how long that takes.
function drive(canvas: HTMLElement, pallet: HTMLElement, from: string, target: SVGAElement): number {
  const box = canvas.querySelector<SVGSVGElement>(".hall-svg")!.viewBox.baseVal;
  const place = (element: HTMLElement | SVGElement): number[] => ["--x", "--y"].map(name => parseFloat(element.style.getPropertyValue(name)));
  const edge = canvas.querySelector<SVGPolylineElement>(`[data-edge="${from}:${target.dataset.site}"]`);
  const way = [...(edge?.points ?? [])].map(({ x, y }) => [(x - box.x) / box.width * 100, (y - box.y) / box.height * 100]);
  const stops = [place(pallet), ...way, place(target)];
  const reached = [0];
  for (let step = 1; step < stops.length; step += 1) {
    const [[ax, ay], [bx, by]] = [stops[step - 1], stops[step]];
    reached.push(reached[step - 1] + Math.hypot((bx - ax) * box.width, (by - ay) * box.height) / 100);
  }
  const length = reached.at(-1)!;
  if (!length) return 0;
  const duration = Math.min(1000, 320 + length);
  pallet.dataset.staged = "true";
  pallet.getAnimations().forEach(animation => animation.cancel());
  pallet.animate(stops.map(([x, y], step) => ({ left: `${x}%`, top: `${y}%`, offset: reached[step] / length })), { duration, easing: "cubic-bezier(.45,.05,.4,1)" });
  return duration;
}

// Moves the camera to a station. Zoom 1 shows the whole hall.
export function aim(camera: HTMLElement, site: SVGAElement, zoom: number): void {
  const offset = (name: string, middle: number): string => `${Math.min(0, Math.max(100 - 100 * zoom, middle - parseFloat(site.style.getPropertyValue(name)) * zoom))}%`;
  camera.style.setProperty("--camera-scale", String(zoom));
  camera.style.setProperty("--camera-x", offset("--x", 50));
  // The rocket stands above its station.
  camera.style.setProperty("--camera-y", offset("--y", zoom > 1 ? 64 : 50));
}

// Puts one hall into the state of a frame and returns how long the rocket drives.
// While a station works, its tool moves at the rocket.
export function showFrame(canvas: HTMLElement, options: LineOptions, frame: Frame, { zoom = 1, phase }: { zoom?: number; phase?: "work" | "done" } = {}): number {
  const ids = [...new Set(toYaml(options).map(line => line.station))].filter(id => id !== undefined);
  const indexOf = (id: string): number => ids.indexOf(id);
  const pallet = canvas.querySelector<HTMLElement>("[data-pallet]");
  const camera = canvas.querySelector<HTMLElement>(".hall-camera");
  const { station, status } = frame.visit;
  const isWorking = phase ? phase === "work" : status === "running" || status === "waiting";
  let duration = 0;
  canvas.querySelectorAll<SVGAElement>("[data-site]").forEach(site => {
    const id = ids[Number(site.dataset.site)];
    const isCurrent = id === station;
    const from = site.dataset.selected === "true" ? site.dataset.site : undefined;
    if (from !== undefined && !isCurrent) canvas.dataset.from = from;
    site.dataset.state = !isCurrent ? frame.states[id] ?? "pending"
      : phase === "done" ? outcomeOf(status) : phase === "work" && status !== "waiting" ? "running" : status;
    site.dataset.working = String(isCurrent && isWorking);
  });
  const site = canvas.querySelector<SVGAElement>(`[data-site="${indexOf(station)}"]`);
  if (pallet && camera && site) {
    if (site.dataset.selected !== "true" && !isCalm && canvas.dataset.from) duration = drive(canvas, pallet, canvas.dataset.from, site);
    canvas.querySelectorAll<SVGAElement>("[data-site]").forEach(other => { other.dataset.selected = String(other === site); });
    canvas.dataset.from = site.dataset.site;
    for (const name of ["--x", "--y", "--climb"]) pallet.style.setProperty(name, site.style.getPropertyValue(name));
    aim(camera, site, zoom);
    pallet.dataset.workpiece = frame.workpiece;
    pallet.dataset.parts = (isWorking ? frame.during : frame.parts).join(" ");
    pallet.dataset.adds = frame.adds.join(" ");
    pallet.dataset.work = site.dataset.work;
    pallet.dataset.working = String(isWorking);
    pallet.dataset.flight = String(frame.flight);
    delete pallet.dataset.countdown;
    delete pallet.dataset.ignition;
  }
  const taken = new Set(frame.travelled.map(edge => edge.split(":").map(indexOf).join(":")));
  canvas.querySelectorAll<SVGElement>("[data-edge]").forEach(edge => { edge.dataset.taken = String(taken.has(edge.dataset.edge ?? "")); });
  return duration;
}

// Plays one visit: drive there, work, show the result. The last one counts down.
// Returns false when something newer took over the hall.
export interface Play { work?: number; near?: number; far?: number; isOn: () => boolean; tell: (moment: Moment) => void }
export async function playVisit(canvas: HTMLElement, options: LineOptions, frame: Frame, { work = 800, near = 1, far = 1, isOn, tell }: Play): Promise<boolean> {
  const wait = async (time: number): Promise<boolean> => { await pause(time); return isOn(); };
  if (frame.flight && !isCalm) {
    if (!await wait(showFrame(canvas, options, { ...frame, flight: false }, { zoom: near, phase: "done" }))) return false;
    const pallet = canvas.querySelector<HTMLElement>("[data-pallet]")!;
    const count = canvas.querySelector("[data-count]")!;
    for (let left = 3; left > 0; left -= 1) {
      pallet.dataset.countdown = "true";
      pallet.dataset.ignition = String(left <= 2);
      count.textContent = `T−${left}`;
      tell(left);
      if (!await wait(900)) return false;
    }
    count.textContent = "GO";
    showFrame(canvas, options, frame, { zoom: near, phase: "done" });
    tell("done");
    // Stay close while the rocket leaves the ground, then step back for the flight.
    if (!await wait(1500)) return false;
    aim(canvas.querySelector<HTMLElement>(".hall-camera")!, canvas.querySelector<SVGAElement>("[data-selected='true']")!, far);
    return true;
  }
  if (!frame.flight) {
    const drives = showFrame(canvas, options, frame, { zoom: near, phase: "work" });
    tell("work");
    if (!await wait(drives + work)) return false;
  }
  showFrame(canvas, options, frame, { zoom: near, phase: "done" });
  tell("done");
  return true;
}

// Repeats smooth runs of the standard line while the hall is in view.
export function loopRuns(canvas: HTMLElement, onVisit: (station: string) => void = () => {}): void {
  if (isCalm) return;
  const frames = toFrames(standardLine, { isSmooth: true });
  let step = 0;
  let playing = 0;
  async function play(): Promise<void> {
    playing += 1;
    const turn = playing;
    const isOn = (): boolean => turn === playing;
    // The blocks first rise out of the floor, then the run starts.
    await pause(step ? 400 : 2600);
    while (isOn()) {
      const frame = frames[step];
      if (!step) delete canvas.dataset.from;
      onVisit(frame.visit.station);
      const work = frame.visit.station === "implement" ? 2200 : 1100;
      if (!await playVisit(canvas, standardLine, frame, { work, near: 2, isOn, tell: () => {} })) return;
      step = (step + 1) % frames.length;
      await pause(frame.flight ? 5800 : 450);
    }
  }
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) void play();
    else playing += 1;
  }, { threshold: 0.2 }).observe(canvas);
}
