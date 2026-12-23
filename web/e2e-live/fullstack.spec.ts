import { expect, test } from "@playwright/test";

// Runs against the real API and the `server.seed` dataset; see playwright.live.config.ts.
test("seeded events flow through feed, inspector and scenarios", async ({ page }) => {
  // Only browser egress is filtered; all local REST/WS responses come from FastAPI.
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === "http://127.0.0.1:4184"
      ? route.continue()
      : route.abort(),
  );
  await page.goto("/app/");

  const feed = page.locator("table.feed");
  const row = feed.locator("tr", { hasText: "Strait of Hormuz" }).first();
  await expect(row).toBeVisible();
  await expect(row).toContainText("XOM");

  await row.locator(".row-meta").click();
  const inspector = page.locator(".inspector-body");
  await expect(inspector).toContainText("Strait of Hormuz");
  await expect(inspector).toContainText("Oil majors");

  // An open story takes the side panels' place; closing it brings them back.
  const cards = page.locator(".sc-card");
  await expect(cards.first()).toBeHidden();
  await page.locator(".inspector-close").click();
  await expect(cards.first()).toBeVisible();
  await expect(cards.first().locator(".sc-prob")).toHaveText(/\d+%/);
});
