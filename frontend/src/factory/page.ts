// Moves the rocket through the halls of /ai-factory. Without this script the page
// still shows every hall, every step and the whole file.
import { buildLine, drawHall, findProblem, highlight, outcomeOf, standardLine, toFrames, toYaml } from "./line";
import type { Frame, LineOptions } from "./line";

const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const announcements: Record<string, string> = {
  passed: "passed", failed: "failed", waiting: "waits for you", running: "working", retry: "sends it back",
};

const pause = (time: number): Promise<void> => new Promise(resolve => window.setTimeout(resolve, time));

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
function aim(camera: HTMLElement, site: SVGAElement, zoom: number): void {
  const offset = (name: string, middle: number): string => `${Math.min(0, Math.max(100 - 100 * zoom, middle - parseFloat(site.style.getPropertyValue(name)) * zoom))}%`;
  camera.style.setProperty("--camera-scale", String(zoom));
  camera.style.setProperty("--camera-x", offset("--x", 50));
  // The rocket stands above its station.
  camera.style.setProperty("--camera-y", offset("--y", zoom > 1 ? 64 : 50));
}

// Puts one hall into the state of a frame and returns how long the rocket drives.
// While a station works, its tool moves at the rocket.
function showFrame(canvas: HTMLElement, options: LineOptions, frame: Frame, { zoom = 1, phase }: { zoom?: number; phase?: "work" | "done" } = {}): number {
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

function markYaml(code: HTMLElement, station: string | undefined): void {
  let first: HTMLElement | undefined;
  code.querySelectorAll<HTMLElement>("[data-yaml]").forEach(line => {
    const isActive = line.dataset.yaml === station;
    line.classList.toggle("is-active", isActive);
    if (isActive) first ??= line;
  });
  // scrollTo on the box itself: scrollIntoView would also move the page.
  if (first) code.scrollTo({ top: first.offsetTop - code.clientHeight * 0.28, behavior: isCalm ? "auto" : "smooth" });
}

// Plays one visit: drive there, work, show the result. The last one counts down.
// Returns false when something newer took over the hall.
interface Play { work?: number; near?: number; far?: number; isOn: () => boolean; tell: (moment: "work" | "done" | number) => void }
async function playVisit(canvas: HTMLElement, options: LineOptions, frame: Frame, { work = 800, near = 1, far = 1, isOn, tell }: Play): Promise<boolean> {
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

function startHero(): void {
  const canvas = document.querySelector<HTMLElement>("#hero-hall");
  const code = document.querySelector<HTMLElement>("#hero-yaml");
  if (!canvas || !code || isCalm) return;
  const frames = toFrames(standardLine, { isSmooth: true });
  let step = 0;
  let playing = 0;
  async function play(): Promise<void> {
    playing += 1;
    const turn = playing;
    const isOn = (): boolean => turn === playing;
    // The blocks first rise out of the file, then the run starts.
    await pause(step ? 400 : 2600);
    while (isOn()) {
      const frame = frames[step];
      if (!step) delete canvas!.dataset.from;
      markYaml(code!, frame.visit.station);
      const work = frame.visit.station === "implement" ? 2200 : 1100;
      if (!await playVisit(canvas!, standardLine, frame, { work, near: 2, isOn, tell: () => {} })) return;
      step = (step + 1) % frames.length;
      await pause(frame.flight ? 5800 : 450);
    }
  }
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) void play();
    else playing += 1;
  }, { threshold: 0.2 }).observe(canvas);
}

function startStory(): void {
  const canvas = document.querySelector<HTMLElement>("#story-hall");
  const story = document.querySelector<HTMLElement>(".story");
  const steps = [...document.querySelectorAll<HTMLElement>("[data-frame]")];
  const caption = document.querySelector<HTMLElement>("#story-status");
  if (!canvas || !story || !caption || !steps.length) return;
  const frames = toFrames(standardLine);
  let shown = -1;
  let playing = 0;
  function describe({ visit: { station, status, round }, flight }: Frame, moment: "work" | "done" | number): void {
    const state = moment === "work" && status !== "waiting" ? "running" : status;
    const news = typeof moment === "number" ? `lift-off in ${moment}` : flight ? "lift-off" : announcements[state];
    caption!.textContent = `${station}${round ? ` · round ${round}` : ""} · ${news}`;
    caption!.dataset.state = state;
  }
  async function moveTo(target: number): Promise<void> {
    if (target === shown) return;
    playing += 1;
    const turn = playing;
    // Round two passes the build station again on its way to the checks.
    const way = !isCalm && target === shown + 2 ? [shown + 1, target] : [target];
    for (const index of way) {
      shown = index;
      const frame = frames[index];
      const tell = (moment: "work" | "done" | number): void => describe(frame, moment);
      // A build and an approval last for as long as the visitor reads about them.
      if (isCalm || index === target && ["running", "waiting"].includes(frame.visit.status)) {
        showFrame(canvas!, standardLine, frame, { zoom: isCalm ? 1 : 1.8 });
        tell("done");
      } else if (!await playVisit(canvas!, standardLine, frame, { work: index === target ? 1500 : 700, near: 1.8, far: 1.15, isOn: () => turn === playing, tell })) return;
    }
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      steps.forEach(step => step.classList.toggle("is-current", step === entry.target));
      void moveTo(Number((entry.target as HTMLElement).dataset.frame));
    }
  }, { rootMargin: matchMedia("(max-width: 860px)").matches ? "-68% 0px -31% 0px" : "-50% 0px -49% 0px" });
  story.classList.add("is-live");
  steps.forEach(step => observer.observe(step));
  void moveTo(0);
}

function startWorkbench(): void {
  const form = document.querySelector<HTMLFormElement>("#workbench");
  const canvas = document.querySelector<HTMLElement>("#bench-hall");
  const code = document.querySelector<HTMLElement>("#bench-yaml");
  const verdict = document.querySelector<HTMLElement>("#bench-verdict");
  const run = document.querySelector<HTMLButtonElement>("#bench-run");
  if (!form || !canvas || !code || !verdict || !run) return;
  let options = { ...standardLine };
  // Counts the runs, so that a newer run or a changed line ends the one before.
  let playing = 0;

  function read(): LineOptions {
    const data = new FormData(form!);
    return {
      planReview: data.has("planReview"), approval: data.has("approval"), review: data.has("review"), secondReview: data.has("secondReview"), splitBuild: data.has("splitBuild"),
      maxRounds: Number(data.get("maxRounds")), costUsd: Number(data.get("costUsd")),
      builder: String(data.get("builder")), reviewer: String(data.get("reviewer")),
    };
  }

  function say(text: string, state: string): void {
    verdict!.textContent = text;
    verdict!.dataset.state = state;
  }

  function draw(): void {
    playing += 1;
    delete canvas!.dataset.from;
    const before = new Map(toYaml(options).map(line => [`${line.station}${line.text}`, true]));
    const stationsBefore = new Set(toYaml(options).map(line => line.station));
    options = read();
    const problem = findProblem(options);
    const hall = drawHall(options, undefined, () => "#bench-yaml");
    canvas!.style.setProperty("--scene-ratio", hall.ratio);
    canvas!.querySelector(".hall-camera")!.innerHTML = hall.markup;
    canvas!.classList.toggle("is-refused", Boolean(problem));
    const ids = [...new Set(toYaml(options).map(line => line.station))].filter(id => id !== undefined);
    canvas!.querySelectorAll<SVGAElement>("[data-site]").forEach(site => {
      site.classList.toggle("is-new", !stationsBefore.has(ids[Number(site.dataset.site)]));
    });
    code!.innerHTML = toYaml(options).map(line =>
      `<span class="line${before.has(`${line.station}${line.text}`) ? "" : " is-changed"}"${line.station ? ` data-yaml="${line.station}"` : ""}>${highlight(line.text) || " "}</span>`).join("");
    const changed = code!.querySelector<HTMLElement>(".is-changed");
    if (changed) code!.scrollTo({ top: changed.offsetTop - code!.clientHeight * 0.3, behavior: isCalm ? "auto" : "smooth" });
    run!.disabled = Boolean(problem);
    run!.textContent = "Send a rocket";
    if (problem) say(`${options.approval ? "No review, no launch" : "Nice try"}. The Factory refuses this file: ${problem}`, "failed");
    else say("Valid line. Ready to run.", "passed");
  }

  async function play(): Promise<void> {
    playing += 1;
    const turn = playing;
    const isOn = (): boolean => turn === playing;
    run!.textContent = "Run it again";
    const frames = toFrames(options);
    for (const frame of frames) {
      const { station, status, round } = frame.visit;
      const tell = (moment: "work" | "done" | number): void => {
        const state = moment !== "work" ? outcomeOf(status) : status === "waiting" ? "waiting" : "running";
        if (typeof moment === "number") say(`Lift-off in ${moment}`, "passed");
        else if (frame.flight) say("Lift-off in round 2. Every scenario proven, reviewed, ready for your pull request.", "passed");
        else if (state === "failed" && frame === frames.at(-1)) say(`Stopped at ${buildLine(options)[station].short}. One round, one failed check. Give it another round?`, "failed");
        else say(`${station}${round ? ` · round ${round}` : ""} · ${announcements[state]}`, state);
      };
      markYaml(code!, station);
      if (!await playVisit(canvas!, options, frame, { isOn, tell })) return;
      await pause(350);
      if (!isOn()) return;
    }
  }

  form.addEventListener("input", draw);
  form.addEventListener("submit", event => { event.preventDefault(); void play(); });
  form.hidden = false;
  form.reset();
}

// The trial series are radio buttons, so selecting one needs no script. This adds
// playing them one after the other and dragging across the chart.
function startTrials(): void {
  const chart = document.querySelector<HTMLElement>("#trial-chart");
  const play = document.querySelector<HTMLButtonElement>("#trials-play");
  if (!chart || !play) return;
  const trials = [...chart.querySelectorAll<HTMLInputElement>("input")];
  let timer: number | undefined;
  let isPlaying = false;

  function setPlaying(value: boolean): void {
    isPlaying = value;
    play!.classList.toggle("is-playing", value);
    play!.querySelector("b")!.textContent = value ? "Pause" : "Run the trials";
  }
  function stop(): void {
    clearTimeout(timer);
    setPlaying(false);
  }
  function show(index: number): void {
    trials[index].checked = true;
    if (index + 1 < trials.length) timer = window.setTimeout(() => show(index + 1), 3200);
    else stop();
  }

  play.addEventListener("click", () => {
    if (isPlaying) return stop();
    const selected = trials.findIndex(trial => trial.checked);
    setPlaying(true);
    show(selected + 1 < trials.length ? selected + 1 : 0);
  });
  chart.addEventListener("input", stop);
  chart.addEventListener("pointermove", event => {
    if (!event.buttons) return;
    const trial = document.elementFromPoint(event.clientX, event.clientY)?.closest(".trial")?.querySelector("input");
    if (!trial || trial.checked) return;
    stop();
    trial.checked = true;
  });
  play.hidden = false;
}

startHero();
startStory();
startWorkbench();
startTrials();
