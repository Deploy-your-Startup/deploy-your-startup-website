import { test, expect } from "@playwright/test";

test("GIVEN a built site WHEN a visitor opens the homepage THEN its content is visible", async ({ page }) => {
  // GIVEN the real production build served locally.
  // WHEN a visitor opens its homepage.
  const response = await page.goto("/");
  // THEN content and the document title are present.
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Deploy Your Startup");
  await expect(page.locator("main")).toBeVisible();
  await expect(page.locator("main")).not.toHaveText("");
});

test("GIVEN a mobile visitor WHEN the homepage opens THEN its content fits the viewport", async ({ page }) => {
  // GIVEN a narrow viewport.
  await page.setViewportSize({ width: 390, height: 844 });
  // WHEN the visitor opens the production build.
  await page.goto("/");
  // THEN the main content is visible without horizontal overflow.
  await expect(page.locator("main")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
});


test("GIVEN a new user WHEN opening get-started THEN the command includes their Factory workspace", async ({ page }) => {
  // GIVEN the production build, WHEN a visitor opens onboarding.
  await page.goto("/get-started");
  await expect(page).toHaveTitle("Get started | Deploy Your Startup");
  // THEN the visible instructions explain the workspace and offer the installer handoff.
  await expect(page.getByText(/your own Factory workspace and your first project/).first()).toBeVisible();
  await expect(page.locator("#onboarding-code")).toContainText("bash -s -- --onboard");
  await expect(page.getByRole("button", { name: "Copy paste into your terminal command", exact: false })).toBeVisible();
  await page.getByText("Only need a landing page first?", { exact: true }).click();
  await expect(page.locator("#pitch-code")).toHaveText(/startup bootstrap --kind pitch$/);
});

test("GIVEN the harness section WHEN a visitor scrolls to it THEN the rocket ships to an app", async ({ page }) => {
  // GIVEN the production build.
  await page.goto("/");
  // WHEN the visitor scrolls to the shared harness.
  await page.locator(".harness-foundation").scrollIntoViewIfNeeded();
  // THEN an app lights up with a delivery status from the harness.
  await expect(page.locator(".example-app.is-shipped .deploy-status")).toHaveText(/✓ deployed/, { timeout: 5000 });
});

test("GIVEN the homepage WHEN a visitor opens the teaser THEN it plays in a dialog that closes again", async ({ page }) => {
  // GIVEN the production build.
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "Deploy Your Startup teaser" });
  await expect(dialog).toBeHidden();
  // WHEN the visitor follows the teaser link next to onboarding help.
  const video = page.waitForResponse(response => response.url().endsWith("/videos/startup-factory-teaser.mp4") && response.status() < 400);
  await page.getByRole("link", { name: "Watch the 30-second teaser" }).click();
  // THEN the self-hosted video loads inside the dialog.
  await expect(dialog).toBeVisible();
  // Playwright's Chromium ships without H.264, so this checks delivery, not decoding.
  expect((await video).headers()["content-type"]).toContain("video/mp4");
  // AND closing the dialog pauses the video and hides it.
  await page.getByRole("button", { name: "Close teaser" }).click();
  await expect(dialog).toBeHidden();
  // A closed dialog leaves the accessibility tree, so the video is found by its element.
  expect(await page.locator(".teaser-dialog video").evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
});

for (const width of [1440, 390]) {
  test(`GIVEN a ${width}px viewport WHEN viewing startup examples THEN Weekweaver replaces MalleableMail with its external destination`, async ({ page }) => {
    // GIVEN the real production build at desktop or mobile width.
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    // WHEN a visitor browses the startup examples.
    const scheduling = page.getByRole("link", { name: "Weekweaver Scheduling app" });
    await scheduling.scrollIntoViewIfNeeded();
    // THEN the fifth example is readable and opens the supplied destination in a separate tab.
    await expect(scheduling).toBeVisible();
    await expect(scheduling.getByRole("heading", { name: "Weekweaver" })).toBeVisible();
    await expect(scheduling).toHaveAttribute("href", "https://weekweaver.app");
    await expect(scheduling).toHaveAttribute("target", "_blank");
    await expect(scheduling).toHaveAttribute("rel", "noopener");
    await expect(page.getByRole("link", { name: "MalleableMail Email app" })).toHaveCount(0);
    await expect(page.locator(".example-app")).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("GIVEN the site palette WHEN switching themes THEN the wordmark follows it", async ({ page }) => {
  for (const path of ["/", "/factory/", "/ai-factory/", "/faq/", "/get-started/"]) {
    await page.goto(path);
    const mark = page.locator(".brand-symbol").first();
    for (const [theme, color] of [["gold", "rgb(255, 206, 116)"], ["blue", "rgb(169, 197, 223)"]]) {
      await page.evaluate(value => { document.documentElement.dataset.brand = value; }, theme);
      await expect(mark).toHaveCSS("color", color);
    }
  }
});
