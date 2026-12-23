import { expect, test } from "@playwright/test";

import { mockBackend } from "./mocks";

test("Live TV waits for a pick, falls back when a stream is down, and stops on leaving", async ({
  page,
}) => {
  // The mock blocks every outside host, so each stream fails the way a dead one would.
  await mockBackend(page);
  await page.goto("/app/#live");
  const screen = page.locator(".tv-screen");
  await expect(screen).toContainText("Pick a channel");
  await expect(screen.locator("video, iframe")).toHaveCount(0);

  await page.getByRole("button", { name: /^DW News/ }).click();
  await expect(screen.locator("iframe")).toHaveAttribute("title", "DW News live", {
    timeout: 25_000,
  });

  await page.getByRole("link", { name: "Sources", exact: true }).click();
  await expect(page.locator(".tv-screen iframe")).toHaveCount(0);
});
