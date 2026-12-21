import type { Scene, Station } from "./line";

interface HallOptions {
  html: (value: unknown) => string;
  labelOf: (station: Station) => string;
  shortOf: (station: Station) => string;
  stateOf: (station: Station) => string;
  hrefOf: (station: Station) => string;
  selected?: Station;
  workOf: (station: Station) => string;
  workpiece: string;
  parts: string[];
  adds: string[];
  working: boolean;
  flight: boolean;
  live: boolean;
  name: string;
  sign?: string;
}
interface Workshop { label: string; href: string; status: string; statusLabel: string; stations: string[]; hubWorkflow?: string }

export function renderHallScene(scene: Scene, options: HallOptions): { markup: string; ratio: string; aspect: string };
export function renderFactoryFloor(workshops: Workshop[], options: { html: (value: unknown) => string; title: string }): string;

export function crewIcon(crew: string): string;
