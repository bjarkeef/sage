import { test, expect } from "@playwright/test";
import { createCustomHolding, signUpFreshUser, submitTransaction } from "./support";

/**
 * Home's value chart has to answer where it is drawn.
 *
 * Its range control shipped unclickable once, buried under a canvas, and nothing
 * caught it: jsdom has no layout and no paint order, so a unit test can click a
 * control that no real pointer could reach. The chart is SVG now and the control
 * sits above it, but only a real browser can say so.
 */
test.describe("Home's range control", () => {
  test("is clickable where it is drawn, not just present in the DOM", async ({ page }) => {
    await signUpFreshUser(page);
    const ticker = await createCustomHolding(page);
    await page.goto(`/asset/${ticker}`);
    await page.getByRole("button", { name: /add transaction/i }).click();
    // Bought ten days ago: with a single day of prices there is no chart yet.
    const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
    await page.getByRole("dialog").getByLabel("Trade date").fill(tenDaysAgo);
    await submitTransaction(page, { quantity: "10", price: "100" });

    await page.goto("/");
    const pill = page.getByRole("radio", { name: "3 months" });
    // Drawn only together with the plot.
    await expect(pill).toBeVisible({ timeout: 30_000 });

    // `click()` is the assertion. Playwright verifies the hit target before it
    // actuates, so a canvas painted over the control fails here with "element
    // intercepts pointer events" rather than silently passing — which is
    // exactly what a jsdom test does, and why this bug reached the box.
    await pill.click();

    // Selected, not merely clicked. Deliberately NOT asserting on the
    // range-scoped figure: a fresh account has too few points for that cell to
    // render at all, so the test would fail for a reason unrelated to the one
    // it guards.
    await expect(pill).toHaveAttribute("aria-checked", "true");
  });
});
