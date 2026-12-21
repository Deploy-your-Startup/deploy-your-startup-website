// Moves the rocket through the halls of /ai-factory. Without this script the page
// still shows every hall, every step and the whole file.
import { buildLine, drawHall, findProblem, highlight, orderFrames, outcomeOf, standardLine, toFrames, toYaml } from "./line";
import type { Frame, LineOptions, OrderId } from "./line";
import { announcements, isCalm, loopRuns, pause, playVisit, showFrame } from "./player";
import type { Moment } from "./player";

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
  if (canvas && code) loopRuns(canvas, station => markYaml(code, station));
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
  function describe({ visit: { station, status, round }, flight }: Frame, moment: Moment): void {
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
      const tell = (moment: Moment): void => describe(frame, moment);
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
      const tell = (moment: Moment): void => {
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

// Three sample orders share one hall. The selected one plays its way to where it
// stands now, the others stay parked at their stations.
function startOrders(): void {
  const canvas = document.querySelector<HTMLElement>("#orders-hall");
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-order]")];
  if (!canvas || !buttons.length) return;
  let playing = 0;
  async function select(id: OrderId): Promise<void> {
    playing += 1;
    const turn = playing;
    buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.order === id)));
    document.querySelectorAll<HTMLElement>("[data-report]").forEach(report => { report.hidden = report.dataset.report !== id; });
    canvas!.querySelectorAll<HTMLElement>("[data-parked]").forEach(parked => { parked.hidden = parked.dataset.parked === id; });
    const frames = orderFrames(id);
    if (isCalm) { showFrame(canvas!, standardLine, frames.at(-1)!); return; }
    delete canvas!.dataset.from;
    for (const frame of frames) {
      if (frame === frames.at(-1) && ["waiting", "retry"].includes(frame.visit.status)) {
        showFrame(canvas!, standardLine, frame, { zoom: 1.5, phase: "work" });
        return;
      }
      if (!await playVisit(canvas!, standardLine, frame, { work: 700, near: 1.5, isOn: () => turn === playing, tell: () => {} })) return;
    }
  }
  buttons.forEach(button => button.addEventListener("click", () => void select(button.dataset.order as OrderId)));
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    if (!playing) void select("02");
  }, { threshold: 0.35 });
  observer.observe(canvas);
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
startOrders();
