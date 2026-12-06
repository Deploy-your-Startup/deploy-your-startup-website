// Small isometric drawings in the style of the hall, for the pictures around it.
type Point = [x: number, y: number, z: number];

export const shape = (className: string, points: Point[]): string =>
  `<polygon class="${className}" points="${points.map(([x, y, z]) => `${((x - y) * 0.866).toFixed(1)},${((x + y) * 0.5 - z).toFixed(1)}`).join(" ")}"/>`;
export const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tone = ""): string =>
  shape(`l ${tone}`, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]) +
  shape(`r ${tone}`, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]) +
  shape(`t ${tone}`, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);

const icons = {
  Build: "m8 7-5 5 5 5 M16 7l5 5-5 5 M14 4l-4 16",
  Checks: "M9.5 3.5h5 M10.5 3.5v6L5.5 18.2c-.8 1.4 0 2.3 1.4 2.3h10.2c1.4 0 2.2-.9 1.4-2.3L13.5 9.5v-6 M8 15h8",
  Review: "M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M15 15l5.5 5.5 M8 10.7l1.9 1.9 3.3-3.6",
  Rework: "M19.5 7.5a4.5 4.5 0 0 1-6 5L7 19a2 2 0 0 1-3-3l6.5-6.5a4.5 4.5 0 0 1 5-6L13 6l.5 2.5L16 9z",
};
export type StationName = keyof typeof icons;
// Fits a viewBox of -58 -58 116 100.
export const stationBlock = (name: StationName): string =>
  `${box(-34, 34, -27, 27, 0, 24)}<g transform="matrix(1.17 .675 -1.17 .675 0 -24) translate(-12 -12)"><path class="icon" d="${icons[name]}"/></g>`;
