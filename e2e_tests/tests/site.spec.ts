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
  test(`GIVEN a ${width}px visitor WHEN picking sample orders THEN each one stands at its own station`, async ({page}) => {
    // GIVEN reduced motion, so an order appears where it stands without playing its way there.
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/ai-factory/#packages");
    const station = page.locator("#orders-hall [data-selected='true']");
    await expect(page.getByText("Back to build",{exact:true})).toBeVisible();
    await expect(page.locator("#orders-hall .pallet:visible")).toHaveCount(3);
    // WHEN the visitor picks the other orders, THEN report and hall agree.
    await page.getByRole("button",{name:/01 · Booking form/}).click();
    await expect(page.getByText("Awaiting approval",{exact:true})).toBeVisible();
    await expect(station).toHaveAttribute("data-label","Approve the brief");
    await page.getByRole("button",{name:/03 · Shared list/}).click();
    await expect(page.getByText("Ready for handoff",{exact:true})).toBeVisible();
    await expect(station).toHaveAttribute("data-role","handoff");
    await expect(page.locator("#orders-hall .pallet:visible")).toHaveCount(3);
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
  await page.getByRole("link",{name:"Try it in the browser"}).click();
  await expect(page.getByRole("button",{name:"Approve brief"})).toBeVisible();
  // The sample ends with the command for the visitor's own Factory.
  await expect(page.locator("#onboarding-code")).toContainText("bash -s -- --onboard");
});

test("GIVEN the homepage WHEN it opens THEN the headline has its rocket and the real hall runs below", async ({page}) => {
  await page.goto("/");
  await expect(page.locator("h1 .headline-rocket")).toHaveCSS("animation-name","launch");
  const pallet = page.locator("#home-hall [data-pallet]");
  await expect(pallet).toHaveAttribute("data-work","build",{timeout:20_000});
  await expect(pallet).toHaveAttribute("data-working","true");
});

test("GIVEN the showcase WHEN picking a works on the floor THEN its product goes from blueprint to live", async ({page}) => {
  test.setTimeout(60_000);
  await page.goto("/showcase/");
  // The steam keeps the link's box moving, so the keyboard opens it.
  await page.getByRole("link",{name:"Gaming Buch Club, Live"}).press("Enter");
  await expect(page).toHaveURL(/#club$/);
  const run = page.locator('[data-run="club"]');
  await expect(run).toHaveAttribute("data-stage","plan",{timeout:10_000});
  await expect(run).toHaveAttribute("data-stage","build",{timeout:15_000});
  await expect(run).toHaveAttribute("data-stage","live",{timeout:20_000});
  await expect(run.locator("[data-pallet]")).toHaveAttribute("data-flight","true");
  await run.getByRole("button",{name:"Build Gaming Buch Club again"}).click();
  await expect(run).toHaveAttribute("data-stage","plan");
});

test("GIVEN reduced motion WHEN opening the showcase THEN every product is shown finished", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/showcase/");
  await expect(page.locator('[data-run][data-stage="live"]')).toHaveCount(5);
  await expect(page.getByRole("button",{name:/again/})).toHaveCount(0);
});

test("GIVEN the search experiment WHEN the visitor runs the line THEN the app gets its hint and lifts off", async ({page}) => {
  test.setTimeout(60_000);
  await page.goto("/showcase/search/");
  const hint = page.getByText("Try fewer words.",{exact:false}).first();
  const search = page.getByRole("searchbox",{name:"Search recipes"});
  // GIVEN the released app, an empty search says nothing, but a match is found.
  await expect(hint).toBeHidden();
  await search.fill("noodle");
  await expect(page.getByRole("listitem").filter({hasText:"Noodle soup"})).toBeVisible();
  await search.fill("noodle soup with tofu");
  // WHEN the first build fails its check, THEN the hint is still missing.
  await page.getByRole("button",{name:"Approve brief"}).click();
  await expect(page.getByRole("heading",{name:"Check failed"})).toBeVisible({timeout:15_000});
  await expect(hint).toBeHidden();
  // WHEN the second build passes, THEN the hint ships with the rocket.
  await page.getByRole("button",{name:"Send back to build"}).click();
  await page.getByRole("button",{name:"Run checks again"}).click();
  await expect(page.getByRole("heading",{name:"Checks passed"})).toBeVisible({timeout:15_000});
  await expect(hint).toBeVisible();
  await expect(page.locator("#lab")).toHaveAttribute("data-app","live",{timeout:20_000});
  await expect(page.locator("#search-hall [data-pallet]")).toHaveAttribute("data-flight","true");
});

test("GIVEN a desktop visitor WHEN a showcase page opens THEN its introduction stays beside the drawing", async ({page}) => {
  await page.setViewportSize({width:1211,height:908});
  // THEN the page's own narrow column wins over the shared default in the bundled build.
  for (const [path,width] of [["/showcase/","352px"],["/showcase/search/","384px"]]) {
    await page.goto(path);
    await expect(page.locator(".intro")).toHaveCSS("max-width",width);
  }
  await page.goto("/showcase/");
  await expect(page.locator(".product-run .bar").first()).toHaveCSS("font-size","10.88px");
});

for (const width of [1440,390]) {
  test(`GIVEN a ${width}px visitor WHEN the homepage opens THEN the start command is in view and copying it launches the rocket`, async ({page,context}) => {
    await context.grantPermissions(["clipboard-read","clipboard-write"]);
    await page.setViewportSize({width,height:844});
    await page.goto("/");
    // GIVEN the first screen, THEN the whole command is visible without scrolling.
    await expect(page.locator(".hero #onboarding-code")).toBeInViewport({ratio:1});
    // WHEN the visitor copies it, THEN the clipboard has the command and the headline rocket lifts off.
    await page.getByRole("button",{name:"Copy start in your terminal command"}).click();
    await expect(page.locator("h1 .headline-rocket")).toHaveClass(/launch-on-copy/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("curl -fsSL https://deploy-your-startup.com/install.sh | bash -s -- --onboard");
  });
}
