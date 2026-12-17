import { test, expect } from "@playwright/test";

for (const width of [1440, 390]) {
  test(`GIVEN a ${width}px visitor WHEN following one change down the line THEN the hall shows each step up to lift-off`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.getByRole("link", { name: "Write your own AI factory" }).click();
    await expect(page).toHaveTitle("AI factory | Deploy Your Startup");
    await expect(page.getByText(/Start with a rough idea/).first()).toBeVisible();
    await expect(page.getByText(/crew: pair/).first()).toBeVisible();
    const key = page.getByRole("list", { name: "Who works at each station" });
    await expect(key.getByRole("listitem")).toHaveText(["Human", "AI", "Human + AI", "Machine"]);
    await expect(key.locator("svg")).toHaveCount(4);
    const status = page.locator("#story-status");
    const pallet = page.locator("#story-hall [data-pallet]");
    const steps = page.getByRole("region", { name: "Follow one change down the line." }).getByRole("listitem");
    for (const [title, expected] of [
      ["Then the line stops. For you.", "approve · waits for you"],
      ["An agent goes to work.", "implement · round 1 · working"],
      ["“Done” is not proof.", "verify · round 1 · failed"],
      ["Round two holds.", "verify · round 2 · passed"],
      ["Now it flies.", "handoff · lift-off"],
    ]) {
      await steps.filter({ hasText: title }).evaluate(step => window.scrollTo(0, step.getBoundingClientRect().top + scrollY - innerHeight * 0.4));
      await expect(status).toHaveText(expected, { timeout: 10_000 });
      if (title === "An agent goes to work.") await expect(pallet).toHaveAttribute("data-working", "true");
    }
    await expect(pallet).toHaveAttribute("data-flight", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

for (const [width, height] of [[1300, 900], [1440, 760]]) {
  test(`GIVEN a ${width}x${height} window WHEN a visitor only watches THEN the rocket is built up close and launches in view`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    await page.goto("/ai-factory");
    const pallet = page.locator("#hero-hall [data-pallet]");
    const camera = page.locator("#hero-hall .hall-camera");
    await expect(page.locator('#hero-hall [data-pallet][data-work="build"][data-working="true"]')).toBeVisible({ timeout: 20_000 });
    await expect(pallet).toHaveAttribute("data-adds", "base core top");
    await expect(camera).toHaveAttribute("style", /--camera-scale: 2/);
    await expect(page.locator("#hero-hall [data-count]")).toHaveText("T−3", { timeout: 20_000 });
    await expect(pallet).toHaveAttribute("data-flight", "true", { timeout: 10_000 });
    await expect(camera).toHaveAttribute("style", /--camera-scale: 1;/);
    await expect(page.locator("#hero-hall").getByRole("link", { name: "Verified patch ready" })).toBeInViewport({ ratio: 1 });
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
  await expect(file).not.toContainText(/engine:|provider_id:/);
  await page.getByRole("button", { name: "Send a rocket" }).click();
  await expect(hall.getByRole("status")).toContainText("Lift-off in round 2", { timeout: 30_000 });
});

test("GIVEN the workbench WHEN a visitor splits the build THEN both stations work on the same rocket until it lifts off", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/ai-factory");
  const hall = page.getByRole("group", { name: "Your factory hall" });
  await page.getByRole("checkbox", { name: "Split the build" }).check();
  await expect(hall.getByRole("link", { name: "Build the backend" })).toBeVisible();
  await expect(hall.getByRole("link", { name: "Build the frontend" })).toBeVisible();
  await expect(hall.getByRole("link", { name: "Build the change" })).toHaveCount(0);
  await expect(page.getByLabel("Your factory.yaml")).toContainText("instructions: Build only the API and its tests.");
  await expect(hall.getByRole("status")).toHaveText("Valid line. Ready to run.");
  await page.getByRole("button", { name: "Send a rocket" }).click();
  for (const step of ["backend · round 1", "frontend · round 1", "backend · round 2", "frontend · round 2"]) {
    await expect(hall.getByRole("status")).toContainText(step, { timeout: 20_000 });
  }
  await expect(hall.getByRole("status")).toContainText("Lift-off in round 2", { timeout: 30_000 });
  await expect(page.locator("#bench-hall [data-pallet]")).toHaveAttribute("data-flight", "true");
});

test("GIVEN the three parts of a factory WHEN choosing one THEN its section opens", async ({ page }) => {
  await page.goto("/ai-factory");
  const parts = page.getByRole("region", { name: "Three parts make a factory." });
  for (const [name, title] of [
    ["The line factory.yaml", "Change the file. The factory follows."],
    ["The factory interface factory-interface.yaml", "One line. Any startup."],
    ["Observability every run", "Open any station. See what happened."],
  ]) {
    await parts.getByRole("link", { name }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: title })).toBeInViewport();
  }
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
  await expect(page.getByRole("group", { name: "Your factory hall" }).getByRole("status")).toContainText("Stopped at Checks. One round", { timeout: 30_000 });
  await expect(page.locator("#bench-hall [data-pallet]")).toHaveAttribute("data-flight", "false");
  const checks = page.getByRole("group", { name: "Your factory hall" }).getByRole("link", { name: "Run checks and prove scenarios" });
  await expect(checks).toHaveAttribute("data-selected", "true");
  await expect(checks).toHaveAttribute("data-state", "failed");
  await expect(page.locator("#bench-hall [data-site]")).toHaveCount(8);
});

for (const width of [1440, 375]) {
  test(`GIVEN a ${width}px visitor WHEN plugging in another startup THEN only the startup's answers change`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ai-factory");
    const section = page.getByRole("region", { name: "One line. Any startup." });
    const line = section.getByLabel("Stations in factory.yaml");
    const startup = section.getByLabel("The startup’s factory-interface.yaml");
    const lineBefore = await line.innerText();
    await expect(section.getByRole("radio", { name: "checks.test mise run backend:test" })).toBeChecked();
    await section.getByText("Plant swap", { exact: true }).first().click();
    await expect(section.getByRole("radio", { name: "checks.test mise run frontend:test" })).toBeChecked();
    await expect(startup.getByText('argv: [mise, run, "frontend:test"]')).toBeVisible();
    await expect(startup.getByText('argv: [mise, run, "backend:test"]')).toBeHidden();
    await expect(section.getByRole("status")).toContainText("comes back as proof");
    expect(await line.innerText()).toBe(lineBefore);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test(`GIVEN a ${width}px visitor WHEN following an artifact THEN the visit that received it opens with its steps and output`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ai-factory");
    const section = page.getByRole("region", { name: "Open any station. See what happened." });
    const visit = (name: string) => section.getByRole("article", { name });
    await expect(section.getByText("Example run, invented")).toBeVisible();
    await expect(visit("Build, round 1")).toContainText("Not opened: skill deploy-your-startup.");
    await visit("Build, round 1").getByText("to Checks, round 1").click();
    await expect(section.getByRole("radio", { name: "Checks, round 1, failed" })).toBeChecked();
    await expect(visit("Build, round 1")).toBeHidden();
    const patch = visit("Checks, round 1").getByRole("listitem").filter({ hasText: "Candidate patch" });
    await expect(patch).toContainText("from Build, round 1");
    await expect(visit("Checks, round 1").getByText("No problems found")).toBeVisible();
    await expect(visit("Checks, round 1").getByText("No passing test")).toBeVisible();
    await visit("Checks, round 1").getByText("to Rework, round 1").click();
    await visit("Rework, round 1").getByText("to Build, round 2").click();
    await expect(visit("Build, round 2").getByText("Changes since the previous patch")).toBeVisible();
    for (const name of ["Checks, round 2", "Review, round 2"]) {
      const radio = section.getByRole("radio", { name });
      await section.locator(".visits label").filter({ has: page.getByRole("radio", { name }) }).click();
      await expect(radio).toBeChecked();
      await expect(visit(name)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test(`GIVEN a ${width}px visitor WHEN a trial makes the line worse THEN the next one puts the knob back`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ai-factory");
    const section = page.getByRole("region", { name: "No plant is perfect on day one." });
    const effort = section.getByRole("listitem").filter({ hasText: "effort" });
    await expect(section.getByText("Example with invented numbers")).toBeVisible();
    await section.getByText("Trial 4", { exact: true }).click();
    await expect(section.getByLabel("Change before trial 4")).toContainText("effort: max");
    await expect(section.getByRole("heading", { name: "More of it? Worse." })).toBeVisible();
    await expect(effort.getByText("max")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(section.getByRole("radio", { name: "Trial 5, 8 of 10 runs verified, put back" })).toBeChecked();
    await expect(section.getByRole("heading", { name: "Back to what worked." })).toBeVisible();
    await expect(effort.getByText("high")).toBeVisible();
    await expect(effort.getByText("max")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("GIVEN a keyboard visitor WHEN following another connection THEN its lines light up in both files", async ({ page }) => {
  await page.goto("/ai-factory");
  const section = page.getByRole("region", { name: "One line. Any startup." });
  const request = section.getByLabel("Stations in factory.yaml").getByText("skills: [threat-model]");
  const answer = section.getByLabel("The startup’s factory-interface.yaml").getByText("path: docs/testing-policy.md").first();
  await expect(request).toHaveCSS("box-shadow", "none");
  await section.getByRole("radio", { name: "checks.test" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(section.getByRole("radio", { name: "Both reviews testing.review-policy" })).toBeChecked();
  await expect(request).not.toHaveCSS("box-shadow", "none");
  await expect(answer).not.toHaveCSS("box-shadow", "none");
  await expect(section.getByRole("status")).toContainText("The station says what to judge. Corner café only adds what it knows");
  const security = section.getByRole("list", { name: "Two reviews, two jobs" }).getByRole("listitem").filter({ hasText: "Security" });
  await expect(security).toContainText("Look only for missing permission checks");
  await expect(security).toContainText("back to rework");
});

for (const width of [1440, 375]) {
  test(`GIVEN a ${width}px visitor WHEN picking something a startup can offer THEN an example and its use appear`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ai-factory");
    const offers = page.getByRole("radiogroup", { name: "What can a startup offer?" });
    await expect(offers.getByRole("radio")).toHaveCount(8);
    await expect(page.getByLabel("Example for checks.*", { exact: true })).toContainText("scripts/size-report.sh");
    await offers.getByText("proves scenarios").click();
    await expect(page.getByLabel("Example for checks.* + report")).toContainText("report: e2e_tests/junit.xml");
    await expect(page.getByLabel("Example for checks.*", { exact: true })).toBeHidden();
    await expect(page.getByText("A scenario is proven when its test ran and passed.")).toBeVisible();
    for (let left = 0; left < 5; left += 1) await page.keyboard.press("ArrowDown");
    await expect(offers.getByRole("radio", { name: "factory.yaml its own line" })).toBeChecked();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("GIVEN a keyboard visitor WHEN noticing something else in a visit THEN its place lights up and leads to another knob", async ({ page }) => {
  await page.goto("/ai-factory");
  const build = page.getByRole("region", { name: "Open any station. See what happened." }).getByRole("article", { name: "Build, round 1" });
  const skill = build.getByText("Not opened: skill deploy-your-startup.");
  const step = build.getByText("30 more steps");
  await expect(skill).not.toHaveCSS("box-shadow", "none");
  await expect(step).toHaveCSS("box-shadow", "none");
  await expect(build.getByLabel("Change to instructions")).toContainText("Read your skill before you edit.");
  await build.getByRole("radio", { name: "It never opened the skill." }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(step).not.toHaveCSS("box-shadow", "none");
  await expect(skill).toHaveCSS("box-shadow", "none");
  await expect(build.getByLabel("Change to maxSteps")).toContainText("maxSteps: 25");
  await expect(build.getByLabel("Change to instructions")).toBeHidden();
});

test("GIVEN a startup without tests WHEN plugging it in THEN the line is refused before any model call", async ({ page }) => {
  await page.goto("/ai-factory");
  const section = page.getByRole("region", { name: "One line. Any startup." });
  await section.getByText("Quiz night", { exact: true }).first().click();
  await expect(section.getByRole("status")).toContainText("Refused before the first model call.");
  await expect(section.getByRole("status")).toContainText("quiz-night offers no checks.test. Available: checks.lint.");
  await expect(section.getByRole("radio", { name: "checks.test nothing here" })).toBeVisible();
});

test("GIVEN the trial series WHEN playing, pausing and dragging across them THEN the visitor stays in control", async ({ page }) => {
  await page.goto("/ai-factory");
  const section = page.getByRole("region", { name: "No plant is perfect on day one." });
  const trial = (number: number) => section.getByRole("radio", { name: `Trial ${number},` });
  await expect(trial(6)).toBeChecked();
  await section.getByRole("button", { name: "Run the trials" }).click();
  await expect(trial(1)).toBeChecked();
  await expect(trial(2)).toBeChecked();
  await section.getByRole("button", { name: "Pause" }).click();
  await expect(section.getByRole("button", { name: "Run the trials" })).toBeVisible();
  await page.waitForTimeout(3600); // longer than one step: a paused series must not move on
  await expect(trial(2)).toBeChecked();
  await section.getByText("Trial 3", { exact: true }).hover();
  await page.mouse.down();
  await section.getByText("Trial 5", { exact: true }).hover();
  await page.mouse.up();
  await expect(trial(5)).toBeChecked();
});

test("GIVEN reduced motion WHEN opening the page THEN nothing moves on its own and the steps still work", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ai-factory");
  expect(await page.evaluate(() => document.getAnimations().filter(animation => animation.playState === "running").length)).toBe(0);
  await page.locator("#step-approve").evaluate(step => window.scrollTo(0, step.getBoundingClientRect().top + scrollY - innerHeight * 0.4));
  await expect(page.locator("#story-status")).toHaveText("approve · waits for you");
  await page.getByText("to Checks, round 1").click();
  await expect(page.getByRole("article", { name: "Checks, round 1" })).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().filter(animation => animation.playState === "running").length)).toBe(0);
});

test("GIVEN JavaScript is disabled WHEN opening the page THEN the story, the file and the finished hall are readable", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4321/ai-factory");
  await expect(page.getByRole("heading", { name: "Now it flies." })).toBeVisible();
  await expect(page.getByLabel("Example factory.yaml")).toContainText("workflows:");
  await expect(page.locator("#story-hall")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send a rocket" })).toBeHidden();
  await page.getByText("proves scenarios").click();
  await expect(page.getByLabel("Example for checks.* + report")).toBeVisible();
  await page.getByText("Tiny invoices", { exact: true }).first().click();
  await expect(page.getByLabel("The startup’s factory-interface.yaml").getByText("argv: [go, vet, ./...]")).toBeVisible();
  await page.getByText("to Checks, round 1").click();
  await expect(page.getByRole("article", { name: "Checks, round 1" }).getByLabel("Change to instructions")).toBeVisible();
  await page.getByText("Trial 4", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "More of it? Worse." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Run the trials" })).toBeHidden();
  await context.close();
});
