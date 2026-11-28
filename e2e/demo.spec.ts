import { expect, test } from "@playwright/test";

// The 3-step demo path from SPEC.md, run by `gate.sh --demo` with DEMO_MODE=fixtures on 127.0.0.1.
// Each step asserts what exists so far; the issue named in it extends the step as it lands.
test("demo path: log in, simulate a walk and photograph offline, develop the find", async ({ page }) => {
  const map = page.getByTestId("map");

  await test.step("1. scan the QR code, log in, see the map of Sheffield", async () => {
    // Login is #8, the pixel map #5, fog and overlays #6, the offline-ready badge #10.
    await page.goto("/");
    await page.getByRole("link", { name: "Play" }).click();
    await expect(page).toHaveURL(/\/play$/);
    await expect(map).toBeVisible();
  });

  await test.step("2. simulate a walk into the gem hex and photograph the object offline", async () => {
    // The simulated walk is #18, the camera and save-first queue #11.
    await expect(map).toBeVisible();
    const box = await map.boundingBox();
    expect(box?.width).toBeGreaterThan(0);
    expect(box?.height).toBeGreaterThan(0);
  });

  await test.step("3. signal returns, the photo develops, the find shows on the live map", async () => {
    // Develop and pop-out is #15, the live finds feed #16.
    await page.reload();
    await expect(map).toBeVisible();
  });
});
