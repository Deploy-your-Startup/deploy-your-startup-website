import { expect, test } from "@playwright/test";

test("GIVEN the agent declares the search fix ready WHEN the visitor opens the required check THEN failed evidence explains the blocked handoff", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const scene = page.getByRole("region", { name: "One search fix, two questions." });

  await expect(scene.getByText("Ready for review")).toBeVisible();
  await expect(scene.getByText("Handoff blocked")).toBeVisible();
  await expect(scene.getByText(/exit code 1/)).toBeHidden();
  await scene.locator("summary").filter({ hasText: "Required browser check" }).click();
  await expect(scene.getByText(/exit code 1/)).toBeVisible();
  await expect(scene.getByText(/the next search/)).toBeVisible();
});

test.describe("Mobile preview without JavaScript", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

  test("GIVEN a blocked handoff WHEN the visitor opens the owner decision by keyboard THEN they can read the approval conditions and continue to the AI Factory", async ({ page }) => {
    await page.goto("/");
    const scene = page.getByRole("region", { name: "One search fix, two questions." });
    const ownerDecision = scene.locator("summary").filter({ hasText: "Owner decision" });

    await expect(scene.getByText(/requests a fix/)).toBeHidden();
    await ownerDecision.focus();
    await expect(ownerDecision).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(scene.getByText(/requests a fix/)).toBeVisible();
    await page.keyboard.press("Space");
    await expect(scene.getByText(/requests a fix/)).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await scene.getByRole("link", { name: "Explore the AI Factory" }).click();
    await expect(page).toHaveURL(/\/ai-factory\/?$/);
  });
});
