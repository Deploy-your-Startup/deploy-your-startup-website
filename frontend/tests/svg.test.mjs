import assert from "node:assert/strict";
import { test } from "node:test";
import { svgoOptimizer } from "astro/config";

test("GIVEN a styled SVG WHEN Astro optimizes it THEN matching elements keep their styles", async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12">
    <style>g.mark > circle.active { fill: #ff0000 } #headline { font-size: 12px }</style>
    <g class="mark"><circle class="active" cx="4" cy="4" r="2"/><text id="headline">A</text></g>
  </svg>`;
  const result = await svgoOptimizer().optimize(svg, "badge.svg");

  assert.match(result, /<circle\b[^>]*fill:red/);
  assert.match(result, /<text\b[^>]*font-size:12px[^>]*>A<\/text>/);
});
