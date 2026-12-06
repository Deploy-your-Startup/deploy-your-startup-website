import { test, expect } from "@playwright/test";

for (const width of [1440, 390]) {
  test(`GIVEN a ${width}px visitor WHEN following one change down the line THEN the hall shows each step up to lift-off`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.getByRole("link", { name: "Write your own AI factory" }).click();
    await expect(page).toHaveTitle("Write your own AI factory — Deploy Your Startup");
    const status = page.locator("#story-status");
    const steps = page.getByRole("region", { name: "Follow one change down the line." }).getByRole("listitem");
    for (const [title, expected] of [
      ["Then the line stops. For you.", "approve · waits for you"],
      ["“Done” is not proof.", "verify · round 1 · failed"],
      ["Round two holds.", "verify · round 2 · passed"],
      ["Now it flies.", "handoff · lift-off"],
    ]) {
      await steps.filter({ hasText: title }).evaluate(step => window.scrollTo(0, step.getBoundingClientRect().top + scrollY - innerHeight * 0.4));
      await expect(status).toHaveText(expected);
    }
    await expect(page.locator("#story-hall [data-pallet]")).toHaveAttribute("data-flight", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("GIVEN the workbench WHEN a visitor changes the line THEN the file and the hall follow", async ({ page }) => {
  await page.goto("/ai-factory");
  const file = page.getByLabel("Your factory.yaml");
  const hall = page.getByRole("group", { name: "Your factory hall" });
  await expect(hall.getByRole("link", { name: "Get a second opinion" })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Second opinion" }).check();
  await page.getByRole("combobox", { name: "Builder" }).selectOption("claude-opus-5-5");
  await expect(hall.getByRole("link", { name: "Get a second opinion" })).toBeVisible();
  await expect(file).toContainText("second-review:");
  await expect(file).toContainText("model: claude-opus-5-5");
  await page.getByRole("button", { name: "Send a rocket" }).click();
  await expect(hall.getByRole("status")).toContainText("Lift-off in round 2", { timeout: 20_000 });
});

test("GIVEN the workbench WHEN a visitor removes their approval or every review THEN the line is refused until it is back", async ({ page }) => {
  await page.goto("/ai-factory");
  const verdict = page.getByRole("group", { name: "Your factory hall" }).getByRole("status");
  const run = page.getByRole("button", { name: "Send a rocket" });
  for (const [name, reason] of [["Your approval", "implement cannot receive a brief"], ["Code review", "handoff cannot receive a checked candidate"]]) {
    await page.getByRole("checkbox", { name }).uncheck();
    await expect(verdict).toContainText(reason);
    await expect(run).toBeDisabled();
    await page.getByRole("checkbox", { name }).check();
    await expect(verdict).toHaveText("Valid line. Ready to run.");
    await expect(run).toBeEnabled();
  }
});

test("GIVEN a single round WHEN the first check fails THEN the rocket stops instead of launching", async ({ page }) => {
  await page.goto("/ai-factory");
  await page.getByRole("combobox", { name: "Rounds" }).selectOption("1");
  await page.getByRole("button", { name: "Send a rocket" }).click();
  await expect(page.getByRole("group", { name: "Your factory hall" }).getByRole("status")).toContainText("Stopped. One round", { timeout: 20_000 });
  await expect(page.locator("#bench-hall [data-pallet]")).toHaveAttribute("data-flight", "false");
});

test("GIVEN reduced motion WHEN opening the page THEN nothing moves on its own and the steps still work", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ai-factory");
  expect(await page.evaluate(() => document.getAnimations().filter(animation => animation.playState === "running").length)).toBe(0);
  await page.locator("#step-approve").evaluate(step => window.scrollTo(0, step.getBoundingClientRect().top + scrollY - innerHeight * 0.4));
  await expect(page.locator("#story-status")).toHaveText("approve · waits for you");
});

test("GIVEN JavaScript is disabled WHEN opening the page THEN the story, the file and the finished hall are readable", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4321/ai-factory");
  await expect(page.getByRole("heading", { name: "Now it flies." })).toBeVisible();
  await expect(page.getByLabel("Example factory.yaml")).toContainText("workflows:");
  await expect(page.locator("#story-hall")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send a rocket" })).toBeHidden();
  await context.close();
});
