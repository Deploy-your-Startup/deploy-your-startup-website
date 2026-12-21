import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import palette from "../brand/palette.json" with { type: "json" };

test("GIVEN the gold identity WHEN exporting THEN the palette and logos match", t => {
  assert.deepEqual(Object.keys(palette.themes), ["gold"]);
  const folder = mkdtempSync("brand-test-");
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync("brand", folder + "/brand", { recursive: true });
  mkdirSync(folder + "/public");
  for (const [name, colors] of Object.entries(palette.themes)) {
    execFileSync(process.execPath, ["brand/export.mjs", name], { cwd: folder });
    const read = file => readFileSync(folder + "/public/" + file, "utf8");
    const css = read("brand.css");
    assert.ok(css.indexOf(":root, ") < css.indexOf("[data-brand="));
    assert.ok(css.includes(`:root, [data-brand="${name}"]`));
    for (const file of ["avatar", "favicon", "logo", "logo-mark"]) {
      assert.ok(read(file + ".svg").includes(colors.mark));
    }
  }
});
