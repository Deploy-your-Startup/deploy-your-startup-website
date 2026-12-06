// Moves the rocket through the halls of /ai-factory. Without this script the page
// still shows every hall, every step and the whole file.
import { drawHall, exampleVisits, findProblem, highlight, standardLine, toFrames, toYaml } from "./line";
import type { Frame, LineOptions } from "./line";

const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const announcements: Record<string, string> = {
  passed: "passed", failed: "failed", waiting: "waits for you", running: "working", retry: "sends it back",
};

// Puts one hall into the state of a frame. Zoom 1 shows the whole hall.
function showFrame(canvas: HTMLElement, options: LineOptions, frame: Frame, zoom = 1): void {
  const ids = [...new Set(toYaml(options).map(line => line.station))].filter(id => id !== undefined);
  const indexOf = (id: string): number => ids.indexOf(id);
  const pallet = canvas.querySelector<HTMLElement>("[data-pallet]");
  const camera = canvas.querySelector<HTMLElement>(".hall-camera");
  canvas.querySelectorAll<SVGAElement>("[data-site]").forEach(site => {
    const id = ids[Number(site.dataset.site)];
    site.dataset.state = frame.states[id] ?? "pending";
    site.dataset.selected = String(id === frame.visit.station);
    if (id !== frame.visit.station || !pallet || !camera) return;
    const x = site.style.getPropertyValue("--x");
    const y = site.style.getPropertyValue("--y");
    pallet.style.setProperty("--x", x);
    pallet.style.setProperty("--y", y);
    const offset = (at: string): string => `${Math.min(0, Math.max(100 - 100 * zoom, 50 - parseFloat(at) * zoom))}%`;
    camera.style.setProperty("--camera-scale", String(zoom));
    camera.style.setProperty("--camera-x", offset(x));
    camera.style.setProperty("--camera-y", offset(y));
  });
  if (pallet) {
    pallet.dataset.workpiece = frame.visit.workpiece;
    pallet.dataset.flight = String(frame.flight);
  }
  const taken = new Set(frame.travelled.map(edge => edge.split(":").map(indexOf).join(":")));
  canvas.querySelectorAll<SVGElement>("[data-edge]").forEach(edge => { edge.dataset.taken = String(taken.has(edge.dataset.edge ?? "")); });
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

function startHero(): void {
  const canvas = document.querySelector<HTMLElement>("#hero-hall");
  const code = document.querySelector<HTMLElement>("#hero-yaml");
  if (!canvas || !code || isCalm) return;
  const frames = toFrames(exampleVisits(standardLine));
  let step = 0;
  let timer: number | undefined;
  function advance(): void {
    const frame = frames[step % frames.length];
    showFrame(canvas!, standardLine, frame);
    markYaml(code!, frame.visit.station);
    step += 1;
    timer = window.setTimeout(advance, frame.flight ? 4600 : frame.visit.status === "waiting" ? 2300 : 1500);
  }
  new IntersectionObserver(([entry]) => {
    clearTimeout(timer);
    // The blocks first rise out of the file, then the run starts.
    if (entry.isIntersecting) timer = window.setTimeout(advance, step ? 400 : 3000);
  }, { threshold: 0.2 }).observe(canvas);
}

function startStory(): void {
  const canvas = document.querySelector<HTMLElement>("#story-hall");
  const story = document.querySelector<HTMLElement>(".story");
  const steps = [...document.querySelectorAll<HTMLElement>("[data-frame]")];
  const caption = document.querySelector<HTMLElement>("#story-status");
  if (!canvas || !story || !steps.length) return;
  const frames = toFrames(exampleVisits(standardLine));
  let shown = -1;
  let timer: number | undefined;
  function moveTo(target: number): void {
    if (target === shown) return;
    clearTimeout(timer);
    // Round two passes the build station again on its way to the checks.
    const isNext = !isCalm && target === shown + 2;
    const frame = frames[isNext ? shown + 1 : target];
    shown = isNext ? shown + 1 : target;
    showFrame(canvas!, standardLine, frame, isCalm ? 1 : frame.flight ? 1.15 : 1.5);
    const round = frame.visit.round ? ` · round ${frame.visit.round}` : "";
    if (caption) {
      caption.textContent = `${frame.visit.station}${round} · ${frame.flight ? "lift-off" : announcements[frame.visit.status]}`;
      caption.dataset.state = frame.visit.status;
    }
    if (shown !== target) timer = window.setTimeout(() => moveTo(target), 900);
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      steps.forEach(step => step.classList.toggle("is-current", step === entry.target));
      moveTo(Number((entry.target as HTMLElement).dataset.frame));
    }
  }, { rootMargin: matchMedia("(max-width: 860px)").matches ? "-68% 0px -31% 0px" : "-50% 0px -49% 0px" });
  story.classList.add("is-live");
  steps.forEach(step => observer.observe(step));
  moveTo(0);
}

function startWorkbench(): void {
  const form = document.querySelector<HTMLFormElement>("#workbench");
  const canvas = document.querySelector<HTMLElement>("#bench-hall");
  const code = document.querySelector<HTMLElement>("#bench-yaml");
  const verdict = document.querySelector<HTMLElement>("#bench-verdict");
  const run = document.querySelector<HTMLButtonElement>("#bench-run");
  if (!form || !canvas || !code || !verdict || !run) return;
  let options = { ...standardLine };
  let timer: number | undefined;

  function read(): LineOptions {
    const data = new FormData(form!);
    return {
      planReview: data.has("planReview"), approval: data.has("approval"), review: data.has("review"), secondReview: data.has("secondReview"),
      maxRounds: Number(data.get("maxRounds")), costUsd: Number(data.get("costUsd")),
      builder: String(data.get("builder")), reviewer: String(data.get("reviewer")),
    };
  }

  function say(text: string, state: string): void {
    verdict!.textContent = text;
    verdict!.dataset.state = state;
  }

  function draw(): void {
    clearTimeout(timer);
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

  function play(): void {
    clearTimeout(timer);
    const frames = toFrames(exampleVisits(options));
    function show(index: number): void {
      const frame = frames[index];
      showFrame(canvas!, options, frame);
      markYaml(code!, frame.visit.station);
      const { station, status, round } = frame.visit;
      if (frame.flight) say("Lift-off in round 2. Every scenario proven, reviewed, ready for your pull request.", "passed");
      else if (station === "stop") say("Stopped. One round, one failed check. Give it another round?", "failed");
      else say(`${station}${round ? ` · round ${round}` : ""} · ${announcements[status]}`, status);
      if (index + 1 < frames.length) timer = window.setTimeout(() => show(index + 1), isCalm ? 700 : 1150);
      else run!.textContent = "Run it again";
    }
    show(0);
  }

  form.addEventListener("input", draw);
  form.addEventListener("submit", event => { event.preventDefault(); play(); });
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
