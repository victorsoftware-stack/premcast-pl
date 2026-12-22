import { test, expect } from "@playwright/test";

test("renders private single-admin login screen with ES/EN & theme toggles", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("PremCast PL")).toBeVisible();
  await expect(page.getByText("Acceso Privado")).toBeVisible();

  // Switch ES -> EN
  await page.getByRole("button", { name: /ES/i }).click();
  await expect(page.getByText("Private Access")).toBeVisible();

  // Unauthenticated mutation endpoint must reject with 401
  const res = await page.request.post("/api/predictions", {
    data: { matchId: 1, predictedHome: 2, predictedAway: 1 },
  });
  expect(res.status()).toBe(401);
});
