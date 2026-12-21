// Builds each product of the showcase once when it comes into view, and again on request.
import { standardLine, toFrames } from "./line";
import type { Frame } from "./line";
import { announcements, isCalm, pause, playVisit } from "./player";
import type { Moment } from "./player";

const labels: Record<string, string> = { plan: "blueprint", torn: "blueprint", build: "building", check: "checking", failed: "check failed", live: "live" };

function stageOf({ visit: { station, status }, flight }: Frame, moment: Moment): string {
  if (flight) return moment === "done" ? "live" : "check";
  if (station === "implement") return "build";
  if (station === "rework") return "torn";
  if (station === "verify" || station === "review") return moment === "done" && status === "failed" ? "failed" : "check";
  return "plan";
}

function startProduct(product: HTMLElement): void {
  const canvas = product.querySelector<HTMLElement>(".hall-canvas");
  const status = product.querySelector<HTMLElement>(".status");
  const badge = product.querySelector<HTMLElement>(".bar b");
  const again = product.querySelector<HTMLButtonElement>(".again");
  if (!canvas || !status || !badge || !again || isCalm) return;
  const frames = toFrames(standardLine, { isSmooth: product.dataset.rework !== "true" });
  let playing = 0;

  function tell(frame: Frame, moment: Moment): void {
    const stage = stageOf(frame, moment);
    const { station, status: outcome, round } = frame.visit;
    const state = moment === "work" ? (outcome === "waiting" ? "waiting" : "running") : outcome === "running" || outcome === "waiting" ? "passed" : outcome;
    product.dataset.stage = stage;
    badge!.textContent = labels[stage];
    const news = typeof moment === "number" ? `lift-off in ${moment}` : frame.flight ? "lift-off" : announcements[state];
    status!.textContent = `${station}${round && round > 1 ? ` · round ${round}` : ""} · ${news}`;
    status!.dataset.state = state;
  }

  async function play(): Promise<void> {
    playing += 1;
    const turn = playing;
    const isOn = (): boolean => turn === playing;
    delete canvas!.dataset.from;
    for (const frame of frames) {
      const work = frame.visit.station === "implement" ? 1900 : 750;
      if (!await playVisit(canvas!, standardLine, frame, { work, near: 1.7, isOn, tell: moment => tell(frame, moment) })) return;
      await pause(frame.visit.status === "failed" ? 900 : 200);
      if (!isOn()) return;
    }
  }

  again.hidden = false;
  again.addEventListener("click", () => void play());
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    if (!playing) void play();
  }, { threshold: 0.45 });
  observer.observe(product);
}

document.querySelectorAll<HTMLElement>("[data-run]").forEach(startProduct);
