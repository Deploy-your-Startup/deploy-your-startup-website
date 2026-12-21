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

test("GIVEN the gold identity WHEN visiting the site THEN the mark stays gold", async ({ page }) => {
  for (const path of ["/", "/factory/", "/ai-factory/", "/faq/", "/get-started/", "/showcase/"]) {
    await page.goto(path);
    await expect(page.locator(".brand-symbol").first()).toHaveCSS("color", "rgb(255, 206, 116)");
  }
});

for (const width of [1440,390]) {
  test(`GIVEN a ${width}px visitor WHEN inspecting sample packages THEN the handoff and approval are distinct`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/ai-factory/#packages");
    await expect(page.getByText("Back to build")).toBeVisible();
    await page.getByRole("button",{name:"Inspect Booking form"}).click();
    await expect(page.getByText("Awaiting approval",{exact:true})).toBeVisible();
    await page.getByRole("button",{name:/03 · Shared list/}).click();
    await expect(page.getByText("Ready for handoff",{exact:true})).toBeVisible();
    await expect(page.getByRole("button",{name:"Pause motion"})).toBeHidden();
  });
  test(`GIVEN a ${width}px visitor WHEN exploring the showcase THEN they can make and reset an experiment decision`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await page.goto("/");
    await page.getByRole("link",{name:"Showcase",exact:true}).click();
    await page.getByText("Read the feature story",{exact:false}).click();
    await page.getByText("Try a sample experiment",{exact:false}).click();
    for (const name of ["Approve brief","Send back to build","Run checks again","Show first observation","Show updated totals","Change the experiment"]) {
      await page.getByRole("button",{name,exact:true}).click();
    }
    await expect(page.getByRole("heading",{name:"Change the experiment"})).toBeVisible();
    await page.getByRole("button",{name:"Start again"}).click();
    await expect(page.getByRole("button",{name:"Approve brief"})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
test("GIVEN onboarding WHEN choosing alternative routes THEN their instructions open", async ({page}) => {
  await page.goto("/get-started");
  await page.getByRole("link",{name:"Launch a landing page"}).click();
  await expect(page.locator("#pitch-code")).toBeVisible();
  await page.getByRole("link",{name:"Explore the Hub"}).click();
  await expect(page.getByRole("link",{name:/Open the setup guide/})).toBeVisible();
});

test("GIVEN a paused mobile line WHEN a package reaches the rocket THEN it still accepts a tap", async ({page}) => {
  await page.setViewportSize({width:390,height:900});
  await page.goto("/ai-factory/#packages");
  await page.getByRole("button",{name:"Pause motion"}).click();
  const parcel = page.getByRole("button",{name:"Inspect Shared list"});
  // Freeze the handoff at the launch pad, independent of browser timing.
  await parcel.evaluate(element => {
    const animation = element.getAnimations()[0];
    animation.currentTime = 2000;
  });
  await parcel.click({timeout:4000});
  await expect(page.getByText("Ready for handoff",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Resume motion"}).click();
  await expect(page.getByRole("button",{name:"Pause motion"})).toBeVisible();
});
